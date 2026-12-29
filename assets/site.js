/* AI-DLC v2 learning site — progressive enhancement only.
   The page is complete without this script. No network access, no innerHTML. */
(function () {
  "use strict";

  var doc = document;
  var root = doc.documentElement;
  root.classList.add("js");

  var reduce = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  /* A presenter may switch moving effects on for one visit (?motion=1, or the button in presentation mode),
     for example to record a video on a computer whose system settings ask for reduced motion. */
  var forceMotion = /[?&]motion=1(&|$)/.test(window.location.search || "");
  function motionOK() { return forceMotion || !(reduce && reduce.matches); }
  function syncMotion() {
    root.classList.toggle("force-motion", forceMotion);
    root.classList.toggle("rm", !motionOK());
  }
  syncMotion();
  if (reduce && reduce.addEventListener) { reduce.addEventListener("change", syncMotion); }

  function $(sel, ctx) { return (ctx || doc).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || doc).querySelectorAll(sel)); }
  function el(tag, cls, text) {
    var n = doc.createElement(tag);
    if (cls) { n.className = cls; }
    if (text !== undefined) { n.textContent = text; }
    return n;
  }

  /* Every sentence comes from the data-ui of the language pane that holds the widget (built from content/ui.json). */
  function uiFor(node) {
    var pane = node && node.closest ? node.closest("[data-pane]") : null;
    if (!pane) { return {}; }
    if (!pane.uiStrings) {
      try { pane.uiStrings = JSON.parse(pane.getAttribute("data-ui") || "{}"); } catch (e) { pane.uiStrings = {}; }
    }
    return pane.uiStrings;
  }
  function fill(text, vars) {
    return String(text).replace(/\{(\w+)\}/g, function (m, k) {
      return vars && Object.prototype.hasOwnProperty.call(vars, k) ? String(vars[k]) : m;
    });
  }
  function say(node, key, vars) { return fill(uiFor(node)[key] || "", vars); }
  function pl(n, forms) { var parts = String(forms).split("|"); return n === 1 ? parts[0] : parts[parts.length - 1]; }
  /* A paragraph from a sentence with {name} slots; slot values may be text or DOM nodes. */
  function rich(template, vars, cls) {
    var node = el("p", cls);
    String(template).split(/(\{\w+\})/).forEach(function (part) {
      var m = /^\{(\w+)\}$/.exec(part);
      if (m && Object.prototype.hasOwnProperty.call(vars, m[1])) {
        var v = vars[m[1]];
        node.appendChild(typeof v === "object" ? v : doc.createTextNode(String(v)));
      } else if (part) {
        node.appendChild(doc.createTextNode(part));
      }
    });
    return node;
  }

  function onVisible(node, fn) {
    if (!("IntersectionObserver" in window)) { fn(); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { io.disconnect(); fn(); }
      });
    }, { threshold: 0.35 });
    io.observe(node);
  }

  /* Hero: scattered requests settle into an ordered lifecycle (one-shot). */
  function initHero() {
    $$('[data-anim="order"]').forEach(function (fig) {
      if (!motionOK()) { fig.classList.add("is-ordered"); return; }
      onVisible(fig, function () {
        window.setTimeout(function () { fig.classList.add("is-ordered"); }, 400);
      });
    });
  }

  /* Counters: count up once; the real number stays in an sr-only twin. */
  function initCounters() {
    $$(".num-vis[data-count]").forEach(function (node) {
      var target = parseInt(node.getAttribute("data-count"), 10);
      if (!motionOK() || isNaN(target)) { return; }
      node.textContent = "0";
      onVisible(node, function () {
        var start = null;
        var duration = 600;
        function tick(ts) {
          if (start === null) { start = ts; }
          var p = Math.min(1, (ts - start) / duration);
          node.textContent = String(Math.round(target * p));
          if (p < 1) { window.requestAnimationFrame(tick); }
        }
        window.requestAnimationFrame(tick);
      });
    });
  }

  /* Typewriter for one command line; screen readers get the full text at once. */
  function typeInto(pre) {
    var full = pre.textContent;
    pre.textContent = "";
    var sr = el("span", "sr-only", full);
    var vis = el("span");
    vis.setAttribute("aria-hidden", "true");
    pre.appendChild(sr);
    pre.appendChild(vis);
    if (!motionOK()) { vis.textContent = full; return; }
    var i = 0;
    var step = Math.max(12, Math.floor(700 / Math.max(1, full.length)));
    (function next() {
      i += 1;
      vis.textContent = full.slice(0, i);
      if (i < full.length) { window.setTimeout(next, step); }
    })();
  }

  /* Simulation stepper: reveal one step at a time inside a role=log list. */
  function initSim(box) {
    var steps = $$(".sim-step", box);
    var ctr = $(".stepper-controls", box);
    var status = $(".step-status", box);
    var next = $('[data-act="next"]', ctr);
    var all = $('[data-act="all"]', ctr);
    var reset = $('[data-act="reset"]', ctr);
    var typed = false;
    var cur = 0;
    ctr.hidden = false;

    function show(n, animate) {
      steps.forEach(function (s, i) {
        var visible = i < n;
        if (visible && s.hidden && animate && motionOK()) {
          s.classList.add("enter");
          window.setTimeout(function () { s.classList.remove("enter"); }, 400);
        }
        s.hidden = !visible;
      });
      cur = n;
      status.textContent = say(box, "step", { n: n, total: steps.length });
      next.disabled = n >= steps.length;
      all.disabled = n >= steps.length;
    }

    next.addEventListener("click", function () { show(Math.min(steps.length, cur + 1), true); });
    all.addEventListener("click", function () { show(steps.length, false); });
    reset.addEventListener("click", function () { show(1, false); });
    show(1, false);

    var cmd = $("pre[data-type]", box);
    if (cmd) {
      onVisible(box, function () {
        if (!typed) { typed = true; typeInto(cmd); }
      });
    }
  }

  /* v1 -> v2 stepper: CSS reads data-current to highlight each idea. */
  function initMorph(box) {
    var total = parseInt(box.getAttribute("data-steps"), 10);
    var ctr = $(".stepper-controls", box);
    var status = $(".step-status", box);
    var prev = $('[data-act="prev"]', ctr);
    var next = $('[data-act="next"]', ctr);
    var reset = $('[data-act="reset"]', ctr);
    var caps = $$(".morph-caps li", box);
    var cur = 1;
    ctr.hidden = false;

    function set(k) {
      cur = k;
      box.setAttribute("data-current", String(k));
      caps.forEach(function (li) { li.hidden = li.getAttribute("data-cap") !== String(k); });
      status.textContent = say(box, "step", { n: k, total: total });
      prev.disabled = k <= 1;
      next.disabled = k >= total;
    }

    prev.addEventListener("click", function () { set(Math.max(1, cur - 1)); });
    next.addEventListener("click", function () { set(Math.min(total, cur + 1)); });
    reset.addEventListener("click", function () { set(1); });
    set(1);
  }

  /* Scope explorer: data comes from an inert JSON block rendered at build time. */
  function initExplorer(box) {
    var raw = $("script[data-payload]", box);
    if (!raw) { return; }
    var data = JSON.parse(raw.textContent);
    var ui = uiFor(box);
    var byName = {};
    data.scopes.forEach(function (s) { byName[s.name] = s; });
    var cells = $$(".cell", box);
    var summary = $(".explorer-summary", box);

    function strong(t) { return el("strong", null, String(t)); }
    function fmt(v) {
      if (Array.isArray(v)) { return v.join(", "); }
      if (v === null || v === undefined) { return "—"; }
      return String(v);
    }

    function render(name) {
      var s = byName[name];
      cells.forEach(function (c) {
        var on = s.stages.indexOf(c.getAttribute("data-num")) !== -1;
        c.classList.toggle("on", on);
        c.classList.toggle("off", !on);
        $(".cell-state", c).textContent = on ? ui.cell_on : ui.cell_off;
      });
      while (summary.firstChild) { summary.removeChild(summary.firstChild); }
      var desc = el("span", null, " — " + s.description);
      desc.setAttribute("lang", "en");
      var title = el("p", "es-title");
      title.appendChild(strong(s.name));
      title.appendChild(doc.createTextNode(" "));
      title.appendChild(desc);
      summary.appendChild(title);
      var unit = s.per_unit ? fill(ui[s.per_unit === 1 ? "es_unit_one" : "es_unit"], { n: s.per_unit, stage_w: pl(s.per_unit, ui.w_stage) }) : "";
      summary.appendChild(rich(ui.es_matrix, { execute: strong(s.execute), total: data.total }));
      summary.appendChild(rich(ui.es_confirm, { stages: strong(s.confirmation_stages), stage_w: pl(s.confirmation_stages, ui.w_stage),
        gates: strong(s.gates), gate_w: pl(s.gates, ui.w_gate), unit: unit }));
      summary.appendChild(s.has_re
        ? rich(ui.es_green, { stages: strong(s.greenfield_confirmation_stages), stage_w: pl(s.greenfield_confirmation_stages, ui.w_stage),
            gates: strong(s.greenfield_gates), gate_w: pl(s.greenfield_gates, ui.w_gate) })
        : rich(ui.es_nogreen, {}));
      summary.appendChild(rich("{settings}", { settings: "depth: " + fmt(s.depth) + " · test strategy: " + fmt(s.test_strategy) +
        " · Guard Policy: " + fmt(s.guard_policy) + " · review cap: " + fmt(s.review_cap) }, "es-settings"));
      var keys = Object.keys(s.main_diff);
      if (keys.length) {
        var chip = el("span", "chip chip-main", s.main_label || ui.main_other);
        var text = keys.map(function (k) { return k + " = " + fmt(s.main_diff[k]); }).join(", ");
        summary.appendChild(rich("{chip} {text}", { chip: chip, text: text }, "main-diff"));
      }
    }

    $$('input[name^="scope"]', box).forEach(function (input) {
      input.addEventListener("change", function () { if (input.checked) { render(input.value); } });
    });
  }

  /* The plan keywords are hints the agent reads with your words; this box only shows which hint words appear. */
  function initAutodetect(box) {
    var input = $("[data-autodetect-input]", box);
    var output = $("[data-autodetect-result]", box);
    var raw = $(".autodetect-data", box);
    if (!input || !output || !raw) { return; }
    var scopes;
    var ui = uiFor(box);
    try { scopes = JSON.parse(raw.textContent); } catch (e) { return; }

    function isWordPart(char) { return Boolean(char) && /[\p{L}\p{N}-]/u.test(char); }
    function phrasesIn(text, keyword) {
      var phrase = String(keyword || "").trim();
      if (!phrase) { return []; }
      var haystack = text.toLocaleLowerCase();
      var needle = phrase.toLocaleLowerCase();
      var found = [];
      var start = 0;
      while (start < haystack.length) {
        var at = haystack.indexOf(needle, start);
        if (at === -1) { break; }
        var end = at + needle.length;
        if (!isWordPart(haystack.charAt(at - 1)) && !isWordPart(haystack.charAt(end))) {
          found.push(text.slice(at, end));
        }
        start = at + Math.max(1, needle.length);
      }
      return found;
    }
    function addText(text) { output.appendChild(doc.createTextNode(text)); }
    function resetOutput() { while (output.firstChild) { output.removeChild(output.firstChild); } }
    function update() {
      var text = input.value;
      if (!text.trim()) { output.textContent = ui.ad_empty; return; }
      var matches = scopes.map(function (scope) {
        var phrases = [];
        (scope.keywords || []).forEach(function (keyword) {
          phrasesIn(text, keyword).forEach(function (phrase) {
            if (phrases.indexOf(phrase) === -1) { phrases.push(phrase); }
          });
        });
        return { name: scope.name, phrases: phrases };
      }).filter(function (match) { return match.phrases.length; });
      if (!matches.length) { output.textContent = ui.ad_none; return; }
      resetOutput();
      addText(ui.ad_found);
      matches.forEach(function (match, scopeIndex) {
        if (scopeIndex) { addText("; "); }
        addText(match.name + " (");
        match.phrases.forEach(function (phrase, phraseIndex) {
          if (phraseIndex) { addText(", "); }
          output.appendChild(el("mark", "matched-keyword", phrase));
        });
        addText(")");
      });
      addText(ui.ad_tail);
    }
    input.addEventListener("input", update);
  }

  /* Quiz never sends answers away; it only reveals fact-backed explanations. */
  function initQuiz(box) {
    var check = $("[data-quiz-check]", box);
    var scoreNode = $(".quiz-score", box);
    var ui = uiFor(box);
    if (!check || !scoreNode) { return; }
    check.addEventListener("click", function () {
      var correct = 0;
      var answered = 0;
      $$("[data-quiz-question]", box).forEach(function (question) {
        var chosen = $('input[type="radio"]:checked', question);
        var feedback = $(".quiz-feedback", question);
        var explanation = $(".quiz-explanation", question);
        var answer = $("[data-quiz-answer]", question);
        explanation.hidden = false;
        if (answer) { answer.classList.add("is-revealed"); }
        if (!chosen) {
          feedback.textContent = ui.q_unchosen;
          feedback.className = "quiz-feedback is-wrong";
          return;
        }
        answered += 1;
        if (chosen.value === question.getAttribute("data-correct")) {
          correct += 1;
          feedback.textContent = ui.q_correct;
          feedback.className = "quiz-feedback is-correct";
        } else {
          feedback.textContent = ui.q_wrong;
          feedback.className = "quiz-feedback is-wrong";
        }
      });
      scoreNode.textContent = fill(ui.q_score, { correct: correct, answered: answered });
    });
  }

  function initPrint() {
    $$('[data-print]').forEach(function (button) {
      button.addEventListener("click", function () { window.print(); });
    });
  }

  /* Step through a diagram without hiding its text fallback when JavaScript is unavailable. */
  function initDiagramStepper(box) {
    var nodes = $$("[data-flow-step]", box);
    var captions = $$("[data-flow-caption]", box);
    var ctr = $(".stepper-controls", box);
    var status = $(".step-status", box);
    var next = $('[data-act="next"]', ctr);
    var reset = $('[data-act="reset"]', ctr);
    var play = $('[data-act="play"]', ctr);
    var cur = 1;
    var timer = null;
    if (!nodes.length || !ctr || !status || !next || !reset) { return; }
    ctr.hidden = false;
    function stop() {
      if (timer) { window.clearTimeout(timer); timer = null; }
      if (play) { play.disabled = false; }
    }
    function show(step, animate) {
      cur = step;
      box.setAttribute("data-step", String(step));
      var at = nodes[step - 1].getAttribute("data-at");
      if (at) { box.setAttribute("data-at", at); }
      nodes.forEach(function (node, i) {
        node.classList.toggle("is-complete", i < step - 1);
        node.classList.toggle("is-current", i === step - 1);
        if (animate && i === step - 1 && motionOK()) {
          node.classList.add("enter");
          window.setTimeout(function () { node.classList.remove("enter"); }, 400);
        }
      });
      captions.forEach(function (caption) { caption.classList.toggle("is-current", caption.getAttribute("data-flow-caption") === String(step)); });
      status.textContent = say(box, "step", { n: step, total: nodes.length });
      next.disabled = step >= nodes.length;
    }
    next.addEventListener("click", function () { stop(); show(Math.min(nodes.length, cur + 1), true); });
    reset.addEventListener("click", function () { stop(); show(1, false); });
    /* "Play" walks the loop once and stops: user-started, never an endless autoplay.
       Under reduced motion it still steps (state changes), only movement is off in CSS. */
    if (play) {
      play.addEventListener("click", function () {
        stop();
        play.disabled = true;
        show(1, true);
        (function tick() {
          timer = window.setTimeout(function () {
            if (cur >= nodes.length) { stop(); return; }
            show(cur + 1, true);
            tick();
          }, 1100);
        })();
      });
    }
    if (!motionOK()) { show(nodes.length, false); }
    else { show(1, false); }
  }

  /* Restart a CSS keyframe animation: drop the class, force a reflow so the reset is rendered, add it back. */
  function replay(node, cls) {
    node.classList.remove(cls);
    if (!motionOK()) { return; }
    void node.getBoundingClientRect();
    node.classList.add(cls);
  }

  /* Diagrams that presentation mode can drive register a controller on their [data-present] element:
     next / prev (arrow keys), toggle (P) and reset. */
  function register(node, ctl) {
    var host = node.closest("[data-present]") || node;
    host.presentCtl = ctl;
  }

  /* Harness hub: one core, seven tools. Picking a tool shows its command; the core never changes.
     The tool buttons form one group: arrow keys move between them (roving tabindex). */
  function initHub(fig) {
    var tools = $$(".hub-tool", fig);
    var panels = $$(".hub-panel", fig);
    var spokes = $$(".hub-spoke", fig);
    var run = $("[data-hub-run]", fig.parentNode);
    if (!tools.length) { return; }
    var first = 0;
    tools.forEach(function (t, i) { if (t.getAttribute("aria-pressed") === "true") { first = i; } });
    var cur = first;
    function select(i, focus, quiet) {
      cur = (i + tools.length) % tools.length;
      tools.forEach(function (t, k) {
        t.setAttribute("aria-pressed", k === cur ? "true" : "false");
        t.tabIndex = k === cur ? 0 : -1;
      });
      panels.forEach(function (p, k) { p.classList.toggle("is-current", k === cur); });
      spokes.forEach(function (s, k) { s.classList.toggle("is-current", k === cur); });
      if (focus) { tools[cur].focus(); }
      if (!quiet) { replay(fig, "is-same"); }
    }
    function draw() { replay(fig, "is-drawing"); }
    tools.forEach(function (t, k) {
      t.addEventListener("click", function () { select(k, false); });
      t.addEventListener("keydown", function (e) {
        var step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (step) { e.preventDefault(); select(cur + step, true); }
        else if (e.key === "Home") { e.preventDefault(); select(0, true); }
        else if (e.key === "End") { e.preventDefault(); select(tools.length - 1, true); }
      });
    });
    if (run) { run.addEventListener("click", draw); }
    select(cur, false, true);
    onVisible(fig, draw);
    register(fig, {
      next: function () { select(cur + 1, false); },
      prev: function () { select(cur - 1, false); },
      toggle: draw,
      reset: function () { select(first, false); }
    });
  }

  /* ---- Story diagrams (architecture page) ---------------------------------------------------------
     A story changes step by step. build.py writes the captions ([data-story-step], also the text for readers
     without this script), marks ([data-steps="2 6"] on at those steps, [data-from="3"][data-until="5"] on in a
     range), paths a dot follows into a step ([data-segs], end point in data-end) and one .story-dot per SVG.
     Every state is plain DOM (classes, data-step, data-at), so tests read it without looking at pixels. */
  var stories = [];
  function hasStep(list, n) { return (" " + list + " ").indexOf(" " + n + " ") >= 0; }
  function isShown(node) { return node.getClientRects().length > 0; }
  function presenting() { return root.classList.contains("present"); }

  function initStory(box) {
    var items = $$("[data-story-step]", box);
    var ctr = $(".story-controls", box);
    if (!items.length || !ctr) { return; }
    var act = function (name) { return $('[data-act="' + name + '"]', ctr); };
    var btnPrev = act("prev"), btnNext = act("next"), btnPlay = act("play"), btnReset = act("reset");
    var status = $("[data-story-status]", box);
    var marks = $$("[data-steps],[data-from]", box);
    var svgs = $$("svg.story-svg", box);
    var typers = $$("[data-type]", box);
    typers.forEach(function (t) { t.fullText = t.textContent; });
    var cur = 1, timer = null, playing = false, frames = [], typing = [];
    ctr.hidden = false;
    box.classList.add("story-on");

    function tempo() { return (parseInt(box.getAttribute("data-tempo"), 10) || 1600) * (presenting() ? 2 : 1); }
    function isOn(node, n) {
      var steps = node.getAttribute("data-steps");
      if (steps && hasStep(steps, n)) { return true; }
      var from = node.getAttribute("data-from");
      if (!from) { return false; }
      var until = node.getAttribute("data-until");
      return n >= +from && (!until || n <= +until);
    }
    function segFor(svg, n) {
      return $$("[data-segs]", svg).filter(function (p) { return hasStep(p.getAttribute("data-segs"), n); })[0] || null;
    }
    function put(dot, x, y) { dot.setAttribute("transform", "translate(" + (+x).toFixed(1) + " " + (+y).toFixed(1) + ")"); }
    function placeDot(svg, n) {
      var dot = $(".story-dot", svg);
      if (!dot) { return; }
      var seg = segFor(svg, n);
      var at = (seg ? seg.getAttribute("data-end") : dot.getAttribute("data-home")) || "0 0";
      var xy = at.split(" ");
      put(dot, xy[0], xy[1]);
      dot.classList.remove("is-moving");
    }
    function moveDot(svg, n, ms) {
      var dot = $(".story-dot", svg), seg = segFor(svg, n);
      if (!dot || !seg || !seg.getTotalLength) { placeDot(svg, n); return; }
      var len = seg.getTotalLength(), start = null;
      dot.classList.add("is-moving");
      /* If frames are throttled (a background tab), the dot still ends where the step ends. */
      typing.push(window.setTimeout(function () { placeDot(svg, n); }, ms + 120));
      function frame(t) {
        if (start === null) { start = t; }
        var k = Math.min(1, (t - start) / ms);
        var e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        var p = seg.getPointAtLength(len * e);
        put(dot, p.x, p.y);
        if (k < 1) { frames.push(window.requestAnimationFrame(frame)); }
        else { dot.classList.remove("is-moving"); }
      }
      frames.push(window.requestAnimationFrame(frame));
    }
    function stopMotion() {
      frames.forEach(function (id) { window.cancelAnimationFrame(id); });
      typing.forEach(function (id) { window.clearTimeout(id); });
      frames = []; typing = [];
    }
    function typeOut(node) {
      var text = node.fullText, i = 0;
      node.textContent = "";
      (function next() {
        i += 1;
        node.textContent = text.slice(0, i);
        if (i < text.length) { typing.push(window.setTimeout(next, 28)); }
      })();
    }
    function show(n, animate) {
      stopMotion();
      var prev = cur;
      cur = Math.max(1, Math.min(items.length, n));
      var item = items[cur - 1];
      box.setAttribute("data-step", String(cur));
      ["at", "lap", "role"].forEach(function (k) {
        var v = item.getAttribute("data-" + k);
        if (v) { box.setAttribute("data-" + k, v); } else { box.removeAttribute("data-" + k); }
      });
      items.forEach(function (it, i) {
        it.classList.toggle("is-current", i === cur - 1);
        it.classList.toggle("is-done", i < cur - 1);
      });
      var moving = animate && motionOK();
      marks.forEach(function (m) {
        var was = m.classList.contains("is-on"), now = isOn(m, cur);
        m.classList.toggle("is-on", now);
        m.classList.toggle("is-new", now && !was && moving);
      });
      svgs.forEach(function (svg) {
        if (moving && cur === prev + 1 && isShown(svg)) { moveDot(svg, cur, Math.min(1100, tempo() * 0.55)); }
        else { placeDot(svg, cur); }
      });
      typers.forEach(function (t) {
        if (moving && hasStep(t.getAttribute("data-type"), cur)) { typeOut(t); } else { t.textContent = t.fullText; }
      });
      if (status) { status.textContent = say(box, "step", { n: cur, total: items.length }); }
      btnPrev.disabled = cur <= 1;
      btnNext.disabled = cur >= items.length;
    }
    function stop() {
      playing = false;
      if (timer) { window.clearTimeout(timer); timer = null; }
      btnPlay.setAttribute("aria-pressed", "false");
      box.classList.remove("is-playing");
    }
    function tick() {
      timer = window.setTimeout(function () {
        if (!playing) { return; }
        if (cur >= items.length) { stop(); return; }
        show(cur + 1, true);
        tick();
      }, tempo());
    }
    function play() {
      if (playing) { stop(); return; }
      playing = true;
      btnPlay.setAttribute("aria-pressed", "true");
      box.classList.add("is-playing");
      if (cur >= items.length) { show(1, true); }
      tick();
    }
    var ctl = {
      box: box,
      next: function () { stop(); show(cur + 1, true); },
      prev: function () { stop(); show(cur - 1, false); },
      toggle: play,
      reset: function () { stop(); show(1, false); },
      refresh: function () { svgs.forEach(function (svg) { if (!$(".story-dot.is-moving", svg)) { placeDot(svg, cur); } }); }
    };
    btnPrev.addEventListener("click", ctl.prev);
    btnNext.addEventListener("click", ctl.next);
    btnPlay.addEventListener("click", play);
    btnReset.addEventListener("click", ctl.reset);
    box.addEventListener("keydown", function (e) {
      if (e.altKey || e.ctrlKey || e.metaKey || presenting()) { return; }
      var tag = (e.target.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") { return; }
      if (e.key === "ArrowRight") { e.preventDefault(); ctl.next(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); ctl.prev(); }
    });
    show(1, false);
    stories.push(ctl);
    register(box, ctl);
  }

  /* Dots sit at the end of a path in SVG units; after a resize or a layout switch, put them back. */
  function initStoryResize() {
    if (!stories.length) { return; }
    var pending = null;
    window.addEventListener("resize", function () {
      if (pending) { window.clearTimeout(pending); }
      pending = window.setTimeout(function () { stories.forEach(function (s) { s.refresh(); }); }, 150);
    });
  }

  /* A diagram's text version is open in the HTML (readers without this script see it); here it starts closed. */
  function initTextVersions() {
    $$("[data-text-version]").forEach(function (d) { d.open = false; });
  }

  /* ---- Presentation mode (pages with [data-present] diagrams) ---------------------------------------
     ?present=1 or the Present button: larger diagrams, no badges, sources or footer, a fixed key bar, slower play.
     Keys: ←/→ step the diagram most in view, ↑/↓ (PageUp/PageDown) go to the previous/next diagram,
     P plays or pauses, Esc leaves. Keys are left alone while typing, with Ctrl/Alt/Meta, or when a widget
     already handled them (its own arrow keys). An open navigation menu keeps Esc for itself. */
  function initPresent() {
    if (!$$("[data-present]").length) { return; }
    var toggles = $$("[data-present-toggle]");
    var motionBtns = $$("[data-motion-toggle]");
    var bars = $$("[data-present-bar]");
    var picked = null, pickedAt = 0;
    function curPane() { return $('[data-pane="' + (root.getAttribute("lang") === "vi" ? "vi" : "en") + '"]') || doc; }
    function targets() { return $$("[data-present]", curPane()).filter(function (t) { return !!t.presentCtl; }); }
    /* Scroll to the whole block when it holds one diagram, to the diagram itself when the block holds several. */
    function frameOf(t) {
      var block = t.closest("[data-b]");
      return block && $$("[data-present]", block).length === 1 ? block : t;
    }
    function headerH() { var top = $(".top", curPane()); return top ? top.getBoundingClientRect().height : 0; }
    function inView() {
      var best = null, area = 0, vh = window.innerHeight;
      targets().forEach(function (t) {
        var r = frameOf(t).getBoundingClientRect();
        var seen = Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, headerH()));
        if (seen > area) { best = t; area = seen; }
      });
      return best;
    }
    function active() { return (picked && Date.now() - pickedAt < 1200) ? picked : inView(); }
    function mark() {
      var a = presenting() ? active() : null;
      targets().forEach(function (t) { frameOf(t).classList.toggle("is-presenting", t === a); });
    }
    function go(dir) {
      var list = targets();
      if (!list.length) { return; }
      var i = list.indexOf(active());
      var j = i < 0 ? 0 : Math.max(0, Math.min(list.length - 1, i + dir));
      var frame = frameOf(list[j]);
      var top = frame.getBoundingClientRect().top + window.pageYOffset - headerH() - 10;
      window.scrollTo({ top: Math.max(0, top), behavior: motionOK() ? "smooth" : "auto" });
      picked = list[j]; pickedAt = Date.now();
      mark();
    }
    function syncButtons() {
      var on = presenting();
      toggles.forEach(function (b) { b.setAttribute("aria-pressed", on ? "true" : "false"); });
      motionBtns.forEach(function (b) {
        b.hidden = !(reduce && reduce.matches);
        b.setAttribute("aria-pressed", forceMotion ? "true" : "false");
      });
      $$("[data-motion-note]").forEach(function (note) { note.hidden = motionOK(); });
    }
    function setParam(name, on) {
      try {
        var url = new URL(window.location.href);
        if (on) { url.searchParams.set(name, "1"); } else { url.searchParams.delete(name); }
        window.history.replaceState(null, "", url.toString());
      } catch (e) { /* file:// pages in some browsers: keep the state in memory only */ }
    }
    function set(on, jump) {
      root.classList.toggle("present", on);
      setParam("present", on);
      syncButtons();
      if (on && jump) { picked = null; go(0); } else { mark(); }
    }
    toggles.forEach(function (b) {
      b.hidden = false;
      b.addEventListener("click", function () { set(!presenting(), true); });
    });
    bars.forEach(function (bar) { bar.hidden = false; });
    motionBtns.forEach(function (b) {
      b.addEventListener("click", function () {
        forceMotion = !forceMotion;
        syncMotion();
        setParam("motion", forceMotion);
        syncButtons();
      });
    });
    var pending = null;
    window.addEventListener("scroll", function () {
      if (!presenting()) { return; }
      if (pending) { window.clearTimeout(pending); }
      pending = window.setTimeout(mark, 120);
    }, { passive: true });
    doc.addEventListener("keydown", function (e) {
      if (!presenting() || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) { return; }
      var t = e.target, tag = (t.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || t.isContentEditable) { return; }
      if (e.key === "Escape" || e.key === "Esc") {
        var menuOpen = $$(".nav-menu details[open]").length || $$('[data-nav-toggle][aria-expanded="true"]').length;
        if (!menuOpen) { set(false); }
        return;
      }
      var a = active();
      var ctl = a ? a.presentCtl : null;
      if (e.key === "ArrowRight") { if (ctl) { e.preventDefault(); ctl.next(); } }
      else if (e.key === "ArrowLeft") { if (ctl) { e.preventDefault(); ctl.prev(); } }
      else if (e.key === "ArrowDown" || e.key === "PageDown") { e.preventDefault(); go(1); }
      else if (e.key === "ArrowUp" || e.key === "PageUp") { e.preventDefault(); go(-1); }
      else if ((e.key === "p" || e.key === "P") && ctl) { e.preventDefault(); ctl.toggle(); }
    });
    syncButtons();
    if (/[?&]present=1(&|$)/.test(window.location.search || "")) { set(true, true); }
  }

  /* Tell people why diagrams do not move: their OS asked for reduced motion. */
  function initMotionNotes() {
    if (motionOK()) { return; }
    $$("[data-motion-note]").forEach(function (note) { note.hidden = false; });
  }

  /* ---- Run simulator -------------------------------------------------------------------------
     A data-driven replay of one workflow. Stage lists, counts, event names and options come from the
     JSON payload that build.py generates from scopes.json, stages.json and verified facts. Every
     sentence of ours comes from the pane's data-ui (data.ui). The state machine below is plain
     functions over a `run` object; the DOM is built with textContent only and nothing is sent anywhere. */
  function rsSay(run, who, text, lang, pre, quote) { run.log.push({ who: who, text: text, lang: lang || "", pre: !!pre, quote: quote || "" }); }
  function rsAudit(run, event, detail) { run.audit.push({ event: event, detail: detail || "" }); }
  function rsNote(s) { return s.n + " " + s.slug; }
  function rsCurrent(run) { return run.work[run.cursor] || null; }

  function rsCreate(data, scope, project) {
    var rows = scope.stages.map(function (n) { return data.stages[n]; })
      .filter(function (s) { return !(project === "greenfield" && s.re); })
      .map(function (s) {
        return { n: s.n, slug: s.slug, name: s.name, phase: s.phase, exec: s.exec, cond: s.cond,
                 agent: s.agent, agentId: s.agent_id, unit: s.unit, st: "pending" };
      });
    var run = {
      scope: scope, project: project, rows: rows,
      init: rows.filter(function (s) { return s.phase === "initialization"; }),
      work: rows.filter(function (s) { return s.phase !== "initialization"; }),
      cursor: 0, mode: "plan", modeChosen: false, planApproved: false,
      log: [], audit: [], gates: 0, revisions: 0, learned: 0, shownLog: 0, shownAudit: 0
    };
    rsSay(run, "ban", "/aidlc " + scope.intent, "en", true);
    rsSay(run, "agent", scope.confirm[project], "en", false);
    return run;
  }

  function rsStartWorkflow(run, data) {
    var ev = data.events;
    rsAudit(run, ev.workflow_started, "plan: " + run.scope.name);
    rsSay(run, "engine", fill(data.ui.rs_plan_chosen, { plan: run.scope.name }));
    run.init.forEach(function (s, i) {
      s.st = "active";
      rsAudit(run, ev.stage_started, rsNote(s));
      rsAudit(run, ev.init[i] || ev.init[ev.init.length - 1], rsNote(s));
      s.st = "done";
      rsAudit(run, ev.stage_completed, rsNote(s));
    });
    rsBeginStage(run, data);
  }

  function rsBeginStage(run, data) {
    var s = rsCurrent(run);
    if (!s) { rsFinish(run, data); return; }
    s.st = "active";
    rsAudit(run, data.events.stage_started, rsNote(s) + " · " + s.agentId);
    var line = fill(data.ui.rs_stage_start, { n: s.n, name: s.name, agent: s.agent });
    if (s.unit) { line += data.ui.rs_unit; }
    if (s.exec === "CONDITIONAL") {
      line += data.ui.rs_cond;
      rsSay(run, "engine", line, "", false, s.cond);
    } else {
      rsSay(run, "engine", line);
    }
    if (!run.modeChosen) {
      run.mode = "modes";
      rsSay(run, "agent", data.ui.rs_modes);
      return;
    }
    rsWorkDone(run, data);
  }

  function rsWorkDone(run, data) {
    var s = rsCurrent(run);
    rsAudit(run, data.events.artifact_created, rsNote(s));
    if (s.slug === "code-generation" && run.scope.plan_approval === "on" && !run.planApproved) {
      run.mode = "plan-approval";
      rsSay(run, "agent", data.ui.rs_plan_approval);
      return;
    }
    rsOpenGate(run, data);
  }

  function rsOpenGate(run, data) {
    var s = rsCurrent(run);
    s.st = "awaiting";
    rsAudit(run, data.events.stage_awaiting, rsNote(s));
    run.mode = "gate";
    rsSay(run, "agent", fill(data.ui.rs_gate_open, { n: s.n }));
  }

  function rsApprove(run, data) {
    var s = rsCurrent(run);
    rsSay(run, "ban", data.gate.options[0] + " (" + s.n + ")");
    rsAudit(run, data.events.gate_approved, rsNote(s));
    s.st = "done";
    rsAudit(run, data.events.stage_completed, rsNote(s));
    run.gates += 1;
    run.cursor += 1;
    rsBeginStage(run, data);
  }

  function rsReopen(run, data) {
    var s = rsCurrent(run);
    s.st = "awaiting";
    rsAudit(run, data.events.stage_awaiting, rsNote(s) + " · " + data.ui.rs_after_fix);
    run.mode = "gate";
    rsSay(run, "agent", fill(data.ui.rs_reopen, { n: s.n }));
  }

  function rsRequestChanges(run, data) {
    var s = rsCurrent(run);
    rsSay(run, "ban", data.gate.options[1] + " (" + s.n + ")");
    rsAudit(run, data.events.gate_rejected, rsNote(s));
    s.st = "revising";
    rsAudit(run, data.events.stage_revising, rsNote(s));
    run.revisions += 1;
    if (run.scope.learnings === "on") {
      run.mode = "learning";
      rsSay(run, "agent", data.ui.rs_learning_q, "en", false);
    } else {
      rsReopen(run, data);
    }
  }

  function rsLearn(run, data, index) {
    rsSay(run, "ban", data.learning_choices[index]);
    if (index < 2) {
      run.learned += 1;
      rsAudit(run, data.events.rule_learned, run.scope.name + " · " + data.learning_choices[index]);
    }
    rsReopen(run, data);
  }

  function rsFinish(run, data) {
    rsAudit(run, data.events.workflow_completed, "plan: " + run.scope.name);
    run.mode = "done";
    rsSay(run, "engine", fill(data.ui.rs_done, { gates: run.gates, gate_w: pl(run.gates, data.ui.w_gate),
      revisions: run.revisions, rev_w: pl(run.revisions, data.ui.w_rev) }));
  }

  function rsActions(run, data) {
    var acts = [];
    var name = run.scope.name;
    if (run.mode === "plan") {
      acts.push({ id: "go", label: data.plan_choices[0].replace("{plan}", name), primary: true });
      acts.push({ id: "different", label: data.plan_choices[1] });
      acts.push({ id: "tailor", label: data.plan_choices[2] });
    } else if (run.mode === "modes") {
      data.modes.modes.forEach(function (m, i) { acts.push({ id: "mode" + i, label: m + " — " + data.modes.details[i], primary: i === 0 }); });
    } else if (run.mode === "plan-approval") {
      acts.push({ id: "planok", label: data.ui.rs_approve_plan, primary: true });
    } else if (run.mode === "gate") {
      var next = run.work[run.cursor + 1];
      var after = next ? data.gate.details[0].replace("<next stage>", next.name) : data.ui.rs_last_stage;
      acts.push({ id: "approve", label: data.gate.options[0] + " — " + after, primary: true });
      acts.push({ id: "changes", label: data.gate.options[1] + " — " + data.gate.details[1] });
    } else if (run.mode === "learning") {
      data.learning_choices.forEach(function (c, i) { acts.push({ id: "learn" + i, label: c, primary: i === 0 }); });
    } else if (run.mode === "done") {
      acts.push({ id: "again", label: data.ui.rs_again, primary: true });
    }
    if (run.mode !== "plan" && run.mode !== "done") { acts.push({ id: "ff", label: data.ui.rs_ff, ghost: true }); }
    return acts;
  }

  function rsAct(run, data, id) {
    if (id === "go") {
      rsSay(run, "ban", data.plan_choices[0].replace("{plan}", run.scope.name));
      rsStartWorkflow(run, data);
    } else if (id === "different") {
      rsSay(run, "ban", data.plan_choices[1]);
      rsSay(run, "agent", data.ui.rs_different);
    } else if (id === "tailor") {
      rsSay(run, "ban", data.plan_choices[2]);
      rsSay(run, "agent", data.ui.rs_tailor);
    } else if (id.indexOf("mode") === 0) {
      rsSay(run, "ban", data.modes.modes[parseInt(id.slice(4), 10)]);
      run.modeChosen = true;
      rsWorkDone(run, data);
    } else if (id === "planok") {
      rsSay(run, "ban", data.ui.rs_approve_plan);
      run.planApproved = true;
      rsAudit(run, data.events.plan_approval, run.scope.name + " · code plan");
      rsOpenGate(run, data);
    } else if (id === "approve") {
      rsApprove(run, data);
    } else if (id === "changes") {
      rsRequestChanges(run, data);
    } else if (id.indexOf("learn") === 0) {
      rsLearn(run, data, parseInt(id.slice(5), 10));
    } else if (id === "ff") {
      rsFastForward(run, data);
    }
  }

  function rsFastForward(run, data) {
    var guard = 0;
    while (run.mode !== "done" && run.mode !== "plan" && guard < 1000) {
      guard += 1;
      var acts = rsActions(run, data).filter(function (a) { return !a.ghost; });
      if (!acts.length) { break; }
      rsAct(run, data, acts[0].id);
    }
  }

  function initRunSim(box) {
    var raw = $("script[data-payload]", box);
    var app = $(".rs-app", box);
    if (!raw || !app) { return; }
    var data;
    try { data = JSON.parse(raw.textContent); } catch (e) { return; }
    data.ui = uiFor(box);
    var who = { ban: data.ui.rs_who_ban, agent: data.ui.rs_who_agent, engine: data.ui.rs_who_engine };
    var logEl = $("[data-rs-log]", box);
    var actEl = $("[data-rs-actions]", box);
    var stagesEl = $("[data-rs-stages]", box);
    var evEl = $("[data-rs-events]", box);
    var sumEl = $("[data-rs-summary]", box);
    var fallback = $("[data-rs-fallback]", box);
    var scopeInputs = $$('input[name^="rs-scope"]', box);
    var projInputs = $$('input[name^="rs-project"]', box);
    var byName = {};
    data.scopes.forEach(function (s) { byName[s.name] = s; });
    var glyphOf = { pending: data.glyphs[0], active: data.glyphs[1], awaiting: data.glyphs[2], revising: data.glyphs[3], done: data.glyphs[4] };
    var run = null;

    function chosen(inputs) {
      for (var i = 0; i < inputs.length; i++) { if (inputs[i].checked) { return inputs[i].value; } }
      return inputs[0].value;
    }
    function clear(node) { while (node.firstChild) { node.removeChild(node.firstChild); } }

    function render(focus) {
      for (; run.shownLog < run.log.length; run.shownLog++) {
        var m = run.log[run.shownLog];
        var li = el("li", "rs-msg who-" + m.who);
        li.appendChild(el("span", "who", who[m.who]));
        var body = el(m.pre ? "pre" : "p", "msg-text", m.text);
        if (m.lang) { body.setAttribute("lang", m.lang); }
        li.appendChild(body);
        if (m.quote) {
          var q = el("blockquote", "rs-quote", m.quote);
          q.setAttribute("lang", "en");
          li.appendChild(q);
        }
        logEl.appendChild(li);
      }
      for (; run.shownAudit < run.audit.length; run.shownAudit++) {
        var e = run.audit[run.shownAudit];
        var item = el("li");
        item.appendChild(el("code", null, e.event));
        if (e.detail) { item.appendChild(el("span", "rs-edetail", " " + e.detail)); }
        evEl.appendChild(item);
      }
      logEl.scrollTop = logEl.scrollHeight;
      evEl.scrollTop = evEl.scrollHeight;

      clear(stagesEl);
      var cur = run.mode === "done" ? null : rsCurrent(run);
      run.rows.forEach(function (s) {
        var row = el("li", "rs-stage st-" + s.st);
        if (cur === s) { row.setAttribute("aria-current", "step"); }
        row.appendChild(el("span", "rs-glyph", glyphOf[s.st]));
        row.appendChild(el("span", "sn", s.n));
        row.appendChild(el("span", "rs-sname", s.name));
        if (s.exec === "CONDITIONAL") { row.appendChild(el("span", "chip", "CONDITIONAL")); }
        if (s.unit) { row.appendChild(el("span", "chip", data.ui.rs_chip_unit)); }
        stagesEl.appendChild(row);
      });

      clear(actEl);
      rsActions(run, data).forEach(function (a) {
        var btn = el("button", "rs-btn" + (a.primary ? " primary" : "") + (a.ghost ? " ghost" : ""), a.label);
        btn.type = "button";
        btn.addEventListener("click", function () {
          if (a.id === "again") { reset(); } else { rsAct(run, data, a.id); render(true); }
        });
        actEl.appendChild(btn);
      });

      var expected = run.scope.n[run.project];
      var rev = run.revisions ? fill(data.ui.rs_summary_rev, { n: run.revisions, rev_w: pl(run.revisions, data.ui.w_rev) }) : "";
      sumEl.textContent = fill(data.ui.rs_summary, { name: run.scope.name, depth: run.scope.depth, guard: run.scope.guard,
        pa: run.scope.plan_approval, learnings: run.scope.learnings, expected: expected, gates: run.gates,
        gate_w: pl(run.gates, data.ui.w_gate), rev: rev });
      box.setAttribute("data-rs-mode", run.mode);
      box.setAttribute("data-rs-gates", String(run.gates));
      box.setAttribute("data-rs-expected", String(expected));
      box.setAttribute("data-rs-revisions", String(run.revisions));
      if (focus) {
        var first = actEl.querySelector("button");
        if (first) { first.focus({ preventScroll: true }); }
      }
    }

    function reset() {
      run = rsCreate(data, byName[chosen(scopeInputs)], chosen(projInputs));
      clear(logEl);
      clear(evEl);
      render(false);
    }

    scopeInputs.concat(projInputs).forEach(function (input) {
      input.addEventListener("change", function () { if (input.checked) { reset(); } });
    });
    var restart = $("[data-rs-restart]", box);
    if (restart) { restart.addEventListener("click", reset); }
    if (fallback) { fallback.hidden = true; }
    app.hidden = false;
    reset();
  }

  /* Evidence switch: with JavaScript the badges and per-block source lists start hidden; the choice is remembered
     locally. Both language panes have a switch; they share one state. Without JavaScript everything is shown. */
  function initEvidence() {
    var switches = $$("[data-evidence-switch]");
    if (!switches.length) { return; }
    var key = "aidlc-v2-show-sources";
    var show = false;
    try { show = window.localStorage.getItem(key) === "1"; } catch (e) { show = false; }
    function apply() {
      root.classList.toggle("hide-src", !show);
      switches.forEach(function (sw) { sw.setAttribute("aria-checked", show ? "true" : "false"); });
    }
    $$("[data-view-bar]").forEach(function (bar) { bar.hidden = false; });
    switches.forEach(function (sw) {
      sw.addEventListener("click", function () {
        show = !show;
        try { window.localStorage.setItem(key, show ? "1" : "0"); } catch (e) { /* storage unavailable: keep in memory */ }
        apply();
      });
    });
    apply();
  }

  /* Navigation. The menus are native <details>: opening one closes the others, a click outside or Esc closes them.
     On small screens a Menu button shows or hides the whole list (only when this script runs). */
  function initNav() {
    var menus = $$(".nav-menu details");
    var toggles = $$("[data-nav-toggle]");
    function shown(node) { return node.getClientRects().length > 0; }
    menus.forEach(function (d) {
      d.addEventListener("toggle", function () {
        if (d.open) { menus.forEach(function (other) { if (other !== d && other.open) { other.open = false; } }); }
      });
    });
    doc.addEventListener("click", function (e) {
      menus.forEach(function (d) { if (d.open && !d.contains(e.target)) { d.open = false; } });
    });
    function setNav(btn, open) {
      var pane = btn.closest("[data-pane]");
      btn.setAttribute("aria-expanded", open ? "true" : "false");
      pane.classList.toggle("nav-open", open);
      if (open) {
        var here = $('.nav-menu [aria-current="page"]', pane);
        var group = here ? here.closest("details") : null;
        if (group) { group.open = true; }
      }
    }
    toggles.forEach(function (btn) {
      btn.hidden = false;
      btn.addEventListener("click", function () { setNav(btn, btn.getAttribute("aria-expanded") !== "true"); });
    });
    if (toggles.length) { root.classList.add("nav-collapsible"); }
    doc.addEventListener("keydown", function (e) {
      if (e.key !== "Escape" && e.key !== "Esc") { return; }
      var open = menus.filter(function (d) { return d.open && shown(d); });
      if (open.length) {
        open.forEach(function (d) { d.open = false; });
        var summary = $("summary", open[0]);
        if (summary) { summary.focus(); }
        return;
      }
      var expanded = toggles.filter(function (b) { return b.getAttribute("aria-expanded") === "true" && shown(b); })[0];
      if (expanded) { setNav(expanded, false); expanded.focus(); }
    });
  }

  /* Language switch. lang.js already chose the language before the first paint; here the EN | VI buttons appear,
     the title follows the language, and the reader keeps their place in the page. */
  function initLang() {
    var groups = $$("[data-lang-switch]");
    function current() { return root.getAttribute("lang") === "vi" ? "vi" : "en"; }
    function paneOf(lang) { return $('[data-pane="' + lang + '"]'); }
    function applyMeta(lang) {
      var pane = paneOf(lang);
      if (!pane) { return; }
      var title = pane.getAttribute("data-title");
      var description = pane.getAttribute("data-description");
      if (title) { doc.title = title; }
      var meta = $('meta[name="description"]');
      if (meta && description) { meta.setAttribute("content", description); }
    }
    function topBlock(pane) {
      var blocks = $$("[data-b]", pane);
      for (var i = 0; i < blocks.length; i++) {
        var r = blocks[i].getBoundingClientRect();
        if (r.bottom > 60) { return { index: blocks[i].getAttribute("data-b"), top: r.top }; }
      }
      return null;
    }
    function switchTo(next) {
      var from = current();
      if (next === from) { return; }
      var anchor = window.pageYOffset > 8 ? topBlock(paneOf(from)) : null;
      root.setAttribute("lang", next);
      try { window.localStorage.setItem("aidlc-site-lang", next); } catch (e) { /* storage unavailable */ }
      applyMeta(next);
      if (anchor) {
        var twin = $('[data-b="' + anchor.index + '"]', paneOf(next));
        if (twin) { window.scrollBy(0, twin.getBoundingClientRect().top - anchor.top); }
      }
      var btn = $('[data-lang-set="' + next + '"]', paneOf(next));
      if (btn) { btn.focus({ preventScroll: true }); }
    }
    groups.forEach(function (group) {
      group.hidden = false;
      $$("[data-lang-set]", group).forEach(function (btn) {
        btn.addEventListener("click", function () { switchTo(btn.getAttribute("data-lang-set")); });
      });
    });
    applyMeta(current());
  }

  function init() {
    initLang();
    initEvidence();
    initNav();
    $$("[data-runsim]").forEach(initRunSim);
    initHero();
    initCounters();
    $$('[data-stepper="sim"]').forEach(initSim);
    $$('[data-stepper="morph"]').forEach(initMorph);
    $$("[data-explorer]").forEach(initExplorer);
    $$("[data-autodetect]").forEach(initAutodetect);
    $$("[data-quiz]").forEach(initQuiz);
    $$("[data-diagram-stepper]").forEach(initDiagramStepper);
    $$("[data-hub]").forEach(initHub);
    $$("[data-story]").forEach(initStory);
    initStoryResize();
    initTextVersions();
    initMotionNotes();
    initPresent();
    initPrint();
  }

  if (doc.readyState === "loading") { doc.addEventListener("DOMContentLoaded", init); }
  else { init(); }
})();
