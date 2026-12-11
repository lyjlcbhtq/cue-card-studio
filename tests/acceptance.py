"""Task-based desktop, offline, print, privacy and input-device checks."""

import argparse
import base64
import io
import json
import shutil
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit

import pymupdf as fitz
from PIL import Image
from playwright.sync_api import expect, sync_playwright
from browser import ROOT, server


def tab_to(page, selector):
    for _ in range(65):
        if page.locator(selector).evaluate("(e)=>document.activeElement===e"):
            return
        page.keyboard.press("Tab")
    raise AssertionError("Keyboard focus did not reach " + selector)


def keyboard_list(browser, url):
    c = browser.new_context()
    p = c.new_page()
    p.goto(url, wait_until="networkidle")
    p.keyboard.press("Tab")
    expect(p.get_by_text("Skip to workspace")).to_be_focused()
    p.keyboard.press("Enter")
    expect(p.locator("#workspace")).to_be_focused()
    tab_to(p, '[data-act="paste"]')
    p.keyboard.press("Enter")
    expect(p.locator("#directions")).to_be_focused()
    p.keyboard.insert_text("1. Find my ticket.\n2. Set an alarm.\n3. Keep my receipt.")
    tab_to(p, "#paste-form button[type=submit]")
    p.keyboard.press("Enter")
    tab_to(p, 'input[name=choice][value="1"]')
    p.keyboard.press("Space")
    tab_to(p, "#review-form button[type=submit]")
    p.keyboard.press("Enter")
    expect(p.locator(".sequence-row")).to_have_count(6)
    expect(p.locator(".sequence-list")).to_contain_text("Keep my receipt.")
    expect(p.locator(".sequence-list")).not_to_contain_text("Set an alarm.")
    c.close()


def save_download(page, selector, target):
    with page.expect_download() as event:
        page.locator(selector).click()
    event.value.save_as(target)
    return Path(target)


def photo_and_storage(browser, url, temp):
    c = browser.new_context(accept_downloads=True)
    p = c.new_page()
    p.goto(url, wait_until="networkidle")
    photo = Image.new("RGB", (1800, 900), "#397460")
    exif = Image.Exif()
    exif[270] = "PRIVATE-CAMERA-METADATA"
    buffer = io.BytesIO()
    photo.save(buffer, format="JPEG", exif=exif)
    p.locator('[data-act="edit"]').click()
    p.get_by_text("Use my own photo").click()
    p.locator("#photo-file").set_input_files(
        {"name": "door.jpg", "mimeType": "image/jpeg", "buffer": buffer.getvalue()}
    )
    expect(p.locator("#photo-status")).to_contain_text("Photo attached")
    p.get_by_label("Photo description").fill("My green entrance sign")
    p.get_by_label("Step title").fill("My private entrance")
    p.get_by_role("button", name="Save step").click()
    expect(p.locator(".preview img")).to_have_attribute("alt", "My green entrance sign")
    p.locator('[data-act="export"]').click()
    file = save_download(p, '[data-act="download"]', temp / "photo.cue.json")
    packet = json.loads(file.read_text(encoding="utf-8"))
    data = packet["deck"]["cues"][0]["photo"]["data"]
    decoded = base64.b64decode(data.split(",", 1)[1])
    assert b"PRIVATE-CAMERA-METADATA" not in decoded
    with Image.open(io.BytesIO(decoded)) as stripped:
        assert max(stripped.size) <= 880 and len(stripped.getexif()) == 0
    assert p.evaluate("localStorage.length") == 0
    p.get_by_role("button", name="Close dialog").click()
    p.get_by_role("button", name="Access", exact=True).click()
    p.get_by_role("checkbox", name="Remember in this browser").check()
    p.get_by_role("button", name="Done", exact=True).click()
    p.reload(wait_until="networkidle")
    expect(p.get_by_role("heading", name="My private entrance")).to_be_visible()
    p.get_by_role("button", name="Access", exact=True).click()
    p.get_by_role("checkbox", name="Remember in this browser").uncheck()
    p.get_by_role("button", name="Done", exact=True).click()
    p.reload(wait_until="networkidle")
    expect(p.get_by_role("heading", name="Find the entrance")).to_be_visible()
    p.get_by_role("button", name="Deck menu").click()
    p.locator("#import-file").set_input_files(file)
    p.get_by_role("button", name="Open Library pickup").click()
    expect(p.get_by_role("heading", name="My private entrance")).to_be_visible()
    assert p.evaluate("localStorage.length") == 0
    c.close()


def portable_and_offline(browser, url, temp):
    c = browser.new_context(accept_downloads=True)
    p = c.new_page()
    p.goto(url, wait_until="networkidle")
    expect(p.locator("#offline-status")).to_have_text("App ready offline")
    p.wait_for_function("navigator.serviceWorker.controller !== null")
    c.set_offline(True)
    p.reload(wait_until="networkidle")
    expect(p.get_by_role("heading", name="Library pickup")).to_be_visible()
    assert p.locator(".hero-image").evaluate("e=>e.complete&&e.naturalWidth===768")
    p.locator('[data-act="export"]').click()
    full = save_download(p, '[data-act="pocket"]', temp / "whole.html")
    p.locator('input[value="phrases"]').check()
    words = save_download(p, '[data-act="pocket"]', temp / "words.html")
    assert full.read_text("utf-8").count('src="data:image/webp;base64,') == 4
    words_text = words.read_text("utf-8")
    assert (
        "Library pickup" not in words_text
        and "<img" not in words_text
        and "If plans change" not in words_text
    )
    assert "Could you write down the due date?" in words_text
    p.get_by_role("button", name="Clear choices").click()
    expect(p.locator('[data-act="pocket"]')).to_be_disabled()
    expect(p.locator('[data-act="print"]')).to_be_disabled()
    p.get_by_role("checkbox", name="Please write it down.", exact=True).check()
    single = save_download(p, '[data-act="pocket"]', temp / "one-phrase.html")
    handoff = single.read_text("utf-8")
    assert "Please write it down." in handoff and "Please give me a moment." not in handoff
    assert "Library pickup" not in handoff and "<img" not in handoff
    p.get_by_role("button", name="Select all").click()
    # The exported file works with JavaScript completely disabled and networking offline.
    local = browser.new_context(java_script_enabled=False, offline=True)
    reader = local.new_page()
    network = []
    reader.on("request", lambda r: network.append(r.url))
    reader.goto(full.as_uri())
    expect(reader.get_by_role("heading", name="Library pickup")).to_be_visible()
    assert reader.locator(".paper-art").count() == 4 and len(reader.locator(".paper-card").all()) == 7
    assert not [u for u in network if urlsplit(u).scheme in ("http", "https")]
    local.close()
    p.evaluate("window.print=()=>{window.__printRequested=true}")
    p.locator('[data-act="print"]').click()
    p.wait_for_function("window.__printRequested===true")
    p.emulate_media(media="print")
    sample = temp / "phrase-print.pdf"
    p.pdf(path=str(sample), format="A4", print_background=True, prefer_css_page_size=True)
    with fitz.open(sample) as pdf:
        text = " ".join(page.get_text() for page in pdf)
        assert "My communication cards" in text and "Please give me a moment." in text
        assert "Library pickup" not in text and "If plans change" not in text
        assert "Cue preview" not in text
    p.emulate_media(media="screen")
    p.evaluate("dispatchEvent(new Event('afterprint'))")
    for size in ("A4", "Letter"):
        p.locator('[data-act="export"]').click()
        p.locator('[data-act="print"]').click()
        p.wait_for_selector("#sheet", state="hidden")
        p.emulate_media(media="print")
        target = temp / (size + "-whole.pdf")
        p.pdf(path=str(target), format=size, print_background=True, prefer_css_page_size=True)
        with fitz.open(target) as pdf:
            text = " ".join(page.get_text() for page in pdf)
            assert all(
                v in text
                for v in (
                    "Find the entrance",
                    "Ask at the desk",
                    "Collect my book",
                    "Choose a quiet moment",
                    "Please write it down.",
                )
            )
            assert "Privacy & access" not in text
            for page in pdf:
                box = page.rect
                assert all(
                    -1 <= w[0] and w[2] <= box.width + 1 and -1 <= w[1] and w[3] <= box.height + 1
                    for w in page.get_text("words")
                )
        p.emulate_media(media="screen")
        p.evaluate("dispatchEvent(new Event('afterprint'))")
    c.close()


def guarded_display(browser, url, temp):
    context = browser.new_context()
    page = context.new_page()
    page.goto(url, wait_until="networkidle")
    page.get_by_role("button", name="Edit step").click()
    page.get_by_label("Step title").fill("PRIVATE FRIDAY PLAN")
    page.get_by_label("What I can say").fill("Please point to the entrance.")
    page.get_by_role("button", name="Save step").click()
    page.get_by_role("button", name="Show a card", exact=True).click()
    page.get_by_role("button", name="Large display", exact=True).click()
    expect(page.get_by_role("heading", name="Please point to the entrance.")).to_be_visible()
    assert "PRIVATE FRIDAY PLAN" not in page.locator("body").inner_text()
    page.keyboard.press("ArrowRight")
    expect(page.get_by_role("heading", name="Please point to the entrance.")).to_be_visible()
    # Chromium's native print-to-PDF path raises beforeprint, as its print command does.
    output = temp / "display-only.pdf"
    page.pdf(path=output, format="A4")
    with fitz.open(output) as pdf:
        text = " ".join(p.get_text() for p in pdf)
    assert "Please point to the entrance." in text and "My communication cards" in text
    assert all(
        x not in text
        for x in ("PRIVATE FRIDAY PLAN", "Library pickup", "Please write it down.", "If plans change")
    )
    page.get_by_role("button", name="Exit large display").click()
    page.get_by_role("button", name="Back to plan").click()
    page.get_by_role("button", name="Practice deck", exact=True).click()
    page.get_by_role("button", name="Next step").click()
    page.get_by_role("button", name="Previous", exact=False).click()
    expect(page.locator("#announcement")).to_contain_text("PRIVATE FRIDAY PLAN")
    page.get_by_role("button", name="Show what I can say").click()
    page.get_by_role("button", name="Large display", exact=True).click()
    expect(page.locator("#announcement")).to_have_text("Please point to the entrance.")
    assert "PRIVATE FRIDAY PLAN" not in page.locator("body").aria_snapshot()
    page.get_by_role("button", name="Exit large display").click()
    page.get_by_role("button", name="Back to practice").click()
    page.get_by_role("button", name="Back to plan").click()
    page.get_by_role("button", name="Take it with me").click()
    page.locator('input[value="phrases"]').check()
    page.get_by_role("button", name="Clear choices").click()
    page.get_by_role("checkbox", name="Please write it down.", exact=True).check()
    output = temp / "dialog-only.pdf"
    page.pdf(path=output, format="Letter")
    with fitz.open(output) as pdf:
        text = " ".join(p.get_text() for p in pdf)
    assert (
        "Please write it down." in text
        and "Please point to the entrance." not in text
        and "PRIVATE FRIDAY PLAN" not in text
    )
    context.close()


def pages_subpath(browser, temp):
    site = temp / "cue-card-studio"
    site.mkdir()
    for name in (
        "index.html",
        "styles.css",
        "app.js",
        "deck.js",
        "switch.js",
        "portable.js",
        "sw.js",
        "manifest.webmanifest",
    ):
        shutil.copy2(ROOT / name, site / name)
    shutil.copytree(ROOT / "assets", site / "assets")
    with server(temp) as origin:
        c = browser.new_context()
        p = c.new_page()
        seen = []
        p.on("request", lambda r: seen.append(r.url))
        p.goto(origin + "cue-card-studio/", wait_until="networkidle")
        expect(p.locator("#offline-status")).to_have_text("App ready offline")
        p.wait_for_function("navigator.serviceWorker.controller !== null")
        assert p.evaluate("navigator.serviceWorker.controller.scriptURL").endswith(
            "/cue-card-studio/sw.js"
        )
        c.set_offline(True)
        p.goto(origin + "cue-card-studio/?switch=1", wait_until="networkidle")
        expect(p.locator(".scan-target")).to_have_attribute("data-act", "next")
        assert all(
            urlsplit(u).path.startswith("/cue-card-studio/")
            for u in seen
            if urlsplit(u).scheme.startswith("http")
        )
        c.close()


def reflow_and_local_voice(browser, url):
    c = browser.new_context(
        viewport={"width": 320, "height": 740}, has_touch=True, is_mobile=True, reduced_motion="reduce"
    )
    c.add_init_script("""Object.defineProperty(window,'speechSynthesis',{value:{
       getVoices:()=>[{name:'Remote',voiceURI:'remote',lang:'en-US',localService:false},{name:'Device',voiceURI:'device',lang:'en-US',localService:true}],
       cancel(){},speak(u){window.__spoken={text:u.text,voice:u.voice.voiceURI}},addEventListener(){} }});
       Object.defineProperty(window,'SpeechSynthesisUtterance',{value:class {constructor(text){this.text=text}}});""")
    p = c.new_page()
    p.goto(url, wait_until="networkidle")
    p.get_by_role("button", name="Access", exact=True).tap()
    p.get_by_role("checkbox", name="Larger text").check()
    p.get_by_role("checkbox", name="Higher contrast").check()
    p.get_by_role("checkbox", name="Reduce motion").check()
    p.get_by_role("button", name="Done", exact=True).tap()
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
    p.get_by_role("button", name="Show a card", exact=True).tap()
    assert p.evaluate("typeof window.__spoken") == "undefined"
    p.get_by_role("button", name="Read aloud").tap()
    assert p.evaluate("window.__spoken.voice") == "device"
    p.get_by_role("button", name="Large display", exact=True).tap()
    expect(p.locator("body")).to_have_class("focus-display")
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
    p.get_by_role("button", name="Exit large display").tap()
    c.close()


def automated_accessibility(browser, url, axe):
    c = browser.new_context(viewport={"width": 1280, "height": 850})
    p = c.new_page()
    p.goto(url, wait_until="networkidle")
    p.add_script_tag(path=str(axe))
    results = {}

    def check(name):
        violations = p.evaluate(
            """async()=>{const r=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice']}});return r.violations.map(v=>({id:v.id,impact:v.impact,targets:v.nodes.map(n=>n.target)}));}"""
        )
        results[name] = violations

    check("plan")
    for name, selector in [
        ("cue editor", "[data-act=edit]"),
        ("access settings", ".top [data-act=access]"),
        ("export", "[data-act=export]"),
        ("paste directions", "[data-act=paste]"),
    ]:
        p.locator(selector).first.click()
        check(name)
        p.keyboard.press("Escape")
    p.locator(".modes [data-act=practice]").click()
    check("practice")
    p.locator('[data-act="backup"]').click()
    check("backup plan")
    p.locator('[data-act="step-phrase"]').click()
    check("communication")
    p.locator('[data-act="focus"]').click()
    check("large display")
    c.close()
    assert not any(results.values()), results
    return results


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--axe", type=Path)
    args = parser.parse_args()
    with server() as url, sync_playwright() as runner, TemporaryDirectory() as td:
        browser = runner.chromium.launch(channel="chrome", headless=True)
        temp = Path(td)
        for label, job in [
            ("Keyboard-only authoring", lambda: keyboard_list(browser, url)),
            (
                "Private photos, persistence and editable import",
                lambda: photo_and_storage(browser, url, temp),
            ),
            (
                "Offline app, portable files and A4/Letter print",
                lambda: portable_and_offline(browser, url, temp),
            ),
            ("Project-subpath cache and offline switch link", lambda: pages_subpath(browser, temp)),
            (
                "Private large display and standard print command",
                lambda: guarded_display(browser, url, temp),
            ),
            ("320px large text and device-voice selection", lambda: reflow_and_local_voice(browser, url)),
        ]:
            job()
            print(label, "passed.", flush=True)
        if args.axe:
            print("axe-core", json.dumps(automated_accessibility(browser, url, args.axe)), flush=True)
        browser.close()
