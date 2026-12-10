/* Build printable cards and a self-contained, script-free reader. */
((root, build) => {
  if (typeof module === "object" && module.exports)
    module.exports = build(require("./deck.js"));
  else root.CuePortable = build(root.CueDeck);
})(globalThis, (D) => {
  "use strict";
  const esc = (val) =>
    String(val ?? "").replace(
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
  function phrases(deck) {
    return [
      ...new Set(
        [...deck.cues.map((v) => v.say), ...deck.phrases].filter(Boolean),
      ),
    ];
  }
  function render(deckInput, options = {}, sources = {}) {
    const deck = D.validate(deckInput),
      phraseOnly = options.scope === "phrases",
      pictures = options.pictures !== false;
    const title = phraseOnly ? "My communication cards" : deck.name;
    const quick = phraseOnly
      ? phrases(deck).filter(
          (_, i) =>
            !Array.isArray(options.phraseIndices) ||
            options.phraseIndices.includes(i),
        )
      : deck.phrases;
    const all = [];
    if (!phraseOnly)
      deck.cues.forEach((c, index) => {
        const art = D.choices[c.visual];
        const src = c.photo?.data || sources[c.visual];
        let image = "";
        if (pictures && src) {
          const alt = c.photo?.alt || art.alt;
          image =
            '<img class="paper-art" src="' +
            esc(src) +
            '" alt="' +
            esc(alt) +
            '">';
        } else if (pictures && art.symbol) {
          image =
            '<span class="paper-symbol" role="img" aria-label="' +
            esc(art.name) +
            '">' +
            esc(art.symbol) +
            "</span>";
        }
        const content =
          '<p class="paper-kicker">Step ' +
          (index + 1) +
          " of " +
          deck.cues.length +
          "</p><h2>" +
          esc(c.title) +
          "</h2>" +
          image +
          (c.action && c.action !== c.title
            ? "<p>" + esc(c.action) + "</p>"
            : "") +
          (c.say
            ? '<div class="paper-words"><strong>What I can say</strong><p>' +
              esc(c.say) +
              "</p></div>"
            : "") +
          (c.alternative
            ? '<div class="paper-backup"><strong>If plans change</strong><p>' +
              esc(c.alternative) +
              "</p></div>"
            : "");
        all.push({
          id: "step-" + (index + 1),
          label: "Step " + (index + 1),
          content,
        });
      });
    quick.forEach((value, index) =>
      all.push({
        id: "phrase-" + (index + 1),
        label: "Phrase " + (index + 1),
        content:
          '<p class="paper-kicker">Communication card ' +
          (index + 1) +
          " of " +
          quick.length +
          '</p><h2 class="paper-phrase">' +
          esc(value) +
          "</h2>",
      }),
    );
    const cards = all
      .map(
        (c) =>
          '<article class="paper-card" id="' +
          c.id +
          '">' +
          c.content +
          "</article>",
      )
      .join("");
    return {
      title,
      html:
        '<header class="paper-head"><p>Cue Card Studio</p><h1>' +
        esc(title) +
        "</h1>" +
        (!phraseOnly && deck.note ? "<p>" + esc(deck.note) + "</p>" : "") +
        "</header>" +
        (all.length
          ? '<nav class="paper-nav" aria-label="Jump to a card">' +
            all
              .map((c) => '<a href="#' + c.id + '">' + esc(c.label) + "</a>")
              .join("") +
            '</nav><main class="paper-grid">' +
            cards +
            "</main>"
          : "<p>This deck has no cards in this selection.</p>"),
    };
  }
  const paperStyles = `
    *{box-sizing:border-box}html{font:18px/1.45 system-ui,Arial,sans-serif;color:#173429;background:#f6f6ec}
    body{margin:0;padding:clamp(16px,4vw,55px)}p,h1,h2{margin:0;overflow-wrap:anywhere}.paper-head,.paper-grid,.paper-nav{max-width:68rem;margin-inline:auto}
    .paper-head{margin-bottom:1.5rem}.paper-head>p:first-child,.paper-kicker{font-size:.83rem;font-weight:700;color:#45604f}
    h1{font-size:clamp(2rem,5vw,3.2rem);line-height:1.08;margin:.3rem 0}.paper-nav{display:flex;flex-wrap:wrap;gap:.4rem;margin-bottom:1rem}
    .paper-nav a{padding:.48rem .6rem;color:#174735;background:white;border:1px solid #9baf9e;border-radius:.35rem}.paper-nav a:focus-visible{outline:3px solid #923600}
    .paper-grid{display:grid;gap:1rem;grid-template-columns:repeat(auto-fit,minmax(min(100%,17.5rem),1fr));align-items:start}
    .paper-card{background:#fffff8;border:1px solid #91a595;border-radius:.5rem;padding:1rem;scroll-margin:1rem;min-width:0}
    .paper-card h2{font-size:1.47rem;line-height:1.13;margin:.25rem 0 .55rem}.paper-card p{margin:.25rem 0}
    .paper-art{display:block;width:100%;height:7rem;object-fit:cover;margin:.6rem 0;border-radius:.25rem}.paper-symbol{display:block;font-size:2rem}
    .paper-words,.paper-backup{margin-top:.65rem}.paper-words{padding-top:.55rem;border-top:1px dashed #9cad9e}.paper-card strong{font-size:.83rem}
    .paper-card .paper-phrase{font-size:clamp(1.8rem,3.6vw,3.2rem);line-height:1.16;padding-block:1.2rem}.paper-card:target{outline:3px solid #87512d}.paper-nav a{min-height:44px}
    @page{margin:10mm} @media print{html,body{font:10.5pt/1.3 Arial,sans-serif;background:white;color:#111;padding:0}.paper-head{margin-bottom:4mm}.paper-head h1{font-size:18pt}
    .paper-head>p:first-child,.paper-kicker,.paper-card strong{color:#172b22;font-size:8.3pt}.paper-nav{display:none}.paper-grid{display:block;columns:2;column-gap:5mm}
    .paper-card{display:inline-block;vertical-align:top;width:100%;margin:0 0 4mm;padding:4mm;border:1px dashed #4b5b4e;border-radius:0;background:white;break-inside:avoid;page-break-inside:avoid}
    .paper-card h2{font-size:14pt;margin:1mm 0 2mm}.paper-card .paper-phrase{font-size:17pt;min-height:27mm;display:flex;align-items:center}.paper-art{height:21mm;margin:2mm 0}
    .paper-words,.paper-backup{margin-top:2mm}.paper-card p{margin:1.4mm 0}.paper-card:target{outline:0}.paper-symbol{font-size:15pt}}
  `;
  function portable(deck, options, sources) {
    const embedded = Object.fromEntries(
      Object.entries(sources || {}).filter(
        ([key, value]) =>
          Object.hasOwn(D.choices, key) &&
          typeof value === "string" &&
          /^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/.test(value),
      ),
    );
    const page = render(deck, options, embedded);
    return (
      '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'\">" +
      "<title>" +
      esc(page.title) +
      " · Cue Card Studio</title><style>" +
      paperStyles +
      "</style></head><body>" +
      page.html +
      "</body></html>"
    );
  }
  return { render, portable, paperStyles, phrases };
});
