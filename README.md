# Cue Card Studio

Prepare an errand one step at a time. Each cue can hold a picture, an action, words to show someone, and a backup for when the visit goes differently. A library pickup and a post office visit are ready to edit. A blank deck works for a different routine.

[Open the studio](https://lyjlcbhtq.github.io/cue-card-studio/) · [Open directly in one-switch practice](https://lyjlcbhtq.github.io/cue-card-studio/?switch=1) · [Watch the captioned demonstration](https://lyjlcbhtq.github.io/cue-card-studio/submission/cue-card-studio-demo.mp4)

![Library pickup plan with four editable steps, a visual cue and communication phrases.](submission/screenshots/00-cover.png)

## Try the library visit

1. Choose **Ask at the desk** in the sequence. Choose **Edit step** to change the words, the backup plan or the picture. An attached personal photo needs a description.
2. Choose **Practice deck**. Show the backup plan or **Show what I can say**. In **Large display**, the person at the counter can read the sentence while your private step title stays hidden. The browser's usual print command in card view prints that sentence.
3. Choose **Back to plan**, then **Take it with me**. With **Only words to show**, clear the selection and choose your own phrases. Print the selection or download it as an offline HTML page.

**Paste steps** accepts separate lines or numbered instructions. A review screen lets you choose which items to add. It keeps the wording you supplied. You can move a step earlier or later using buttons, and you can undo a removal.

## One-switch access

Use a switch that sends **Space** or **Enter**. Open the switch-ready link above, hold Space for about one second on a fresh page, or choose **Access → Start a switch session**. A moving dashed outline and a written target label identify the current action. Tap the switch once to choose it. Each new practice step starts scanning at the next-step action. **Space** resumes a paused scan. **Tab** or **Escape** pauses it. Leaving the tab pauses it too.

The scan interval can be set to 1.5, 2.8, 4.5 or 6.5 seconds. Ordinary keyboard navigation and touch also work. All visual cues carry text equivalents. **Access** includes larger text, higher contrast and reduced motion. **Read aloud** only runs on request and only when the browser exposes a device-local voice. The displayed card remains available when speech is unavailable.

## What gets saved

| Choice | Result |
| --- | --- |
| Open the studio | The app starts with one editable deck in memory. Refreshing or closing the tab discards unsaved changes. No sign-in is required. |
| Remember in this browser | Saves the complete deck and settings in this browser’s local storage. Turning it off removes that saved copy immediately. Local storage is readable by someone using the same browser profile. |
| Add a photo | The browser decodes and redraws it locally, resizes it to at most 880 pixels on its longest edge, and encodes a fresh image without the source file’s camera metadata. The picture itself may still contain identifying details. |
| Print or download a pocket page | Take the full rehearsal with optional images, or choose the precise phrases to show. A words-only file uses the neutral title “My communication cards” and excludes step names, action notes, backup plans and photos. |
| Download an editable deck | A versioned JSON file contains the full plan and any attached photos. The owner can reopen it in the deck menu. |

The app makes same-origin requests for its own assets. Once **App ready offline** appears, the shell, fonts and example illustrations are cached on that browser. A downloaded pocket page embeds its content and works without JavaScript or a network connection. Downloaded files remain under their owner’s control after browser storage is cleared.

## Run from source

Serve the repository root using any static HTTP server. No build step, API key or production dependencies are required.

```sh
python -m http.server 8000
```

Open `http://localhost:8000/`. A deployed site needs HTTPS for offline installation. Serve the same files at a domain root or a project subpath. The static host may keep its own access logs.

The validation notes include the test commands, scenarios, access methods and limits. Source code is available under the MIT License. Bundled fonts retain their SIL Open Font Licenses. [Validation notes](submission/validation.md) · [Project and artwork credits](CREDITS.md) · [License](LICENSE)
