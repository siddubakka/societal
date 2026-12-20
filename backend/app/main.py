"""LIFELINE API — FastAPI + SSE."""
from __future__ import annotations

import asyncio
import json
import os
import time
from contextlib import asynccontextmanager
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[1] / ".env")

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

from .models import Case, CaseInput
from .orchestrator import run_case, SCENARIOS
from .channels.voice_demo import router as voice_demo_router
from .channels.voice_demo import configured as voice_configured
from .operations import store as ops_store
from .operations.api import router as ops_router
from .operations.matching import router as matching_router
from .operations import auth as staff_auth
from .operations import whatsapp as wa

@asynccontextmanager
async def lifespan(app):
    ops_store.init()
    staff_auth.bootstrap()
    task = asyncio.create_task(wa.worker())
    app.state.whatsapp_worker = task
    try:
        yield
    finally:
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass
        if ops_store.engine:
            ops_store.engine.dispose()

app = FastAPI(title="LIFELINE", version="1.1", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in os.environ.get(
        "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
    ).split(",") if origin.strip()],
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(voice_demo_router)
app.include_router(ops_router)
app.include_router(matching_router)
app.include_router(staff_auth.router)
app.include_router(wa.router)

@app.middleware("http")
async def response_security(request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    if request.url.path.startswith(("/api/auth", "/api/ops", "/api/voice-demo", "/api/whatsapp")):
        response.headers["Cache-Control"] = "no-store"
    return response

CASES: dict[str, Case] = {}
RUNNERS: dict[str, asyncio.Task] = {}
DEMO_STARTS: list[float] = []

def check_demo():
    default = "false"
    if os.getenv("ENABLE_PUBLIC_DEMO", default).lower() != "true":
        raise HTTPException(403, "Public simulation is disabled")
    now = time.monotonic()
    DEMO_STARTS[:] = [t for t in DEMO_STARTS if now - t < 60]
    if len(DEMO_STARTS) >= 20:
        raise HTTPException(429, "Simulation rate limit reached")
    DEMO_STARTS.append(now)


def _start(case: Case) -> None:
    for key in list(CASES):
        if time.time() - CASES[key].created_at > 1800 and RUNNERS[key].done():
            del CASES[key]
            del RUNNERS[key]
    if len(CASES) >= 200:
        raise HTTPException(429, "Simulation capacity reached")
    CASES[case.case_id] = case

    async def _run():
        async for _ in run_case(case):
            pass

    RUNNERS[case.case_id] = asyncio.create_task(_run())


@app.get("/api/health")
async def health():
    return {
        "llm": bool(os.environ.get("OPENROUTER_API_KEY")),
        "twilio": voice_configured(),
        "whatsapp": wa.configured(),
        "mode": "location-matching",
        "version": "1.2",
    }

@app.get("/api/ready")
def ready():
    from sqlalchemy import text
    try:
        with ops_store.engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        task = app.state.whatsapp_worker
        if wa.configured() and task.done():
            raise RuntimeError("WhatsApp worker stopped")
    except Exception:
        raise HTTPException(503, "Service unavailable")
    return {"ready": True}


@app.post("/api/cases")
async def create_case(body: CaseInput):
    check_demo()
    case = Case.new_id()
    c = Case(case_id=case, raw_input=body.input, channel=body.channel, mode=body.mode)
    _start(c)
    return {"case_id": case, "events_url": f"/api/cases/{case}/events"}


@app.get("/api/cases/{case_id}")
async def get_case(case_id: str):
    c = CASES.get(case_id)
    if not c:
        raise HTTPException(404, "case not found")
    return c


@app.get("/api/cases/{case_id}/events")
async def case_events(case_id: str):
    c = CASES.get(case_id)
    if not c:
        raise HTTPException(404, "case not found")

    async def gen():
        sent = 0
        # wait for runner to exist (created in same loop tick)
        while True:
            while sent < len(c.events):
                e = c.events[sent]
                sent += 1
                yield f"data: {json.dumps(e)}\n\n"
            task = RUNNERS.get(case_id)
            if task and task.done() and sent >= len(c.events):
                break
            await asyncio.sleep(0.15)

    return StreamingResponse(gen(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache",
                                      "X-Accel-Buffering": "no"})


@app.post("/api/scenarios/{key}")
async def scenario(key: str):
    check_demo()
    text = SCENARIOS.get(key)
    if not text:
        raise HTTPException(404, "unknown scenario")
    case_id = Case.new_id()
    c = Case(case_id=case_id, raw_input=text, scenario=key, channel="web", mode="simulated")
    _start(c)
    return {"case_id": case_id, "events_url": f"/api/cases/{case_id}/events",
            "input": text}
