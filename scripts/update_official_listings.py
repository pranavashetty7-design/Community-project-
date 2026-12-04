import json
import re
import sys
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin
from urllib.error import URLError
from urllib.request import Request, urlopen


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "data" / "official-listings.json"
SSP_URL = "https://ssp.karnataka.gov.in/"
NSP_URL = "https://scholarships.gov.in/All-Scholarships"
USER_AGENT = "ScholarshipGuideOfficialListings/1.0 (scheduled public-source refresh)"


def clean_text(value):
    return re.sub(r"\s+", " ", value or "").strip()


def fetch_page(url):
    request = Request(url, headers={"User-Agent": USER_AGENT})
    with urlopen(request, timeout=30) as response:
        if response.status != 200:
            raise RuntimeError("{} returned HTTP {}".format(url, response.status))
        charset = response.headers.get_content_charset() or "utf-8"
        return response.read().decode(charset, errors="replace")


def parse_date(value, formats):
    for date_format in formats:
        try:
            return datetime.strptime(value, date_format).date().isoformat()
        except ValueError:
            continue
    return None


class KarnatakaParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.div_stack = []
        self.button = None
        self.group_titles = {}
        self.scheme = None
        self.schemes = []
        self.deadline = None
        self.deadline_field = None
        self.deadline_field_depth = None
        self.deadlines = []
        self.notice = None
        self.notices = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        classes = set((attrs.get("class") or "").split())

        if tag == "div":
            group_id = attrs.get("id", "")
            context = {
                "group": group_id if re.match(r"^(pre|post)-sch-body-\d+$", group_id) else None,
                "panel": group_id if group_id in ("ld-pre", "ld-post") else None,
                "deadline": "ld-card" in classes,
                "notice": "notice-item" in classes,
            }
            self.div_stack.append(context)

            if context["deadline"]:
                self.deadline = {"department": "", "text": "", "level": ""}
                self.deadline["level"] = self.current_level()
            if context["notice"]:
                self.notice = {"text": "", "url": ""}

            if self.deadline and "ld-card-main-title" in classes:
                self.deadline_field = "department"
                self.deadline_field_depth = len(self.div_stack)
            elif self.deadline and "ld-card-sub" in classes:
                self.deadline_field = "text"
                self.deadline_field_depth = len(self.div_stack)

        elif tag == "button" and "ssp-acc-btn" in classes:
            self.button = {"target": attrs.get("data-target", ""), "text": ""}

        elif tag == "li" and "scheme-li" in classes:
            self.scheme = {
                "id": attrs.get("data-scheme-id", ""),
                "metricType": attrs.get("data-metric-type", ""),
                "name": "",
                "groupId": self.current_group(),
            }

        elif tag == "a" and self.notice is not None:
            self.notice["url"] = attrs.get("href", "")

    def handle_data(self, data):
        if self.button is not None:
            self.button["text"] += data
        if self.scheme is not None:
            self.scheme["name"] += data
        if self.deadline is not None and self.deadline_field:
            self.deadline[self.deadline_field] += data
        if self.notice is not None:
            self.notice["text"] += data

    def handle_endtag(self, tag):
        if tag == "button" and self.button is not None:
            target = self.button["target"]
            title = clean_text(self.button["text"])
            if target and title:
                self.group_titles[target] = title
            self.button = None

        elif tag == "li" and self.scheme is not None:
            name = clean_text(self.scheme["name"])
            if name:
                group_id = self.scheme["groupId"]
                level = "post-matric" if (group_id or "").startswith("post-") else "pre-matric"
                self.schemes.append({
                    "id": self.scheme["id"],
                    "name": name,
                    "department": self.group_titles.get(group_id, "Karnataka State Scholarship Portal"),
                    "level": level,
                    "metricType": self.scheme["metricType"],
                    "sourceUrl": SSP_URL,
                    "eligibilityReviewRequired": True,
                })
            self.scheme = None

        elif tag == "div":
            if self.deadline_field_depth == len(self.div_stack):
                self.deadline_field = None
                self.deadline_field_depth = None

            if self.div_stack and self.div_stack[-1]["deadline"] and self.deadline is not None:
                text = clean_text(self.deadline["text"])
                match = re.search(
                    r"Last date to Submit Application .*? is:\s*(\d{1,2}/\d{1,2}/\d{4})",
                    text,
                    re.IGNORECASE,
                )
                if match:
                    closing_date = parse_date(match.group(1), ("%d/%m/%Y",))
                    if closing_date:
                        self.deadlines.append({
                            "department": clean_text(self.deadline["department"]),
                            "level": self.deadline["level"],
                            "applicationEnd": closing_date,
                            "sourceUrl": SSP_URL,
                        })
                self.deadline = None

            if self.div_stack and self.div_stack[-1]["notice"] and self.notice is not None:
                text = clean_text(self.notice["text"])
                if re.search(r"scholarship|student|education|fee reimbursement", text, re.IGNORECASE):
                    self.notices.append({
                        "text": text,
                        "url": self.notice["url"] or SSP_URL,
                        "sourceUrl": SSP_URL,
                    })
                self.notice = None

            if self.div_stack:
                self.div_stack.pop()

    def current_group(self):
        for context in reversed(self.div_stack):
            if context["group"]:
                return context["group"]
        return None

    def current_level(self):
        for context in reversed(self.div_stack):
            if context["panel"]:
                return "pre-matric" if context["panel"] == "ld-pre" else "post-matric"
        return ""


class NSPParser(HTMLParser):
    RESTRICTED_REGION = re.compile(
        r"Jammu\s*(?:&|and)?\s*Kashmir|Ladakh|North[- ]?Eastern(?:\s+Region)?|"
        r"Northeastern(?:\s+Region)?|NER\b",
        re.IGNORECASE,
    )
    STUDENT_SCHEME = re.compile(
        r"scholarship|student|education|fellowship|stipend",
        re.IGNORECASE,
    )

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.div_stack = []
        self.card = None
        self.capture = None
        self.schemes = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        classes = set((attrs.get("class") or "").split())
        is_card = (
            tag == "div"
            and {"row", "mb-4", "border-bottom"}.issubset(classes)
        )
        if is_card and self.card is not None:
            self.finish_card()
        self.div_stack.append({"card": is_card})
        if is_card:
            self.card = {
                "name": "",
                "statusText": [],
                "links": [],
            }

        if self.card is None:
            return
        if tag == "h6":
            self.capture = {"tag": tag, "kind": "name", "text": ""}
        elif tag == "span":
            self.capture = {"tag": tag, "kind": "status", "text": ""}
        elif tag == "a":
            self.capture = {
                "tag": tag,
                "kind": "link",
                "text": "",
                "url": attrs.get("href", ""),
            }

    def handle_data(self, data):
        if self.capture is not None:
            self.capture["text"] += data

    def handle_endtag(self, tag):
        if self.capture is not None and self.capture["tag"] == tag:
            value = clean_text(self.capture["text"])
            if self.capture["kind"] == "name" and value:
                self.card["name"] = value
            elif self.capture["kind"] == "status" and value:
                self.card["statusText"].append(value)
            elif self.capture["kind"] == "link" and value:
                self.card["links"].append({
                    "label": value,
                    "url": self.capture["url"],
                })
            self.capture = None

        if tag == "div" and self.div_stack:
            if self.div_stack[-1]["card"] and self.card is not None:
                self.finish_card()
            self.div_stack.pop()

    def finish_card(self):
        name = self.card["name"]
        if (
            name
            and self.STUDENT_SCHEME.search(name)
            and not self.RESTRICTED_REGION.search(name)
        ):
            status_text = " ".join(self.card["statusText"])
            start_match = re.search(
                r"Scheme\s+Open from\s*:\s*(\d{2}-\d{2}-\d{4})",
                status_text,
                re.IGNORECASE,
            )
            end_match = re.search(
                r"Student Application\s+(?:Open till|Closed on|Open until|Closed until)\s*:?\s*(\d{2}-\d{2}-\d{4})",
                status_text,
                re.IGNORECASE,
            )
            links = {item["label"].lower(): item["url"] for item in self.card["links"]}
            specifications_url = links.get("specifications", "")
            faq_url = links.get("faq", "")
            self.schemes.append({
                "name": name,
                "applicationStart": parse_date(
                    start_match.group(1), ("%d-%m-%Y",)
                ) if start_match else None,
                "applicationEnd": parse_date(
                    end_match.group(1), ("%d-%m-%Y",)
                ) if end_match else None,
                "applicationStatusText": status_text,
                "specificationsUrl": (
                    urljoin(NSP_URL, specifications_url)
                    if specifications_url and specifications_url.lower() != "null"
                    else ""
                ),
                "faqUrl": (
                    urljoin(NSP_URL, faq_url)
                    if faq_url and faq_url.lower() != "null"
                    else ""
                ),
                "sourceUrl": NSP_URL,
                "eligibilityReviewRequired": True,
            })
        self.card = None

    def finish(self):
        super().close()
        if self.card is not None:
            self.finish_card()


def collect_listings(ssp_html, nsp_html, checked_at):
    ssp = KarnatakaParser()
    ssp.feed(ssp_html)
    nsp = NSPParser()
    nsp.feed(nsp_html)
    nsp.finish()

    if len(ssp.schemes) < 10:
        raise RuntimeError("Karnataka SSP returned too few scheme listings")
    if len(nsp.schemes) < 5:
        raise RuntimeError("NSP returned too few student scheme listings")

    return {
        "checkedAt": checked_at,
        "sources": [
            {"name": "Karnataka State Scholarship Portal", "url": SSP_URL},
            {"name": "National Scholarship Portal", "url": NSP_URL},
        ],
        "karnataka": {
            "schemes": ssp.schemes,
            "departmentDeadlines": ssp.deadlines,
            "notices": ssp.notices,
        },
        "national": {
            "schemes": nsp.schemes,
        },
    }


def main():
    checked_at = datetime.now(timezone.utc).isoformat(timespec="seconds")
    try:
        ssp_html = fetch_page(SSP_URL)
        nsp_html = fetch_page(NSP_URL)
        listings = collect_listings(ssp_html, nsp_html, checked_at)
    except (OSError, URLError, RuntimeError) as error:
        print("Official scholarship listings were not refreshed: {}".format(error), file=sys.stderr)
        return 1

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    temporary_output = OUTPUT.with_suffix(".json.tmp")
    temporary_output.write_text(
        json.dumps(listings, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    temporary_output.replace(OUTPUT)
    print(
        "Updated {} Karnataka scheme listings, {} Karnataka deadlines, and {} NSP listings.".format(
            len(listings["karnataka"]["schemes"]),
            len(listings["karnataka"]["departmentDeadlines"]),
            len(listings["national"]["schemes"]),
        )
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
