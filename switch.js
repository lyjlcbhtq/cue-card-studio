/* One physical switch mapped to Space or Enter can operate an entire rehearsal. */
class CueSwitch {
  constructor(workspace, dialog, getDelay, available, startFromHome) {
    this.root = workspace;
    this.dialog = dialog;
    this.getDelay = getDelay;
    this.available = available;
    this.startFromHome = startFromHome;
    this.enabled = false;
    this.paused = false;
    this.index = 0;
    this.timer = null;
    this.hold = null;
    this.consume = false;
    document.addEventListener("keydown", (event) => this.keyDown(event), true);
    document.addEventListener("keyup", (event) => this.keyUp(event), true);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && this.enabled) this.pause();
    });
    window.addEventListener("blur", () => {
      this.clearHold();
      if (this.enabled) this.pause();
    });
    window.addEventListener("beforeprint", () => {
      if (this.enabled) this.pause();
    });
  }
  targets() {
    return [...this.root.querySelectorAll("[data-scan-order]")]
      .filter(
        (node) =>
          !node.disabled && !node.hidden && node.getClientRects().length,
      )
      .sort(
        (a, b) => Number(a.dataset.scanOrder) - Number(b.dataset.scanOrder),
      );
  }
  clearHold() {
    clearTimeout(this.hold);
    this.hold = null;
  }
  update() {
    clearTimeout(this.timer);
    this.root
      .querySelectorAll(".scan-target")
      .forEach((node) => node.classList.remove("scan-target"));
    const state = this.root.querySelector("#scan-state"),
      toggle = this.root.querySelector('[data-act="scan-toggle"]');
    if (!this.enabled || !this.available() || this.dialog.open) {
      if (state) state.textContent = "Off";
      if (toggle) toggle.textContent = "Start scanning";
      return;
    }
    const all = this.targets();
    if (toggle)
      toggle.textContent = this.paused ? "Resume scanning" : "Pause scanning";
    if (this.paused) {
      if (state) state.textContent = "Paused · Space resumes";
      return;
    }
    if (!all.length) return;
    this.index = (this.index + all.length) % all.length;
    const target = all[this.index];
    target.classList.add("scan-target");
    if (state) state.textContent = "Target · " + target.textContent.trim();
    this.timer = setTimeout(() => {
      this.index++;
      this.update();
    }, this.getDelay());
  }
  start() {
    this.enabled = true;
    this.paused = false;
    this.index = 0;
    this.update();
  }
  stop() {
    this.enabled = false;
    this.paused = false;
    this.index = 0;
    this.update();
  }
  pause() {
    this.paused = true;
    this.update();
  }
  resume() {
    this.paused = false;
    this.index = 0;
    this.update();
  }
  afterRender() {
    if (!this.available()) {
      this.stop();
      return;
    }
    this.index = 0;
    this.update();
  }
  keyDown(event) {
    if (this.dialog.open || event.altKey || event.ctrlKey || event.metaKey)
      return;
    if (this.enabled && ["Tab", "Escape"].includes(event.key)) {
      this.pause();
      return;
    }
    if (event.key !== " " && event.key !== "Enter") return;
    if (!this.enabled) {
      const blank =
        event.target === document.body ||
        event.target === document.documentElement ||
        event.target === this.root;
      if (event.key === " " && !event.repeat && blank && !this.hold) {
        this.hold = setTimeout(() => {
          this.consume = true;
          this.hold = null;
          this.startFromHome();
        }, 950);
      }
      return;
    }
    if (
      event.target.closest("input,textarea,select,[contenteditable=true]") ||
      !this.available()
    )
      return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.repeat || this.consume) return;
    this.consume = true;
    if (this.paused) {
      this.resume();
      return;
    }
    const target = this.targets()[this.index];
    if (target) target.click();
  }
  keyUp(event) {
    if (event.key !== " " && event.key !== "Enter") return;
    this.clearHold();
    if (this.consume) {
      event.preventDefault();
      event.stopImmediatePropagation();
      this.consume = false;
    }
  }
}
