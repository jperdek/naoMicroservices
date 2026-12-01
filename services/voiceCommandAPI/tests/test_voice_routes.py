"""Offline HTTP contract tests for voice commands."""
import json
import os
import sys
from http.client import RemoteDisconnected
from unittest.mock import patch

import requests
from urllib3 import exceptions as urllib3_exceptions

from tests._support import OfflineCase, ROOT, load_module, response

VOICE_DIR = ROOT / "services/voiceCommandAPI"
sys.path.insert(0, str(VOICE_DIR))
voice = load_module("offline_voice_server", VOICE_DIR / "server.py")
voice.app.config.update(TESTING=True)


class LlmRoutes(OfflineCase):
    def setUp(self):
        super().setUp()
        env = patch.dict(os.environ, {
            "LLM_API_KEY": "server-only-test-key",
            "LLM_API_BASE": "https://llm.example.test/",
            "LLM_MODEL": "test-model",
        })
        env.start()
        self.addCleanup(env.stop)
        self.client = voice.app.test_client()

    def test_status_exposes_only_configuration_and_cannot_be_cached(self):
        result = self.client.get("/llm/status")
        self.assertEqual(result.json, {"configured": True})
        self.assertEqual(result.headers["Cache-Control"], "no-store")
        with patch.dict(os.environ, {"LLM_API_KEY": "  "}):
            self.assertEqual(self.client.get("/llm/status").json, {"configured": False})
        self.assertEqual(self.client.get("/llm/status").json, {"configured": True})

    def test_voice_and_editor_completions_use_server_credentials(self):
        outputs = (
            {"commands": ["wave", "sit"]},
            {"pose": "crouch", "frame": 2, "side": "before"},
            {"description": "Zdvihnite ruky."},
            {"calories": 1.2},
        )
        for output in outputs:
            with self.subTest(output=output):
                upstream_response = response({"choices": [{"message": {"content": json.dumps(output)}}]})
                with patch.object(voice.requests, "post", return_value=upstream_response) as upstream:
                    result = self.client.post("/llm/completion", json={
                        "system": "Return JSON", "user": "Exercise or transcript",
                        "api_key": "client-key", "model": "client-model", "url": "https://untrusted.test",
                    })
                self.assertEqual(result.status_code, 200)
                self.assertEqual(result.json, output)
                upstream.assert_called_once_with(
                    "https://llm.example.test/v1/chat/completions",
                    headers={"Authorization": "Bearer server-only-test-key"},
                    json={
                        "model": "test-model",
                        "response_format": {"type": "json_object"},
                        "messages": [
                            {"role": "system", "content": "Return JSON"},
                            {"role": "user", "content": "Exercise or transcript"},
                        ],
                    },
                    timeout=(5, 60), allow_redirects=False,
                )

    def test_missing_key_disables_completions_without_calling_provider(self):
        with patch.dict(os.environ, {"LLM_API_KEY": ""}), patch.object(voice.requests, "post") as upstream:
            result = self.client.post("/llm/completion", json={"system": "JSON", "user": "wave"})
        self.assertEqual(result.status_code, 503)
        upstream.assert_not_called()

    def test_invalid_input_does_not_contact_provider(self):
        with patch.object(voice.requests, "post") as upstream:
            for body in (None, [], "text", {}, {"system": 1, "user": "wave"},
                         {"system": "JSON", "user": []}, {"system": "JSON", "user": "  "}):
                with self.subTest(body=body):
                    result = self.client.post("/llm/completion", data=json.dumps(body), content_type="application/json")
                    self.assertEqual(result.status_code, 400)
            result = self.client.post("/llm/completion", data="not JSON", content_type="application/json")
            self.assertEqual(result.status_code, 400)
        upstream.assert_not_called()

    def test_provider_failures_are_not_retried_or_exposed(self):
        failures = (
            requests.ReadTimeout("server-only-test-key"),
            requests.ConnectionError("server-only-test-key"),
            response({"error": "server-only-test-key"}, 401),
            response({"error": "server-only-test-key"}, 429),
            response({"error": "server-only-test-key"}, 503),
            response({}, 302),
        )
        for failure in failures:
            with self.subTest(failure=failure):
                with patch.object(voice.requests, "post",
                                  side_effect=failure if isinstance(failure, Exception) else None,
                                  return_value=failure) as upstream:
                    result = self.client.post("/llm/completion", json={"system": "JSON", "user": "wave"})
                self.assertEqual(result.status_code, 502)
                self.assertNotIn("server-only-test-key", result.get_data(as_text=True))
                upstream.assert_called_once()

    def test_malformed_provider_responses_return_502(self):
        # Cover invalid envelopes as well as invalid or non-object model JSON.
        payloads = [None, {}, {"choices": []}, {"choices": [None]}] + [
            {"choices": [{"message": {"content": content}}]}
            for content in (None, "not JSON", "[]", "null", "1")
        ]
        for payload in payloads:
            with self.subTest(payload=payload):
                with patch.object(voice.requests, "post", return_value=response(payload)):
                    result = self.client.post("/llm/completion", json={"system": "JSON", "user": "wave"})
                self.assertEqual(result.status_code, 502)

        invalid_json = response(None)
        invalid_json.json.side_effect = ValueError("not JSON")
        with patch.object(voice.requests, "post", return_value=invalid_json):
            result = self.client.post("/llm/completion", json={"system": "JSON", "user": "wave"})
        self.assertEqual(result.status_code, 502)


class VoiceRoutes(OfflineCase):
    def setUp(self):
        super().setUp()
        self.client = voice.app.test_client()

    def test_commands_and_pose_lookup_do_not_call_robot(self):
        listed = self.client.get("/commands")
        self.assertEqual(listed.status_code, 200)
        self.assertIn("wave", listed.json["commands"])
        self.assertIn("hello", listed.json["aliases"])
        self.assertEqual(listed.json["descriptions"]["wave"], "Wave with the right arm")

        pose = self.client.get("/pose/hello")
        self.assertEqual(pose.status_code, 200)
        self.assertEqual(pose.json["name"], "wave")
        self.assertEqual(pose.json["description"], listed.json["descriptions"]["wave"])
        self.assertEqual(len(pose.json["angles"]), 22)
        unknown = self.client.get("/pose/not_a_pose")
        self.assertEqual(unknown.status_code, 404)
        self.assertIn("wave", unknown.json["available_commands"])

    def test_command_sends_resolved_angles_to_nao(self):
        expected_angles = self.client.get("/pose/wave").json["angles"]
        with patch.object(voice.requests, "post", return_value=response({"success": True})) as upstream:
            result = self.client.post("/command", json={"command": " hello "})
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json["command"], "wave")
        self.assertEqual(result.json["nao_response"], {"success": True})
        self.assertEqual(result.json["description"], "Wave with the right arm")
        upstream.assert_called_once_with(
            voice.NAO_SET_POSE_URL, json={"angles": expected_angles}, timeout=15,
        )

    def test_invalid_commands_do_not_contact_nao(self):
        with patch.object(voice.requests, "post") as upstream:
            for body in ({}, {"command": "   "}, {"command": "unknown"}):
                with self.subTest(body=body):
                    result = self.client.post("/command", json=body)
                    self.assertEqual(result.status_code, 400)
                    self.assertIn("error", result.json)
            malformed = self.client.post("/command", data="not json", content_type="application/json")
            self.assertEqual(malformed.status_code, 400)
            self.assertIn("error", malformed.json)
        upstream.assert_not_called()

    def test_command_preserves_robot_reservation_conflict(self):
        with patch.object(voice.requests, "post", return_value=response({}, 409)) as upstream:
            result = self.client.post("/command", json={"command": "wave"})
        self.assertEqual(result.status_code, 409)
        self.assertIn("reserved", result.json["error"])
        upstream.assert_called_once()

    def test_nao_api_failure_returns_502(self):
        # setPose is not idempotent: a refused connection (request never sent)
        # is retried, but an HTTP 5xx / timeout / aborted connection must not
        # repeat the robot move.
        refused = requests.ConnectionError(urllib3_exceptions.MaxRetryError(
            None, "/setPose", urllib3_exceptions.NewConnectionError(None, "refused")))
        aborted = requests.ConnectionError(urllib3_exceptions.ProtocolError(
            "Connection aborted.", RemoteDisconnected("closed")))
        failures = (
            (refused, 3),
            (aborted, 1),
            (requests.ReadTimeout("NAO too slow"), 1),
            (response({"error": "down"}, 503), 1),
        )
        for failure, expected_calls in failures:
            with self.subTest(failure=failure):
                with patch.dict(os.environ, {"HTTP_RETRY_BACKOFF_SECONDS": "0"}), \
                        patch.object(voice.requests, "post", side_effect=failure if isinstance(failure, Exception) else None,
                                     return_value=None if isinstance(failure, Exception) else failure) as upstream:
                    result = self.client.post("/command", json={"command": "wave"})
                self.assertEqual(result.status_code, 502)
                self.assertEqual(result.json["command"], "wave")
                self.assertIn("failed to reach NAO robot API", result.json["error"])
                self.assertEqual(upstream.call_count, expected_calls)
