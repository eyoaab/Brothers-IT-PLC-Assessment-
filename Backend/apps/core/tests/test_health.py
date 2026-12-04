from django.test import TestCase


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
