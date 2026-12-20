import unittest

import fixtures
from main_fastapi import app


async def asgi_get(path, method="GET"):
    """Minimal dependency-free ASGI client (httpx is not a project dependency)."""
    path, _, query = path.partition("?")
    headers = [(b"host", b"testserver")]
    scope = {
        "type": "http",
        "asgi": {"version": "3.0", "spec_version": "2.3"},
        "http_version": "1.1",
        "method": method,
        "scheme": "http",
        "path": path,
        "raw_path": path.encode(),
        "query_string": query.encode(),
        "root_path": "",
        "headers": headers,
        "client": ("127.0.0.1", 12345),
        "server": ("testserver", 80),
    }
    messages = []
    received = False

    async def receive():
        nonlocal received
        if not received:
            received = True
            return {"type": "http.request", "body": b"", "more_body": False}
        return {"type": "http.disconnect"}

    async def send(message):
        messages.append(message)

    await app(scope, receive, send)

    start = next(m for m in messages if m["type"] == "http.response.start")
    response_headers = {k.decode().lower(): v.decode() for k, v in start["headers"]}
    body = b"".join(m.get("body", b"") for m in messages if m["type"] == "http.response.body")
    return start["status"], response_headers, body


class PageRoutesTest(unittest.IsolatedAsyncioTestCase):
    async def test_index(self):
        status, headers, body = await asgi_get("/")
        self.assertEqual(status, 200)
        self.assertIn("text/html", headers["content-type"])
        self.assertGreater(len(body), 0)

    async def test_key_pages(self):
        for path in ("/versus", "/campaign", "/about", "/contact", "/privacy", "/terms",
                     "/learn-english", "/games", "/multiplayer", "/daily"):
            with self.subTest(path=path):
                status, _, body = await asgi_get(path)
                self.assertEqual(status, 200)
                self.assertGreater(len(body), 0)

    async def test_daily_page_links_daily_challenge(self):
        status, _, body = await asgi_get("/daily")
        self.assertEqual(status, 200)
        self.assertIn(b'href="/daily"', body)

    async def test_learn_english_level_renders(self):
        status, _, body = await asgi_get("/learn-english/colors")
        self.assertEqual(status, 200)
        self.assertGreater(len(body), 0)

    async def test_unknown_learn_english_level_is_404(self):
        status, _, _ = await asgi_get("/learn-english/no-such-level")
        self.assertEqual(status, 404)

    async def test_learn_english_undefined_redirects(self):
        status, headers, _ = await asgi_get("/learn-english/undefined")
        self.assertEqual(status, 307)
        self.assertEqual(headers["location"], "/learn-english/girls-names")

    async def test_sitemap(self):
        status, headers, body = await asgi_get("/sitemap")
        self.assertEqual(status, 200)
        self.assertIn("xml", headers["content-type"])
        self.assertIn(b"<urlset", body)
        self.assertIn(b"/daily</loc>", body)
        for key in fixtures.LEARN_ENGLISH_LEVELS:
            self.assertIn(f"/learn-english/{key}".encode(), body)

    async def test_robots_txt(self):
        status, headers, body = await asgi_get("/robots.txt")
        self.assertEqual(status, 200)
        self.assertIn("text/plain", headers["content-type"])
        self.assertIn(b"Sitemap:", body)

    async def test_trailing_slash_redirects_to_canonical(self):
        status, headers, _ = await asgi_get("/about/")
        self.assertEqual(status, 307)
        self.assertEqual(headers["location"], "/about")

    async def test_unknown_trailing_slash_does_not_loop(self):
        status, _, _ = await asgi_get("/no-such-page/")
        self.assertEqual(status, 404)

    async def test_html_responses_are_edge_cacheable(self):
        _, headers, _ = await asgi_get("/")
        self.assertIn("s-maxage=600", headers["cache-control"])
        self.assertIn("stale-while-revalidate", headers["cache-control"])

    async def test_manifest(self):
        status, headers, body = await asgi_get("/manifest.webapp")
        self.assertEqual(status, 200)
        self.assertIn("application/json", headers["content-type"])
        self.assertGreater(len(body), 0)


class GameOnRoutesTest(unittest.IsolatedAsyncioTestCase):
    async def test_stub_handlers_require_params(self):
        status, _, _ = await asgi_get("/gameon/savescore")
        self.assertEqual(status, 422)

        status, _, body = await asgi_get("/gameon/savescore?score=10&game_mode=0")
        self.assertEqual(status, 200)
        self.assertEqual(body, b"success")

    async def test_getuser(self):
        status, _, body = await asgi_get("/gameon/getuser")
        self.assertEqual(status, 200)
        self.assertIn(b"anonymous", body)

    async def test_all_client_endpoints_accept_query_params(self):
        # gameon.js calls every one of these with GET + query data.
        calls = [
            "/gameon/savescore?score=10&game_mode=0",
            "/gameon/deleteallscores",
            "/gameon/saveachievement?type=1",
            "/gameon/logout",
            "/gameon/makegold",
            "/gameon/isgold",
            "/gameon/savevolume?volume=0.5",
            "/gameon/savemute?mute=1",
            "/gameon/savelevelsunlocked?levels_unlocked=3",
            "/gameon/savedifficultiesunlocked?difficulties_unlocked=2",
        ]
        for call in calls:
            with self.subTest(call=call):
                status, _, body = await asgi_get(call)
                self.assertEqual(status, 200)
                self.assertEqual(body, b"success")


if __name__ == "__main__":
    unittest.main()
