const { test } = require("node:test");
const assert = require("node:assert/strict");
const D = require("../deck.js");

test("all starting decks round-trip exactly and start independently", () => {
  for (const key of ["library", "parcel", "blank"]) {
    const deck = D.template(key);
    assert.deepEqual(D.decode(D.encode(deck)), deck);
    deck.phrases.push("Mine.");
    assert.ok(!D.template(key).phrases.includes("Mine."));
  }
});
test("reordering a step preserves its complete content", () => {
  const { cues } = D.template(), original = cues[1];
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
  assert.equal(new Set(out.map(item => item.text)).size, out.length);
  assert.equal(D.communication(D.template("blank")).length, 3);
});
