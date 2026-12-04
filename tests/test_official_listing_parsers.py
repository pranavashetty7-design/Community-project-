import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from scripts import update_official_listings
from scripts.update_official_listings import KarnatakaParser, NSPParser


class OfficialListingParserTests(unittest.TestCase):
    def test_karnataka_scheme_names_keep_department_and_level(self):
        page = """
        <button class="ssp-acc-btn" data-target="post-sch-body-1">Social Welfare Department</button>
        <div id="post-sch-body-1">
          <li class="scheme-li" data-scheme-id="354" data-metric-type="2">
            SC Post Matric Scholarship
          </li>
        </div>
        """

        parser = KarnatakaParser()
        parser.feed(page)

        self.assertEqual(len(parser.schemes), 1)
        self.assertEqual(parser.schemes[0]["name"], "SC Post Matric Scholarship")
        self.assertEqual(parser.schemes[0]["department"], "Social Welfare Department")
        self.assertEqual(parser.schemes[0]["level"], "post-matric")

    def test_karnataka_deadline_is_parsed_as_iso_date(self):
        page = """
        <div id="ld-post">
          <div class="ld-card">
            <div class="ld-card-main-title">Tribal Welfare Department</div>
            <div class="ld-card-sub">
              <strong>Last date to Submit Application for Tribal Welfare Department Scheme is: 31/12/2026</strong>
            </div>
          </div>
        </div>
        """

        parser = KarnatakaParser()
        parser.feed(page)

        self.assertEqual(len(parser.deadlines), 1)
        self.assertEqual(parser.deadlines[0]["level"], "post-matric")
        self.assertEqual(parser.deadlines[0]["applicationEnd"], "2026-12-31")

    def test_nsp_listing_includes_dates_and_excludes_region_restricted_schemes(self):
        page = """
        <div class="row mb-4 border-1 border-bottom">
          <h6>AICTE Pragati Scholarship for Girls</h6>
          <span>Scheme Open from : 01-06-2026</span>
          <span>Student Application Open till : 31-12-2026</span>
          <a href="/public/schemeGuidelines/pragati.pdf">Specifications</a>
          <a href="/public/FAQ/pragati.pdf">FAQ</a>
        </div>
        <div class="row mb-4 border-1 border-bottom">
          <h6>Special Scholarship for Jammu and Kashmir students</h6>
        </div>
        """

        parser = NSPParser()
        parser.feed(page)
        parser.finish()

        self.assertEqual(len(parser.schemes), 1)
        scheme = parser.schemes[0]
        self.assertEqual(scheme["applicationStart"], "2026-06-01")
        self.assertEqual(scheme["applicationEnd"], "2026-12-31")
        self.assertEqual(
            scheme["specificationsUrl"],
            "https://scholarships.gov.in/public/schemeGuidelines/pragati.pdf",
        )

    def test_source_failure_keeps_previous_generated_file(self):
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory) / "official-listings.json"
            previous_data = '{"checkedAt":"previous"}\n'
            output.write_text(previous_data, encoding="utf-8")

            with patch.object(update_official_listings, "OUTPUT", output), patch.object(
                update_official_listings,
                "fetch_page",
                side_effect=["SSP response", RuntimeError("NSP unavailable")],
            ):
                self.assertEqual(update_official_listings.main(), 1)

            self.assertEqual(output.read_text(encoding="utf-8"), previous_data)


if __name__ == "__main__":
    unittest.main()
