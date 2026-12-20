"""Persistent operational records. Demo data never enters this store."""
import os
import time
import uuid
from pathlib import Path

from sqlalchemy import (create_engine, inspect, MetaData, Table, Column, String, Text, Float, UniqueConstraint,
                        Integer, Boolean, JSON, select, insert, update)
from sqlalchemy.exc import IntegrityError

metadata = MetaData()
SCHEMA_VERSION = 2
schema_version = Table("ops_schema_version", metadata,
    Column("id", Integer, primary_key=True), Column("version", Integer, nullable=False))
facilities = Table("ops_facilities", metadata,
    Column("id", String(40), primary_key=True), Column("name", String(120), nullable=False),
    Column("phone", String(20), nullable=False), Column("service_key", String(24), nullable=False),
    UniqueConstraint("phone", "service_key"),
    Column("resource", String(16), nullable=False), Column("blood_group", String(4)),
    Column("quantity", Integer, nullable=False), Column("lat", Float, nullable=False),
    Column("lng", Float, nullable=False), Column("opt_in", Boolean, nullable=False),
    Column("updated_at", Float, nullable=False))
cases = Table("ops_cases", metadata,
    Column("id", String(40), primary_key=True), Column("resource", String(16), nullable=False),
    Column("blood_group", String(4)), Column("quantity", Integer, nullable=False),
    Column("locality", String(80), nullable=False), Column("urgency", String(16), nullable=False),
    Column("owner_phone", String(20)), Column("status", String(32), nullable=False),
    Column("facility_id", String(40)), Column("response_quantity", Integer),
    Column("response_eta", Integer), Column("created_at", Float, nullable=False),
    Column("updated_at", Float, nullable=False))
audit = Table("ops_audit", metadata,
    Column("id", String(40), primary_key=True), Column("case_id", String(40)),
    Column("action", String(60), nullable=False), Column("details", JSON, nullable=False),
    Column("created_at", Float, nullable=False))
receipts = Table("ops_receipts", metadata,
    Column("id", String(200), primary_key=True), Column("created_at", Float, nullable=False))
contacts = Table("ops_contacts", metadata,
    Column("phone", String(20), primary_key=True), Column("last_inbound", Float, nullable=False))
outbox = Table("ops_outbox", metadata,
    Column("id", String(40), primary_key=True), Column("phone", String(20), nullable=False),
    Column("body", Text, nullable=False), Column("status", String(20), nullable=False),
    Column("case_id", String(40)), Column("kind", String(20), nullable=False),
    Column("attempted_at", Float),
    Column("created_at", Float, nullable=False), Column("provider_id", String(200)),
    Column("error", String(120)))
users = Table("ops_users", metadata,
    Column("email", String(254), primary_key=True), Column("password_hash", Text, nullable=False),
    Column("role", String(20), nullable=False), Column("enabled", Boolean, nullable=False))
sessions = Table("ops_sessions", metadata,
    Column("token_hash", String(64), primary_key=True), Column("email", String(254), nullable=False),
    Column("expires_at", Float, nullable=False))
donors = Table("ops_donors", metadata,
    Column("id", String(40), primary_key=True), Column("name", String(120), nullable=False),
    Column("phone", String(20), nullable=False, unique=True),
    Column("blood_group", String(4), nullable=False),
    Column("lat", Float, nullable=False), Column("lng", Float, nullable=False),
    Column("opt_in", Boolean, nullable=False), Column("updated_at", Float, nullable=False))

engine = None

def uid():
    return uuid.uuid4().hex

def init(url=None):
    global engine
    url = url or os.getenv("DATABASE_URL")
    if not url:
        if os.getenv("APP_ENV") == "production":
            raise RuntimeError("DATABASE_URL is required in production")
        url = "sqlite:///" + str(Path(__file__).resolve().parents[2] / "lifeline.db")
    if url.startswith("postgres://"):
        url = "postgresql://" + url[len("postgres://"):]
    if url.startswith("postgresql://"):
        url = "postgresql+psycopg://" + url[len("postgresql://"):]
    if os.getenv("APP_ENV") == "production" and not url.startswith("postgresql+psycopg://"):
        raise RuntimeError("Production requires a PostgreSQL DATABASE_URL")
    if engine is not None:
        engine.dispose()
    engine = create_engine(url, pool_pre_ping=True,
        **({"connect_args": {"check_same_thread": False, "timeout": 15}} if url.startswith("sqlite:") else {}))
    existing = set(inspect(engine).get_table_names())
    has_ops_schema = any(name.startswith("ops_") for name in existing)
    if has_ops_schema:
        if "ops_schema_version" not in existing:
            raise RuntimeError("Unversioned operations database requires a reviewed migration")
        if not set(metadata.tables).issubset(existing):
            with engine.connect() as conn:
                version = conn.execute(select(schema_version.c.version).where(schema_version.c.id == 1)).scalar()
            missing = set(metadata.tables) - existing
            if version != 1 or missing != {"ops_donors"}:
                raise RuntimeError("Incomplete operations schema requires a reviewed migration")
            donors.create(engine)
            with engine.begin() as conn:
                conn.execute(update(schema_version).where(schema_version.c.id == 1)
                             .values(version=SCHEMA_VERSION))
            existing.add("ops_donors")
        with engine.connect() as conn:
            version = conn.execute(select(schema_version.c.version).where(schema_version.c.id == 1)).scalar()
            if version != SCHEMA_VERSION:
                raise RuntimeError("Operations database requires a reviewed migration")
    metadata.create_all(engine)
    if "ops_schema_version" not in existing:
        with engine.begin() as conn:
            conn.execute(insert(schema_version).values(id=1, version=SCHEMA_VERSION))
    return engine

def log(conn, action, case_id=None, **details):
    conn.execute(insert(audit).values(id=uid(), case_id=case_id, action=action,
                                      details=details, created_at=time.time()))

def row(conn, table, key, value, lock=False):
    q = select(table).where(table.c[key] == value)
    if lock:
        q = q.with_for_update()
    result = conn.execute(q).mappings().first()
    return dict(result) if result else None

def enqueue(conn, phone, body, case_id=None, kind="reply"):
    conn.execute(insert(outbox).values(id=uid(), phone=phone, body=body,
                                      status="queued", case_id=case_id, kind=kind, created_at=time.time()))

def in_window(conn, phone, now=None):
    contact = row(conn, contacts, "phone", phone)
    return bool(contact and 0 <= (now or time.time()) - contact["last_inbound"] < 86400)

def touch_contact(conn, phone, timestamp):
    old = row(conn, contacts, "phone", phone, lock=True)
    if old:
        conn.execute(update(contacts).where(contacts.c.phone == phone).values(
            last_inbound=max(old["last_inbound"], timestamp)))
    else:
        conn.execute(insert(contacts).values(phone=phone, last_inbound=timestamp))

def claim():
    with engine.begin() as conn:
        item = conn.execute(select(outbox).where(outbox.c.status == "queued")
            .order_by(outbox.c.created_at).limit(1).with_for_update(skip_locked=True)).mappings().first()
        if not item:
            return None
        changed = conn.execute(update(outbox).where(outbox.c.id == item["id"],
            outbox.c.status == "queued").values(status="sending", attempted_at=time.time())).rowcount
        return dict(item) if changed else None

def finish(item_id, status, error=None, provider_id=None):
    with engine.begin() as conn:
        conn.execute(update(outbox).where(outbox.c.id == item_id).values(
            status=status, error=error, provider_id=provider_id))
