import html
import json

from fastapi import APIRouter
from fastapi.responses import HTMLResponse, Response

LASTMOD = "2026-11-10"

NETWORK = [
    ("wordsmashing", "Word Smashing", "https://wordsmashing.com/", "Play Word Smashing, the free word puzzle where you slide letter tiles into words"),
    ("rewordgame", "reWord Game", "https://rewordgame.v5games.com/", "Play reWord Game, the free sentence puzzle where you swap words into the right order"),
    ("multiplicationmaster", "Multiplication Master", "https://multiplicationmaster.com/", "Practise times tables with Multiplication Master, a free maths game"),
    ("bigmultiplayerchess", "Big Multiplayer Chess", "https://bigmultiplayerchess.com/", "Play Big Multiplayer Chess, free chess for up to 6 players on one board"),
    ("addictingwordgames", "Addicting Word Games", "https://addictingwordgames.com/", "Browse more free online word games at Addicting Word Games"),
    ("v5games", "V5 Games", "https://v5games.com/", "Explore the full V5 Games library of free browser games"),
]


def build_router(cfg):
    router = APIRouter()
    base = cfg.get("base_url") or ("https://%s.com" % cfg["slug"])
    page_url = base + "/how-to-play"
    others = [n for n in NETWORK if n[0] != cfg["slug"]]

    def esc(s):
        return html.escape(s, quote=True)

    llms = [
        "# %s" % cfg["name"],
        "",
        "> %s" % cfg["description"],
        "",
        "## Play and learn",
        "- [Play %s](%s/): %s" % (cfg["name"], base, cfg["tagline"]),
        "- [How to play %s](%s): rules, tips and FAQ" % (cfg["name"], page_url),
        "- [Blog](%s/blog): strategy and guides" % base,
        "",
        "## Facts",
        "- Free to play in any modern browser, no download or account needed",
        "- Works on desktop, phone and tablet",
        "- Publisher: V5 Games (https://v5games.com)",
        "",
        "## Rules in short",
    ] + ["- %s" % s for s in cfg["steps"]] + [
        "",
        "## More free games",
    ] + ["- [%s](%s): %s" % (n[1], n[2], n[3]) for n in others] + [
        "",
        "## Sitemap",
        "- %s/sitemap.xml" % base,
        "",
    ]
    llms_body = "\n".join(llms)

    ld = {
        "@context": "https://schema.org",
        "@graph": [
            {"@type": "WebPage", "@id": page_url, "url": page_url, "name": "How to play %s" % cfg["name"],
             "description": cfg["howto_description"], "inLanguage": "en", "dateModified": LASTMOD,
             "isPartOf": {"@type": "WebSite", "name": cfg["name"], "url": base + "/"}},
            {"@type": "BreadcrumbList", "itemListElement": [
                {"@type": "ListItem", "position": 1, "name": cfg["name"], "item": base + "/"},
                {"@type": "ListItem", "position": 2, "name": "How to play", "item": page_url}]},
            {"@type": "HowTo", "name": "How to play %s" % cfg["name"], "description": cfg["howto_description"],
             "step": [{"@type": "HowToStep", "position": i + 1, "name": s.split(".")[0][:80], "text": s} for i, s in enumerate(cfg["steps"])]},
            {"@type": "FAQPage", "mainEntity": [
                {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in cfg["faqs"]]},
        ],
    }
    ld_json = json.dumps(ld).replace("</", "<\\/")

    steps_html = "".join("<li>%s</li>" % esc(s) for s in cfg["steps"])
    tips_html = "".join("<li>%s</li>" % esc(s) for s in cfg["tips"])
    faq_html = "".join("<h3>%s</h3><p>%s</p>" % (esc(q), esc(a)) for q, a in cfg["faqs"])
    more_html = "".join('<li><a href="%s">%s</a></li>' % (esc(n[2]), esc(n[3])) for n in others)
    blog_html = "".join('<li><a href="%s">%s</a></li>' % (esc(p), esc(t)) for p, t in cfg["links"])

    page = (
        '<!doctype html><html lang="en"><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width,initial-scale=1">'
        "<title>%s</title>" % esc(cfg["howto_title"])
        + '<meta name="description" content="%s">' % esc(cfg["howto_description"])
        + '<link rel="canonical" href="%s">' % page_url
        + '<meta property="og:type" content="article"><meta property="og:title" content="%s">' % esc(cfg["howto_title"])
        + '<meta property="og:description" content="%s"><meta property="og:url" content="%s">' % (esc(cfg["howto_description"]), page_url)
        + '<meta property="og:image" content="%s">' % esc(cfg["og_image"])
        + '<meta name="twitter:card" content="summary_large_image">'
        + '<script type="application/ld+json">%s</script>' % ld_json
        + "<style>body{margin:0;font:17px/1.6 system-ui,sans-serif;color:#222;background:#fafafa}"
        "main{max-width:760px;margin:0 auto;padding:16px}nav.c{font-size:14px;margin:8px 0}"
        "a{color:#1f5a8f}h1{font-size:30px;line-height:1.2}h2{margin-top:28px}h3{margin:18px 0 4px}"
        ".cta{display:inline-block;background:#2d7a2d;color:#fff;padding:12px 22px;border-radius:6px;text-decoration:none;font-weight:700}"
        "footer{margin-top:32px;font-size:14px;color:#555}</style></head><body><main>"
        '<nav class="c" aria-label="Breadcrumb"><a href="/">%s</a> &rsaquo; How to play</nav>' % esc(cfg["name"])
        + "<h1>How to play %s</h1><p>%s</p>" % (esc(cfg["name"]), esc(cfg["intro"]))
        + '<p><a class="cta" href="%s">Play %s free</a></p>' % (esc(cfg["play_path"]), esc(cfg["name"]))
        + "<h2>Rules in %d steps</h2><ol>%s</ol>" % (len(cfg["steps"]), steps_html)
        + "<h2>Tips to score more</h2><ul>%s</ul>" % tips_html
        + "<h2>Frequently asked questions</h2>%s" % faq_html
        + "<h2>Read more</h2><ul>%s</ul>" % blog_html
        + "<h2>More free games from V5 Games</h2><ul>%s</ul>" % more_html
        + "<footer>%s is free to play in your browser. A V5 Games title.</footer></main></body></html>" % esc(cfg["name"])
    )

    @router.get("/llms.txt")
    async def llms_txt():
        return Response(llms_body, media_type="text/plain; charset=utf-8",
                        headers={"Cache-Control": "public, max-age=3600"})

    @router.get("/how-to-play", response_class=HTMLResponse)
    async def how_to_play():
        return HTMLResponse(page, headers={"Cache-Control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400"})

    return router


def sitemap_entry(cfg):
    base = cfg.get("base_url") or ("https://%s.com" % cfg["slug"])
    return (
        "\t<url>\n\t\t<loc>%s/how-to-play</loc>\n\t\t<lastmod>%s</lastmod>\n"
        "\t\t<changefreq>monthly</changefreq>\n\t\t<priority>0.9</priority>\n\t</url>\n" % (base, LASTMOD)
    )
