"""Record the working app, mix local Windows narration and burn synchronized captions."""

import argparse
import json
import re
import subprocess
import sys
import textwrap
import time
import wave
from pathlib import Path
from tempfile import TemporaryDirectory

import imageio_ffmpeg
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tests"))
from browser import server

SPEECH = [
    "An errand can mean remembering several steps and finding the right words at a busy counter. Cue Card Studio lets me prepare both.",
    "This library visit has four editable cues. I can select the help desk and change the words I would like to use there.",
    "If I already have written directions, I can paste them here. I decide which instructions to keep, and the original wording stays in my deck.",
    "In practice, I see one step at a time. If the desk has a line, I can open the backup plan I chose.",
    "For one-switch access, a dashed outline visits the controls. A single press of Space selects the highlighted action. Escape pauses the scan.",
    "Now I can turn the screen toward someone and show only my sentence in large type. Reading aloud is optional and uses a local device voice when one is available.",
    "The default workspace lasts for this tab. Remembering a deck on this browser is my choice. I can turn it off again.",
    "I can print pocket cards or take a standalone page. For this handoff, I am choosing just one phrase. My other steps, photos and private notes stay out.",
    "This is the actual downloaded page, reopened with networking and JavaScript disabled. It contains the one sentence I chose and a neutral title.",
]


def narrate(temp):
    spec = temp / "narration.json"
    spec.write_text(json.dumps(SPEECH, ensure_ascii=False), encoding="utf-8")
    subprocess.run(
        [
            "powershell.exe",
            "-NoProfile",
            "-NonInteractive",
            "-ExecutionPolicy",
            "Bypass",
            "-File",
            str(ROOT / "tools/narrate.ps1"),
            "-InputJson",
            str(spec),
            "-OutputDir",
            str(temp),
        ],
        check=True,
        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
    )
    parts = []
    for i in range(len(SPEECH)):
        with wave.open(str(temp / f"voice-{i:02d}.wav"), "rb") as wav:
            fmt = wav.getparams()[:3]
            raw = wav.readframes(wav.getnframes())
            duration = len(raw) / (fmt[0] * fmt[1] * fmt[2])
            if parts and fmt != parts[0][0]:
                raise RuntimeError("Narration formats differ.")
            parts.append((fmt, raw, duration))
    return parts


def capture(browser, url, temp, parts):
    context = browser.new_context(
        viewport={"width": 1920, "height": 938},
        record_video_dir=temp / "recorded",
        record_video_size={"width": 1920, "height": 938},
        reduced_motion="reduce",
        accept_downloads=True,
    )
    # Use a consistent large native display. Screen recording captures these CSS pixels directly.
    context.add_init_script(
        "document.addEventListener('DOMContentLoaded',()=>document.documentElement.style.zoom='1.20')"
    )
    origin = time.perf_counter()
    page = context.new_page()
    video = page.video
    page.goto(url, wait_until="networkidle")
    page.evaluate("document.fonts.ready")
    page.wait_for_timeout(500)
    timings = []

    def scene(index, actions):
        begin = time.perf_counter() - origin
        actions()
        duration = parts[index][2] + 0.65
        remaining = duration - (time.perf_counter() - origin - begin)
        if remaining > 0:
            page.wait_for_timeout(round(remaining * 1000))
        timings.append((begin, time.perf_counter() - origin))

    scene(0, lambda: None)

    def edit():
        page.locator("#row-1").click()
        page.wait_for_timeout(900)
        page.get_by_role("button", name="Edit step").click()
        page.wait_for_timeout(900)
        page.get_by_label("What I can say").fill("Could you point me toward the pickup desk?")
        page.wait_for_timeout(3600)
        page.get_by_role("button", name="Save step").click()

    scene(1, edit)

    def paste():
        page.get_by_role("button", name="Paste steps").click()
        page.locator("#directions").fill("1. Check my bag.\n2. Set an alarm.")
        page.wait_for_timeout(2400)
        page.get_by_role("button", name="Review steps").click()
        page.locator('input[name=choice][value="1"]').uncheck()
        page.wait_for_timeout(3900)
        page.get_by_role("button", name="Add selected steps").click()

    scene(2, paste)

    def practice():
        page.locator("#row-1").click()
        page.get_by_role("button", name="Practice deck", exact=True).click()
        page.wait_for_timeout(1600)
        page.get_by_role("button", name="Show backup plan").click()

    scene(3, practice)

    def scan():
        page.get_by_role("button", name="Start scanning").click()
        expect(page.locator(".scan-target")).to_have_attribute("data-act", "step-phrase", timeout=6500)
        page.keyboard.press("Space")
        page.wait_for_timeout(1100)
        page.keyboard.press("Escape")

    scene(4, scan)

    def display():
        page.get_by_role("button", name="Large display", exact=True).click()

    scene(5, display)

    def privacy():
        page.get_by_role("button", name="Exit large display").click()
        page.get_by_role("button", name="Back to practice").click()
        page.get_by_role("button", name="Back to plan").click()
        page.get_by_role("button", name="Access", exact=True).click()
        page.get_by_role("checkbox", name="Remember in this browser").scroll_into_view_if_needed()
        page.wait_for_timeout(1700)
        page.get_by_role("checkbox", name="Remember in this browser").check()
        page.wait_for_timeout(3400)
        page.get_by_role("checkbox", name="Remember in this browser").uncheck()

    scene(6, privacy)
    saved = temp / "my-communication-cards.html"

    def export():
        page.get_by_role("button", name="Done", exact=True).click()
        page.get_by_role("button", name="Take it with me").click()
        page.locator('input[value="phrases"]').check()
        page.get_by_role("button", name="Clear choices").click()
        page.get_by_role("checkbox", name="Please write it down.").check()
        page.wait_for_timeout(2300)
        with page.expect_download() as event:
            page.locator('[data-act="pocket"]').click()
        event.value.save_as(saved)
        text = saved.read_text(encoding="utf-8")
        assert (
            "Please write it down." in text
            and "Library pickup" not in text
            and "Check my bag." not in text
        )

    scene(7, export)

    # Record the downloaded file in the same capture. Disable JavaScript through the browser protocol and cut network.
    def open_page():
        context.set_offline(True)
        session = context.new_cdp_session(page)
        session.send("Emulation.setScriptExecutionDisabled", {"value": True})
        page.goto(saved.as_uri(), wait_until="load")
        expect(page.get_by_role("heading", name="My communication cards")).to_be_visible()
        expect(page.get_by_role("heading", name="Please write it down.")).to_be_visible()

    scene(8, open_page)
    context.close()
    return Path(video.path()), timings


def timecode(value, srt=False):
    unit = 1000 if srt else 100
    sec, fraction = divmod(round(value * unit), unit)
    hr, sub = divmod(sec, 3600)
    mn, ss = divmod(sub, 60)
    return f"{hr:02}:{mn:02}:{ss:02},{fraction:03}" if srt else f"{hr}:{mn:02}:{ss:02}.{fraction:02}"


def encode(raw, times, parts, temp, out):
    origin = times[0][0]
    end = times[-1][1] - origin
    channels, width, rate = parts[0][0]
    aligned = bytearray((round(end * rate) + 1) * channels * width)
    ass = [
        "[Script Info]",
        "ScriptType: v4.00+",
        "PlayResX: 1920",
        "PlayResY: 1080",
        "[V4+ Styles]",
        "Format: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding",
        "Style: Caption,Arial,40,&H00F2F6E9,&H00F2F6E9,&H00152F26,&H00152F26,0,0,0,0,100,100,0,0,1,0,0,2,90,90,21,1",
        "[Events]",
        "Format: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text",
    ]
    subtitles = []
    for index, ((start, stop), (_, audio, duration)) in enumerate(zip(times, parts)):
        offset = round((start - origin) * rate) * channels * width
        aligned[offset : offset + len(audio)] = audio
        sentences = re.split(r"(?<=[.!?])\s+", SPEECH[index])
        fraction = 0
        words = sum(len(s.split()) for s in sentences)
        for sentence in sentences:
            begin = start - origin + duration * fraction / words
            fraction += len(sentence.split())
            finish = start - origin + duration * fraction / words
            lines = textwrap.wrap(sentence, width=69, break_long_words=False)
            text = "\n".join(lines)
            display = r"\N".join(lines)
            subtitles.append(
                f"{len(subtitles) + 1}\n{timecode(begin, True)} --> {timecode(finish, True)}\n{text}\n"
            )
            ass.append(f"Dialogue: 0,{timecode(begin)},{timecode(finish)},Caption,,0,0,0,,{display}")
    with wave.open(str(temp / "voice.wav"), "wb") as wav:
        wav.setnchannels(channels)
        wav.setsampwidth(width)
        wav.setframerate(rate)
        wav.writeframes(aligned)
    (temp / "captions.ass").write_text("\n".join(ass), encoding="utf-8")
    out.mkdir(parents=True, exist_ok=True)
    mp4 = out / "cue-card-studio-demo.mp4"
    (out / "cue-card-studio-demo.srt").write_text("\n".join(subtitles), encoding="utf-8")
    subprocess.run(
        [
            imageio_ffmpeg.get_ffmpeg_exe(),
            "-hide_banner",
            "-loglevel",
            "error",
            "-y",
            "-ss",
            f"{origin:.3f}",
            "-i",
            str(raw),
            "-i",
            str(temp / "voice.wav"),
            "-t",
            f"{end:.3f}",
            "-vf",
            "pad=1920:1080:0:0:color=0x152f26,ass=captions.ass",
            "-c:v",
            "libx264",
            "-preset",
            "fast",
            "-crf",
            "17",
            "-pix_fmt",
            "yuv420p",
            "-c:a",
            "aac",
            "-b:a",
            "144k",
            "-movflags",
            "+faststart",
            str(mp4),
        ],
        cwd=temp,
        check=True,
    )
    return mp4, end


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--output", type=Path, default=ROOT / "submission")
    a = ap.parse_args()
    with TemporaryDirectory() as td, server() as url, sync_playwright() as run:
        temp = Path(td)
        parts = narrate(temp)
        browser = run.chromium.launch(channel="chrome", headless=True)
        raw, timing = capture(browser, url, temp, parts)
        browser.close()
        mp4, duration = encode(raw, timing, parts, temp, a.output.resolve())
        print(f"{mp4.name} | {duration:.1f} seconds | {mp4.stat().st_size:,} bytes", flush=True)
