# Cue Card Studio

**Tagline**

Rehearse an errand one step at a time. Choose the words to show at the counter, use one switch and take your cards offline.

## Inspiration

A library pickup sounds simple until the front desk has moved, a queue has formed or a question catches you mid-sentence. A route, a backup plan and a phrase for the person at the desk each solve a different part of that moment. Cue Card Studio keeps them together and lets their owner decide which part anyone else sees.

## What it does

Open a library or post office example, or build a new deck. Each cue has space for an action, a picture, a phrase and a backup plan. Paste written directions, select the steps worth keeping and edit them in your own words. A personal photo can show the actual entrance you expect to find.

Practice shows one step at a time. A single switch mapped to Space or Enter can follow the rehearsal, open a backup and turn a chosen sentence into a large communication card. The scanning speed is adjustable. Someone who prefers touch or a keyboard can use the same routine. Optional speech uses a device-local voice when available.

At the counter, the choice may be as simple as “Please write it down.” A words-only handoff lets you select that one sentence. The exported page has a neutral title and contains only what you selected. Pocket cards can be printed, and the downloaded HTML can open offline with JavaScript disabled.

## How it was built

This is a static browser application written in HTML, CSS and JavaScript. A versioned deck model drives the editor, practice session, printed cards and offline export. A service worker caches the app and its illustrations. Photos are drawn into a local canvas and re-encoded before storage. One-switch navigation works with real buttons, a timed outline and a written target label. The workspace starts in tab memory, and the owner can opt into saving a deck in this browser.

Development went through three working iterations. The first established editing and rehearsal. The second added switch input, visual settings and local speech. The third added selective sharing, offline delivery, print and privacy checks. Codex provided substantial assistance with design, code, test automation, documentation and the demo. OpenAI ImageGen generated the original four library illustrations. The demo uses local synthetic narration and English captions.

## How it was tested

Scripted tasks in a real Chromium browser covered creating and reordering a cue, choosing pasted instructions with only the keyboard, following a practice route with switch key events, and presenting a phrase using touch. The test suite also reopened the app offline, inspected PDFs and read a downloaded pocket page with networking and JavaScript disabled. Accessibility checks found two issues during development, including a missing top-level heading in large display. Both were fixed and the tested views were checked again.

Testing so far used scripted journeys and browser emulation. Direct trials with people who use communication cards or physical switches would be the next source of evidence about timing, wording and everyday usefulness.

## What was learned

An accessible editor still leaves a real problem if the only printable copy exposes a person’s whole plan. In the final design, a full private rehearsal and a one-sentence handoff use the same source deck, and the person chooses exactly what travels. Testing the actual downloaded file made that decision verifiable.

## Built with

HTML · CSS · JavaScript · Service Workers · Canvas and File APIs · Web Speech API · Playwright · axe-core · Python · FFmpeg · OpenAI Codex · OpenAI ImageGen

[Live studio](https://lyjlcbhtq.github.io/cue-card-studio/) · [Source code](https://github.com/lyjlcbhtq/cue-card-studio) · [Validation and reproduction](https://github.com/lyjlcbhtq/cue-card-studio/blob/main/submission/validation.md)
