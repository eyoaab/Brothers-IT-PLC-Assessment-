from django.db import IntegrityError
from django.test import TestCase

from apps.core.exceptions import api_exception_handler


class HealthCheckTests(TestCase):
    def test_health_check_returns_ok(self):
        response = self.client.get("/api/health/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"status": "ok"})


class ErrorEnvelopeTests(TestCase):
    def test_unauthenticated_errors_use_the_standard_envelope(self):
        response = self.client.get("/api/auth/me/")

        self.assertEqual(response.status_code, 401)
        body = response.json()
        self.assertIn("error", body)
        self.assertEqual(set(body["error"]), {"code", "message", "details"})

    def test_validation_errors_use_the_standard_envelope(self):
        response = self.client.post("/api/auth/register/", {}, content_type="application/json")

        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["error"]["code"], "validation_error")
        self.assertIn("email", response.json()["error"]["details"])

    def test_unknown_api_paths_return_json_404(self):
        response = self.client.get("/api/does-not-exist/")

        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.json()["error"]["code"], "not_found")

    def test_database_conflicts_become_409(self):
        response = api_exception_handler(IntegrityError("duplicate key"), {})

        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.data["error"]["code"], "conflict")

    def test_unexpected_errors_become_a_generic_json_500(self):
        with self.assertLogs("apps.core.exceptions", level="ERROR"):
            response = api_exception_handler(RuntimeError("secret internals"), {})

        self.assertEqual(response.status_code, 500)
        self.assertEqual(response.data["error"]["code"], "server_error")
        self.assertNotIn("secret", response.data["error"]["message"])


class ApiDocumentationTests(TestCase):
    def test_openapi_schema_and_swagger_ui_are_public(self):
        self.assertEqual(self.client.get("/api/schema/").status_code, 200)
        self.assertEqual(self.client.get("/api/docs/").status_code, 200)
