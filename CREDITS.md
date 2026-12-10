# Credits and provenance

Cue Card Studio was developed for the December 2026 Hack4Service AcessHack. Codex contributed substantially to the product design, implementation, test scenarios, documentation and demo automation. The sample library, post office and individual visits are fictional. The application runs locally in the user's browser and uses no AI model at runtime.

## Images and fonts

OpenAI ImageGen created one original, four-panel illustration sheet for this project. Each panel became a 768 × 512 WebP. The same library appears in the initial sequence so that the entrance, help desk, object and quiet space form a recognizable route. The starter artwork is labeled **Example illustration**. Owners can replace it with a personal picture and description.

The two-card app mark and PNG icons were authored for this project. The monochrome symbol alternatives use the device’s emoji font. [Icon generation source](tools/make_icons.py)

- Atkinson Hyperlegible Next, by its project authors, is bundled as a Latin variable WOFF2 under the SIL Open Font License 1.1. [Upstream](https://github.com/googlefonts/atkinson-hyperlegible-next) · [Bundled license](assets/atkinson-LICENSE.txt)
- Bricolage Grotesque, by its project authors, is bundled as a Latin variable WOFF2 under the SIL Open Font License 1.1. [Upstream](https://github.com/ateliertriay/bricolage) · [Bundled license](assets/bricolage-LICENSE.txt)

## Access design references

Plain language, recognizable steps, owner control, visible choices and consistent navigation informed the interaction design. [W3C Making Content Usable for People with Cognitive and Learning Disabilities](https://www.w3.org/TR/coga-usable/)

The keyboard path, a clear focus treatment and the ability to pause scanning were developed with the W3C guidance on keyboard operation and control of movement. [Understanding Keyboard](https://www.w3.org/WAI/WCAG22/Understanding/keyboard.html) · [Understanding Pause, Stop, Hide](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html)

## Demo

The demonstration and gallery were recorded from the working app in Chromium. The English narration uses the local Microsoft Zira Desktop voice. Captions are burned into the video and supplied separately. All demo directions and phrases were written for the demonstration. [Recording source](tools/demo.py) · [Caption file](submission/cue-card-studio-demo.srt)

## Original artwork prompt

<details>
<summary>Exact ImageGen prompt</summary>

> Create one single seamless production contact sheet for an accessible visual step-card app. Landscape 3:2 canvas with EXACT four equal rectangular images in a 2 by 2 grid, hard straight edge at exactly 50% width and 50% height, edge-to-edge no whitespace or border between panels. Four small atmospheric architectural and object paintings of the SAME friendly modern neighborhood public library. Style is mature editorial gouache illustration with subtle grain on paper, calm luminous daylight, crisp silhouettes, refined woodcut-like edges, softly textured shapes. More representational and precise than abstract, readable for a person using an illustrative visual cue. Tight coherent palette of forest teal, warm terracotta, ochre sunlight, soft cream, sage and warm shadow. TOP LEFT: exterior of a distinct welcoming low cream library building, dark teal glass entrance, tall book-filled front window, one brick-red wall plane and a leafy shade tree, sidewalk in foreground, blue-green sky; easy to recognize the main entrance. TOP RIGHT: interior circulation desk made of warm wood and teal, a small brass desk bell in foreground and book-filled shelves behind, no people. BOTTOM LEFT: close-up still life on a pale wood tabletop of three richly colored library books neatly stacked with a simple small teal library card resting on top. BOTTOM RIGHT: quiet reading alcove with a single muted terracotta upholstered chair facing a bright tall window, one leafy houseplant, calm sunlit floor. Each separate scene fills its own panel with no labels, no signs containing words, no lettering, no numbers, no brand marks, no slogans, no people, no logo, no watermark. Strong readable forms, moderate contrast, quietly beautiful, appropriate for adults. No frame around each scene, only the exact compositional center division.

</details>
