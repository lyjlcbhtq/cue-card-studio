const { test } = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const D = require("../deck.js");

function studio(saved = true) {
  const handlers = {};
  const nodes = new Map();
  const querySelector = (id) => {
    if (!nodes.has(id)) nodes.set(id, {
      dataset: {}, classList: { toggle() {} }, querySelector, focus() {},
      addEventListener: (type, fn) => { handlers[type] = fn; },
    });
    return nodes.get(id);
  };
  const storage = {
    raw: saved ? JSON.stringify({ document: D.encode(D.template("parcel")) }) : null,
    getItem() { return this.raw; },
    setItem(key, raw) {
      if (this.full) throw new Error("Quota exceeded");
      this.raw = raw;
    },
    removeItem() {
      if (this.denied) throw new Error("Storage denied");
      this.raw = null;
    },
  };
  const document = {
    ...querySelector("document"), querySelectorAll: () => [], documentElement: { dataset: {} },
    head: { append() {} }, body: querySelector("body"), createElement: () => ({}),
  };
  const context = {
    document, window: { CueDeck: D, addEventListener: document.addEventListener },
    CueSwitch: class { afterRender() {} }, CuePortable: {}, navigator: {},
    localStorage: storage, location: { search: "" }, URLSearchParams,
    setTimeout() {}, clearTimeout() {},
    FormData: class extends Map { constructor(form) { super(form.fields); } },
  };
  vm.runInNewContext(fs.readFileSync(require.resolve("../app.js"), "utf8"), context);
  return {
    storage, get: id => querySelector("#" + id).textContent,
    change: (pref, checked) => handlers.change({target: { dataset: { pref }, checked }}),
    rename: name => handlers.submit({
      preventDefault() {},
      target: { id: "details-form", fields: [["name", name], ["note", ""]] },
    }),
  };
}

test("an unsuccessful update keeps the previous backup and reports unsaved edits", () => {
  const app = studio();
  const prior = app.storage.raw;
  app.storage.full = true;
  app.rename("Changed name");
  assert.equal(app.storage.raw, prior);
  assert.match(app.get("storage-status"), /unsaved/i);
  assert.match(app.get("toast"), /export|download/i);
  app.storage.full = false;
  app.change("contrast", true);
  assert.equal(D.decode(JSON.parse(app.storage.raw).document).name, "Changed name");
  assert.equal(app.get("storage-status"), "Saved in this browser");
});

test("a different tab's update or removal stops stale saves", () => {
  for (const raw of [null, JSON.stringify({ document: D.encode(D.template("blank")) })]) {
    const app = studio();
    app.storage.raw = raw;
    app.rename("Stale edit");
    assert.equal(app.storage.raw, raw);
    assert.match(app.get("toast"), /another tab/i);
  }
});

test("failed opt-out does not silently resume writes", () => {
  const app = studio();
  const prior = app.storage.raw;
  app.storage.denied = true;
  app.change("remember", false);
  assert.match(app.get("storage-status"), /remov/i);
  app.rename("Private change");
  assert.equal(app.storage.raw, prior);
  app.storage.denied = false;
  app.change("remember", false);
  assert.equal(app.storage.raw, null);
  assert.equal(app.get("storage-status"), "This tab only");
});

test("a failed first opt-in can be retried", () => {
  const app = studio(false);
  app.storage.full = true;
  app.change("remember", true);
  assert.match(app.get("storage-status"), /unsaved/i);
  app.storage.full = false;
  app.change("remember", true);
  assert.equal(app.get("storage-status"), "Saved in this browser");
});
