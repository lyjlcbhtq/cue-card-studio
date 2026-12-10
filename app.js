(() => {
  "use strict";
  const D = window.CueDeck;
  const root = document.querySelector("#workspace");
  const sheet = document.querySelector("#sheet");
  const sheetContent = document.querySelector("#sheet-content");
  const storeKey = "cue-card-studio.saved.v1";
  const defaultPrefs = { remember: false, large: false, contrast: false, reduce: false, delay: 2800, voice: "" };
  const delays = [1500, 2800, 4500, 6500];
  let prefs = { ...defaultPrefs };
  let deck = D.template(), selected = 0, mode = "plan", phraseIndex = 0, reveal = false;
  let showReturn = "plan", restoreFocus = null, draftPhoto = null, photoBusy = false;
  let toastTimer, undo = null;
  let practiceDone = false, focusDisplay = false;
  try {
    const saved = localStorage.getItem(storeKey);
    if (saved) {
      const record = JSON.parse(saved);
      deck = D.decode(record.document);
      prefs = { ...defaultPrefs, ...record.prefs, remember: true };
    }
  } catch { /* Storage availability varies on private devices. The sample works in memory. */ }
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const mark = (g) => '<span class="glyph" aria-hidden="true">' + g + '</span>';
  const button = (act, label, style = "button", attrs = "") => '<button type="button" class="' + style + '" data-act="' + act + '" ' + attrs + '>' + label + '</button>';
  const number = value => String(value).padStart(2, "0");
  const step = () => deck.cues[selected];
  const currentPhrases = () => D.communication(deck, selected);
  const idFocus = id => { const item = document.getElementById(id); if (item) item.focus({ preventScroll: true }); };
  const scanner = new CueSwitch(root, sheet, () => prefs.delay, () => mode==="practice" || mode==="show", startScan);
  function startScan() {
    if (!deck.cues.length && !deck.phrases.length) {notify("Add a step or phrase before starting a switch session.");return;}
    if (sheet.open) close();
    if (mode==="plan") {practiceDone=false;changeMode(deck.cues.length?"practice":"show");}
    scanner.start();
    announce("Switch scanning started. Press Space or Enter to select the outlined control.");
  }
  function scanBar() {
    return '<section class="scan-bar" aria-label="One-switch controls"><div><strong>One-switch scan</strong><span id="scan-state">Off</span></div><div class="scan-actions">'+
      button("scan-speed",(prefs.delay/1000)+" s per target","button secondary",'data-scan-order="70" aria-label="Change scan speed"')+
      button("scan-toggle","Start scanning","button secondary",'data-scan-order="80"')+'</div></section>';
  }
  function localVoices() {
    return ("speechSynthesis" in window ? speechSynthesis.getVoices() : []).filter(v=>v.localService);
  }
  function speak() {
    const cards=currentPhrases(), phrase=cards[phraseIndex], voices=localVoices();
    if(!phrase || !voices.length) {notify("No local reading voice is available on this device.");return;}
    const voice=voices.find(v=>v.voiceURI===prefs.voice) || voices.find(v=>v.lang.toLowerCase().startsWith(navigator.language.slice(0,2).toLowerCase())) || voices[0];
    const utterance=new SpeechSynthesisUtterance(phrase.text);utterance.voice=voice;utterance.lang=voice.lang;
    utterance.onerror=e=>{if(e.error!=="interrupted" && e.error!=="canceled")notify("The device voice could not read this card.");};
    speechSynthesis.cancel();speechSynthesis.speak(utterance);
  }
  function announce(message) {
    const node = document.querySelector("#announcement");
    node.textContent = "";
    setTimeout(() => { node.textContent = message; }, 25);
  }
  function notify(message) {
    const node = document.querySelector("#toast");
    node.textContent = message; node.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { node.hidden = true; }, 4200);
    announce(message);
  }
  function save() {
    if (!prefs.remember) return;
    try { localStorage.setItem(storeKey, JSON.stringify({ document: D.encode(deck), prefs })); }
    catch {
      prefs.remember = false;
      try { localStorage.removeItem(storeKey); } catch {}
      notify("Device storage is full or unavailable. Keep this tab open or export your deck.");
    }
    status();
  }
  function status() {
    document.querySelector("#storage-status").textContent = prefs.remember ? "Saved in this browser" : "This tab only";
    document.documentElement.dataset.large = String(prefs.large);
    document.documentElement.dataset.contrast = String(prefs.contrast);
    document.documentElement.dataset.reduce = String(prefs.reduce);
  }
  function visual(item, className = "") {
    if (!item) return "";
    const v = D.choices[item.visual];
    if (item.photo) return '<img class="cue-image ' + className + '" src="' + esc(item.photo.data) + '" alt="' + esc(item.photo.alt) + '">';
    if (v.file) return '<img class="cue-image ' + className + '" src="' + v.file + '" alt="' + esc(v.alt) + '">';
    return '<div class="cue-symbol ' + className + '" role="img" aria-label="' + esc(v.name) + '"><span aria-hidden="true">' + (v.symbol || "Aa") + '</span></div>';
  }
  function render(focus = false) {
    for (const node of document.querySelectorAll(".modes button")) {
      if (node.dataset.act === mode) node.setAttribute("aria-current", "page");
      else node.removeAttribute("aria-current");
    }
    root.dataset.mode = mode;
    if (mode === "plan") root.innerHTML = planView();
    if (mode === "practice") root.innerHTML = practiceView();
    if (mode === "show") root.innerHTML = showView();
    document.body.classList.toggle("focus-display",mode==="show" && focusDisplay);
    scanner.afterRender();
    status();
    if (focus) root.focus({ preventScroll: true });
  }
  function planView() {
    const item = step();
    const heading = '<div class="workspace-heading"><div><button class="deck-switch" type="button" data-act="library">' + mark("▤") + ' My decks ' + mark("⌄") + '</button><h1>' + esc(deck.name) + '</h1>' +
      (deck.note ? '<p class="deck-note">' + esc(deck.note) + '</p>' : '') + '</div><div class="heading-actions">' +
      button("export", mark("⇩") + " Take it with me", "button secondary") +
      button("practice", mark("▶") + " Practice deck", "button primary", item ? "" : "disabled") + '</div></div>';
    const preview = item ? '<div class="preview-frame">' + visual(item, "hero-image") + '</div><div class="preview-copy"><div class="line-label"><span class="line"></span> Step ' + number(selected+1) + ' of ' + number(deck.cues.length) +
      '</div><h3>' + esc(item.title) + '</h3>' + (item.action ? '<p>' + esc(item.action) + '</p>' : "") +
      (item.say ? '<div class="say-line">' + mark("“") + '<span>' + esc(item.say) + '</span></div>' : "") + '</div>'
      : '<div class="empty"><h3>What happens first?</h3><p>Add one step in your own words. You can add more later.</p>' + button("add", "Add my first step", "button primary") + '</div>';
    const rows = deck.cues.map((c, i) => '<li><button type="button" class="sequence-row' + (i===selected ? " chosen" : "") + '" data-act="select" data-index="' + i +
      '" id="row-' + i + '" ' + (i===selected ? 'aria-current="step"' : '') + '><span class="step-num">' + number(i+1) + '</span><span class="row-thumb" aria-hidden="true">' +
      visual(c) + '</span><span class="row-name">' + esc(c.title) + '</span><span class="row-arrow" aria-hidden="true">›</span></button></li>').join("");
    return heading + '<div class="plan-grid"><section class="preview panel" aria-labelledby="preview-title"><div class="panel-bar"><h2 id="preview-title">Cue preview</h2>' +
      (item ? button("edit", mark("✎") + " Edit step", "text-button") : "") + '</div>' + preview + '</section>' +
      '<div class="right-stack"><section class="sequence panel" aria-labelledby="sequence-title"><div class="panel-bar"><h2 id="sequence-title">Your sequence</h2><span class="count">' + deck.cues.length + ' steps</span></div>' +
      '<ol class="sequence-list">' + rows + '</ol><div class="sequence-actions">' + button("add", mark("+") + " Add step", "button add-step", deck.cues.length >= D.LIMIT.cues ? "disabled" : "") +
      (item ? button("organize", "Reorder or remove", "text-button") : "") + '</div></section>' +
      '<section class="quick panel" aria-labelledby="quick-title"><div class="panel-bar"><h2 id="quick-title">Quick phrases</h2>' + button("phrases", "Edit", "text-button") +
      '</div><p>Show these at any point in your visit.</p><div class="quick-list">' +
      deck.phrases.map((v,i) => button("quick", "“" + esc(v) + "”", "phrase-chip", 'data-index="'+i+'"')).join("") + '</div></section></div></div>';
  }
  function practiceView() {
    const c=step();
    if (!c) return '<div class="empty panel"><h1>Add a step to practice</h1>' + button("plan", "Back to plan", "button primary") + '</div>';
    if(practiceDone) return '<section class="finish panel"><span class="finish-mark" aria-hidden="true">✓</span><div class="line-label">'+esc(deck.name)+'</div><h1>Practice complete</h1><p>You reached the end of your '+deck.cues.length+' steps. You can repeat the deck or keep a communication card ready.</p><div class="heading-actions">'+
      button("restart","Practice again","button primary",'data-scan-order="10"')+button("show","Show a card","button secondary",'data-scan-order="20"')+button("plan","Back to plan","text-button",'data-scan-order="60"')+'</div></section>'+scanBar();
    return '<div class="mode-heading"><div><div class="line-label">Practice deck</div><h1>'+esc(deck.name)+'</h1></div>'+button("plan","Back to plan","button secondary",'data-scan-order="60"')+'</div>' +
      '<section class="practice-card panel"><div class="practice-image">'+visual(c)+'</div><div class="practice-copy"><div class="line-label">Step '+number(selected+1)+' of '+number(deck.cues.length)+'</div><h2>'+esc(c.title)+'</h2><p>'+esc(c.action)+'</p>'+
      (c.say ? button("step-phrase",mark("“")+" Show what I can say","button secondary",'data-scan-order="20"') : "") +
      (c.alternative ? button("backup",(reveal?"Hide":"Show")+" backup plan","text-button", 'data-scan-order="30" aria-expanded="'+reveal+'"') : "")+
      (reveal && c.alternative ? '<div class="backup"><strong>If plans change</strong><p>'+esc(c.alternative)+'</p></div>' : "")+
      '</div></section><div class="practice-controls">'+button("previous",mark("←")+" Previous","button secondary",'data-scan-order="40" '+(selected===0?"disabled":""))+
      button("next",selected===deck.cues.length-1?"Finish practice "+mark("✓"):"Next step "+mark("→"),"button primary",'data-scan-order="10"')+'</div>'+scanBar();
  }
  function showView() {
    const cards=currentPhrases(), item=cards[phraseIndex];
    if (!item) return '<div class="empty panel"><h1>Add a phrase to show</h1><p>Write a quick phrase or add words to a step.</p>'+button("phrases","Edit quick phrases","button primary")+'</div>';
    const voices=localVoices();
    return '<div class="mode-heading"><div><div class="line-label">Communication card</div><h1>Show a card</h1></div>'+button("return",showReturn==="practice"?"Back to practice":"Back to plan","button secondary",'data-scan-order="50"')+'</div>'+
      '<article class="communication"><div class="comm-label"><span>'+esc(item.label)+'</span><span>'+number(phraseIndex+1)+' / '+number(cards.length)+'</span></div><h2>'+esc(item.text)+'</h2></article>'+
      '<div class="show-tools"><div class="voice-actions">'+button("speak",mark("♪")+" Read aloud","button secondary",'data-scan-order="30" '+(voices.length?"":'disabled aria-describedby="voice-note"'))+
      button("focus",focusDisplay?"Exit large display":"Large display","button secondary",'data-scan-order="40"')+'</div><div class="practice-controls">'+
      button("phrase-prev",mark("←")+" Previous card","button secondary",'data-scan-order="20" '+(phraseIndex===0?"disabled":""))+
      button("phrase-next","Next card "+mark("→"),"button primary",'data-scan-order="10" '+(phraseIndex===cards.length-1?"disabled":""))+'</div></div>'+
      (voices.length?'':'<p class="voice-note" id="voice-note">Read aloud requires a local device voice.</p>')+scanBar();
  }
  function modal(title, content) {
    if(scanner.enabled) scanner.pause();
    if (!sheet.open) restoreFocus=document.activeElement;
    sheetContent.innerHTML='<div class="sheet-head"><h2 id="sheet-title">'+esc(title)+'</h2>'+button("close","×","close-button",'aria-label="Close dialog"')+'</div>'+content;
    if (!sheet.open) sheet.showModal();
    const target=sheetContent.querySelector("[data-initial]") || sheetContent.querySelector("button");
    target?.focus({ preventScroll:true });
  }
  function close() { if (sheet.open) sheet.close(); }
  sheet.addEventListener("close", () => {
    if (restoreFocus?.isConnected) restoreFocus.focus({preventScroll:true});
    else root.focus({preventScroll:true});
    draftPhoto=null;photoBusy=false;
    const speed=root.querySelector('[data-act="scan-speed"]');
    if(speed)speed.textContent=(prefs.delay/1000)+" s per target";
  });
  function input(label,name,value,max,area=false,required=false) {
    const attr=' name="'+name+'" id="'+name+'" maxlength="'+max+'" '+(required?'required ':'')+'';
    return '<label class="field" for="'+name+'"><span>'+label+'</span>'+
      (area?'<textarea'+attr+' rows="2">'+esc(value)+'</textarea>':'<input'+attr+' value="'+esc(value)+'">')+'</label>';
  }
  function editStep(isNew) {
    const v=isNew?{title:"",action:"",say:"",alternative:"",visual:"none",photo:null}:step();
    if (!v) return;
    draftPhoto=v.photo;
    modal(isNew?"Add a step":"Edit step",'<form id="edit-form" data-new="'+isNew+'">'+
      input("Step title","title",v.title,70,false,true)+input("What I can do","action",v.action,260,true)+
      input("What I can say","say",v.say,170)+input("If plans change","alternative",v.alternative,260,true)+
      '<label class="field" for="visual"><span>Visual cue</span><select id="visual" name="visual">'+Object.entries(D.choices).map(([k,c])=>'<option value="'+k+'" '+(k===v.visual?"selected":"")+'>'+esc(c.name)+'</option>').join("")+'</select></label>'+
      '<details class="photo-details" '+(v.photo?"open":"")+'><summary>Use my own photo</summary><p>The image stays on this device. Describe what matters in it.</p><label class="field" for="photo-file"><span>Choose a photo</span><input type="file" accept="image/png,image/jpeg,image/webp" id="photo-file"></label>'+
      input("Photo description","photo-alt",v.photo?.alt??"",160)+'<p id="photo-status">'+(v.photo?"A personal photo is attached.":"")+'</p>'+button("remove-photo","Remove photo","text-button",v.photo?"":"hidden")+'</details>'+
      '<p class="form-error" role="alert" id="edit-error"></p><div class="sheet-actions">'+button("close","Cancel","button secondary")+'<button type="submit" class="button primary">Save step</button></div></form>');
    idFocus("title");
  }
  async function importPhoto(file) {
    if (!file) return;
    const statusNode=document.querySelector("#photo-status");photoBusy=true;
    try {
      if (!["image/jpeg","image/png","image/webp"].includes(file.type) || file.size>12_000_000) throw new Error("Choose a JPEG, PNG or WebP under 12 MB.");
      const url=URL.createObjectURL(file);
      try {
        const image=new Image();image.src=url;await image.decode();
        if (image.width*image.height>50_000_000) throw new Error("Choose a smaller photo.");
        const factor=Math.min(1,880/Math.max(image.width,image.height));
        const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(image.width*factor));canvas.height=Math.max(1,Math.round(image.height*factor));
        const ctx=canvas.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
        let data=canvas.toDataURL("image/jpeg",.78);
        if (data.length>D.LIMIT.photo) data=canvas.toDataURL("image/jpeg",.5);
        if(data.length>D.LIMIT.photo) throw new Error("This photo is too large to store in a deck.");
        if (!sheet.open || !statusNode.isConnected) return;
        draftPhoto={data,alt:""};statusNode.textContent="Photo attached. Add its description.";
        sheetContent.querySelector('[data-act="remove-photo"]').hidden=false;
      } finally {URL.revokeObjectURL(url);}
    } catch(e) { if(statusNode?.isConnected) statusNode.textContent=e.message || "The photo could not be opened."; }
    finally {photoBusy=false;}
  }
  function editDeck() {
    modal("Deck details",'<form id="details-form">'+input("Deck name","name",deck.name,70,false,true)+input("Short description","note",deck.note,180,true)+
      '<div class="sheet-actions">'+button("close","Cancel","button secondary")+'<button class="button primary" type="submit">Save details</button></div></form>');idFocus("name");
  }
  function phrases() {
    modal("Edit quick phrases",'<form id="phrases-form"><p>Write one phrase per line. You can add up to twelve.</p><label class="field" for="phrase-lines"><span>My phrases</span><textarea id="phrase-lines" rows="7" maxlength="2100">'+esc(deck.phrases.join("\n"))+
      '</textarea></label><p class="form-error" id="phrase-error" role="alert"></p><div class="sheet-actions">'+button("close","Cancel","button secondary")+'<button class="button primary" type="submit">Save phrases</button></div></form>');idFocus("phrase-lines");
  }
  function library() {
    modal("My decks",'<p>Your current deck is <strong>'+esc(deck.name)+'</strong>.</p><div class="sheet-menu">'+button("details","Rename this deck","menu-row")+
      button("start-library","Start a library pickup deck","menu-row")+button("start-parcel","Start a post office deck","menu-row")+button("start-blank","Start an empty deck","menu-row")+
      '<label class="file-label menu-row">Open a deck file<input type="file" id="import-file" accept=".json,application/json"></label></div><p id="import-error" class="form-error" role="alert"></p>');
  }
  let pendingDeck=null;
  function confirmReplacement(next) {
    pendingDeck=next;
    modal("Open a different deck?",'<p>This replaces the current workspace. You can save your current deck first.</p><div class="sheet-actions">'+
      button("download","Save current file","button secondary")+button("replace","Open "+esc(next.name),"button primary")+'</div>');
  }
  async function loadFile(file) {
    if (!file) return;
    try {if (file.size>D.LIMIT.file) throw new Error("Choose a deck file under 12 MB.");confirmReplacement(D.decode(await file.text()));}
    catch(e) { const node=document.querySelector("#import-error");if(node)node.textContent=e.message; }
  }
  function organize() {
    if (!step()) return;
    modal("Reorder or remove",'<p>Selected step <strong>'+esc(step().title)+'</strong>.</p><div class="sheet-menu">'+
      button("earlier",mark("↑")+" Move one step earlier","menu-row",selected===0?"disabled":"")+
      button("later",mark("↓")+" Move one step later","menu-row",selected===deck.cues.length-1?"disabled":"")+
      button("remove","Remove this step","menu-row danger")+'</div>');
  }
  function access() {
    const check=(key,label,sub)=>'<label class="setting"><span><strong>'+label+'</strong><small>'+sub+'</small></span><input type="checkbox" data-pref="'+key+'" '+(prefs[key]?"checked":"")+'></label>';
    const voices=localVoices();
    modal("Privacy & access",'<div class="access-scan"><h3>One-switch practice</h3><p>Press Space or Enter when your choice has the dashed outline. Tab or Escape pauses the scan.</p>'+
      '<label class="field" for="scan-delay"><span>Time on each target</span><select id="scan-delay">'+delays.map(v=>'<option value="'+v+'" '+(v===prefs.delay?"selected":"")+'>'+v/1000+' seconds</option>').join("")+'</select></label>'+
      button("start-scan","Start a switch session","button primary")+'<a class="switch-link" href="?switch=1">Switch-ready opening link</a><small>From a fresh tab, you can also hold Space for one second.</small></div>'+
      '<div class="settings">'+check("large","Larger text","Increase text size throughout the studio.")+
      check("contrast","Higher contrast","Strengthen borders and foreground colors.")+check("reduce","Reduce motion","Use immediate changes between views.")+
      check("remember","Remember in this browser","Off by default. Turning this off removes the saved browser copy.")+
      '</div>'+(voices.length?'<label class="field voice-setting" for="voice-choice"><span>Local reading voice</span><select id="voice-choice"><option value="">Device default</option>'+
        voices.map(v=>'<option value="'+esc(v.voiceURI)+'" '+(v.voiceURI===prefs.voice?"selected":"")+'>'+esc(v.name)+' · '+esc(v.lang)+'</option>').join("")+'</select></label>':'')+
      '<p>Decks and photos stay on this device. A downloaded file can be shared by its owner.</p><div class="sheet-actions">'+button("close","Done","button primary")+'</div>');
  }
  function download(blob,name) {
    const url=URL.createObjectURL(blob),link=document.createElement("a");link.href=url;link.download=name;
    document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  function exportMenu() {
    modal("Take it with me",'<p>Save an editable copy of your deck for another visit.</p><div class="sheet-menu">'+button("download","Download editable deck (.json)","menu-row")+'</div>');
  }
  function changeMode(next) {
    if(next==="practice" && !step()) { notify("Add a step before practicing.");return; }
    if(next==="show" && mode!=="show") {showReturn=mode;phraseIndex=0;}
    if(next!=="show")focusDisplay=false;
    if(mode==="plan" && next==="practice")practiceDone=false;
    if(next!=="show" && "speechSynthesis" in window)speechSynthesis.cancel();
    mode=next;reveal=false;render(true);window.scrollTo({top:0,behavior:"instant"});
  }
  function act(action,node) {
    if(action==="start-scan"){startScan();return;}
    if(action==="scan-toggle"){if(!scanner.enabled)scanner.start();else if(scanner.paused)scanner.resume();else scanner.pause();return;}
    if(action==="scan-speed"){prefs.delay=delays[(delays.indexOf(prefs.delay)+1)%delays.length];save();render();announce("Scan interval "+prefs.delay/1000+" seconds.");return;}
    if(action==="speak"){speak();return;}
    if(action==="focus"){focusDisplay=!focusDisplay;render(true);window.scrollTo({top:0,behavior:"instant"});return;}
    if(action==="restart"){selected=0;practiceDone=false;reveal=false;render(true);return;}
    if (["plan","practice","show"].includes(action)) {changeMode(action);return;}
    if (action==="select") {selected=Number(node.dataset.index);render();idFocus("row-"+selected);return;}
    if (action==="edit" || action==="add") {editStep(action==="add");return;}
    if (action==="close") {close();return;}
    if (action==="access") {access();return;}
    if (action==="export") {exportMenu();return;}
    if (action==="library") {library();return;}
    if (action==="details") {editDeck();return;}
    if (action==="phrases") {phrases();return;}
    if (action==="organize") {organize();return;}
    if (action.startsWith("start-")) {confirmReplacement(D.template(action.slice(6)));return;}
    if (action==="replace" && pendingDeck) {deck=pendingDeck;pendingDeck=null;selected=0;phraseIndex=0;undo=null;mode="plan";close();save();render(true);notify("Deck opened.");return;}
    if (action==="earlier"||action==="later") {selected=D.move(deck.cues,selected,action==="earlier"?-1:1);save();render();organize();announce("Moved to step "+(selected+1)+".");return;}
    if (action==="remove") {undo={at:selected,step:deck.cues.splice(selected,1)[0]};selected=Math.max(0,Math.min(selected,deck.cues.length-1));save();render();modal("Step removed",'<p>'+esc(undo.step.title)+'</p><div class="sheet-actions">'+button("undo","Undo removal","button secondary")+button("close","Done","button primary")+'</div>');return;}
    if(action==="undo"&&undo){deck.cues.splice(undo.at,0,undo.step);selected=undo.at;undo=null;save();close();render(true);notify("Step restored.");return;}
    if(action==="remove-photo"){draftPhoto=null;node.hidden=true;document.querySelector("#photo-file").value="";document.querySelector("#photo-status").textContent="Photo removed.";return;}
    if(action==="download"){download(new Blob([D.encode(deck)],{type:"application/json"}),D.filename(deck)+".cue.json");notify("Editable deck downloaded.");return;}
    if(action==="quick"){const phrase=deck.phrases[Number(node.dataset.index)];changeMode("show");phraseIndex=currentPhrases().findIndex(c=>c.text===phrase);render(true);return;}
    if(action==="step-phrase"){changeMode("show");return;}
    if(action==="return"){changeMode(showReturn);return;}
    if(action==="backup"){reveal=!reveal;render();root.querySelector('[data-act="backup"]')?.focus();return;}
    if(action==="previous" || action==="next"){
      if(action==="next" && selected===deck.cues.length-1){practiceDone=true;render(true);notify("Practice complete.");return;}
      selected=Math.max(0,Math.min(deck.cues.length-1,selected+(action==="next"?1:-1)));reveal=false;render(true);announce("Step "+(selected+1)+". "+step().title);return;
    }
    if(action==="phrase-prev" || action==="phrase-next"){phraseIndex=Math.max(0,Math.min(currentPhrases().length-1,phraseIndex+(action==="phrase-next"?1:-1)));render(true);announce(currentPhrases()[phraseIndex].text);}
  }
  document.addEventListener("click",e=>{const node=e.target.closest("[data-act]");if(node&&!node.disabled){e.preventDefault();act(node.dataset.act,node);}});
  document.addEventListener("change",e=>{
    if(e.target.id==="scan-delay"){const value=Number(e.target.value);if(delays.includes(value)){prefs.delay=value;save();}return;}
    if(e.target.id==="voice-choice"){prefs.voice=e.target.value;save();return;}
    if(e.target.id==="photo-file") {importPhoto(e.target.files[0]);return;}
    if(e.target.id==="import-file") {loadFile(e.target.files[0]);return;}
    const key=e.target.dataset.pref;
    if(!Object.hasOwn(defaultPrefs,key))return;
    prefs[key]=e.target.checked;
    if(key==="remember"&&!prefs.remember) {try{localStorage.removeItem(storeKey);}catch{}}
    save();status();
  });
  document.addEventListener("submit",e=>{
    const form=e.target;e.preventDefault();
    if(form.id==="edit-form"){
      try{
        if(photoBusy)throw new Error("Wait for the photo to finish loading.");
        const f=new FormData(form);
        const c=D.validateCue({...Object.fromEntries(f),photo:draftPhoto?{data:draftPhoto.data,alt:f.get("photo-alt")}:null});
        if(form.dataset.new==="true"){if(deck.cues.length>=D.LIMIT.cues)throw new Error("This deck already has 24 steps.");selected=deck.cues.length;deck.cues.push(c);}
        else deck.cues[selected]=c;
      }catch(err){document.querySelector("#edit-error").textContent=err.message;return;}
      save();close();render(true);notify("Step saved.");
    }else if(form.id==="details-form"){
      const f=new FormData(form);deck=D.validate({...deck,name:f.get("name"),note:f.get("note")});save();close();render(true);notify("Deck details saved.");
    }else if(form.id==="phrases-form"){
      try{deck=D.validate({...deck,phrases:document.querySelector("#phrase-lines").value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean)});}
      catch(err){document.querySelector("#phrase-error").textContent=err.message;return;}
      phraseIndex=0;save();close();render(true);notify("Quick phrases saved.");
    }
  });
  document.addEventListener("keydown",e=>{
    if(sheet.open || scanner.enabled || e.altKey || e.ctrlKey || e.metaKey || e.target.closest("input,select,textarea,[contenteditable=true]"))return;
    if(mode==="practice" && !practiceDone && ["ArrowLeft","ArrowRight"].includes(e.key)){
      const target=root.querySelector('[data-act="'+(e.key==="ArrowLeft"?"previous":"next")+'"]');
      if(target && !target.disabled){e.preventDefault();target.click();}
    }else if(mode==="show" && ["ArrowLeft","ArrowRight"].includes(e.key)){
      const target=root.querySelector('[data-act="'+(e.key==="ArrowLeft"?"phrase-prev":"phrase-next")+'"]');
      if(target && !target.disabled){e.preventDefault();target.click();}
    }else if(mode==="show" && focusDisplay && e.key==="Escape"){focusDisplay=false;render(true);}
  });
  render();
  if("speechSynthesis" in window)speechSynthesis.addEventListener("voiceschanged",()=>{if(mode==="show" && !scanner.enabled && !sheet.open)render();});
  if(new URLSearchParams(location.search).get("switch")==="1")startScan();
})();
