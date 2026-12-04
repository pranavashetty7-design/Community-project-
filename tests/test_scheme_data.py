import json
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
SCHEMES = json.loads((ROOT / "data" / "schemes.json").read_text(encoding="utf-8"))


class SchemeDataTests(unittest.TestCase):
    def test_records_include_audience_scope_and_application_guidance_status(self):
        for scheme in SCHEMES:
            with self.subTest(scheme=scheme["id"]):
                self.assertIn(scheme["programType"], {"scholarship", "education-loan", "apprenticeship"})
                self.assertTrue(scheme["audience"])
                self.assertIn(scheme["coverage"]["type"], {"national", "state"})
                self.assertIsInstance(scheme["coverage"]["states"], list)
                self.assertIsInstance(scheme["applicationSteps"], list)

    def test_unverified_records_are_marked_for_review(self):
        for scheme in SCHEMES:
            with self.subTest(scheme=scheme["id"]):
                if not scheme.get("verifiedOn") or not scheme.get("verificationSource"):
                    self.assertEqual(scheme.get("verificationStatus"), "needs-review")

    def test_apprenticeship_is_not_mislabeled_as_a_scholarship(self):
        apprenticeship = next(scheme for scheme in SCHEMES if scheme["id"] == 15)

        self.assertEqual(apprenticeship["programType"], "apprenticeship")
        self.assertIn("apprentices", apprenticeship["audience"])


if __name__ == "__main__":
    unittest.main()
