/* Cue Card Studio's portable, versioned data model. Runs in a browser or in Node. */
((root, build) => {
  const api = build();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.CueDeck = api;
})(globalThis, () => {
  "use strict";
  const FORMAT = "cue-card-studio";
  const VERSION = 1;
  const LIMIT = { cues: 24, phrases: 12, file: 19_000_000, photo: 750_000 };
  const choices = {
    arrival: {
      name: "Library entrance",
      alt: "A low brick and cream library with a shaded glass entrance.",
      file: "assets/arrival.webp",
    },
    desk: {
      name: "Help desk",
      alt: "A brass bell on a wooden library help desk.",
      file: "assets/desk.webp",
    },
    book: {
      name: "Library card and books",
      alt: "A teal library card resting on three books.",
      file: "assets/book.webp",
    },
    quiet: {
      name: "Quiet chair",
      alt: "An armchair in a quiet corner beside a sunlit window.",
      file: "assets/quiet.webp",
    },
    door: { name: "Door", symbol: "🚪" },
    parcel: { name: "Parcel", symbol: "📦" },
    note: { name: "Written note", symbol: "📝" },
    time: { name: "Time", symbol: "⏳" },
    bag: { name: "Bag", symbol: "👜" },
    ticket: { name: "Ticket", symbol: "🎟️" },
    speech: { name: "Conversation", symbol: "💬" },
    none: { name: "Text only", symbol: "" },
  };
  const basicPhrases = [
    "Please give me a moment.",
    "Please write it down.",
    "One step at a time, please.",
  ];
  const cue = (title, action, say, alternative, visual) => ({
    title,
    action,
    say,
    alternative,
    visual,
    photo: null,
  });
  function template(key = "library") {
    if (key === "blank")
      return {
        name: "My new deck",
        note: "",
        cues: [],
        phrases: [...basicPhrases],
      };
    if (key === "parcel")
      return {
        name: "Send a parcel",
        note: "A short plan for the post office.",
        cues: [
          cue(
            "Bring the parcel",
            "Take my sealed parcel and the address with me.",
            "Can I send this parcel here?",
            "I can write down the address before I leave.",
            "parcel",
          ),
          cue(
            "Find the counter",
            "Look for the counter or a ticket machine.",
            "Where should I wait?",
            "I can show this card if the queue is confusing.",
            "ticket",
          ),
          cue(
            "Keep the receipt",
            "Put my receipt somewhere I can find it.",
            "Could you show me the tracking number?",
            "I can ask for the information in writing.",
            "note",
          ),
        ],
        phrases: [...basicPhrases],
      };
    if (key !== "library") throw new Error("Unknown starting deck.");
    return {
      name: "Library pickup",
      note: "A visit to collect a book I have on hold.",
      cues: [
        cue(
          "Find the entrance",
          "Look for the main door. I can take a moment before going inside.",
          "Is this the library entrance?",
          "If the door is closed, I can check the hours or come back another day.",
          "arrival",
        ),
        cue(
          "Ask at the desk",
          "Go to the help desk and have my library card ready.",
          "I’m here to pick up a book I have on hold.",
          "If there is a line, I can ask where to wait.",
          "desk",
        ),
        cue(
          "Collect my book",
          "Check the title and keep the due-date slip with the book.",
          "Could you write down the due date?",
          "If the book is not ready, I can ask when to return.",
          "book",
        ),
        cue(
          "Choose a quiet moment",
          "I can sit for a moment or go straight to the exit.",
          "Is there somewhere quiet I can sit?",
          "I can leave now and use a quiet place I know.",
          "quiet",
        ),
      ],
      phrases: [...basicPhrases],
    };
  }
  function text(value, max, label, required = false) {
    if (typeof value !== "string" || value.length > max)
      throw new Error(label + " is missing or too long.");
    const trimmed = value
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
      .trim();
    if (required && !trimmed)
      throw new Error("Enter " + label.toLowerCase() + ".");
    return trimmed;
  }
  function photo(value) {
    if (value == null) return null;
    if (
      typeof value !== "object" ||
      typeof value.data !== "string" ||
      value.data.length > LIMIT.photo ||
      !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(
        value.data,
      )
    ) {
      throw new Error(
        "A photo must be a small embedded JPEG, PNG or WebP image.",
      );
    }
    const payload = value.data.split(",")[1];
    const matches =
      (value.data.startsWith("data:image/jpeg;") &&
        payload.startsWith("/9j/")) ||
      (value.data.startsWith("data:image/png;") &&
        payload.startsWith("iVBORw0KGgo")) ||
      (value.data.startsWith("data:image/webp;") &&
        payload.startsWith("UklGR"));
    if (!matches)
      throw new Error("A photo has an unrecognized image signature.");
    return {
      data: value.data,
      alt: text(value.alt ?? "", 160, "Photo description", true),
    };
  }
  function validateCue(raw) {
    if (!raw || typeof raw !== "object" || !Object.hasOwn(choices, raw.visual))
      throw new Error("Choose a visual cue.");
    return {
      title: text(raw.title, 70, "Step title", true),
      action: text(raw.action, 260, "Step instructions"),
      say: text(raw.say, 170, "Communication phrase"),
      alternative: text(raw.alternative, 260, "Backup plan"),
      visual: raw.visual,
      photo: photo(raw.photo),
    };
  }
  function validate(raw) {
    if (
      !raw ||
      !Array.isArray(raw.cues) ||
      raw.cues.length > LIMIT.cues ||
      !Array.isArray(raw.phrases) ||
      raw.phrases.length > LIMIT.phrases
    ) {
      throw new Error("A deck supports up to 24 steps and 12 quick phrases.");
    }
    return {
      name: text(raw.name, 70, "Deck name", true),
      note: text(raw.note ?? "", 180, "Deck description"),
      cues: raw.cues.map(validateCue),
      phrases: raw.phrases.map((v) => text(v, 170, "Quick phrase", true)),
    };
  }
  function encode(deck) {
    return JSON.stringify(
      { format: FORMAT, version: VERSION, deck: validate(deck) },
      null,
      2,
    );
  }
  function decode(contents) {
    if (typeof contents !== "string" || contents.length > LIMIT.file)
      throw new Error("Choose a deck file up to " + LIMIT.file / 1e6 + " MB.");
    let packet;
    try {
      packet = JSON.parse(contents);
    } catch {
      throw new Error("This file is not valid deck JSON.");
    }
    if (packet?.format !== FORMAT || packet.version !== VERSION)
      throw new Error("This deck format or version is unsupported.");
    return validate(packet.deck);
  }
  function move(items, index, direction) {
    const dest = index + direction;
    if (
      !Number.isInteger(index) ||
      ![-1, 1].includes(direction) ||
      dest < 0 ||
      dest >= items.length ||
      index < 0 ||
      index >= items.length
    )
      return index;
    [items[index], items[dest]] = [items[dest], items[index]];
    return dest;
  }
  function communication(deck, index = 0) {
    const result = [];
    if (deck.cues[index]?.say)
      result.push({
        text: deck.cues[index].say,
        label: deck.cues[index].title,
      });
    for (const value of deck.phrases)
      if (!result.some((item) => item.text === value)) {
        result.push({ text: value, label: "Quick phrase" });
      }
    return result;
  }
  function filename(deck) {
    return (
      deck.name
        .replace(/[^a-z0-9\p{L}]+/giu, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 60) || "my-deck"
    ).toLowerCase();
  }
  function fromDirections(raw) {
    if (typeof raw !== "string" || raw.length > 8000)
      throw new Error("Paste no more than 8,000 characters.");
    const split = raw.replace(/(?:^|\s)(\d{1,2}[.)])(?=\s+\S)/g, "\n$1");
    const lines = split
      .split(/\r?\n/)
      .map((s) => s.replace(/^\s*(?:[-*•●]|\d{1,2}[.)])\s+/, "").trim())
      .filter(Boolean);
    if (!lines.length) throw new Error("Paste at least one instruction.");
    if (lines.length > LIMIT.cues)
      throw new Error("Choose up to 24 instructions at a time.");
    return lines.map((value) => {
      if (value.length > 260)
        throw new Error(
          "One instruction is longer than 260 characters. Split it onto two lines.",
        );
      const shortened =
        value.length > 70
          ? value.slice(0, 67).replace(/\s+\S*$/, "") + "…"
          : value;
      return cue(shortened, value, "", "", "none");
    });
  }
  return {
    FORMAT,
    VERSION,
    LIMIT,
    choices,
    template,
    validateCue,
    validate,
    encode,
    decode,
    move,
    communication,
    filename,
    fromDirections,
  };
});
