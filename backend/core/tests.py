from django.test import TestCase


class HealthEndpointTests(TestCase):
    def test_root_health_endpoint_returns_detailed_payload(self):
        response = self.client.get("/")
        self.assertEqual(response.status_code, 200)

        data = response.json()
        self.assertIn("status", data)
        self.assertIn("service", data)
        self.assertIn("timestamp", data)
        self.assertIn("checks", data)
        self.assertIn("database", data["checks"])
        self.assertIn("cache", data["checks"])
        self.assertIn("migrations", data["checks"])

    def test_liveness_endpoint(self):
        response = self.client.get("/healthz")
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data["status"], "ok")

    def test_readiness_endpoint(self):
        response = self.client.get("/readyz")
        self.assertIn(response.status_code, (200, 503))
        data = response.json()
        self.assertIn("status", data)
        self.assertIn("checks", data)
        self.assertIn("database", data["checks"])
        self.assertIn("migrations", data["checks"])
