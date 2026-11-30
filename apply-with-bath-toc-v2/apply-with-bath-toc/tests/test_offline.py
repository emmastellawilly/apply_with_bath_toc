#!/usr/bin/env python3
"""
Offline test for the packaged theory of change.

Opens the standalone file (dist/) and the source version (src/) straight from
disk in a headless browser with ALL network access blocked, then checks that:
  * nothing tries to load from the internet
  * there are no JavaScript errors
  * the bundled DM Sans font and the logo actually load
  * the heading, situation text, APP risks and APP objectives cards are shown
  * every box, link and strand button is drawn, and the key lists the circles
  * hovering, clicking to keep a chain lit, the strand buttons and Esc all work
  * the standalone and source versions draw exactly the same diagram

Optional: needs Python 3 plus Playwright
  pip install -r tests/requirements.txt
  python3 -m playwright install chromium
  python3 tests/test_offline.py
"""
import json
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
DATA = json.loads((ROOT / "data" / "toc-data.json").read_text(encoding="utf-8"))
PAGES = {"standalone": ROOT / "dist" / "apply-with-bath-toc.html", "source": ROOT / "src" / "index.html"}

failures = []


def check(ok, msg):
    print(("  ok    " if ok else "  FAIL  ") + msg)
    if not ok:
        failures.append(msg)


def snapshot(page):
    return page.evaluate("""() => ({
      nodes: [...document.querySelectorAll('.node')].map(e => [e.dataset.id, Math.round(e.getBoundingClientRect().top), Math.round(e.getBoundingClientRect().left)]),
      edges: [...document.querySelectorAll('path.e')].map(p => [p.dataset.a, p.dataset.b, p.getAttribute('d')]).sort(),
      chips: [...document.querySelectorAll('.chip')].map(c => c.textContent),
      legend: document.querySelector('#legend').innerText
    })""")


def run(pw, name, path):
    print(f"\n{name}: {path.relative_to(ROOT)}")
    browser = pw.chromium.launch()
    ctx = browser.new_context(viewport={"width": 1440, "height": 1000}, offline=True)
    page = ctx.new_page()
    outside, errors = [], []
    page.route("**/*", lambda r: (r.continue_() if r.request.url.startswith(("file:", "data:")) else (outside.append(r.request.url), r.abort())))
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: m.type == "error" and errors.append(m.text))
    page.goto(path.as_uri())
    page.wait_for_timeout(1000)
    check(not outside, f"no internet requests {outside if outside else ''}")
    check(not errors, f"no JavaScript errors {errors if errors else ''}")
    check(page.evaluate("[...document.fonts].some(f => f.family.includes('DM Sans') && f.status === 'loaded')"), "bundled DM Sans font loaded")
    check(page.evaluate("(() => { const i = document.querySelector('.top .logo'); return i.complete && i.naturalWidth > 0 })()"), "logo loaded")
    check(page.inner_text("h1") == DATA["title"], f"heading reads '{page.inner_text('h1')}'")
    check(page.inner_text(".situation").startswith("The University of Bath wants to welcome"), "situation text shown")
    cards = page.evaluate("[...document.querySelectorAll('.card h2')].map(h => h.textContent)")
    check(cards == ["APP risks", "APP objectives and targets"], f"context cards {cards}")
    s = snapshot(page)
    check(len(s["nodes"]) == len(DATA["nodes"]), f"{len(s['nodes'])} of {len(DATA['nodes'])} boxes drawn")
    check(len(s["edges"]) == len(DATA["edges"]), f"{len(s['edges'])} of {len(DATA['edges'])} links drawn")
    check(page.evaluate("document.querySelectorAll('path.e.inf').length") == sum(1 for e in DATA["edges"] if len(e) > 2 and e[2]), "dashed links match the data")
    check(len(s["chips"]) == sum(1 for n in DATA["nodes"] if n["c"] == 1), f"{len(s['chips'])} strand buttons")
    check("Shared by more than one strand" in s["legend"], "key lists the circles")
    page.screenshot(path=str(ROOT / "tests" / f"screenshot-{name}.png"), full_page=True)

    page.hover('.node[data-id="a3"]')
    lit = page.evaluate("[...document.querySelectorAll('.node.on')].map(e => e.dataset.id).sort()")
    check(lit == sorted(["a3", "i1", "i2", "o3", "s8", "l2"]), f"hover on the Teams group lights its chain {lit}")
    page.mouse.move(5, 5)
    page.click('.node[data-id="o1"]')
    page.mouse.move(5, 5)
    check(page.evaluate("!!document.querySelector('.node.locked[data-id=o1]') && document.querySelector('#board').classList.contains('focus')"), "click keeps a box's chain lit")
    page.keyboard.press("Escape")
    check(page.evaluate("!document.querySelector('#board.focus')"), "Esc clears the highlight")
    page.click(".chip >> nth=0")
    check(page.evaluate("document.querySelector('.chip').getAttribute('aria-pressed') === 'true' && document.querySelector('#board').classList.contains('focus')"), "strand button lights a strand")
    check(not errors, "still no JavaScript errors after interacting")
    browser.close()
    return s


with sync_playwright() as pw:
    results = {name: run(pw, name, path) for name, path in PAGES.items()}
    print("\ncomparison")
    check(results["standalone"] == results["source"], "standalone and source versions draw an identical diagram")

print("\n" + ("ALL CHECKS PASSED" if not failures else f"{len(failures)} CHECK(S) FAILED"))
sys.exit(1 if failures else 0)
