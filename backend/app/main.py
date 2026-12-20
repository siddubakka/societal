"""LIFELINE API — FastAPI + SSE."""
from __future__ import annotations

import asyncio
import json
import os

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

from .models import Case, CaseInput
from .orchestrator import run_case, SCENARIOS
from .channels.telephony import twilio_ready, whatsapp_ready

app = FastAPI(title="LIFELINE", version="1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

CASES: dict[str, Case] = {}
RUNNERS: dict[str, asyncio.Task] = {}


def _start(case: Case) -> None:
    CASES[case.case_id] = case

    async def _run():
        async for _ in run_case(case):
            pass

    RUNNERS[case.case_id] = asyncio.create_task(_run())


@app.get("/api/health")
async def health():
    return {
        "llm": bool(os.environ.get("OPENAI_API_KEY") or os.environ.get("GROQ_API_KEY")),
        "twilio": twilio_ready(),
        "whatsapp": whatsapp_ready(),
        "mode": "live" if twilio_ready() else "simulated",
        "version": "1.0",
    }


@app.post("/api/cases")
async def create_case(body: CaseInput):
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
    text = SCENARIOS.get(key)
    if not text:
        raise HTTPException(404, "unknown scenario")
    case_id = Case.new_id()
    c = Case(case_id=case_id, raw_input=text, scenario=key, channel="web", mode="simulated")
    _start(c)
    return {"case_id": case_id, "events_url": f"/api/cases/{case_id}/events",
            "input": text}
