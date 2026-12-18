{
  const CATS = window.CATEGORIES || [];
  const RAW = (window.PHOTOS || []).map((p, i) => ({ ...p, id: i, ar: p.w && p.h ? p.w / p.h : 9 / 16 }));
  const $ = s => document.querySelector(s);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fine = matchMedia("(pointer: fine)").matches;
  const canVT = !!document.startViewTransition && !reduce;
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const ROOT = "";
  const abs = src => /^(https?:|data:|\/)/.test(src) ? src : ROOT + src;
  const size = (src, n) => abs(src);
  const label = p => (p.text || p.place) + ", " + p.year;

  try {
    const q = new URLSearchParams(location.search);
    if (q.has("notrack")) localStorage.setItem("umami.disabled", "1");
    if (q.has("track")) localStorage.removeItem("umami.disabled");
    if (q.has("notrack") || q.has("track")) {
      q.delete("notrack"); q.delete("track"); const rest = q.toString();
      history.replaceState(history.state, "", location.pathname + (rest ? "?" + rest : "") + location.hash);
    }
  } catch (e) {}
  const statsOff = () => { try { return !!localStorage.getItem("umami.disabled"); } catch (e) { return false; } };

  let human = false;
  const sendView = (n = 0) => { if (window.umami) { try { umami.track(); } catch (e) {} } else if (n < 40) setTimeout(() => sendView(n + 1), 250); };
  const HUMAN = ["pointermove", "pointerdown", "wheel", "touchstart", "keydown"];
  const onHuman = e => {
    if (!e.isTrusted || human) return;
    human = true; HUMAN.forEach(t => removeEventListener(t, onHuman, true));
    if (!navigator.webdriver && !statsOff()) sendView();
  };
  HUMAN.forEach(t => addEventListener(t, onHuman, { capture: true, passive: true }));
  const track = (name, data) => { if (!human || navigator.webdriver || statsOff()) return; try { if (window.umami) umami.track(name, data); } catch (e) {} };
  const photoName = p => String(p.src).split("/").pop().replace(/\.[a-z0-9]+$/i, "");

  document.addEventListener("click", e => {
    const a = e.target.closest('a[href^="http"], a[href^="mailto:"]'); if (!a) return;
    track(a.protocol === "mailto:" ? "Email link" : "Outbound link", { url: a.protocol === "mailto:" ? "email" : a.hostname });
  }, true);

  addEventListener("touchstart", () => {}, { passive: true });

  const SFX = (() => {
    const AC = window.AudioContext || window.webkitAudioContext;

    const SRC = window.SOUNDS || {};
    if (!AC) return { play() {} };
    const raw = {}, bufs = {}, ready = {};
    let ctx = null;
    const bytes = b64 => { const s = atob(b64), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a.buffer; };
    Object.entries(SRC).forEach(([k, b64]) => { try { raw[k] = Promise.resolve(bytes(b64)); } catch (e) {} });
    const unlock = () => {
      if (!ctx) {
        try { ctx = new AC(); } catch (e) { return; }
        Object.keys(raw).forEach(k => {
          ready[k] = raw[k].then(b => b && new Promise(res => ctx.decodeAudioData(b.slice(0), d => { bufs[k] = d; res(); }, () => res())));
        });
      }
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
    };
    addEventListener("pointerdown", unlock, { capture: true, passive: true });
    addEventListener("keydown", unlock, { capture: true });
    const start = (k, vol) => {
      try {
        const s = ctx.createBufferSource(), g = ctx.createGain();
        s.buffer = bufs[k]; g.gain.value = vol;
        s.connect(g); g.connect(ctx.destination); s.start();
      } catch (e) {}
    };
    const last = {};
    return {
      play(k, vol = 1) {
        if (!ctx) return;

        const now = performance.now();
        if (now - (last[k] || -1e9) < 50) return;
        last[k] = now;
        if (bufs[k]) { start(k, vol); return; }

        const t = performance.now();
        if (ready[k]) ready[k].then(() => { if (bufs[k] && performance.now() - t < 250) start(k, vol); });
      },
    };
  })();

  document.querySelectorAll("#yr, .yr").forEach(el => { el.textContent = new Date().getFullYear(); });

  addEventListener("load", () => {
    document.querySelectorAll("#about img").forEach(i => { if (i.src && i.decode) i.decode().catch(() => {}); });
  });

  const ab = $("#about"), abBack = $("#abBack");

  const cover = () => document.documentElement.classList.toggle("covered", [$("#about"), $("#ov"), $("#lb")].some(el => el && !el.hidden && !el.classList.contains("out")));
  const unfade = () => { if ($("#about").hidden && $("#ov").hidden) document.documentElement.classList.remove("fade"); };
  let abPushed = false, abTimer = 0;

  const showAbout = animate => {
    if (!ab.hidden && !ab.classList.contains("out")) return;
    clearTimeout(abTimer);
    ab.classList.remove("out", "in");
    ab.hidden = false; ab.scrollTop = 0;
    document.documentElement.classList.add("lock");
    if (animate && !reduce) { void ab.offsetWidth; ab.classList.add("in"); abTimer = setTimeout(() => ab.classList.remove("in"), 700); document.documentElement.classList.add("fade"); }
    cover();
    ab.focus({ preventScroll: true });
  };
  const hideAbout = () => {
    if (ab.hidden) return;
    clearTimeout(abTimer);
    const done = () => { ab.hidden = true; ab.classList.remove("out", "in"); document.documentElement.classList.remove("lock"); cover(); unfade(); };
    if (reduce) { done(); return; }
    ab.classList.remove("in"); ab.classList.add("out"); cover();
    abTimer = setTimeout(done, 420);
  };

  document.querySelectorAll('a[href="#about"]').forEach(a => a.addEventListener("click", () => { if (ab.hidden) { SFX.play("open"); track("About open"); } }));
  const closeAbout = () => {
    if (!ab.hidden) SFX.play("close");
    if (abPushed) { abPushed = false; history.back(); return; }
    try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {}
    hideAbout();
  };
  addEventListener("hashchange", () => {
    if (location.hash === "#about") { abPushed = true; showAbout(true); } else hideAbout();
  });
  if (location.hash === "#about") showAbout(false);
  abBack.addEventListener("click", closeAbout);
  addEventListener("keydown", e => { if (e.key === "Escape" && !ab.hidden && lbHidden()) closeAbout(); });
  const lbHidden = () => $("#lb").hidden;

  const copyBtn = $("#copyMail"), copyNote = $("#copyNote");
  let copyTimer = 0;
  if (copyBtn) copyBtn.addEventListener("click", () => {
    const note = (text, ok) => {
      clearTimeout(copyTimer);
      copyNote.textContent = text; copyNote.classList.add("on"); copyBtn.classList.toggle("copied", ok);
      copyTimer = setTimeout(() => { copyNote.classList.remove("on"); copyBtn.classList.remove("copied"); }, 2400);
    };
    const fallback = () => {
      const r = document.createRange(); r.selectNodeContents(copyBtn.querySelector(".mail-text"));
      const s = getSelection(); s.removeAllRanges(); s.addRange(r);
      note("Email selected, copy it", false);
    };
    try { navigator.clipboard.writeText(copyBtn.dataset.mail).then(() => { note("Email copied", true); SFX.play("copied"); }, fallback); } catch (e) { fallback(); }
    track("Email copy");
  });

  const awp = RAW.find(p => p.award);
  if (awp) {
    const box = $("#awPhoto"), img = box.querySelector("img");
    img.src = size(awp.src, 1200); img.alt = label(awp);
    box.querySelector("figcaption").innerHTML = `<span>${esc(awp.text || awp.place)}</span><span>${esc(awp.year)}</span>`;
    box.style.setProperty("--ar", awp.ar);
    box.hidden = false; $("#award").classList.add("has-photo");
  }

  const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const ORDER = shuffle(RAW);
  const used = new Set(["all", ...RAW.flatMap(p => p.genres || [])]);
  const GENRES = (window.GENRES || []).filter(g => used.has(g.id));
  if (!GENRES.some(g => g.id === "all")) GENRES.unshift({ id: "all", title: "All", note: "" });
  let genre = "all", ALL = ORDER;

  const card = (p, i) => {
    const src = size(p.src, 1600);
    const load = i < 2 ? `loading="eager" fetchpriority="high"` : `loading="lazy"`;
    return `<figure class="card${p.ar > 1 ? " wide" : ""}" data-id="${p.id}"${p.note ? ` data-note="${esc(p.note)}"` : ""} style="--ar:${p.ar}">
      <button class="ph" type="button" aria-label="Open ${esc(label(p))}">
        <img src="${esc(src)}" alt="${esc(label(p))}" ${load} decoding="async" onload="this.classList.add('ld')">
      </button>
      <figcaption><span>${esc(p.text || p.place)}${p.award ? ' <b class="aw">IPPA 2025</b>' : ""}</span><span>${esc(p.year)}</span></figcaption>
    </figure>`;
  };

  const feed = $("#feed"), stack = $("#stack");
  const io = "IntersectionObserver" in window ? new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    e.target.classList.add("in"); io.unobserve(e.target);
  }), { rootMargin: "0px 0px -10% 0px", threshold: .06 }) : null;
  const foot = $("#contact");
  if (foot) {
    const fio = io && new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { foot.classList.add("in"); fio.disconnect(); } });
    fio ? fio.observe(foot) : foot.classList.add("in");
  }

  const render = () => {
    ALL = genre === "all" ? ORDER : ORDER.filter(p => (p.genres || []).includes(genre));
    stack.innerHTML = ALL.map(card).join("");
    stack.querySelectorAll(".card").forEach(c => io ? io.observe(c) : c.classList.add("in"));
    tags.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.g === genre)));
    const g = GENRES.find(x => x.id === genre) || {};
    $("#curTitle").textContent = g.title || ""; curNote.textContent = noteNow = g.note || "";
    checkNote();
  };

  const curNote = $("#curNote");
  let noteNow = "", noteTimer = 0, noteRaf = 0;
  const checkNote = () => {
    noteRaf = 0;
    const g = GENRES.find(x => x.id === genre) || {}, mid = innerHeight / 2;
    let t = g.note || "";
    for (const c of stack.querySelectorAll(".card[data-note]")) {
      const r = c.getBoundingClientRect();
      if (r.top <= mid && r.bottom >= mid) { t = c.dataset.note; break; }
    }
    if (t === noteNow) return;
    noteNow = t;
    clearTimeout(noteTimer);
    if (reduce) { curNote.textContent = t; return; }
    curNote.classList.add("sw");
    noteTimer = setTimeout(() => { curNote.textContent = noteNow; curNote.classList.remove("sw"); }, 200);
  };
  const queueNote = () => { if (!noteRaf) noteRaf = requestAnimationFrame(checkNote); };
  addEventListener("scroll", queueNote, { passive: true });
  addEventListener("resize", queueNote);

  const tags = $("#tags");
  tags.innerHTML = GENRES.map(g =>
    `<button type="button" data-g="${esc(g.id)}" aria-pressed="false">${esc(g.title)}</button>`).join("");
  let swapTimer = 0;
  tags.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b || b.dataset.g === genre) return;
    genre = b.dataset.g;
    SFX.play("step");
    track("Genre", { genre: b.textContent });
    if (reduce) { render(); scrollTo(0, 0); return; }
    clearTimeout(swapTimer);
    stack.classList.add("swap");
    swapTimer = setTimeout(() => { render(); scrollTo({ top: 0 }); stack.classList.remove("swap"); }, 220);
  });
  render();

  feed.addEventListener("click", e => {
    const c = e.target.closest(".card"); if (!c) return;
    LIST = ALL; lbThumb = null;
    open(ALL.findIndex(p => p.id === +c.dataset.id), c.querySelector("img"));
  });

  let kbI = -1, kbAt = 0;
  addEventListener("keydown", e => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (!$("#lb").hidden || !$("#about").hidden || !$("#ov").hidden) return;
    if (e.target.closest && e.target.closest("input, textarea, select, [contenteditable]")) return;
    const cards = [...stack.querySelectorAll(".card")]; if (!cards.length) return;
    const ih = innerHeight, y = scrollY;
    const stop = c => { const r = c.getBoundingClientRect(); return y + r.top - (r.height <= ih ? (ih - r.height) / 2 : 16); };
    const dir = e.key === "ArrowDown" ? 1 : -1;
    let i;
    if (performance.now() - kbAt < 700 && cards[kbI]) i = kbI + dir;
    else if (dir > 0) i = cards.findIndex(c => stop(c) > y + 2);
    else i = cards.findLastIndex(c => stop(c) < y - 2);
    e.preventDefault();
    if (i < 0 || i >= cards.length) {
      if (dir > 0) scrollTo({ top: document.documentElement.scrollHeight, behavior: reduce ? "auto" : "smooth" });
      else scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
      kbI = -1; return;
    }
    kbI = i; kbAt = performance.now();
    scrollTo({ top: Math.max(0, stop(cards[i])), behavior: reduce ? "auto" : "smooth" });
  });

  const lb = $("#lb"), lbImg = $("#lbImg");

  let lbI = 0, LIST = ALL, lbThumb = null, lbClosed = null;

  let curAt = null;
  const thumb = id => lbThumb ? lbThumb(id) : feed.querySelector(`.card[data-id="${id}"] img`);

  const stage = $("#lbStage");
  const fit = () => {
    const p = LIST[lbI]; if (!p || lb.hidden) return;
    const W = stage.clientWidth, H = stage.clientHeight;
    const w = Math.min(W, H * p.ar);
    lbImg.style.width = Math.round(w) + "px";
    lbImg.style.height = Math.round(w / p.ar) + "px";
  };
  addEventListener("resize", fit);

  if (window.ResizeObserver) new ResizeObserver(() => fit()).observe(stage);

  const fill = low => {
    const p = LIST[lbI], i = lbI;

    $("#lbCap").textContent = (p.text ? p.text + " · " : "") + p.place + ", " + p.year + (p.award ? " · IPPA 2025, Honorable Mention" : "");
    $("#lbNum").textContent = `${lbI + 1} / ${LIST.length}`;
    fit();
    lbImg.alt = label(p);
    lbImg.src = low || size(p.src, 1600);
    const hi = new Image();
    hi.onload = () => { if (lbI === i && !lb.hidden) lbImg.src = hi.src; };
    hi.src = size(p.src, 2400);
    const next = LIST[(lbI + 1) % LIST.length]; if (next) new Image().src = size(next.src, 1600);
  };
  function morph(a, b, change) {
    if (!canVT || !a) { change(); return null; }
    a.style.viewTransitionName = "hero";
    const vt = document.startViewTransition(() => { a.style.viewTransitionName = ""; change(); if (b) b.style.viewTransitionName = "hero"; });
    vt.ready.catch(() => {}); vt.updateCallbackDone.catch(() => {});
    vt.finished.catch(() => {}).finally(() => { if (b) b.style.viewTransitionName = ""; });
    return vt;
  }
  function open(i, t) {
    if (i >= 0) SFX.play("open");
    if (i < 0) return;
    lbI = i;
    track("Photo open", { photo: photoName(LIST[i]) });
    const low = t && t.complete && t.naturalWidth ? t.currentSrc || t.src : "";

    const root = document.documentElement;
    root.classList.add("vt-grab");
    const vt = morph(t, lbImg, () => { lb.hidden = false; root.classList.add("lock"); cover(); fill(low); });
    if (vt) vt.finished.catch(() => {}).finally(() => root.classList.remove("vt-grab")); else root.classList.remove("vt-grab");
    lb.focus({ preventScroll: true });
  }

  const onScreen = el => {
    if (!el || el.closest(".pre")) return false;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    const w = Math.min(r.right, innerWidth) - Math.max(r.left, 0), h = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0);
    return w > 0 && h > 0 && w * h >= r.width * r.height * .6;
  };
  let closing = false;
  function close() {
    if (closing) return;
    SFX.play("close");
    const t = thumb(LIST[lbI].id);
    const done = () => {
      lb.hidden = true; closing = false; lb.classList.remove("out");
      if (lbClosed) lbClosed(); else document.documentElement.classList.remove("lock");
      cover();
    };

    const root = document.documentElement;

    const land = () => {
      if (!curAt) return;
      const { x, y, c } = curAt(), scope = ov.hidden ? document : ov;
      const at = sel => [...scope.querySelectorAll(sel)].some(e => {
        if (e.closest("[hidden]") || (scope === document && e.closest("#ov"))) return false;
        const r = e.getBoundingClientRect();
        return r.width > 0 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
      });
      if (scope === document && at(".ph")) { root.style.cursor = "none"; c.classList.add("on"); }
      else if (at("a,button,.ov-t")) root.style.cursor = "pointer";
    };
    if (onScreen(t)) {
      const vt = morph(lbImg, t, () => { done(); land(); });
      if (vt) vt.finished.catch(() => {}).finally(() => { root.style.cursor = ""; });
      return;
    }
    if (reduce || !lb.animate) { done(); return; }
    closing = true; lb.classList.add("out"); cover();
    const a = lb.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, easing: "ease", fill: "forwards" });
    a.onfinish = () => { done(); a.cancel(); };
  }
  const step = d => {
    lbI = (lbI + d + LIST.length) % LIST.length;
    track("Photo browse", { photo: photoName(LIST[lbI]) });
    const t = thumb(LIST[lbI].id);
    fill(t && t.complete && t.naturalWidth ? t.currentSrc || t.src : "");
  };

  const go = d => {
    SFX.play("step");
    step(d);
    if (!reduce && lbImg.animate) lbImg.animate([{ opacity: .35 }, { opacity: 1 }], { duration: 240, easing: "ease-out" });
  };
  $("#lbPrev").onclick = () => go(-1);
  $("#lbNext").onclick = () => go(1);
  $("#lbClose").onclick = close;
  let dragged = false;
  $("#lbStage").addEventListener("click", e => { if (dragged) { dragged = false; return; } if (e.target === e.currentTarget) close(); });
  addEventListener("keydown", e => {
    if (lb.hidden) return;
    if (e.key === "Escape") { close(); e.stopImmediatePropagation(); }
    if (e.key === "ArrowRight") go(1);
    if (e.key === "ArrowLeft") go(-1);
  });

  lbImg.draggable = false;
  let drag = null;
  const setX = (x, o, ease) => {
    lbImg.style.transition = ease ? `transform ${ease}, opacity ${ease}` : "none";
    lbImg.style.transform = x ? `translateX(${x}px)` : "";
    lbImg.style.opacity = o === 1 ? "" : o;
  };
  stage.addEventListener("pointerdown", e => {
    if (!e.isPrimary || e.button !== 0 || (drag && drag.busy)) return;
    const t = performance.now();
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, v: 0, lx: e.clientX, lt: t, on: false };
    dragged = false;
  });
  stage.addEventListener("pointermove", e => {
    if (!drag || drag.busy || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    if (!drag.on) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(e.clientY - drag.y)) return;
      drag.on = true;
      stage.classList.add("grabbing");
      try { stage.setPointerCapture(e.pointerId); } catch (err) {}
    }
    const t = performance.now();
    if (t > drag.lt) { drag.v = (e.clientX - drag.lx) / (t - drag.lt); drag.lx = e.clientX; drag.lt = t; }
    drag.dx = dx;
    setX(dx, 1 - Math.min(Math.abs(dx) / stage.clientWidth, 1) * .5);
  });
  const endDrag = e => {
    if (!drag || drag.busy || e.pointerId !== drag.id) return;
    const d = drag;
    stage.classList.remove("grabbing");
    if (!d.on) { drag = null; return; }
    dragged = true;
    const w = stage.clientWidth, dir = d.dx < 0 ? 1 : -1;
    const fresh = performance.now() - d.lt < 100;
    const flick = fresh && Math.abs(d.dx) > 30 && Math.abs(d.v) > .45 && Math.sign(d.v) === Math.sign(d.dx);
    if (e.type === "pointercancel" || !(Math.abs(d.dx) > w * .2 || flick)) {
      setX(0, 1, ".3s cubic-bezier(.2,.8,.2,1)"); drag = null; return;
    }
    if (reduce) { step(dir); setX(0, 1); drag = null; return; }
    d.busy = true;
    setX(-dir * w, 0, ".2s cubic-bezier(.4,0,1,1)");
    setTimeout(() => {
      step(dir);
      setX(dir * w * .25, 0);
      void lbImg.offsetWidth;
      setX(0, 1, ".32s cubic-bezier(0,0,.2,1)");
      drag = null;
    }, 200);
  };
  stage.addEventListener("pointerup", endDrag);
  stage.addEventListener("pointercancel", endDrag);

  const ov = $("#ov"), ovField = $("#ovField");
  const OVL = ORDER;
  let tiles = [], W = 0, H = 0, vw = 0, vh = 0, tw = 0, th = 0;
  let fx = 0, fy = 0, tx = 0, ty = 0;
  let ovRaf = 0, ovLast = 0, ovPushed = false, ovTimer = 0, ovPaused = false, ovBorn = 0;
  let dragOv = null, ovMoved = false, hovEl = null;
  const flatT = 1;

  const nativeOv = !fine;
  if (nativeOv) ov.classList.add("native");
  const syncNative = () => { tx = fx = flatPad; ty = fy = flatTop - ov.scrollTop; };

  let PX = 0, PY = 0, flatCols = 0, flatTop = 0, flatPad = 0, flatH = 0, flatGlide = false, flatShift = 0;

  const FLAT_TEST_COPIES = 1;
  const FLAT_CAP = 40;

  let ovMode = "stack";
  try { ovMode = localStorage.getItem("ovMode") === "rows" ? "rows" : "stack"; } catch (e) {}
  const ovModeBox = $("#ovMode");
  const markMode = () => ovModeBox && ovModeBox.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.mode === ovMode)));
  if (ovModeBox) {
    markMode();
    ovModeBox.addEventListener("click", e => {
      const b = e.target.closest("button[data-mode]");
      if (!b || b.dataset.mode === ovMode) return;
      ovMode = b.dataset.mode; markMode(); SFX.play("step");
      try { localStorage.setItem("ovMode", ovMode); } catch (err) {}
      layout(); firstDone = true;
      tiles.forEach(t => { t.shown = true; t.el.classList.remove("pre"); });
      if (nativeOv) ov.scrollTop = 0;
      ty = flatTop; clampFlat(); fx = tx; fy = ty; paint(); wake();
    });
  }
  const tileAt = (x, y) => {
    const uy = y - fy;
    for (const t of tiles) if (x >= t.x && x <= t.x + t.w && uy >= t.y && uy <= t.y + t.h) return t;
    return null;
  };
  const layout = () => {
    vw = innerWidth; vh = innerHeight;

    flatPad = Math.max(16, vw * .03);
    flatCols = vw < 641 ? 2 : 4;
    const gap = Math.round(Math.max(16, vw * .025));
    tw = Math.floor((vw - 2 * flatPad - (flatCols - 1) * gap) / flatCols);
    th = Math.round(tw * 16 / 9);
    PX = tw + gap; PY = th + gap + FLAT_CAP;
    flatShift = Math.round(PY * .14);
    flatTop = flatPad + 72;
    const n = OVL.length, list = [];
    for (let k = 0; k < n * FLAT_TEST_COPIES; k++) list.push(OVL[k % n]);
    flatH = 0; tiles = [];
    const hh = Math.round(tw * 9 / 16);

    if (ovMode === "rows" && vw >= 641) {

      const ROW_COLS = 5;
      const h = (vw - 2 * flatPad) * 288 / (ROW_COLS * 162 + (ROW_COLS - 1) * 13);
      const cw = h * 9 / 16, hw = h * 16 / 9, cg = h * 13 / 288;
      const rest = list.slice();
      let y = 0;
      while (rest.length) {
        let free = ROW_COLS, x = flatPad;
        for (;;) {
          const k = rest.findIndex(p => (p.ar > 1 ? 3 : 1) <= free);
          if (k < 0) break;
          const p = rest.splice(k, 1)[0], wide = p.ar > 1;
          tiles.push({ p, id: p.id, x, y, w: wide ? hw : cw, h });
          x += (wide ? hw : cw) + cg; free -= wide ? 3 : 1;
        }
        y += h + FLAT_CAP + gap;
      }
      flatH = y - gap;
    } else {

      const cells = []; let half = null;
      for (const p of list) {
        if (p.ar > 1) {
          if (half) { half.push(p); half = null; } else cells.push(half = [p]);
        } else cells.push([p]);
      }
      cells.forEach((cell, k) => {
        const c = k % flatCols, r = Math.floor(k / flatCols);
        const x = flatPad + c * PX, y = r * PY + (c % 2 ? flatShift : 0);
        cell.forEach((p, i) => {
          const wide = p.ar > 1;
          tiles.push({ p, id: p.id, x, y: wide && i ? y + th - hh : y, w: tw, h: wide ? hh : th });
        });
        flatH = Math.max(flatH, y + PY - gap);
      });
    }

    if (nativeOv) { ovField.style.top = flatTop + "px"; ovField.style.height = (flatH + flatPad) + "px"; }
    ovField.style.setProperty("--tw", tw + "px"); ovField.style.setProperty("--th", th + "px");
    ovField.innerHTML = tiles.map(t =>
      `<button class="ov-t${reduce ? "" : " pre"}" type="button" data-id="${t.id}" aria-label="Open ${esc(label(t.p))}" style="width:${t.w}px;height:${t.h}px;transform:translate3d(${t.x}px,${t.y}px,0)">` +
      `<span><img alt="" decoding="async" draggable="false"></span>` +
      `<figcaption><span>${esc(t.p.text || t.p.place)}${t.p.award ? ' <b class="aw">IPPA 2025</b>' : ""}</span><span>${esc(t.p.year)}</span></figcaption></button>`).join("");
    [...ovField.children].forEach((el, k) => { tiles[k].el = el; tiles[k].img = el.querySelector("img"); });
  };

  let flatSince = 0, firstDone = false;
  const load = t => {
    if (t.src) return;

    t.src = abs(t.p.src);
    const img = t.img;
    const ready = () => { t.ok = true; wake(); };
    img.onload = () => { if (img.decode) img.decode().then(ready, ready); else ready(); };
    img.onerror = ready;
    img.src = t.src;
  };
  const show = (t, d) => {
    t.shown = true;
    if (reduce) return;
    t.el.style.setProperty("--rd", Math.max(0, d).toFixed(3) + "s");
    t.el.classList.remove("pre"); t.el.classList.add("rv");
    setTimeout(() => t.el.classList.remove("rv"), (Math.max(0, d) + 1.8) * 1000);
  };
  const revealFlat = () => { flatSince = performance.now(); firstDone = false; setTimeout(wake, 950); };

  const clampFlat = () => {
    tx = flatPad;
    const low = vh - flatPad - flatH;
    ty = low >= flatTop ? flatTop : Math.min(flatTop, Math.max(low, ty));
  };
  const ovTitle = $("#ov-h");
  const paint = () => {

    if (!nativeOv) {
      if (ovTitle) ovTitle.style.transform = `translate3d(0,${Math.min(0, fy - flatTop).toFixed(1)}px,0)`;
      ovField.style.transform = `translate3d(0,${fy.toFixed(1)}px,0)`;
    }
    const top = -fy, bottom = vh - fy;
    for (const t of tiles) if (t.y + t.h > top - vh && t.y < bottom + 2 * vh) load(t);
    const inView = t => t.y < bottom - 30 && t.y + t.h > top;
    if (!firstDone) {
      const first = tiles.filter(inView);
      if (!first.every(t => t.ok) && performance.now() - flatSince < 900) return;
      firstDone = true;
      first.forEach(t => show(t, (t.x - flatPad) / vw * .28 + (t.y + fy - flatTop) / vh * .55));
    }
    for (const t of tiles) if (!t.shown && t.ok && inView(t)) show(t, (t.x - flatPad) / vw * .12);
  };
  const tick = now => {
    ovRaf = 0;
    if (ov.hidden || ovPaused) return;
    if (nativeOv) { syncNative(); paint(); return; }
    const dt = Math.min(64, now - (ovLast || now)); ovLast = now;

    if (flatT) clampFlat();

    const k = reduce || (flatT && !flatGlide) ? 1 : 1 - Math.exp(-dt / (flatT ? 160 : dragOv ? 90 : 110));
    if (flatGlide && Math.abs(ty - fy) < .5) flatGlide = false;
    fx += (tx - fx) * k; fy += (ty - fy) * k;
    paint();
    if (Math.abs(tx - fx) > .1 || Math.abs(ty - fy) > .1 || dragOv) ovRaf = requestAnimationFrame(tick);
    else ovLast = 0;
  };
  const wake = () => { if (!ovRaf && !ov.hidden && !ovPaused) ovRaf = requestAnimationFrame(tick); };

  const showOv = animate => {
    if (!ov.hidden && !ov.classList.contains("out")) return;
    clearTimeout(ovTimer);
    ov.classList.remove("out", "in");
    ov.hidden = false; ovPaused = false;
    document.documentElement.classList.add("lock");
    layout();
    if (nativeOv) ov.scrollTop = 0;
    if (flatT) { tx = fx = flatPad; ty = fy = flatTop; } else { tx = fx = Math.round(vw / 2 - tw / 2); ty = fy = Math.round(vh / 2 - th / 2); }
    if (flatT) revealFlat();
    paint();
    ovBorn = animate && !reduce ? performance.now() : 0;
    if (animate && !reduce) { void ov.offsetWidth; ov.classList.add("in"); ovTimer = setTimeout(() => ov.classList.remove("in"), 1600); document.documentElement.classList.add("fade"); }
    cover();
    wake();
    ov.focus({ preventScroll: true });
  };
  const hideOv = () => {
    if (ov.hidden) return;
    clearTimeout(ovTimer);
    const done = () => { ov.hidden = true; ov.classList.remove("out", "in"); ovField.innerHTML = ""; tiles = []; hovEl = null; if (ab.hidden) document.documentElement.classList.remove("lock"); cover(); unfade(); };
    if (reduce) { done(); return; }
    ov.classList.remove("in"); ov.classList.add("out"); cover();
    ovTimer = setTimeout(done, 420);
  };
  $("#ovOpen").addEventListener("click", () => { if (ov.hidden) { SFX.play("open"); track("All photos open"); } });
  const closeOv = () => {
    if (!ov.hidden) SFX.play("close");
    if (ovPushed) { ovPushed = false; history.back(); return; }
    try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {}
    hideOv();
  };
  addEventListener("hashchange", () => {
    if (location.hash === "#all") { ovPushed = true; showOv(true); } else hideOv();
  });
  if (location.hash === "#all") showOv(false);
  $("#ovClose").addEventListener("click", closeOv);
  ov.classList.add("flat");
  addEventListener("keydown", e => { if (e.key === "Escape" && !ov.hidden && lb.hidden) closeOv(); });
  addEventListener("resize", () => {
    if (ov.hidden) return;
    if (innerWidth !== vw) {
      layout(); firstDone = true;
      tiles.forEach(t => { t.shown = true; t.el.classList.remove("pre"); });
    } else vh = innerHeight;
    if (nativeOv) syncNative(); else { clampFlat(); fx = tx; fy = ty; }
    paint(); wake();
  });
  ov.addEventListener("scroll", () => { if (nativeOv && !ov.hidden) { syncNative(); paint(); } }, { passive: true });

  ov.addEventListener("wheel", e => {
    if (!lb.hidden || nativeOv) return;
    e.preventDefault();
    const m = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? vh : 1;
    const dy = e.deltaY * m;
    flatGlide = false;
    ty -= dy; wake();
  }, { passive: false });

  ov.addEventListener("pointerdown", e => {
    if (nativeOv || !e.isPrimary || e.pointerType === "mouse" || e.target.closest(".ov-close, .ov-mode")) return;
    dragOv = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: tx, sy: ty, vx: 0, vy: 0, lx: e.clientX, ly: e.clientY, lt: performance.now() };
    ovMoved = false; flatGlide = false; wake();
  });
  ov.addEventListener("pointermove", e => {
    if (!dragOv || e.pointerId !== dragOv.id) return;
    const dx = e.clientX - dragOv.x, dy = e.clientY - dragOv.y;
    if (!ovMoved && Math.hypot(dx, dy) < 8) return;
    ovMoved = true;
    const t = performance.now();
    if (t > dragOv.lt) { dragOv.vx = (e.clientX - dragOv.lx) / (t - dragOv.lt); dragOv.vy = (e.clientY - dragOv.ly) / (t - dragOv.lt); dragOv.lx = e.clientX; dragOv.ly = e.clientY; dragOv.lt = t; }
    ty = dragOv.sy + dy; ov.classList.add("dragging");
  });
  const endOv = e => {
    if (!dragOv || e.pointerId !== dragOv.id) return;
    if (ovMoved && performance.now() - dragOv.lt < 100 && e.pointerType !== "mouse") { ty += dragOv.vy * 420; flatGlide = true; }
    ov.classList.remove("dragging");
    dragOv = null; wake();
  };
  ov.addEventListener("pointerup", endOv);
  ov.addEventListener("pointercancel", endOv);

  let pickTimer = 0;
  const pick = el => { if (el) el.classList.add("pick"); };
  const unpick = () => { clearTimeout(pickTimer); pickTimer = setTimeout(() => ovField.querySelectorAll(".pick").forEach(el => el.classList.remove("pick")), 750); };
  const nearestTile = id => {
    let best = null, bd = Infinity;
    for (const t of tiles) {
      if (t.id !== id || t.empty) continue;
      const r = t.el.getBoundingClientRect(), d = Math.hypot(r.left + r.width / 2 - vw / 2, r.top + r.height / 2 - vh / 2);
      if (d < bd) { bd = d; best = t.el; }
    }
    pick(best);
    return best && best.querySelector("img");
  };
  ovField.addEventListener("click", e => {

    const hit = e.detail ? tileAt(e.clientX, e.clientY) : null;
    const t = hit ? hit.el : (e.detail ? null : e.target.closest(".ov-t"));
    if (!t || ovMoved) { ovMoved = false; return; }
    const id = +t.dataset.id;
    LIST = OVL; lbThumb = nearestTile;
    lbClosed = () => { ovPaused = false; lbThumb = null; lbClosed = null; LIST = ALL; hovEl = null; unpick(); ov.focus({ preventScroll: true }); wake(); };
    ovPaused = true; clearTimeout(pickTimer); pick(t);
    open(OVL.findIndex(p => p.id === id), t.querySelector("img"));
  });

  if (fine && !reduce) {
    const c = $("#cur"); let x = -200, y = -200, cx = x, cy = y;
    curAt = () => ({ x, y, c });
    addEventListener("pointermove", e => { x = e.clientX; y = e.clientY; c.classList.toggle("on", !!e.target.closest(".ph") && lb.hidden); });
    const loop = () => { cx += (x - cx) * .2; cy += (y - cy) * .2; c.style.transform = `translate(${cx}px,${cy}px)`; requestAnimationFrame(loop); };
    loop();
  }
}
