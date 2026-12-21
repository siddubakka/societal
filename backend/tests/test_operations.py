"""Offline tests. No provider requests are made."""
import hashlib
import asyncio
import hmac
import os
import tempfile
import time
import unittest
import httpx
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
from fastapi.testclient import TestClient
from sqlalchemy import select, func
from app.operations import store as db, workflow as wf, whatsapp as wa
from app.main import app

class OperationsTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.env = patch.dict(os.environ, {
            "APP_ENV": "development", "DATABASE_URL": "sqlite:///" + str(Path(self.tmp.name) / "test.db"),
            "OPS_BOOTSTRAP_EMAIL": "admin@example.test", "OPS_BOOTSTRAP_PASSWORD": "test-password-123",
            "WHATSAPP_APP_SECRET": "test-secret",
            "WHATSAPP_VERIFY_TOKEN": "verify", "WHATSAPP_ACCESS_TOKEN": "test-token",
            "WHATSAPP_PHONE_NUMBER_ID": "12345", "WHATSAPP_FREE_TIER_CONFIRMED": "true",
            "WHATSAPP_ACCOUNT_TIMEZONE": "Asia/Kolkata",
        })
        self.env.start()
        db.init()

    def tearDown(self):
        db.engine.dispose()
        self.env.stop()
        self.tmp.cleanup()

    def facility(self, conn, phone="+919876543210"):
        data = SimpleNamespace(name="Test facility", phone=phone, resource="blood",
            blood_group="O+", quantity=4, lat=12.93, lng=77.59, opt_in=True)
        return wf.register_facility(conn, data, "Test operator")

    def test_human_review_and_sender_binding(self):
        with db.engine.begin() as conn:
            fid = self.facility(conn)
            cid = wf.new_case(conn, "blood", "O+", 2, "jayanagar", "urgent")
            with self.assertRaises(wf.WorkflowError):
                wf.finalize(conn, cid, "confirmed", "verified", "Operator")
            with self.assertRaises(wf.WorkflowError):
                wf.request_availability(conn, cid, fid, "Operator")
            db.touch_contact(conn, "+919876543210", time.time())
            wf.request_availability(conn, cid, fid, "Operator")
            with self.assertRaises(wf.WorkflowError):
                wf.facility_reply(conn, "+919999999999", "AVAILABLE", cid, 3, 10)
            wf.facility_reply(conn, "+919876543210", "AVAILABLE", cid, 1, 10)
            with self.assertRaises(wf.WorkflowError):
                wf.finalize(conn, cid, "confirmed", "verified", "Operator")
            wf.finalize(conn, cid, "handoff", "Insufficient quantity", "Operator")
            self.assertEqual(db.row(conn, db.cases, "id", cid)["status"], "handoff")

    def test_inbound_deduplicates_and_private_status(self):
        payload = {"object": "whatsapp_business_account", "entry": [{"changes": [{
            "field": "messages", "value": {"metadata": {"phone_number_id": "12345"},
            "messages": [{"id": "wamid.test", "from": "919876543210", "timestamp": str(int(time.time())),
                "type": "text", "text": {"body": "NEW|blood|O+|2|jayanagar|urgent"}}]}}]}]}
        wa.ingest(payload)
        wa.ingest(payload)
        with db.engine.begin() as conn:
            self.assertEqual(conn.execute(select(func.count()).select_from(db.cases)).scalar_one(), 1)
            self.assertEqual(conn.execute(select(func.count()).select_from(db.outbox)).scalar_one(), 1)
            cid = conn.execute(select(db.cases.c.id)).scalar_one()
            self.assertIn("not found", wa.command(conn, "+919999999999", "STATUS " + cid))

    def test_webhook_signature_and_protected_api(self):
        # Do not start the delivery worker in an offline test.
        async def no_worker():
            return
        with patch.object(wa, "worker", no_worker), TestClient(app) as client:
            self.assertEqual(client.get("/api/ops/cases").status_code, 401)
            login = client.post("/api/auth/login", json={"email": "admin@example.test", "password": "test-password-123"})
            self.assertEqual(login.status_code, 200)
            headers = {"Authorization": "Bearer " + login.json()["token"]}
            self.assertEqual(client.get("/api/ops/cases", headers=headers).status_code, 200)
            r = client.get("/api/whatsapp/webhook", params={"hub.mode": "subscribe",
                "hub.verify_token": "verify", "hub.challenge": "42"})
            self.assertEqual(r.text, "42")
            raw = b'{"object":"whatsapp_business_account","entry":[]}'
            self.assertEqual(client.post("/api/whatsapp/webhook", content=raw).status_code, 403)
            sig = "sha256=" + hmac.new(b"test-secret", raw, hashlib.sha256).hexdigest()
            self.assertEqual(client.post("/api/whatsapp/webhook", content=raw,
                headers={"X-Hub-Signature-256": sig}).status_code, 200)

    def test_stale_window_and_simulation_isolation(self):
        with db.engine.begin() as conn:
            db.touch_contact(conn, "+919876543210", time.time() - 86401)
            self.assertFalse(db.in_window(conn, "+919876543210"))
            with self.assertRaises(wf.WorkflowError):
                wf.new_case(conn, "blood", None, 1, "jayanagar", "urgent")
            with self.assertRaises(wf.WorkflowError):
                wf.new_case(conn, "icu", None, 1, "unknown", "urgent")

    def test_free_tier_confirmation_required(self):
        with patch.dict(os.environ, {"WHATSAPP_FREE_TIER_CONFIRMED": "false"}):
            self.assertFalse(wa.configured())

    def test_delivery_and_provider_status(self):
        with db.engine.begin() as conn:
            db.touch_contact(conn, "+919876543210", time.time())
            db.enqueue(conn, "+919876543210", "Test response")
        async def send():
            transport = httpx.MockTransport(lambda request: httpx.Response(
                200, json={"messages": [{"id": "wamid.sent"}]}))
            async with httpx.AsyncClient(transport=transport) as client:
                self.assertTrue(await wa.deliver_one(client))
        asyncio.run(send())
        wa.ingest({"object": "whatsapp_business_account", "entry": [{"changes": [{
            "field": "messages", "value": {"metadata": {"phone_number_id": "12345"},
            "statuses": [{"id": "wamid.sent", "status": "delivered"}]}}]}]})
        with db.engine.begin() as conn:
            self.assertEqual(conn.execute(select(db.outbox.c.status)).scalar_one(), "delivered")

    def test_expired_window_blocks_delivery(self):
        with db.engine.begin() as conn:
            db.touch_contact(conn, "+919876543210", time.time() - 86401)
            db.enqueue(conn, "+919876543210", "Test response")
        async def send():
            def unexpected(request):
                self.fail("An expired window must not contact Meta")
            async with httpx.AsyncClient(transport=httpx.MockTransport(unexpected)) as client:
                await wa.deliver_one(client)
        asyncio.run(send())
        with db.engine.begin() as conn:
            self.assertEqual(conn.execute(select(db.outbox.c.status)).scalar_one(), "failed")

    def test_facility_can_register_multiple_resources(self):
        with db.engine.begin() as conn:
            first = self.facility(conn)
            data = SimpleNamespace(name="Test facility", phone="+919876543210", resource="icu",
                blood_group=None, quantity=1, lat=12.93, lng=77.59, opt_in=True)
            second = wf.register_facility(conn, data, "Test operator")
            self.assertNotEqual(first, second)
            self.assertEqual(second, wf.register_facility(conn, data, "Test operator"))

    def test_staff_roles_and_revocation(self):
        async def no_worker():
            return
        with patch.object(wa, "worker", no_worker), TestClient(app) as client:
            def login(email, password):
                r = client.post("/api/auth/login", json={"email": email, "password": password})
                self.assertEqual(r.status_code, 200)
                return {"Authorization": "Bearer " + r.json()["token"]}
            admin = login("admin@example.test", "test-password-123")
            r = client.post("/api/auth/users", headers=admin, json={"email": "staff@example.test",
                "password": "staff-password-123", "role": "coordinator"})
            self.assertEqual(r.status_code, 200)
            staff = login("staff@example.test", "staff-password-123")
            self.assertEqual(client.post("/api/auth/users", headers=staff, json={
                "email": "other@example.test", "password": "other-password-123"}).status_code, 403)
            self.assertEqual(client.post("/api/auth/users/staff@example.test/disable", headers=admin).status_code, 200)
            self.assertEqual(client.get("/api/ops/cases", headers=staff).status_code, 401)
            self.assertEqual(client.post("/api/auth/logout", headers=admin).status_code, 200)
            self.assertEqual(client.get("/api/ops/cases", headers=admin).status_code, 401)
