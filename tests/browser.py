"""Run real anonymous desktop and touch tasks against a temporary local host."""

from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


@contextmanager
def server(root=ROOT):
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=root)) as http:
        worker = Thread(target=http.serve_forever, daemon=True)
        worker.start()
        try:
            yield f"http://127.0.0.1:{http.server_port}/"
        finally:
            http.shutdown()
            worker.join()


def plan_task(browser, url):
    context = browser.new_context(viewport={"width": 1440, "height": 950})
    page = context.new_page()
    errors, requests = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda r: requests.append(r.url))
    page.goto(url, wait_until="networkidle")
    expect(page.get_by_role("heading", name="Library pickup")).to_be_visible()
    expect(page.get_by_text("This tab only", exact=True)).to_be_visible()
    assert page.evaluate("localStorage.length") == 0
    page.get_by_role("button", name="Add step", exact=True).click()
    page.get_by_label("Step title").fill("Find my bus stop")
    page.get_by_label("What I can do").fill("Look for the signed stop.")
    page.get_by_label("What I can say").fill("Which stop is mine?")
    page.get_by_role("button", name="Save step").click()
    expect(page.get_by_role("heading", name="Find my bus stop")).to_be_visible()
    page.get_by_role("button", name="Reorder or remove").click()
    page.get_by_role("button", name="Move one step earlier").click()
    page.get_by_role("button", name="Close dialog").click()
    expect(page.locator('[aria-current="step"]')).to_contain_text("04")
    page.get_by_role("button", name="Reorder or remove").click()
    page.get_by_role("button", name="Remove this step").click()
    page.get_by_role("button", name="Undo removal").click()
    expect(page.get_by_role("heading", name="Find my bus stop")).to_be_visible()
    page.reload(wait_until="networkidle")
    expect(page.get_by_role("heading", name="Find the entrance")).to_be_visible()
    assert not errors, errors
    assert all(urlsplit(u).hostname == "127.0.0.1" for u in requests)
    context.close()


def mobile_task(browser, url):
    context = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
    page = context.new_page()
    page.goto(url, wait_until="networkidle")
    page.get_by_role("button", name="Practice deck", exact=True).tap()
    page.get_by_role("button", name="Next step").tap()
    expect(page.get_by_role("heading", name="Ask at the desk")).to_be_visible()
    page.get_by_role("button", name="Show what I can say").tap()
    expect(page.get_by_role("heading", name="I’m here to pick up a book I have on hold.")).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    context.close()


def switch_task(browser, url):
    context = browser.new_context(viewport={"width": 1100, "height": 820}, reduced_motion="reduce")
    page = context.new_page()
    page.goto(url + "?switch=1", wait_until="networkidle")
    # Advance the mock clock, never the application's selected step or scan index.
    page.clock.install()
    expect(page.locator(".scan-target")).to_have_attribute("data-act", "next")
    page.keyboard.press("Space")
    expect(page.get_by_role("heading", name="Ask at the desk")).to_be_visible()
    page.clock.fast_forward(2810)
    expect(page.locator(".scan-target")).to_have_attribute("data-act", "step-phrase")
    page.keyboard.press("Enter")
    expect(page.get_by_role("heading", name="I’m here to pick up a book I have on hold.")).to_be_visible()
    page.keyboard.press("Escape")
    expect(page.locator("#scan-state")).to_contain_text("Paused")
    page.clock.fast_forward(9000)
    expect(page.locator(".scan-target")).to_have_count(0)
    page.keyboard.press("Space")
    expect(page.locator(".scan-target")).to_have_attribute("data-act", "phrase-next")
    page.keyboard.press("Space")
    expect(page.get_by_role("heading", name="Please give me a moment.")).to_be_visible()
    page.keyboard.press("Tab")
    expect(page.locator("#scan-state")).to_contain_text("Paused")
    context.close()

    # A single Space-mapped button can also start on a normal first visit and reach the finish.
    context = browser.new_context(reduced_motion="reduce")
    page = context.new_page()
    page.goto(url, wait_until="networkidle")
    page.clock.install()
    page.keyboard.down("Space")
    page.clock.fast_forward(1100)
    page.keyboard.up("Space")
    expect(page.locator(".scan-target")).to_have_attribute("data-act", "next")
    for heading in ("Ask at the desk", "Collect my book", "Choose a quiet moment", "Practice complete"):
        page.keyboard.press("Space")
        expect(page.get_by_role("heading", name=heading)).to_be_visible()
    expect(page.locator(".scan-target")).to_have_attribute("data-act", "restart")
    page.keyboard.press("Space")
    expect(page.get_by_role("heading", name="Find the entrance")).to_be_visible()
    context.close()


if __name__ == "__main__":
    with server() as url, sync_playwright() as runner:
        browser = runner.chromium.launch(channel="chrome", headless=True)
        plan_task(browser, url)
        mobile_task(browser, url)
        switch_task(browser, url)
        browser.close()
    print("Anonymous desktop authoring, touch rehearsal and single-switch navigation passed.")
