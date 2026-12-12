(function () {
  "use strict";

  const IMAGES = window.IMAGES || [];
  const CONFIG = window.CONFIG || {};
  const $ = (id) => document.getElementById(id);

  const screens = ["start", "play", "result", "credits"];
  function show(name) {
    screens.forEach((s) => { $("screen-" + s).hidden = s !== name; });
    window.scrollTo(0, 0);
  }

  function shuffle(list) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function storage(key, value) {
    try {
      if (value === undefined) return localStorage.getItem(key);
      localStorage.setItem(key, value);
    } catch (e) { return null; }
  }

  // Anonymous random id for this browser, so repeat plays can be told apart in the analysis.
  let playerId = storage("roa-player");
  if (!playerId) {
    playerId = Math.random().toString(36).slice(2, 10);
    storage("roa-player", playerId);
  }

  let state = null;
  $("count").textContent = IMAGES.length;

  // ---- Start ----
  document.querySelectorAll('input[name="conf"]').forEach((el) =>
    el.addEventListener("change", () => { $("btn-start").disabled = false; })
  );

  $("btn-start").addEventListener("click", start);
  $("btn-again").addEventListener("click", () => {
    document.querySelectorAll('input[name="conf"]').forEach((el) => { el.checked = false; });
    $("btn-start").disabled = true;
    show("start");
  });

  function start() {
    const conf = document.querySelector('input[name="conf"]:checked');
    const attempt = Number(storage("roa-attempts") || 0) + 1;
    storage("roa-attempts", String(attempt));
    state = {
      order: shuffle(IMAGES),
      index: 0,
      answers: [],
      confidence: conf ? Number(conf.value) : null,
      attempt: attempt,
      started: Date.now(),
      shownAt: 0,
      answered: false
    };
    show("play");
    loadImage();
  }

  // ---- Play ----
  function preload(i) {
    if (state.order[i]) { const img = new Image(); img.src = state.order[i].file; }
  }

  function loadImage() {
    const item = state.order[state.index];
    const total = state.order.length;
    $("progress").textContent = (state.index + 1) + " of " + total;
    $("category").textContent = item.category;
    $("track-fill").style.width = (state.index / total * 100) + "%";
    $("frame-no").textContent = "Frame " + String(state.index + 1).padStart(2, "0");

    const frame = document.querySelector(".frame");
    frame.classList.remove("marked");
    $("scrawl").textContent = "";

    const photo = $("photo");
    photo.src = item.file;
    photo.alt = "Image " + (state.index + 1) + " of " + total + ". Is it a real photo or made by AI?";

    $("choices").hidden = false;
    $("reveal").hidden = true;
    state.answered = false;
    state.shownAt = Date.now();
    preload(state.index + 1);
    document.querySelector(".btn-choice").focus({ preventScroll: true });
  }

  document.querySelectorAll(".btn-choice").forEach((btn) =>
    btn.addEventListener("click", () => answer(btn.dataset.guess))
  );
  $("btn-next").addEventListener("click", next);

  document.addEventListener("keydown", (e) => {
    if ($("screen-play").hidden || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (!state.answered && k === "r") answer("real");
    else if (!state.answered && k === "a") answer("ai");
  });

  function answer(guess) {
    if (state.answered) return;
    state.answered = true;
    const item = state.order[state.index];
    const correct = guess === item.answer;
    state.answers.push({ id: item.id, g: guess === "real" ? "R" : "A", c: correct ? 1 : 0, ms: Date.now() - state.shownAt });

    const label = item.answer === "real" ? "Real" : "AI";
    $("scrawl").textContent = label;
    document.querySelector(".frame").classList.add("marked");

    const v = $("verdict");
    v.textContent = (correct ? "Correct. " : "Not quite. ") +
      (item.answer === "real" ? "This is a real photo." : "This image was made by AI.");
    v.className = "verdict " + (correct ? "right" : "wrong");
    $("clue").textContent = item.clue;

    $("choices").hidden = true;
    $("reveal").hidden = false;
    $("btn-next").textContent = state.index === state.order.length - 1 ? "See my score" : "Next image";
    $("btn-next").focus({ preventScroll: true });
  }

  function next() {
    state.index++;
    if (state.index < state.order.length) loadImage();
    else finish();
  }

  // ---- Results ----
  function finish() {
    const total = state.answers.length;
    const score = state.answers.reduce((s, a) => s + a.c, 0);
    $("score").textContent = score;
    $("total").textContent = total;

    const pct = score / total;
    $("score-line").textContent =
      pct >= 0.85 ? "Sharp eyes. Most people score lower than this." :
      pct >= 0.65 ? "Better than a coin flip, but AI fooled you a few times." :
      pct >= 0.45 ? "About as good as guessing. You're not alone." :
      "AI fooled you more often than not.";

    // Breakdown by category, then by real vs AI.
    const byId = Object.fromEntries(IMAGES.map((i) => [i.id, i]));
    const groups = {};
    const add = (key, c) => { groups[key] = groups[key] || [0, 0]; groups[key][0] += c; groups[key][1]++; };
    state.answers.forEach((a) => {
      const item = byId[a.id];
      add(item.category, a.c);
      add(item.answer === "real" ? "Real photos" : "AI images", a.c);
    });
    const order = ["People", "Places", "Things", "Real photos", "AI images"].filter((k) => groups[k]);
    const ul = $("breakdown");
    ul.innerHTML = "";
    order.forEach((k) => {
      const [c, n] = groups[k];
      const li = document.createElement("li");
      li.innerHTML = '<span></span><span class="bar"><i></i></span><span class="n"></span>';
      li.children[0].textContent = k;
      li.querySelector("i").style.width = (c / n * 100) + "%";
      li.children[2].textContent = c + "/" + n;
      ul.appendChild(li);
    });

    // Confidence vs result.
    const conf = state.confidence;
    let line = "";
    if (conf >= 4 && pct < 0.65) line = "You rated yourself " + conf + " out of 5 before playing, but scored " + Math.round(pct * 100) + "%. AI images are harder to spot than most people think.";
    else if (conf >= 4) line = "You rated yourself " + conf + " out of 5, and your score backs it up.";
    else if (conf <= 2 && pct >= 0.65) line = "You rated yourself " + conf + " out of 5, but did better than you expected.";
    else line = "You rated yourself " + conf + " out of 5 before playing, and scored " + Math.round(pct * 100) + "%.";
    $("confidence-line").textContent = line;

    show("result");
    send(score, total);
  }

  function send(score, total) {
    const status = $("send-status");
    if (!CONFIG.FORM_ACTION || !CONFIG.FORM_ENTRY) { status.textContent = ""; return; }
    const payload = {
      v: 1,
      p: playerId,
      t: state.attempt,
      conf: state.confidence,
      score: score,
      total: total,
      sec: Math.round((Date.now() - state.started) / 1000),
      a: state.answers
    };
    const body = new URLSearchParams();
    body.append(CONFIG.FORM_ENTRY, JSON.stringify(payload));
    fetch(CONFIG.FORM_ACTION, { method: "POST", mode: "no-cors", body: body })
      .then(() => { status.textContent = "Your anonymous answers were saved. Thanks for helping with this research."; })
      .catch(() => { status.textContent = "Your answers couldn't be saved, but your score above is still correct."; });
  }

  // ---- Credits ----
  $("btn-credits").addEventListener("click", () => {
    const ul = $("credit-list");
    ul.innerHTML = "";
    IMAGES.slice().sort((a, b) => a.id.localeCompare(b.id)).forEach((i) => {
      const li = document.createElement("li");
      li.textContent = i.category + ", " + (i.answer === "real" ? "real photo" : "AI image") + ": " + i.credit;
      ul.appendChild(li);
    });
    show("credits");
  });
  $("btn-back").addEventListener("click", () => show("result"));
})();
