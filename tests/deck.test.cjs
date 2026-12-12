const { test } = require("node:test");
const assert = require("node:assert/strict");
const D = require("../deck.js");
const Portable = require("../portable.js");

test("all starting decks round-trip exactly and start independently", () => {
  for (const key of ["library", "parcel", "blank"]) {
    const deck = D.template(key);
    assert.deepEqual(D.decode(D.encode(deck)), deck);
    deck.phrases.push("Mine.");
    assert.ok(!D.template(key).phrases.includes("Mine."));
  }
});
test("the largest permitted photo deck can be reopened after export", () => {
  const deck = D.template();
  const data = "data:image/jpeg;base64,/9j/" + "A".repeat(D.LIMIT.photo - 28);
  deck.cues = Array.from({ length: D.LIMIT.cues }, () => ({
    ...deck.cues[0],
    photo: { alt: "Door", data },
  }));
  const file = D.encode(deck);
  assert.ok(Buffer.byteLength(file) <= D.LIMIT.file);
  assert.equal(D.decode(file).cues.at(-1).photo.data, data);
});

test("reordering a step preserves its complete content", () => {
  const { cues } = D.template(),
    original = cues[1];
  assert.equal(D.move(cues, 1, -1), 0);
  assert.equal(cues[0], original);
  assert.equal(D.move(cues, 0, -1), 0);
  assert.equal(cues.length, 4);
});
test("unsupported, external and malformed data is rejected before replacing a deck", () => {
  assert.throws(() => D.decode('{"format":"cue-card-studio","version":99}'));
  assert.throws(() => D.decode("not json"));
  const deck = D.template();
  deck.cues[0].photo = { data: "https://example.com/private.png", alt: "Door" };
  assert.throws(() => D.encode(deck));
  deck.cues[0].photo = { data: "data:image/png;base64,AAAA", alt: "Door" };
  assert.throws(() => D.encode(deck));
  deck.cues[0].photo = null;
  deck.cues[0].title = " ";
  assert.throws(() => D.encode(deck));
});
test("the selected communication phrase comes first and identical phrases appear once", () => {
  const deck = D.template();
  deck.phrases.push(deck.cues[1].say);
  const out = D.communication(deck, 1);
  assert.equal(out[0].text, deck.cues[1].say);
  assert.equal(new Set(out.map((item) => item.text)).size, out.length);
  assert.equal(D.communication(D.template("blank")).length, 3);
});
test("pasted directions stay verbatim in the action and require a bounded, nonempty list", () => {
  const input =
    "1. Go to the counter. 2. Ask for my parcel.\n• Keep the receipt.";
  assert.deepEqual(
    D.fromDirections(input).map((c) => c.action),
    ["Go to the counter.", "Ask for my parcel.", "Keep the receipt."],
  );
  const long =
    "Please check the printed reference against the collection notice before I sign this receipt.";
  const c = D.fromDirections(long)[0];
  assert.equal(c.action, long);
  assert.ok(c.title.length <= 70);
  assert.throws(() => D.fromDirections(""));
  assert.throws(() => D.fromDirections("a".repeat(261)));
});
test("a words-only export excludes every private deck field, photo and step title", () => {
  const deck = D.template();
  deck.name = "PRIVATE TITLE";
  deck.note = "PRIVATE VISIT";
  deck.cues[0].title = "PRIVATE STEP";
  deck.cues[0].alternative = "PRIVATE PLAN";
  deck.cues[0].action = "PRIVATE NOTE";
  const html = Portable.portable(
    deck,
    { scope: "phrases", pictures: true },
    { arrival: "https://example.com/image.png" },
  );
  assert.ok(!html.includes("PRIVATE"));
  assert.ok(!html.includes("https://example.com"));
  assert.ok(!html.includes("<img"));
  assert.ok(html.includes("My communication cards"));
  assert.ok(html.includes(deck.cues[0].say));
  assert.ok(!html.includes("<script"));
  assert.ok(html.includes("default-src 'none'"));
  const one = Portable.portable(
    deck,
    { scope: "phrases", phraseIndices: [1] },
    {},
  );
  assert.ok(one.includes(deck.cues[1].say));
  assert.ok(!one.includes(deck.cues[0].say));
});
test("full pocket pages escape literal user markup and support a low-ink version", () => {
  const deck = D.template();
  deck.cues[0].title = "<b>My own words</b>";
  const html = Portable.portable(
    deck,
    { scope: "all", pictures: false },
    { arrival: "data:image/webp;base64,UklGRabc" },
  );
  assert.ok(html.includes("&lt;b&gt;My own words&lt;/b&gt;"));
  assert.ok(!html.includes("<img"));
  assert.ok(html.includes("If plans change"));
  assert.ok(Portable.phrases(deck).includes(deck.cues[1].say));
});
