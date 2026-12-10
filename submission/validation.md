# Validation

The scenarios below describe local tests of the working December 2026 build. Browser tests began with anonymous, clean profiles on a local static HTTP origin. The tools drove the same buttons, labels, keyboard events and download paths that a person uses.

## Three development iterations

| Iteration | What changed | Design question |
| --- | --- | --- |
| Editable rehearsal | The first working version provided one deck, visual cues, editable phrases, step reordering, removal and undo. | Could someone prepare the visit without creating an account or accepting a prescribed sequence? |
| One-switch practice | The second version added timed scanning, a switch-ready link, keyboard controls, display preferences and optional local speech. | Could someone follow the sequence with one button and decide how a phrase should be shown? |
| Private handoff and offline use | The third version added owner-reviewed pasted directions, selective phrase exports, a local photo path, script-free pocket pages, scoped offline caching and print support. | Could a person share one sentence while retaining the privacy of the full plan? |

The three working versions are preserved in the project history. [Editable rehearsal](https://github.com/lyjlcbhtq/cue-card-studio/commit/0dd39a1) · [One-switch practice](https://github.com/lyjlcbhtq/cue-card-studio/commit/4f67616) · [Private handoff and offline use](https://github.com/lyjlcbhtq/cue-card-studio/commit/68bed75)

## Results

| Journey or check | Evidence |
| --- | --- |
| Anonymous desktop planning | A new browser profile showed the sample deck and empty local storage. The browser delivered a new cue, moved it earlier, removed it, restored it with Undo and returned to the sample after reload. Requests observed during that journey stayed on the local origin. |
| Keyboard-only authoring | Tab reached the skip link and the paste dialog. Keyboard input added three instructions. The tester excluded the middle item on the review screen and the final sequence contained exactly the two chosen instructions. |
| Single-switch rehearsal | On the switch-ready link, Space chose the next step, Enter selected its communication card, Escape paused, and Space resumed. Tab paused the scan for conventional keyboard access. A second run held Space on an ordinary first visit, advanced through all four cues with the same key, reached the finish and restarted. |
| Touch and narrow-screen use | Touch events advanced the practice and opened a communication card. At a 320 CSS-pixel viewport the app reflowed with large text, higher contrast and reduced motion. The page had no horizontal overflow. |
| Personal photo and storage | A generated 1800 × 900 JPEG contained a known EXIF marker. The JSON backup held a resized image with a longest edge of 880 pixels, zero EXIF entries and the supplied text alternative. Opting into local storage survived reload. Revoking it removed the saved copy. Reopening the JSON restored the edited cue. |
| Offline installation | After the app signaled readiness, Chromium reloaded the sample and its art with networking disabled. A separate deployment under a real `/cue-card-studio/` path also reopened offline through the switch-ready query link with all observed requests under that project path. |
| Actual portable files | The full download included four embedded illustration images. In a fresh browser with JavaScript disabled and networking offline, it displayed all seven cards. The phrases-only file excluded images, action text and the visit title. Selecting one sentence produced a neutral, single-phrase page. An empty selection disabled print and download. |
| Large-display privacy | A deliberately recognizable internal step title disappeared in large display. Pressing an arrow key kept the selected sentence on screen. Chromium’s standard print command produced the current phrase with a neutral title. Printing directly from the handoff dialog honored its selected phrase too. |
| Paper output | Chromium produced A4 and US Letter PDFs. Text extraction found each expected cue and quick phrase. Every extracted word lay within its page bounds. A separate words-only PDF excluded the private visit title and backup notes. The generated full A4 sheets were also inspected visually. |
| Optional speech | A controlled browser test offered a local voice and a remote voice. Opening a card produced no speech. Tapping **Read aloud** selected only the local voice. Actual voice availability and pronunciation depend on the device. |
| Model and export logic | Seven Node tests covered template round-trips, independent state, reordering, invalid input, original wording, unique communication choices, explicit selected exports, output escaping and low-ink output. |
| Automated accessibility | axe-core 4.10.3 returned zero violations in nine views with the selected WCAG and best-practice tags. The views were plan, edit cue, access settings, export, paste, practice, expanded backup, communication and large display. |

## Issues caught while developing

- The accessible name of the main heading disappeared when the large display hid the regular heading. The communication sentence now becomes that view’s first-level heading.
- A brief navigation color transition produced a contrast finding. Navigation now changes immediately.
- The local HTTP server served WebP using a generic MIME type. The exporter now checks the file signature and encodes a verified WebP explicitly. The offline reader test checks all four embedded images.
- Frame inspection showed the original large display still revealing a private step label. The public-facing display now removes that label and the normal print shortcut in communication view uses the current phrase.

## Reproduce

The application itself runs with a static server. Browser QA used Python with Playwright 1.62.0, Pillow 11.3.0 and PyMuPDF 1.28.2, plus installed Google Chrome 158.0.8127.108. The model tests use the Node.js built-in test runner. Run from the repository root.

```sh
python -m pip install playwright==1.62.0 Pillow==11.3.0 PyMuPDF==1.28.2
npm install --no-save --prefix .work/testdeps axe-core@4.10.3
node --test tests/deck.test.cjs
python -B tests/browser.py
python -B tests/acceptance.py --axe .work/testdeps/node_modules/axe-core/axe.min.js
python -B tools/gallery.py
```

The demo recorder also needs Playwright’s FFmpeg capture binary, imageio-ffmpeg 0.6.0, Windows PowerShell and the English Microsoft Zira Desktop voice.

```sh
python -m pip install imageio-ffmpeg==0.6.0
python -m playwright install ffmpeg
python -B tools/demo.py
```

## Scope

These results cover scripted tasks in desktop Chromium, emulated touch and switch key events. Accessibility tools can check only part of the experience. Physical switch hardware, screen-reader sessions, iOS Safari, field use and feedback from people who rely on communication cards remain to be evaluated. The starter scenes and pictured library are examples.
