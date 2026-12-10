"""Capture three unaltered studio views from anonymous, headless Chromium sessions."""

import argparse
import sys
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tests"))
from browser import server


def ready(page):
    expect(page.locator("#offline-status")).to_have_text("App ready offline")
    page.evaluate("document.fonts.ready")
    page.evaluate("Promise.all([...document.images].map(i=>i.decode().catch(()=>{})))")


def gallery(browser, url, destination):
    destination.mkdir(parents=True, exist_ok=True)
    desktop = browser.new_context(
        viewport={"width": 1440, "height": 960}, device_scale_factor=1.5, reduced_motion="reduce"
    )
    page = desktop.new_page()
    page.goto(url, wait_until="networkidle")
    ready(page)
    page.screenshot(path=str(destination / "00-cover.png"), animations="disabled")
    page.locator("#row-1").click()
    page.get_by_role("button", name="Practice deck", exact=True).click()
    page.get_by_role("button", name="Show backup plan").click()
    page.get_by_role("button", name="Start scanning").click()
    expect(page.locator(".scan-target")).to_have_attribute("data-act", "step-phrase", timeout=6500)
    ready(page)
    page.screenshot(path=str(destination / "01-switch-practice.png"), animations="disabled")
    desktop.close()
    mobile = browser.new_context(
        viewport={"width": 430, "height": 930},
        device_scale_factor=2,
        has_touch=True,
        is_mobile=True,
        reduced_motion="reduce",
    )
    page = mobile.new_page()
    page.goto(url, wait_until="networkidle")
    page.get_by_role("button", name="“Please write it down.”").tap()
    ready(page)
    page.screenshot(path=str(destination / "02-mobile-communication.png"), animations="disabled")
    mobile.close()


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--output", type=Path, default=ROOT / "submission" / "screenshots")
    args = ap.parse_args()
    with server() as url, sync_playwright() as runner:
        browser = runner.chromium.launch(channel="chrome", headless=True)
        gallery(browser, url, args.output)
        browser.close()
