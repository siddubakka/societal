"""Individual coordinator accounts and short-lived bearer sessions."""
import hashlib
import hmac
import os
import re
import secrets
import threading
import time
from collections import defaultdict
from fastapi import APIRouter, Depends, Header, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import select, insert, update, delete
from sqlalchemy.exc import IntegrityError
from . import store as db

router = APIRouter(prefix="/api/auth", tags=["Staff authentication"])
_attempts = defaultdict(list)
_lock = threading.Lock()

def email_ok(email):
    return bool(re.fullmatch(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,63}", email))

def password_hash(password):
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, n=16384, r=8, p=1, dklen=32)
    return salt.hex() + ":" + digest.hex()

def password_ok(password, stored):
    try:
        salt, digest = stored.split(":")
        actual = hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=16384, r=8, p=1, dklen=32)
        return hmac.compare_digest(actual.hex(), digest)
    except (ValueError, TypeError):
        return False

DUMMY_HASH = password_hash(secrets.token_urlsafe(32))

def token_hash(token):
    return hashlib.sha256(token.encode()).hexdigest()

def bootstrap():
    with db.engine.begin() as conn:
        if conn.execute(select(db.users.c.email).where(db.users.c.enabled == True,
                db.users.c.role == "admin")).first():
            return
        email = os.getenv("OPS_BOOTSTRAP_EMAIL", "").strip().lower()
        password = os.getenv("OPS_BOOTSTRAP_PASSWORD", "")
        if email_ok(email) and 12 <= len(password) <= 128:
            conn.execute(insert(db.users).values(email=email, password_hash=password_hash(password),
                                                  role="admin", enabled=True))
            db.log(conn, "admin_bootstrapped", operator=email)
        elif os.getenv("APP_ENV") == "production":
            raise RuntimeError("Configure OPS_BOOTSTRAP_EMAIL and OPS_BOOTSTRAP_PASSWORD for the first admin")

class Login(BaseModel):
    email: str = Field(max_length=254)
    password: str = Field(min_length=1, max_length=128)

class NewUser(BaseModel):
    email: str = Field(max_length=254)
    password: str = Field(min_length=12, max_length=128)
    role: str = "coordinator"

class ResetPassword(BaseModel):
    password: str = Field(min_length=12, max_length=128)

def limit_login(ip):
    now = time.monotonic()
    with _lock:
        for k in list(_attempts):
            _attempts[k] = [t for t in _attempts[k] if now - t < 60]
            if not _attempts[k]:
                del _attempts[k]
        if len(_attempts.get(ip, [])) >= 10 or sum(map(len, _attempts.values())) >= 100:
            raise HTTPException(429, "Too many login attempts")
        _attempts[ip].append(now)

@router.post("/login")
def login(body: Login, request: Request):
    limit_login(request.client.host if request.client else "unknown")
    email = body.email.strip().lower()
    with db.engine.begin() as conn:
        user = db.row(conn, db.users, "email", email)
        valid = password_ok(body.password, user["password_hash"] if user else DUMMY_HASH)
        if not user or not user["enabled"] or not valid:
            raise HTTPException(401, "Invalid credentials")
        token = secrets.token_urlsafe(32)
        conn.execute(delete(db.sessions).where(db.sessions.c.expires_at <= time.time()))
        conn.execute(insert(db.sessions).values(token_hash=token_hash(token), email=email,
                                                 expires_at=time.time() + 8 * 3600))
        db.log(conn, "staff_login", operator=email)
        return {"token": token, "email": email, "role": user["role"]}

def principal(authorization: str | None = Header(default=None)):
    if not authorization or not authorization.startswith("Bearer ") or len(authorization) > 200:
        raise HTTPException(401, "Staff sign-in required")
    with db.engine.begin() as conn:
        session = db.row(conn, db.sessions, "token_hash", token_hash(authorization[7:]))
        user = db.row(conn, db.users, "email", session["email"]) if session else None
        if not session or session["expires_at"] <= time.time() or not user or not user["enabled"]:
            raise HTTPException(401, "Staff session expired")
        return {"email": user["email"], "role": user["role"]}

@router.get("/me")
def current_user(actor=Depends(principal)):
    return actor

def admin(actor=Depends(principal)):
    if actor["role"] != "admin":
        raise HTTPException(403, "Administrator access required")
    return actor

@router.post("/logout")
def logout(authorization: str | None = Header(default=None), actor=Depends(principal)):
    with db.engine.begin() as conn:
        conn.execute(delete(db.sessions).where(db.sessions.c.token_hash == token_hash(authorization[7:])))
        db.log(conn, "staff_logout", operator=actor["email"])
    return {"ok": True}

@router.post("/users")
def create_user(body: NewUser, actor=Depends(admin)):
    email = body.email.strip().lower()
    if not email_ok(email) or body.role not in {"admin", "coordinator"}:
        raise HTTPException(400, "Invalid email or role")
    try:
        with db.engine.begin() as conn:
            conn.execute(insert(db.users).values(email=email, password_hash=password_hash(body.password),
                                                  role=body.role, enabled=True))
            db.log(conn, "staff_created", operator=actor["email"], user=email, role=body.role)
    except IntegrityError:
        raise HTTPException(409, "Staff account already exists")
    return {"email": email}

@router.post("/users/{email}/reset-password")
def reset_password(email: str, body: ResetPassword, actor=Depends(admin)):
    email = email.strip().lower()
    with db.engine.begin() as conn:
        if not db.row(conn, db.users, "email", email, lock=True):
            raise HTTPException(404, "Staff account not found")
        conn.execute(update(db.users).where(db.users.c.email == email).values(password_hash=password_hash(body.password)))
        conn.execute(delete(db.sessions).where(db.sessions.c.email == email))
        db.log(conn, "staff_password_reset", operator=actor["email"], user=email)
    return {"ok": True}

@router.post("/users/{email}/disable")
def disable_user(email: str, actor=Depends(admin)):
    email = email.strip().lower()
    if email == actor["email"]:
        raise HTTPException(400, "Cannot disable your own account")
    with db.engine.begin() as conn:
        if not db.row(conn, db.users, "email", email, lock=True):
            raise HTTPException(404, "Staff account not found")
        conn.execute(update(db.users).where(db.users.c.email == email).values(enabled=False))
        conn.execute(delete(db.sessions).where(db.sessions.c.email == email))
        db.log(conn, "staff_disabled", operator=actor["email"], user=email)
    return {"ok": True}
