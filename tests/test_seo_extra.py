import asyncio
import json
import re
import unittest

from fastapi import FastAPI

from seo_config import CFG
from seo_extra import build_router


def get(app, path):
    scope = {
        "type": "http", "asgi": {"version": "3.0"}, "http_version": "1.1", "method": "GET", "scheme": "http",
        "path": path, "raw_path": path.encode(), "query_string": b"", "root_path": "",
        "headers": [(b"host", b"testserver")], "client": ("127.0.0.1", 1), "server": ("testserver", 80),
    }
    out = {"headers": {}, "body": b""}

    async def receive():
        return {"type": "http.request", "body": b"", "more_body": False}

    async def send(m):
        if m["type"] == "http.response.start":
            out["status"] = m["status"]
            out["headers"] = {k.decode().lower(): v.decode() for k, v in m["headers"]}
        elif m["type"] == "http.response.body":
            out["body"] += m.get("body", b"")

    asyncio.run(app(scope, receive, send))
    return out


class SeoExtraTest(unittest.TestCase):
    def setUp(self):
        self.app = FastAPI()
        self.app.include_router(build_router(CFG))

    def test_llms_txt_is_plain_text(self):
        r = get(self.app, "/llms.txt")
        self.assertEqual(r["status"], 200)
        self.assertTrue(r["headers"]["content-type"].startswith("text/plain"))
        body = r["body"].decode()
        self.assertTrue(body.startswith("# " + CFG["name"]))
        self.assertIn("https://%s.com/how-to-play" % CFG["slug"], body)
        self.assertIn("https://v5games.com/", body)

    def test_how_to_play_structured_data(self):
        r = get(self.app, "/how-to-play")
        self.assertEqual(r["status"], 200)
        page = r["body"].decode()
        self.assertEqual(page.count("<h1"), 1)
        self.assertIn('<link rel="canonical" href="https://%s.com/how-to-play">' % CFG["slug"], page)
        ld = json.loads(re.search(r'application/ld\+json">(.*?)</script>', page, re.S).group(1))
        types = [x["@type"] for x in ld["@graph"]]
        self.assertEqual(types, ["WebPage", "BreadcrumbList", "HowTo", "FAQPage"])
        self.assertEqual(len(ld["@graph"][3]["mainEntity"]), len(CFG["faqs"]))

    def test_related_links_use_canonical_hosts(self):
        page = get(self.app, "/how-to-play")["body"].decode()
        self.assertNotRegex(page, r"https://(wordsmashing|multiplicationmaster|bigmultiplayerchess)\.v5games\.com")
        self.assertNotIn('href="https://%s.com/"' % CFG["slug"], page.split("More free games")[1])


if __name__ == "__main__":
    unittest.main()
