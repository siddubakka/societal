import os
import asyncio
import unittest
from unittest.mock import AsyncMock, Mock, patch
from fastapi import HTTPException
from app.channels import voice_demo as voice


class VoiceDemoTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.settings = {
            "DEMO_CALL_ENABLED": "true",
            "DEMO_PHONE_NUMBER": "+919999999999",
            "DEMO_ACCESS_KEY": "test-access-key",
            "PUBLIC_HTTPS_BASE": "https://example.com",
            "TWILIO_ACCOUNT_SID": "AC" + "a" * 32,
            "TWILIO_AUTH_TOKEN": "test-token",
            "TWILIO_FROM": "+12025550123",
            "OPENROUTER_API_KEY": "test-key",
        }
        voice.SESSIONS.clear()
        voice.BROWSER_REQUESTS.clear()
        voice.LAST_START = 0

    def test_configuration_requires_free_tier_and_valid_caller(self):
        with patch.dict(os.environ, self.settings, clear=True):
            self.assertTrue(voice.configured())
            os.environ["OPENROUTER_API_KEY"] = ""
            self.assertFalse(voice.configured())
            os.environ["OPENROUTER_API_KEY"] = "test-key"
            os.environ["TWILIO_FROM"] = "invalid"
            self.assertFalse(voice.configured())

    async def test_unauthorized_call_never_contacts_provider(self):
        with patch.dict(os.environ, self.settings, clear=True), patch.object(voice.httpx, "AsyncClient") as client:
            with self.assertRaises(HTTPException) as exc:
                await voice.start_call(voice.StartRequest(), x_demo_key="wrong")
            self.assertEqual(exc.exception.status_code, 401)
            client.assert_not_called()

    async def test_paid_account_cannot_place_call(self):
        response = Mock(is_success=True)
        response.json.return_value = {"type": "Full"}
        client = AsyncMock()
        client.__aenter__.return_value = client
        client.get.return_value = response
        with patch.dict(os.environ, self.settings, clear=True), patch.object(voice.httpx, "AsyncClient", return_value=client):
            with self.assertRaises(HTTPException):
                await voice.start_call(voice.StartRequest(), x_demo_key="test-access-key")
            client.post.assert_not_awaited()

    async def test_trial_calls_only_configured_number(self):
        account = Mock(is_success=True)
        account.json.return_value = {"type": "Trial"}
        call = Mock(is_success=True)
        call.json.return_value = {"sid": "CA-test-call"}
        client = AsyncMock()
        client.__aenter__.return_value = client
        client.get.return_value = account
        client.post.return_value = call
        with patch.dict(os.environ, self.settings, clear=True), patch.object(voice.httpx, "AsyncClient", return_value=client):
            result = await voice.start_call(voice.StartRequest(scenario="icu"), x_demo_key="test-access-key")
            self.assertEqual(result["status"], "dialing")
            self.assertEqual(client.post.await_args.kwargs["data"]["To"], self.settings["DEMO_PHONE_NUMBER"])
            self.assertNotIn("call_sid", result)

    def test_xml_escapes_model_output(self):
        xml = voice.voice_xml("abc", 0, "A & B < C")
        self.assertIn("A &amp; B &lt; C", xml)

    async def test_openrouter_uses_free_model_and_caller_context(self):
        response = Mock()
        response.json.return_value = {"choices": [{"message": {
            "content": '{"reply":"What is your estimated time?","end":false}'}}]}
        client = AsyncMock()
        client.__aenter__.return_value = client
        client.post.return_value = response
        with patch.dict(os.environ, self.settings, clear=True), patch.object(voice.httpx, "AsyncClient", return_value=client):
            reply, end = await voice.ai_reply({"scenario": "blood", "transcript": [
                {"speaker": "Caller", "text": "We have two units."}]})
        self.assertEqual(reply, "What is your estimated time?")
        self.assertFalse(end)
        payload = client.post.await_args.kwargs["json"]
        self.assertEqual(payload["model"], "openrouter/free")
        self.assertIn("We have two units.", str(payload["messages"]))

    async def test_wait_returns_completed_model_reply(self):
        async def answer():
            return "What is the ETA?", False
        task = asyncio.create_task(answer())
        await task
        session = {"status": "connected", "pending": {0: task}, "responses": {},
                   "transcript": [], "lock": asyncio.Lock(), "polls": 1}
        with patch.object(voice, "verified_form", new=AsyncMock(return_value=(session, {}))):
            response = await voice.wait_for_ai("test", 0, 0, None)
        self.assertIn(b"What is the ETA?", response.body)
        self.assertNotIn(0, session["pending"])
