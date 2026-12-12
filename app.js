(() => {
  "use strict";
  const D = window.CueDeck;
  const root = document.querySelector("#workspace");
  const sheet = document.querySelector("#sheet");
  const sheetContent = document.querySelector("#sheet-content");
  const storeKey = "cue-card-studio.saved.v1";
  const defaultPrefs = {
    remember: false,
    large: false,
    contrast: false,
    reduce: false,
    delay: 2800,
    voice: "",
  };
  const delays = [1500, 2800, 4500, 6500];
  let prefs = { ...defaultPrefs };
  let deck = D.template(),
    selected = 0,
    mode = "plan",
    phraseIndex = 0,
    reveal = false;
  let showReturn = "plan",
    restoreFocus = null,
    draftPhoto = null,
    photoBusy = false;
  let announcementTimer,
    toastTimer,
    undo = null;
  let practiceDone = false,
    focusDisplay = false;
  let pendingDirections = [],
    printPrepared = false;
  const embedded = new Map();
  let saved = null, storageWarning = "", removalPending = false;
  try {
    saved = localStorage.getItem(storeKey);
    if (saved) {
      const record = JSON.parse(saved);
      deck = D.decode(record.document);
      const previous = record.prefs || {};
      prefs = {
        remember: true,
        large: previous.large === true,
        contrast: previous.contrast === true,
        reduce: previous.reduce === true,
        delay: delays.includes(previous.delay)
          ? previous.delay
          : defaultPrefs.delay,
        voice:
          typeof previous.voice === "string" && previous.voice.length <= 200
            ? previous.voice
            : "",
      };
    }
  } catch {
    if (saved) storageWarning = "The saved deck could not be opened. The sample is in this tab only. Turning on Remember will replace the unreadable copy.";
  }
  const esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const mark = (g) => '<span class="glyph" aria-hidden="true">' + g + "</span>";
  const button = (act, label, style = "button", attrs = "") =>
    '<button type="button" class="' +
    style +
    '" data-act="' +
    act +
    '" ' +
    attrs +
    ">" +
    label +
    "</button>";
  const number = (value) => String(value).padStart(2, "0");
  const step = () => deck.cues[selected];
  const currentPhrases = () => D.communication(deck, selected);
  const idFocus = (id) => {
    const item = document.getElementById(id);
    if (item) item.focus({ preventScroll: true });
  };
  const scanner = new CueSwitch(
    root,
    sheet,
    () => prefs.delay,
    () => mode === "practice" || mode === "show",
    startScan,
  );
  function startScan() {
    if (!deck.cues.length && !deck.phrases.length) {
      notify("Add a step or phrase before starting a switch session.");
      return;
    }
    if (sheet.open) close();
    if (mode === "plan") {
      practiceDone = false;
      changeMode(deck.cues.length ? "practice" : "show");
    }
    scanner.start();
    announce(
      "Switch scanning started. Press Space or Enter to select the outlined control.",
    );
  }
  function scanBar() {
    return (
      '<section class="scan-bar" aria-label="One-switch controls"><div><strong>One-switch scan</strong><span id="scan-state">Off</span></div><div class="scan-actions">' +
      button(
        "scan-speed",
        prefs.delay / 1000 + " s per target",
        "button secondary",
        'data-scan-order="70" aria-label="Change scan speed, currently ' +
          prefs.delay / 1000 +
          ' seconds"',
      ) +
      button(
        "scan-toggle",
        "Start scanning",
        "button secondary",
        'data-scan-order="80"',
      ) +
      "</div></section>"
    );
  }
  function localVoices() {
    return (
      "speechSynthesis" in window ? speechSynthesis.getVoices() : []
    ).filter((v) => v.localService);
  }
  function speak() {
    const cards = currentPhrases(),
      phrase = cards[phraseIndex],
      voices = localVoices();
    if (!phrase || !voices.length) {
      notify("No local reading voice is available on this device.");
      return;
    }
    const voice =
      voices.find((v) => v.voiceURI === prefs.voice) ||
      voices.find((v) =>
        v.lang
          .toLowerCase()
          .startsWith(navigator.language.slice(0, 2).toLowerCase()),
      ) ||
      voices[0];
    const utterance = new SpeechSynthesisUtterance(phrase.text);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.onerror = (e) => {
      if (e.error !== "interrupted" && e.error !== "canceled")
        notify("The device voice could not read this card.");
    };
    speechSynthesis.cancel();
    speechSynthesis.speak(utterance);
  }
  function announce(message) {
    const node = document.querySelector("#announcement");
    clearTimeout(announcementTimer);
    node.textContent = "";
    announcementTimer = setTimeout(() => {
      node.textContent = message;
    }, 25);
  }
  function notify(message) {
    const node = document.querySelector("#toast");
    node.textContent = message;
    node.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      node.hidden = true;
    }, 4200);
    announce(message);
  }
  function stopStaleWrites() {
    prefs.remember = removalPending = false;
    storageWarning = "The browser copy changed or was removed in another tab. Download your editable deck before reloading to see that change.";
    status();
  }
  window.addEventListener("storage", (event) => {
    if ((event.key === storeKey || event.key === null) &&
        (prefs.remember || removalPending) && event.newValue !== saved)
      stopStaleWrites();
  });
  function save(remove = false) {
    if (!remove && (!prefs.remember || removalPending)) return;
    try {
      if (localStorage.getItem(storeKey) !== saved) {
        stopStaleWrites();
        return;
      }
      if (remove) {
        localStorage.removeItem(storeKey);
        saved = null;
      } else {
        const next = JSON.stringify({ document: D.encode(deck), prefs });
        localStorage.setItem(storeKey, next);
        saved = next;
      }
      storageWarning = "";
      removalPending = false;
    } catch {
      // A failed write must leave the last readable copy intact.
      removalPending = remove;
      if (!saved) prefs.remember = false;
      storageWarning = remove
        ? "The browser copy could not be removed. Saving has stopped. Turn Remember off again to retry removal."
        : "Changes are unsaved. Storage is full or unavailable. Download an editable deck before closing this tab.";
    }
    status();
  }
  function notifyChange(message) {
    notify(storageWarning || message);
  }
  function status() {
    const storage = document.querySelector("#storage-status");
    if (storage)
      storage.textContent = removalPending ? "Removal failed" :
        storageWarning ? "Unsaved changes" :
        prefs.remember ? "Saved in this browser" : "This tab only";
    const remember = sheetContent.querySelector('[data-pref="remember"]');
    if (remember) remember.checked = prefs.remember || removalPending;
    for (const id of ["#storage-warning", "#access-warning"]) {
      const warning = document.querySelector(id);
      if (warning && warning.textContent !== storageWarning)
        warning.textContent = storageWarning;
    }
    document.documentElement.dataset.large = String(prefs.large);
    document.documentElement.dataset.contrast = String(prefs.contrast);
    document.documentElement.dataset.reduce = String(prefs.reduce);
  }
  function visual(item, className = "") {
    if (!item) return "";
    const v = D.choices[item.visual];
    if (item.photo)
      return (
        '<img class="cue-image ' +
        className +
        '" src="' +
        esc(item.photo.data) +
        '" alt="' +
        esc(item.photo.alt) +
        '">'
      );
    if (v.file)
      return (
        '<img class="cue-image ' +
        className +
        '" src="' +
        v.file +
        '" alt="' +
        esc(v.alt) +
        '">'
      );
    return (
      '<div class="cue-symbol ' +
      className +
      '" role="img" aria-label="' +
      esc(v.name) +
      '"><span aria-hidden="true">' +
      (v.symbol || "Aa") +
      "</span></div>"
    );
  }
  function artCaption(c) {
    const type = c?.photo
      ? "My photo"
      : D.choices[c?.visual]?.file
        ? "Example illustration"
        : "";
    return type ? '<span class="art-caption">' + type + "</span>" : "";
  }
  function render(focus = false) {
    printPrepared = false;
    for (const node of document.querySelectorAll(".modes button")) {
      if (node.dataset.act === mode) node.setAttribute("aria-current", "page");
      else node.removeAttribute("aria-current");
    }
    root.dataset.mode = mode;
    if (mode === "plan") root.innerHTML = planView();
    if (mode === "practice") root.innerHTML = practiceView();
    if (mode === "show") root.innerHTML = showView();
    document.body.classList.toggle(
      "focus-display",
      mode === "show" && focusDisplay,
    );
    scanner.afterRender();
    status();
    if (focus) root.focus({ preventScroll: true });
  }
  function planView() {
    const item = step();
    const heading =
      '<div class="workspace-heading"><div><div class="deck-meta"><button class="deck-switch" type="button" data-act="library">' +
      mark("▤") +
      " Deck menu " +
      mark("⌄") +
      "</button>" +
      '<span class="meta-divider" aria-hidden="true"></span><button class="storage-chip" type="button" data-act="access" aria-label="Open storage and privacy settings"><span class="status-dot" aria-hidden="true"></span><span id="storage-status"></span></button></div><h1>' +
      esc(deck.name) +
      "</h1>" +
      (deck.note ? '<p class="deck-note">' + esc(deck.note) + "</p>" : "") +
      '</div><div class="heading-actions">' +
      button("export", mark("⇩") + " Take it with me", "button secondary") +
      button(
        "practice",
        mark("▶") + " Practice deck",
        "button primary",
        item ? "" : "disabled",
      ) +
      "</div></div>";
    const preview = item
      ? '<div class="preview-frame">' +
        visual(item, "hero-image") +
        artCaption(item) +
        '</div><div class="preview-copy"><div class="line-label"><span class="line"></span> Step ' +
        number(selected + 1) +
        " of " +
        number(deck.cues.length) +
        "</div><h3>" +
        esc(item.title) +
        "</h3>" +
        (item.action && item.action !== item.title
          ? "<p>" + esc(item.action) + "</p>"
          : "") +
        (item.say
          ? '<div class="say-line">' +
            mark("“") +
            "<span>" +
            esc(item.say) +
            "</span></div>"
          : "") +
        "</div>"
      : '<div class="empty"><h3>What happens first?</h3><p>Add one step in your own words. You can add more later.</p>' +
        button("add", "Add my first step", "button primary") +
        "</div>";
    const rows = deck.cues
      .map(
        (c, i) =>
          '<li><button type="button" class="sequence-row' +
          (i === selected ? " chosen" : "") +
          '" data-act="select" data-index="' +
          i +
          '" id="row-' +
          i +
          '" ' +
          (i === selected ? 'aria-current="step"' : "") +
          '><span class="step-num">' +
          number(i + 1) +
          '</span><span class="row-thumb" aria-hidden="true">' +
          visual(c) +
          '</span><span class="row-name">' +
          esc(c.title) +
          '</span><span class="row-arrow" aria-hidden="true">›</span></button></li>',
      )
      .join("");
    return (
      heading +
      '<p class="form-error" id="storage-warning" role="alert"></p>' +
      '<div class="plan-grid"><section class="preview panel" aria-labelledby="preview-title"><div class="panel-bar"><h2 id="preview-title">Cue preview</h2>' +
      (item ? button("edit", mark("✎") + " Edit step", "text-button") : "") +
      "</div>" +
      preview +
      "</section>" +
      '<div class="right-stack"><section class="sequence panel" aria-labelledby="sequence-title"><div class="panel-bar"><h2 id="sequence-title">Your sequence</h2><span class="count">' +
      deck.cues.length +
      " steps</span></div>" +
      '<ol class="sequence-list">' +
      rows +
      '</ol><div class="sequence-actions">' +
      button(
        "add",
        mark("+") + " Add step",
        "button add-step",
        deck.cues.length >= D.LIMIT.cues ? "disabled" : "",
      ) +
      '<div class="sequence-secondary">' +
      button("paste", "Paste steps", "text-button") +
      (item ? button("organize", "Reorder or remove", "text-button") : "") +
      "</div></div></section>" +
      '<section class="quick panel" aria-labelledby="quick-title"><div class="panel-bar"><h2 id="quick-title">Quick phrases</h2>' +
      button("phrases", "Edit", "text-button") +
      '</div><p>Show these at any point in your visit.</p><div class="quick-list">' +
      deck.phrases
        .map((v, i) =>
          button(
            "quick",
            "“" + esc(v) + "”",
            "phrase-chip",
            'data-index="' + i + '"',
          ),
        )
        .join("") +
      "</div></section></div></div>"
    );
  }
  function practiceView() {
    const c = step();
    if (!c)
      return (
        '<div class="empty panel"><h1>Add a step to practice</h1>' +
        button("plan", "Back to plan", "button primary") +
        "</div>"
      );
    if (practiceDone)
      return (
        '<section class="finish panel"><span class="finish-mark" aria-hidden="true">✓</span><div class="line-label">' +
        esc(deck.name) +
        "</div><h1>Practice complete</h1><p>You reached the end of your " +
        deck.cues.length +
        ' steps. You can repeat the deck or keep a communication card ready.</p><div class="heading-actions">' +
        button(
          "restart",
          "Practice again",
          "button primary",
          'data-scan-order="10"',
        ) +
        button(
          "show",
          "Show a card",
          "button secondary",
          'data-scan-order="20"',
        ) +
        button("plan", "Back to plan", "text-button", 'data-scan-order="60"') +
        "</div></section>" +
        scanBar()
      );
    return (
      '<div class="mode-heading"><div><div class="line-label">Practice deck</div><h1>' +
      esc(deck.name) +
      "</h1></div>" +
      button(
        "plan",
        "Back to plan",
        "button secondary",
        'data-scan-order="60"',
      ) +
      "</div>" +
      '<section class="practice-card panel"><div class="practice-image">' +
      visual(c) +
      artCaption(c) +
      '</div><div class="practice-copy"><div class="line-label">Step ' +
      number(selected + 1) +
      " of " +
      number(deck.cues.length) +
      "</div><h2>" +
      esc(c.title) +
      "</h2>" +
      (c.action && c.action !== c.title ? "<p>" + esc(c.action) + "</p>" : "") +
      (c.say || deck.phrases.length
        ? button(
            "step-phrase",
            mark("“") +
              (c.say ? " Show what I can say" : " Show quick phrases"),
            "button secondary",
            'data-scan-order="20"',
          )
        : "") +
      (c.alternative
        ? button(
            "backup",
            (reveal ? "Hide" : "Show") + " backup plan",
            "text-button",
            'data-scan-order="30" aria-expanded="' + reveal + '"',
          )
        : "") +
      (reveal && c.alternative
        ? '<div class="backup"><strong>If plans change</strong><p>' +
          esc(c.alternative) +
          "</p></div>"
        : "") +
      '</div></section><div class="practice-controls">' +
      button(
        "previous",
        mark("←") + " Previous",
        "button secondary",
        'data-scan-order="40" ' + (selected === 0 ? "disabled" : ""),
      ) +
      button(
        "next",
        selected === deck.cues.length - 1
          ? "Finish practice " + mark("✓")
          : "Next step " + mark("→"),
        "button primary",
        'data-scan-order="10"',
      ) +
      "</div>" +
      scanBar()
    );
  }
  function showView() {
    const cards = currentPhrases(),
      item = cards[phraseIndex];
    if (!item)
      return (
        '<div class="empty panel"><h1>Add a phrase to show</h1><p>Write a quick phrase or add words to a step.</p>' +
        button("phrases", "Edit quick phrases", "button primary") +
        "</div>"
      );
    const voices = localVoices();
    const headingTag = focusDisplay ? "h1" : "h2";
    return (
      '<div class="mode-heading"><div><div class="line-label">Communication card</div><h1>Show a card</h1></div>' +
      button(
        "return",
        showReturn === "practice" ? "Back to practice" : "Back to plan",
        "button secondary",
        'data-scan-order="50"',
      ) +
      "</div>" +
      '<article class="communication"><div class="comm-label"><span>' +
      (focusDisplay ? "Communication card" : esc(item.label)) +
      "</span><span>" +
      number(phraseIndex + 1) +
      " / " +
      number(cards.length) +
      "</span></div><" +
      headingTag +
      ">" +
      esc(item.text) +
      "</" +
      headingTag +
      "></article>" +
      '<div class="show-tools"><div class="voice-actions">' +
      button(
        "speak",
        mark("♪") + " Read aloud",
        "button secondary",
        'data-scan-order="30" ' +
          (voices.length ? "" : 'disabled aria-describedby="voice-note"'),
      ) +
      button(
        "focus",
        focusDisplay ? "Exit large display" : "Large display",
        "button secondary",
        'data-scan-order="40"',
      ) +
      '</div><div class="practice-controls">' +
      button(
        "phrase-prev",
        mark("←") + " Previous card",
        "button secondary",
        'data-scan-order="20" ' + (phraseIndex === 0 ? "disabled" : ""),
      ) +
      button(
        "phrase-next",
        "Next card " + mark("→"),
        "button primary",
        'data-scan-order="10" ' +
          (phraseIndex === cards.length - 1 ? "disabled" : ""),
      ) +
      "</div></div>" +
      (voices.length
        ? ""
        : '<p class="voice-note" id="voice-note">Read aloud requires a local device voice.</p>') +
      (focusDisplay && !scanner.enabled ? "" : scanBar())
    );
  }
  function modal(title, content) {
    if (scanner.enabled) scanner.pause();
    if (!sheet.open) restoreFocus = document.activeElement;
    sheetContent.innerHTML =
      '<div class="sheet-head"><h2 id="sheet-title">' +
      esc(title) +
      "</h2>" +
      button("close", "×", "close-button", 'aria-label="Close dialog"') +
      "</div>" +
      content;
    if (!sheet.open) sheet.showModal();
    const target =
      sheetContent.querySelector("[data-initial]") ||
      sheetContent.querySelector("button");
    target?.focus({ preventScroll: true });
  }
  function close() {
    if (sheet.open) sheet.close();
  }
  sheet.addEventListener("close", () => {
    if (restoreFocus?.isConnected) restoreFocus.focus({ preventScroll: true });
    else root.focus({ preventScroll: true });
    draftPhoto = null;
    photoBusy = false;
    const speed = root.querySelector('[data-act="scan-speed"]');
    if (speed) {
      speed.textContent = prefs.delay / 1000 + " s per target";
      speed.setAttribute(
        "aria-label",
        "Change scan speed, currently " + prefs.delay / 1000 + " seconds",
      );
    }
  });
  function input(label, name, value, max, area = false, required = false) {
    const attr =
      ' name="' +
      name +
      '" id="' +
      name +
      '" maxlength="' +
      max +
      '" ' +
      (required ? "required " : "") +
      "";
    return (
      '<label class="field" for="' +
      name +
      '"><span>' +
      label +
      "</span>" +
      (area
        ? "<textarea" + attr + ' rows="2">' + esc(value) + "</textarea>"
        : "<input" + attr + ' value="' + esc(value) + '">') +
      "</label>"
    );
  }
  function editStep(isNew) {
    const v = isNew
      ? {
          title: "",
          action: "",
          say: "",
          alternative: "",
          visual: "none",
          photo: null,
        }
      : step();
    if (!v) return;
    draftPhoto = v.photo;
    modal(
      isNew ? "Add a step" : "Edit step",
      '<form id="edit-form" data-new="' +
        isNew +
        '">' +
        input("Step title", "title", v.title, 70, false, true) +
        input("What I can do", "action", v.action, 260, true) +
        input("What I can say", "say", v.say, 170) +
        input("If plans change", "alternative", v.alternative, 260, true) +
        '<label class="field" for="visual"><span>Visual cue</span><select id="visual" name="visual">' +
        Object.entries(D.choices)
          .map(
            ([k, c]) =>
              '<option value="' +
              k +
              '" ' +
              (k === v.visual ? "selected" : "") +
              ">" +
              esc(c.name) +
              "</option>",
          )
          .join("") +
        "</select></label>" +
        '<details class="photo-details" ' +
        (v.photo ? "open" : "") +
        '><summary>Use my own photo</summary><p>The image stays on this device. Describe what matters in it.</p><label class="field" for="photo-file"><span>Choose a photo</span><input type="file" accept="image/png,image/jpeg,image/webp" id="photo-file"></label>' +
        input("Photo description", "photo-alt", v.photo?.alt ?? "", 160) +
        '<p id="photo-status">' +
        (v.photo ? "A personal photo is attached." : "") +
        "</p>" +
        button(
          "remove-photo",
          "Remove photo",
          "text-button",
          v.photo ? "" : "hidden",
        ) +
        "</details>" +
        '<p class="form-error" role="alert" id="edit-error"></p><div class="sheet-actions">' +
        button("close", "Cancel", "button secondary") +
        '<button type="submit" class="button primary">Save step</button></div></form>',
    );
    idFocus("title");
  }
  async function importPhoto(file) {
    if (!file) return;
    const statusNode = document.querySelector("#photo-status");
    photoBusy = true;
    try {
      if (
        !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
        file.size > 12_000_000
      )
        throw new Error("Choose a JPEG, PNG or WebP under 12 MB.");
      const url = URL.createObjectURL(file);
      try {
        const image = new Image();
        image.src = url;
        await image.decode();
        if (image.width * image.height > 50_000_000)
          throw new Error("Choose a smaller photo.");
        const factor = Math.min(1, 880 / Math.max(image.width, image.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.width * factor));
        canvas.height = Math.max(1, Math.round(image.height * factor));
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        let data = canvas.toDataURL("image/jpeg", 0.78);
        if (data.length > D.LIMIT.photo)
          data = canvas.toDataURL("image/jpeg", 0.5);
        if (data.length > D.LIMIT.photo)
          throw new Error("This photo is too large to store in a deck.");
        if (!sheet.open || !statusNode.isConnected) return;
        draftPhoto = { data, alt: "" };
        statusNode.textContent = "Photo attached. Add its description.";
        sheetContent.querySelector('[data-act="remove-photo"]').hidden = false;
      } finally {
        URL.revokeObjectURL(url);
      }
    } catch (e) {
      if (statusNode?.isConnected)
        statusNode.textContent = e.message || "The photo could not be opened.";
    } finally {
      photoBusy = false;
    }
  }
  function editDeck() {
    modal(
      "Deck details",
      '<form id="details-form">' +
        input("Deck name", "name", deck.name, 70, false, true) +
        input("Short description", "note", deck.note, 180, true) +
        '<p class="form-error" id="details-error" role="alert"></p><div class="sheet-actions">' +
        button("close", "Cancel", "button secondary") +
        '<button class="button primary" type="submit">Save details</button></div></form>',
    );
    idFocus("name");
  }
  function phrases() {
    modal(
      "Edit quick phrases",
      '<form id="phrases-form"><p>Write one phrase per line. You can add up to twelve.</p><label class="field" for="phrase-lines"><span>My phrases</span><textarea id="phrase-lines" rows="7" maxlength="2100">' +
        esc(deck.phrases.join("\n")) +
        '</textarea></label><p class="form-error" id="phrase-error" role="alert"></p><div class="sheet-actions">' +
        button("close", "Cancel", "button secondary") +
        '<button class="button primary" type="submit">Save phrases</button></div></form>',
    );
    idFocus("phrase-lines");
  }
  function library() {
    modal(
      "Deck menu",
      "<p>Your current deck is <strong>" +
        esc(deck.name) +
        '</strong>.</p><div class="sheet-menu">' +
        button("details", "Rename this deck", "menu-row") +
        button("start-library", "Start a library pickup deck", "menu-row") +
        button("start-parcel", "Start a post office deck", "menu-row") +
        button("start-blank", "Start an empty deck", "menu-row") +
        '<label class="file-label menu-row">Open a deck file<input type="file" id="import-file" accept=".json,application/json"></label></div><p id="import-error" class="form-error" role="alert"></p>',
    );
  }
  let pendingDeck = null;
  function confirmReplacement(next) {
    pendingDeck = next;
    modal(
      "Open a different deck?",
      '<p>This replaces the current workspace. You can save your current deck first.</p><div class="sheet-actions">' +
        button("download", "Save current file", "button secondary") +
        button("replace", "Open " + esc(next.name), "button primary") +
        "</div>",
    );
  }
  async function loadFile(file) {
    if (!file) return;
    try {
      if (file.size > D.LIMIT.file)
        throw new Error("Choose a deck file up to " + D.LIMIT.file / 1e6 + " MB.");
      confirmReplacement(D.decode(await file.text()));
    } catch (e) {
      const node = document.querySelector("#import-error");
      if (node) node.textContent = e.message;
    }
  }
  function organize() {
    if (!step()) return;
    modal(
      "Reorder or remove",
      "<p>Selected step <strong>" +
        esc(step().title) +
        '</strong>.</p><div class="sheet-menu">' +
        button(
          "earlier",
          mark("↑") + " Move one step earlier",
          "menu-row",
          selected === 0 ? "disabled" : "",
        ) +
        button(
          "later",
          mark("↓") + " Move one step later",
          "menu-row",
          selected === deck.cues.length - 1 ? "disabled" : "",
        ) +
        button("remove", "Remove this step", "menu-row danger") +
        "</div>",
    );
  }
  function pasteDirections() {
    modal(
      "Paste directions",
      '<form id="paste-form"><p>Paste one step per line, or use a numbered list. You choose which words to keep.</p>' +
        '<label class="field" for="directions"><span>My instructions</span><textarea id="directions" rows="6" maxlength="8000" placeholder="1. Find the counter.&#10;2. Ask where to wait." required></textarea></label>' +
        '<p id="paste-error" class="form-error" role="alert"></p><div class="sheet-actions">' +
        button("close", "Cancel", "button secondary") +
        '<button class="button primary" type="submit">Review steps</button></div></form>',
    );
    idFocus("directions");
  }
  function reviewDirections() {
    modal(
      "Choose the steps to add",
      '<form id="review-form"><p>Uncheck anything you do not want in your deck. The wording stays yours.</p><div class="paste-choices">' +
        pendingDirections
          .map(
            (c, i) =>
              '<label><input type="checkbox" name="choice" value="' +
              i +
              '" checked><span>' +
              esc(c.action) +
              "</span></label>",
          )
          .join("") +
        '</div><p id="paste-error" class="form-error" role="alert"></p><div class="sheet-actions">' +
        button("close", "Cancel", "button secondary") +
        '<button class="button primary" type="submit">Add selected steps</button></div></form>',
    );
  }
  function access() {
    const check = (key, label, sub) =>
      '<label class="setting"><span><strong>' +
      label +
      "</strong><small>" +
      sub +
      '</small></span><input type="checkbox" data-pref="' +
      key +
      '" ' +
      (prefs[key] ? "checked" : "") +
      "></label>";
    const voices = localVoices();
    modal(
      "Privacy & access",
      '<div class="access-scan"><h3>One-switch practice</h3><p>Press Space or Enter when your choice has the dashed outline. Tab or Escape pauses the scan.</p>' +
        '<label class="field" for="scan-delay"><span>Time on each target</span><select id="scan-delay">' +
        delays
          .map(
            (v) =>
              '<option value="' +
              v +
              '" ' +
              (v === prefs.delay ? "selected" : "") +
              ">" +
              v / 1000 +
              " seconds</option>",
          )
          .join("") +
        "</select></label>" +
        button("start-scan", "Start a switch session", "button primary") +
        '<a class="switch-link" href="?switch=1">Switch-ready opening link</a><small>From a fresh tab, you can also hold Space for one second.</small></div>' +
        '<div class="settings">' +
        check(
          "large",
          "Larger text",
          "Increase text size throughout the studio.",
        ) +
        check(
          "contrast",
          "Higher contrast",
          "Strengthen borders and foreground colors.",
        ) +
        check(
          "reduce",
          "Reduce motion",
          "Use immediate changes between views.",
        ) +
        check(
          "remember",
          "Remember in this browser",
          "Off by default. Turning this off removes the saved browser copy.",
        ) +
        '</div><p class="form-error" id="access-warning" role="alert"></p>' +
        (voices.length
          ? '<label class="field voice-setting" for="voice-choice"><span>Local reading voice</span><select id="voice-choice"><option value="">Device default</option>' +
            voices
              .map(
                (v) =>
                  '<option value="' +
                  esc(v.voiceURI) +
                  '" ' +
                  (v.voiceURI === prefs.voice ? "selected" : "") +
                  ">" +
                  esc(v.name) +
                  " · " +
                  esc(v.lang) +
                  "</option>",
              )
              .join("") +
            "</select></label>"
          : "") +
        '<p>Decks and photos stay on this device. A downloaded file can be shared by its owner.</p><div class="sheet-actions">' +
        button("close", "Done", "button primary") +
        "</div>",
    );
    status();
  }
  function download(blob, name) {
    const url = URL.createObjectURL(blob),
      link = document.createElement("a");
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  function exportMenu() {
    modal(
      "Take it with me",
      '<fieldset class="export-choices"><legend>What should travel with you?</legend>' +
        '<label><input type="radio" name="export-scope" value="all" checked><span><strong>Whole deck</strong><small>Steps, backup plans and quick phrases.</small></span></label>' +
        '<label><input type="radio" name="export-scope" value="phrases"><span><strong>Only words to show</strong><small>Communication phrases with a neutral title. Personal notes and photos stay out.</small></span></label>' +
        '<label id="pictures-setting"><input type="checkbox" id="export-pictures" checked><span>Include visual cues</span></label></fieldset>' +
        '<fieldset class="travel-phrases" id="travel-phrases" hidden><legend>Choose the words to share</legend><div class="selection-buttons">' +
        button("all-phrases", "Select all", "text-button") +
        button("clear-phrases", "Clear choices", "text-button") +
        '</div><div class="travel-list">' +
        CuePortable.phrases(deck)
          .map(
            (phrase, i) =>
              '<label><input type="checkbox" name="travel-phrase" value="' +
              i +
              '" checked><span>' +
              esc(phrase) +
              "</span></label>",
          )
          .join("") +
        "</div></fieldset>" +
        '<div class="sheet-menu">' +
        button(
          "pocket",
          mark("⇩") + " Save offline pocket page (.html)",
          "menu-row",
        ) +
        button("print", mark("▤") + " Print pocket cards", "menu-row") +
        '</div><p id="export-state" class="form-error" role="status"></p>' +
        '<div class="backup-export"><strong>Editable backup</strong><p>The JSON file contains the whole deck, including personal photos.</p>' +
        button("download", "Download editable deck (.json)", "text-button") +
        "</div>",
    );
  }
  const exportOptions = () => ({
    scope:
      sheetContent.querySelector('[name="export-scope"]:checked')?.value ??
      "all",
    pictures: sheetContent.querySelector("#export-pictures")?.checked !== false,
    phraseIndices: [
      ...sheetContent.querySelectorAll('input[name="travel-phrase"]:checked'),
    ].map((el) => Number(el.value)),
  });
  function updateExport() {
    const o = exportOptions(),
      small = o.scope === "phrases",
      empty = small && !o.phraseIndices.length;
    sheetContent.querySelector("#pictures-setting").hidden = small;
    sheetContent.querySelector("#travel-phrases").hidden = !small;
    for (const node of sheetContent.querySelectorAll(
      '[data-act="pocket"],[data-act="print"]',
    ))
      node.disabled = empty;
    sheetContent.querySelector("#export-state").textContent = empty
      ? "Choose at least one phrase."
      : "";
  }
  function printCards(options = { scope: "all", pictures: true }) {
    const sources = Object.fromEntries(
      Object.entries(D.choices)
        .filter(([, v]) => v.file)
        .map(([k, v]) => [k, v.file]),
    );
    document.querySelector("#print-deck").innerHTML = CuePortable.render(
      deck,
      options,
      sources,
    ).html;
    printPrepared = true;
  }
  async function dataUrl(path) {
    if (embedded.has(path)) return embedded.get(path);
    const response = await fetch(path, { credentials: "omit" });
    if (!response.ok)
      throw new Error(
        "The cue picture is unavailable. Try saving without visual cues.",
      );
    const buffer = await response.arrayBuffer(),
      head = new Uint8Array(buffer, 0, Math.min(12, buffer.byteLength));
    if (
      head.length < 12 ||
      String.fromCharCode(...head.slice(0, 4)) !== "RIFF" ||
      String.fromCharCode(...head.slice(8, 12)) !== "WEBP"
    )
      throw new Error("The bundled cue image could not be verified.");
    const blob = new Blob([buffer], { type: "image/webp" });
    const uri = await new Promise((ok, no) => {
      const reader = new FileReader();
      reader.onload = () => ok(reader.result);
      reader.onerror = no;
      reader.readAsDataURL(blob);
    });
    embedded.set(path, uri);
    return uri;
  }
  async function pocket(node) {
    const o = exportOptions(),
      snapshot = D.validate(deck),
      sources = {};
    const statusNode = sheetContent.querySelector("#export-state");
    node.disabled = true;
    try {
      if (o.pictures && o.scope !== "phrases") {
        const keys = [
          ...new Set(
            snapshot.cues
              .filter((c) => !c.photo && D.choices[c.visual].file)
              .map((c) => c.visual),
          ),
        ];
        await Promise.all(
          keys.map(async (k) => {
            sources[k] = await dataUrl(D.choices[k].file);
          }),
        );
      }
      const html = CuePortable.portable(snapshot, o, sources);
      download(
        new Blob([html], { type: "text/html;charset=utf-8" }),
        (o.scope === "phrases"
          ? "my-communication-cards"
          : D.filename(snapshot)) + ".html",
      );
      notify("Offline pocket page downloaded.");
    } catch (e) {
      if (statusNode?.isConnected)
        statusNode.textContent =
          e.message ||
          "Could not load a cue picture. Try saving without visual cues.";
    } finally {
      if (node.isConnected) node.disabled = false;
    }
  }
  function changeMode(next) {
    if (next === "practice" && !step()) {
      notify("Add a step before practicing.");
      return;
    }
    if (next === "show" && mode !== "show") {
      showReturn = mode;
      phraseIndex = 0;
    }
    if (next !== "show") focusDisplay = false;
    if (mode === "plan" && next === "practice") practiceDone = false;
    if (next !== "show" && "speechSynthesis" in window)
      speechSynthesis.cancel();
    mode = next;
    reveal = false;
    render(true);
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  function act(action, node) {
    if (action === "start-scan") {
      startScan();
      return;
    }
    if (action === "paste") {
      pasteDirections();
      return;
    }
    if (action === "all-phrases" || action === "clear-phrases") {
      for (const el of sheetContent.querySelectorAll('[name="travel-phrase"]'))
        el.checked = action === "all-phrases";
      updateExport();
      return;
    }
    if (action === "pocket") {
      pocket(node);
      return;
    }
    if (action === "print") {
      printCards(exportOptions());
      close();
      requestAnimationFrame(() => window.print());
      return;
    }
    if (action === "scan-toggle") {
      if (!scanner.enabled) scanner.start();
      else if (scanner.paused) scanner.resume();
      else scanner.pause();
      return;
    }
    if (action === "scan-speed") {
      prefs.delay = delays[(delays.indexOf(prefs.delay) + 1) % delays.length];
      save();
      render();
      announce("Scan interval " + prefs.delay / 1000 + " seconds.");
      return;
    }
    if (action === "speak") {
      speak();
      return;
    }
    if (action === "focus") {
      focusDisplay = !focusDisplay;
      if (focusDisplay) announce(currentPhrases()[phraseIndex].text);
      render(true);
      window.scrollTo({ top: 0, behavior: "instant" });
      return;
    }
    if (action === "restart") {
      selected = 0;
      practiceDone = false;
      reveal = false;
      render(true);
      return;
    }
    if (["plan", "practice", "show"].includes(action)) {
      changeMode(action);
      return;
    }
    if (action === "select") {
      selected = Number(node.dataset.index);
      render();
      idFocus("row-" + selected);
      return;
    }
    if (action === "edit" || action === "add") {
      editStep(action === "add");
      return;
    }
    if (action === "close") {
      close();
      return;
    }
    if (action === "access") {
      access();
      return;
    }
    if (action === "export") {
      exportMenu();
      return;
    }
    if (action === "library") {
      library();
      return;
    }
    if (action === "details") {
      editDeck();
      return;
    }
    if (action === "phrases") {
      phrases();
      return;
    }
    if (action === "organize") {
      organize();
      return;
    }
    if (action.startsWith("start-")) {
      confirmReplacement(D.template(action.slice(6)));
      return;
    }
    if (action === "replace" && pendingDeck) {
      deck = pendingDeck;
      pendingDeck = null;
      selected = 0;
      phraseIndex = 0;
      undo = null;
      mode = "plan";
      close();
      save();
      render(true);
      notifyChange("Deck opened.");
      return;
    }
    if (action === "earlier" || action === "later") {
      selected = D.move(deck.cues, selected, action === "earlier" ? -1 : 1);
      save();
      render();
      organize();
      announce("Moved to step " + (selected + 1) + ".");
      return;
    }
    if (action === "remove") {
      undo = { at: selected, step: deck.cues.splice(selected, 1)[0] };
      selected = Math.max(0, Math.min(selected, deck.cues.length - 1));
      save();
      render();
      modal(
        "Step removed",
        "<p>" +
          esc(undo.step.title) +
          '</p><div class="sheet-actions">' +
          button("undo", "Undo removal", "button secondary") +
          button("close", "Done", "button primary") +
          "</div>",
      );
      return;
    }
    if (action === "undo" && undo) {
      deck.cues.splice(undo.at, 0, undo.step);
      selected = undo.at;
      undo = null;
      save();
      close();
      render(true);
      notifyChange("Step restored.");
      return;
    }
    if (action === "remove-photo") {
      draftPhoto = null;
      node.hidden = true;
      document.querySelector("#photo-file").value = "";
      document.querySelector("#photo-status").textContent = "Photo removed.";
      return;
    }
    if (action === "download") {
      download(
        new Blob([D.encode(deck)], { type: "application/json" }),
        D.filename(deck) + ".cue.json",
      );
      notify("Editable deck downloaded.");
      return;
    }
    if (action === "quick") {
      const phrase = deck.phrases[Number(node.dataset.index)];
      changeMode("show");
      phraseIndex = currentPhrases().findIndex((c) => c.text === phrase);
      render(true);
      return;
    }
    if (action === "step-phrase") {
      changeMode("show");
      return;
    }
    if (action === "return") {
      changeMode(showReturn);
      return;
    }
    if (action === "backup") {
      reveal = !reveal;
      render();
      root.querySelector('[data-act="backup"]')?.focus();
      return;
    }
    if (action === "previous" || action === "next") {
      if (action === "next" && selected === deck.cues.length - 1) {
        practiceDone = true;
        render(true);
        notify("Practice complete.");
        return;
      }
      selected = Math.max(
        0,
        Math.min(deck.cues.length - 1, selected + (action === "next" ? 1 : -1)),
      );
      reveal = false;
      render(true);
      announce("Step " + (selected + 1) + ". " + step().title);
      return;
    }
    if (action === "phrase-prev" || action === "phrase-next") {
      phraseIndex = Math.max(
        0,
        Math.min(
          currentPhrases().length - 1,
          phraseIndex + (action === "phrase-next" ? 1 : -1),
        ),
      );
      render(true);
      announce(currentPhrases()[phraseIndex].text);
    }
  }
  document.addEventListener("click", (e) => {
    const node = e.target.closest("[data-act]");
    if (node && !node.disabled) {
      e.preventDefault();
      act(node.dataset.act, node);
    }
  });
  document.addEventListener("change", (e) => {
    if (e.target.name === "export-scope" || e.target.name === "travel-phrase") {
      updateExport();
      return;
    }
    if (e.target.id === "scan-delay") {
      const value = Number(e.target.value);
      if (delays.includes(value)) {
        prefs.delay = value;
        save();
      }
      return;
    }
    if (e.target.id === "voice-choice") {
      prefs.voice = e.target.value;
      save();
      return;
    }
    if (e.target.id === "photo-file") {
      importPhoto(e.target.files[0]);
      return;
    }
    if (e.target.id === "import-file") {
      loadFile(e.target.files[0]);
      return;
    }
    const key = e.target.dataset.pref;
    if (!Object.hasOwn(defaultPrefs, key)) return;
    prefs[key] = e.target.checked;
    save(key === "remember" && !prefs.remember);
    status();
  });
  document.addEventListener("submit", (e) => {
    const form = e.target;
    e.preventDefault();
    if (form.id === "paste-form") {
      try {
        pendingDirections = D.fromDirections(
          document.querySelector("#directions").value,
        );
        reviewDirections();
      } catch (err) {
        document.querySelector("#paste-error").textContent = err.message;
      }
      return;
    }
    if (form.id === "review-form") {
      const items = [...new FormData(form).getAll("choice")]
        .map((n) => pendingDirections[Number(n)])
        .filter(Boolean);
      if (!items.length || deck.cues.length + items.length > D.LIMIT.cues) {
        document.querySelector("#paste-error").textContent =
          "Choose at least one step and keep the total at 24 or fewer.";
        return;
      }
      selected = deck.cues.length;
      deck.cues.push(...items);
      pendingDirections = [];
      close();
      save();
      mode = "plan";
      render(true);
      notifyChange(items.length + " steps added.");
      return;
    }
    if (form.id === "edit-form") {
      try {
        if (photoBusy) throw new Error("Wait for the photo to finish loading.");
        const f = new FormData(form);
        const c = D.validateCue({
          ...Object.fromEntries(f),
          photo: draftPhoto
            ? { data: draftPhoto.data, alt: f.get("photo-alt") }
            : null,
        });
        if (form.dataset.new === "true") {
          if (deck.cues.length >= D.LIMIT.cues)
            throw new Error("This deck already has 24 steps.");
          selected = deck.cues.length;
          deck.cues.push(c);
        } else deck.cues[selected] = c;
      } catch (err) {
        document.querySelector("#edit-error").textContent = err.message;
        return;
      }
      save();
      close();
      render(true);
      notifyChange("Step saved.");
    } else if (form.id === "details-form") {
      const f = new FormData(form);
      try {
        deck = D.validate({
          ...deck,
          name: f.get("name"),
          note: f.get("note"),
        });
      } catch (err) {
        document.querySelector("#details-error").textContent = err.message;
        return;
      }
      save();
      close();
      render(true);
      notifyChange("Deck details saved.");
    } else if (form.id === "phrases-form") {
      try {
        deck = D.validate({
          ...deck,
          phrases: document
            .querySelector("#phrase-lines")
            .value.split(/\r?\n/)
            .map((s) => s.trim())
            .filter(Boolean),
        });
      } catch (err) {
        document.querySelector("#phrase-error").textContent = err.message;
        return;
      }
      phraseIndex = 0;
      save();
      close();
      render(true);
      notifyChange("Quick phrases saved.");
    }
  });
  document.addEventListener("keydown", (e) => {
    if (
      sheet.open ||
      scanner.enabled ||
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      e.target.closest("input,select,textarea,[contenteditable=true]")
    )
      return;
    if (
      mode === "practice" &&
      !practiceDone &&
      ["ArrowLeft", "ArrowRight"].includes(e.key)
    ) {
      const target = root.querySelector(
        '[data-act="' + (e.key === "ArrowLeft" ? "previous" : "next") + '"]',
      );
      if (target && !target.disabled) {
        e.preventDefault();
        target.click();
      }
    } else if (
      mode === "show" &&
      !focusDisplay &&
      ["ArrowLeft", "ArrowRight"].includes(e.key)
    ) {
      const target = root.querySelector(
        '[data-act="' +
          (e.key === "ArrowLeft" ? "phrase-prev" : "phrase-next") +
          '"]',
      );
      if (target && !target.disabled) {
        e.preventDefault();
        target.click();
      }
    } else if (mode === "show" && focusDisplay && e.key === "Escape") {
      focusDisplay = false;
      render(true);
    }
  });
  render();
  const printStyle = document.createElement("style");
  printStyle.media = "print";
  printStyle.textContent =
    CuePortable.paperStyles +
    " body > :not(#print-deck){display:none!important} #print-deck{display:block!important} html,body{padding:0!important;margin:0!important;background:white!important;min-height:0!important}";
  document.head.append(printStyle);
  window.addEventListener("beforeprint", () => {
    if (printPrepared) return;
    if (sheet.open && sheetContent.querySelector('[name="export-scope"]')) {
      printCards(exportOptions());
      return;
    }
    if (mode === "show") {
      const phrase = currentPhrases()[phraseIndex]?.text;
      printCards({
        scope: "phrases",
        pictures: false,
        phraseIndices: [CuePortable.phrases(deck).indexOf(phrase)],
      });
      return;
    }
    printCards();
  });
  window.addEventListener("afterprint", () => {
    printPrepared = false;
  });
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    navigator.serviceWorker
      .register("./sw.js")
      .then(() => navigator.serviceWorker.ready)
      .then(() => {
        document.querySelector("#offline-status").textContent =
          "App ready offline";
      })
      .catch(() => {
        document.querySelector("#offline-status").textContent =
          "Local workspace";
      });
  }
  if ("speechSynthesis" in window)
    speechSynthesis.addEventListener("voiceschanged", () => {
      const speakButton = root.querySelector('[data-act="speak"]');
      if (mode === "show" && speakButton && localVoices().length) {
        speakButton.disabled = false;
        speakButton.removeAttribute("aria-describedby");
        root.querySelector("#voice-note")?.remove();
      }
    });
  if (new URLSearchParams(location.search).get("switch") === "1") startScan();
})();
