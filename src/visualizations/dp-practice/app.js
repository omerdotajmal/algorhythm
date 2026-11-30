/* DP interview practice: page logic. Nothing is stored anywhere; a reload or
   "Start again" begins blank from Question 1. */
(function () {
  "use strict";
  var HINT_COST = 1;   // marks taken off per hint opened
  var TESTS = 10;      // hidden tests per question, 1 mark each

  // ---------- data ----------
  var DATA = (function () {
    var raw = atob(window.DPP_DATA.d), k = window.DPP_DATA.k, b = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) b[i] = raw.charCodeAt(i) ^ k.charCodeAt(i % k.length);
    return JSON.parse(new TextDecoder().decode(b));
  })();

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  function fmtTime(ms) { var s = Math.max(0, Math.round(ms / 1000)); var m = Math.floor(s / 60); return m + ":" + String(s % 60).padStart(2, "0"); }

  // ---------- state ----------
  var S;
  function fresh(name) {
    return { name: name, started: Date.now(), finished: 0, q: 0, busy: false,
      per: DATA.map(function (p) { return { code: p.starter, hints: 0, submitted: false, passed: 0, marks: 0, rows: null, opened: 0, done: 0 }; }) };
  }

  // ---------- Java status chip ----------
  var PHASE_TEXT = { idle: "Java: starting…", loading: "Java: loading…", warming: "Java: warming up…", ready: "Java: ready", busy: "Java: running…", error: "Java: failed to load" };
  DPRunner.onPhase(function (st) {
    var chip = $("jstat");
    chip.className = "jstat " + st.phase;
    chip.querySelector("span").textContent = PHASE_TEXT[st.phase] || st.phase;
    chip.title = st.detail || "";
    var long = $("javaLong");
    if (long) {
      long.className = "java-long " + st.phase;
      long.textContent = st.phase === "ready" || st.phase === "busy" ? "Java is ready in your browser."
        : st.phase === "error" ? "Java could not start: " + st.detail
        : "Java is getting ready in your browser. The first time takes about 1–2 minutes — you can start reading Question 1 meanwhile.";
    }
    var help = $("javaHelp");
    if (help) help.hidden = st.phase !== "error";
    syncButtons();
  });

  // ---------- screens ----------
  function show(id) { ["start", "quiz", "score"].forEach(function (s) { $(s).hidden = s !== id; }); document.body.dataset.screen = id; }

  function renderSteps() {
    var html = DATA.map(function (p, i) {
      var st = S && S.per[i].submitted ? "done" : S && i === S.q && !S.finished ? "cur" : "todo";
      var lab = "Q" + (i + 1) + (st === "done" ? " · " + S.per[i].marks + "/" + TESTS : "");
      return '<li class="' + st + '" title="' + esc(p.title) + '">' + lab + "</li>";
    }).join("");
    $("steps").innerHTML = html;
  }

  // ---------- Java syntax colouring for the model answer ----------
  var KW = new Set("class public private protected static final int long boolean char void new return if else for while do import null true false this break continue".split(" "));
  function highlight(code) {
    var re = /(\/\/[^\n]*)|("(?:\\.|[^"\\])*")|('(?:\\.|[^'\\])')|\b(\d+)\b|\b([A-Z][A-Za-z0-9_]*)\b|\b([a-z]+)\b/g;
    return code.split("\n").map(function (line) {
      var out = "", last = 0, m;
      re.lastIndex = 0;
      while ((m = re.exec(line))) {
        out += esc(line.slice(last, m.index));
        var t = m[0], cls = "";
        if (m[1]) cls = "cm"; else if (m[2] || m[3]) cls = "str"; else if (m[4]) cls = "nu"; else if (m[5]) cls = "ty"; else if (m[6] && KW.has(m[6])) cls = "kw";
        out += cls ? '<span class="' + cls + '">' + esc(t) + "</span>" : esc(t);
        last = m.index + t.length;
      }
      return '<span class="cl">' + (out + esc(line.slice(last)) || " ") + "</span>";
    }).join("");
  }

  // ---------- question ----------
  function renderQuestion() {
    var i = S.q, p = DATA[i], st = S.per[i];
    if (!st.opened) st.opened = Date.now();
    renderSteps();
    $("qnum").textContent = "Question " + (i + 1) + " of " + DATA.length;
    $("qtitle").textContent = p.title;
    $("qlevel").textContent = p.level;
    $("stmt").innerHTML = p.statement;
    $("examples").innerHTML = p.samples.map(function (s, k) {
      return '<div class="ex"><div class="ex-h">Example ' + (k + 1) + '</div><div class="ex-row"><b>Input</b><code>' + esc(s.input) + '</code></div><div class="ex-row"><b>Output</b><code>' + esc(s.expected) + "</code></div>" + (s.why ? '<div class="ex-why">' + esc(s.why) + "</div>" : "") + "</div>";
    }).join("");
    $("cons").innerHTML = p.constraints.map(function (c) { return "<li>" + esc(c) + "</li>"; }).join("");
    $("sig").textContent = p.signature;
    renderHints();
    $("code").value = st.code;
    $("code").readOnly = st.submitted;
    $("editorWrap").classList.toggle("locked", st.submitted);
    updateGutter();
    $("prob").scrollTo({ top: 0, behavior: "instant" });
    if (st.submitted) renderAfter(); else { $("after").hidden = true; $("out").innerHTML = '<p class="muted">Write your solution in <code>class Solution</code>, then <b>Run samples</b> to try the examples. When you are happy with it, <b>Submit</b> — the hidden tests decide your marks.</p>'; }
    syncButtons();
  }

  function renderHints() {
    var i = S.q, p = DATA[i], st = S.per[i];
    $("hintList").innerHTML = p.hints.slice(0, st.hints).map(function (h, k) { return '<div class="hint"><span class="hint-n">Hint ' + (k + 1) + "</span>" + h + "</div>"; }).join("");
    var b = $("hintBtn");
    if (st.submitted || st.hints >= p.hints.length) { b.hidden = true; }
    else { b.hidden = false; b.textContent = "Show hint " + (st.hints + 1) + " of " + p.hints.length + "  (−" + HINT_COST + " mark)"; }
    $("hintNote").textContent = st.hints ? "Hints used: " + st.hints + " (−" + st.hints * HINT_COST + " mark" + (st.hints * HINT_COST === 1 ? "" : "s") + ")" : "Each hint you open takes " + HINT_COST + " mark off this question.";
  }

  function syncButtons() {
    if (!S) return;
    var st = S.per[S.q], ph = DPRunner.state.phase;
    var dead = ph === "error";
    $("runBtn").disabled = S.busy || st.submitted || dead;
    $("resetBtn").disabled = S.busy || st.submitted;
    var sb = $("submitBtn");
    if (st.submitted) { sb.disabled = S.busy; sb.textContent = S.q === DATA.length - 1 ? "See my score →" : "Next question →"; sb.dataset.mode = "next"; }
    else { sb.disabled = S.busy || dead; sb.textContent = "Submit"; sb.dataset.mode = "submit"; }
  }

  // ---------- editor ----------
  function updateGutter() {
    var n = $("code").value.split("\n").length, s = "";
    for (var k = 1; k <= n; k++) s += k + "\n";
    $("gutter").textContent = s;
    $("gutter").scrollTop = $("code").scrollTop;
  }
  function editorKeys(e) {
    var ta = e.target;
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); if (!$("runBtn").disabled) runSamples(); return; }
    if (ta.readOnly) return;
    var v = ta.value, a = ta.selectionStart, z = ta.selectionEnd;
    var lineStart = v.lastIndexOf("\n", a - 1) + 1;
    if (e.key === "Tab") {
      e.preventDefault();
      if (a === z && !e.shiftKey) { ta.setRangeText("    ", a, z, "end"); }
      else {
        var ls = lineStart, le = v.indexOf("\n", z - (z > a && v[z - 1] === "\n" ? 1 : 0)); if (le < 0) le = v.length;
        var block = v.slice(ls, le).split("\n");
        block = block.map(function (l) { return e.shiftKey ? l.replace(/^ {1,4}/, "") : "    " + l; });
        var nb = block.join("\n");
        ta.setRangeText(nb, ls, le, "select");
      }
      changed(); return;
    }
    if (e.key === "Enter" && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      var line = v.slice(lineStart, a), ind = (line.match(/^\s*/) || [""])[0];
      if (/[{(\[]\s*$/.test(line)) {
        var next = v.slice(z).match(/^\s*([}\])])/);
        if (next) { ta.setRangeText("\n" + ind + "    \n" + ind, a, z, "start"); ta.selectionStart = ta.selectionEnd = a + 1 + ind.length + 4; changed(); return; }
        ind += "    ";
      }
      ta.setRangeText("\n" + ind, a, z, "end"); changed(); return;
    }
    if (e.key === "}" && a === z) {
      var before = v.slice(lineStart, a);
      if (/^\s+$/.test(before)) { e.preventDefault(); var cut = Math.min(4, before.length); ta.setRangeText("}", a - cut, a, "end"); changed(); return; }
    }
  }
  function changed() { if (S) S.per[S.q].code = $("code").value; updateGutter(); }

  // ---------- results ----------
  function errNote(err) {
    if (/^java\.lang\.ArithmeticException$/.test(err)) return err + " — in this browser Java this usually means the recursion went too deep (stack overflow).";
    if (/StackOverflowError/.test(err)) return "StackOverflowError — the recursion went too deep.";
    return err;
  }
  var STATUS = { PASS: ["ok", "Passed"], FAIL: ["bad", "Wrong answer"], TLE: ["tle", "Time limit (" + DPRunner.LIMIT_MS / 1000 + " s)"], ERR: ["bad", "Runtime error"] };
  function sampleCards(rows) {
    var p = DATA[S.q];
    var pass = rows.filter(function (r) { return r.status === "PASS"; }).length;
    var html = '<div class="sum ' + (pass === rows.length ? "ok" : "bad") + '">Samples: ' + pass + " / " + rows.length + " passed" + (pass === rows.length ? " — now think about bigger inputs and edge cases before you submit." : "") + "</div>";
    html += rows.map(function (r) {
      var s = p.samples[r.id], st = STATUS[r.status] || ["bad", r.status];
      return '<div class="case"><div class="case-h"><span class="pill ' + st[0] + '">' + st[1] + "</span> Example " + (r.id + 1) + '<span class="ms">' + r.ms + " ms</span></div>" +
        '<div class="kv"><b>Input</b><code>' + esc(s.input) + "</code></div>" +
        '<div class="kv"><b>Expected</b><code>' + esc(s.expected) + "</code></div>" +
        (r.status === "PASS" || r.status === "FAIL" ? '<div class="kv"><b>Yours</b><code>' + esc(r.got) + "</code></div>" : "") +
        (r.err ? '<div class="kv"><b>Error</b><code class="errc">' + esc(errNote(r.err)) + "</code></div>" : "") +
        (r.out ? '<div class="kv"><b>Printed</b><pre class="printed">' + esc(r.out) + "</pre></div>" : "") + "</div>";
    }).join("");
    return html;
  }
  function hiddenTable(rows) {
    var p = DATA[S.q];
    return '<table class="tests"><thead><tr><th>#</th><th>Input</th><th>Expected</th><th>Yours</th><th>Result</th></tr></thead><tbody>' +
      rows.map(function (r, k) {
        var h = p.hidden.filter(function (x) { return x.id === r.id; })[0], st = STATUS[r.status] || ["bad", r.status];
        var yours = r.status === "PASS" || r.status === "FAIL" ? esc(r.got) : r.err ? '<span class="errc">' + esc(errNote(r.err)) + "</span>" : "—";
        return "<tr><td>" + (k + 1) + "</td><td><code>" + esc(h.input) + "</code></td><td><code>" + esc(h.expected) + "</code></td><td><code>" + yours + '</code></td><td><span class="pill ' + st[0] + '">' + st[1] + "</span></td></tr>";
      }).join("") + "</tbody></table>";
  }
  function problemBox(kind, text) {
    var title = kind === "compile" ? "Compile error" : kind === "runtime" ? "Run stopped" : "Checker problem";
    return '<div class="sum bad">' + title + '</div><pre class="cerr">' + esc(text) + "</pre>";
  }

  // ---------- actions ----------
  var slowTimer = null;
  function progressBox(label) {
    clearTimeout(slowTimer);
    slowTimer = setTimeout(function () {
      var el = $("progText");
      if (el && /^(Compiling|Waiting)/.test(el.textContent) && !$("slowNote")) el.insertAdjacentHTML("afterend", '<span class="slow-note" id="slowNote">Java slows down after it has been idle (e.g. after switching tabs); this compile can take up to a minute. Later ones are quick.</span>');
    }, 7000);
    return '<div class="prog"><span class="spin"></span><span id="progText">' + esc(label) + "</span></div>";
  }
  function waitLabel() { var ph = DPRunner.state.phase; return ph === "ready" || ph === "busy" ? "Compiling…" : "Waiting for Java to finish warming up — your code will run right after…"; }

  async function runSamples() {
    if (S.busy) return;
    var i = S.q, p = DATA[i];
    S.busy = true; syncButtons();
    $("out").innerHTML = progressBox(waitLabel());
    try {
      var res = await DPRunner.run(p, S.per[i].code, "s", function (k, n) { var el = $("progText"); if (el) el.textContent = "Running example " + k + " of " + n + "…"; });
      if (S.q !== i) return;
      $("out").innerHTML = res.ok ? sampleCards(res.rows) : problemBox(res.kind, res.text);
    } catch (e) { $("out").innerHTML = problemBox("runtime", e.message || String(e)); }
    finally { S.busy = false; syncButtons(); }
  }

  function confirmBox(title, html, okText) {
    return new Promise(function (resolve) {
      $("mTitle").textContent = title; $("mBody").innerHTML = html; $("mOk").textContent = okText;
      $("modal").hidden = false; $("mOk").focus();
      function done(v) { $("modal").hidden = true; $("mOk").onclick = $("mCancel").onclick = null; resolve(v); }
      $("mOk").onclick = function () { done(true); };
      $("mCancel").onclick = function () { done(false); };
    });
  }

  async function submit() {
    if (S.busy) return;
    var i = S.q, p = DATA[i], st = S.per[i];
    var ok = await confirmBox("Submit Question " + (i + 1) + "?",
      "<ul><li>Your code is checked against <b>" + TESTS + " hidden tests</b>, 1 mark each.</li>" +
      (st.hints ? "<li>Hints used: " + st.hints + " (−" + st.hints * HINT_COST + ").</li>" : "") +
      "<li>After submitting you <b>can't change</b> this answer. The model answer is shown.</li>" +
      "<li>If your code doesn't compile, nothing is used up — fix it and submit again.</li></ul>", "Submit");
    if (!ok) return;
    S.busy = true; syncButtons();
    $("out").innerHTML = progressBox(waitLabel());
    try {
      var res = await DPRunner.run(p, st.code, "h", function (k, n) { var el = $("progText"); if (el) el.textContent = "Running hidden test " + k + " of " + n + "…"; });
      if (!res.ok) { $("out").innerHTML = problemBox(res.kind, res.text) + (res.kind === "compile" ? '<p class="muted">Nothing was used up. Fix the error and submit again.</p>' : ""); if (res.kind === "compile") return; res = { rows: [] }; }
      st.rows = res.rows;
      st.passed = res.rows.filter(function (r) { return r.status === "PASS"; }).length;
      st.marks = Math.max(0, st.passed - st.hints * HINT_COST);
      st.submitted = true; st.done = Date.now();
      $("code").readOnly = true; $("editorWrap").classList.add("locked");
      renderAfter(); renderHints(); renderSteps();
      setTimeout(function () { var a = $("after"); a.scrollIntoView({ behavior: "smooth", block: "start" }); }, 60);
    } catch (e) { $("out").innerHTML = problemBox("runtime", e.message || String(e)); }
    finally { S.busy = false; syncButtons(); }
  }

  function renderAfter() {
    var p = DATA[S.q], st = S.per[S.q];
    $("after").hidden = false;
    $("mark").innerHTML = "<b>" + st.marks + " / " + TESTS + " marks</b> — " + st.passed + " of " + TESTS + " hidden tests passed" + (st.hints ? ", " + st.hints + " hint" + (st.hints > 1 ? "s" : "") + " (−" + st.hints * HINT_COST + ")" : "") + ".";
    $("idea").innerHTML = p.idea;
    $("model").innerHTML = '<span class="lang-tag">// model answer · Java</span>' + highlight(p.solution);
    $("cplx").textContent = p.complexity;
    $("brute").textContent = p.brute;
    $("follow").textContent = p.followUp;
    $("out").innerHTML = '<div class="sum ' + (st.passed === TESTS ? "ok" : "bad") + '">Hidden tests: ' + st.passed + " / " + TESTS + " passed</div>" + (st.rows && st.rows.length ? hiddenTable(st.rows) : '<p class="muted">No test results.</p>');
  }

  function next() {
    if (S.q < DATA.length - 1) { S.q++; renderQuestion(); }
    else finish();
  }

  function finish() {
    S.finished = Date.now();
    DPRunner.keepWarm(false);
    renderSteps();
    var total = 0, rows = DATA.map(function (p, i) {
      var st = S.per[i]; total += st.marks;
      return "<tr><td>" + (i + 1) + "</td><td>" + esc(p.title) + "</td><td>" + st.passed + " / " + TESTS + "</td><td>" + (st.hints ? "−" + st.hints * HINT_COST : "0") + "</td><td><b>" + st.marks + "</b></td><td>" + fmtTime(st.done - st.opened) + "</td></tr>";
    }).join("");
    var max = TESTS * DATA.length;
    $("scoreBig").textContent = total + " / " + max;
    $("scorePct").textContent = Math.round((100 * total) / max) + "%";
    $("scoreWho").textContent = S.name;
    $("scoreWhen").textContent = new Date(S.finished).toLocaleString() + " · total time " + fmtTime(S.finished - S.started);
    $("scoreRows").innerHTML = rows;
    show("score");
    window.scrollTo(0, 0);
  }

  function start() {
    var name = $("name").value.trim();
    if (!name) { $("name").focus(); return; }
    S = fresh(name);
    DPRunner.keepWarm(true);
    show("quiz");
    renderQuestion();
  }

  async function restart() {
    var ok = !S || S.finished ? true : await confirmBox("Start again?", "<p>Your code, hints and marks are cleared and you begin blank from Question 1.</p>", "Start again");
    if (!ok) return;
    var name = S ? S.name : "";
    S = null;
    $("name").value = name;
    renderSteps();
    show("start");
    $("name").focus();
  }

  // ---------- theme ----------
  var darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
  function currentTheme() { var t = document.documentElement.getAttribute("data-theme"); return t === "light" || t === "dark" ? t : darkQuery.matches ? "dark" : "light"; }
  function paintThemeButton() { var dark = currentTheme() === "dark"; $("theme-btn").textContent = dark ? "☀ Light" : "☾ Dark"; $("theme-btn").title = dark ? "Switch to light mode" : "Switch to dark mode"; }
  function toggleTheme() { var n = currentTheme() === "dark" ? "light" : "dark"; document.documentElement.setAttribute("data-theme", n); try { localStorage.setItem("dv-theme", n); } catch (e) {} paintThemeButton(); }
  darkQuery.addEventListener("change", paintThemeButton);

  // ---------- wire up ----------
  $("theme-btn").onclick = toggleTheme; paintThemeButton();
  $("name").addEventListener("input", function () { $("startBtn").disabled = !$("name").value.trim(); });
  $("name").addEventListener("keydown", function (e) { if (e.key === "Enter") start(); });
  $("startBtn").onclick = start;
  $("code").addEventListener("keydown", editorKeys);
  $("code").addEventListener("input", changed);
  $("code").addEventListener("scroll", function () { $("gutter").scrollTop = $("code").scrollTop; });
  $("runBtn").onclick = runSamples;
  $("submitBtn").onclick = function () { if (this.dataset.mode === "next") next(); else submit(); };
  $("resetBtn").onclick = async function () {
    if (await confirmBox("Reset the code?", "<p>Your code for this question goes back to the starting template.</p>", "Reset")) { S.per[S.q].code = DATA[S.q].starter; $("code").value = S.per[S.q].code; updateGutter(); }
  };
  $("hintBtn").onclick = function () {
    var st = S.per[S.q];
    if (st.submitted || st.hints >= DATA[S.q].hints.length) return;
    st.hints++; renderHints();
    var last = $("hintList").lastElementChild; if (last) last.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };
  $("againBtn").onclick = restart;
  $("retryBtn").onclick = function () { location.reload(); };
  $("restartLink").onclick = function (e) { e.preventDefault(); restart(); };
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !$("modal").hidden) $("mCancel").click(); });
  window.addEventListener("beforeunload", function (e) { if (S && !S.finished) { e.preventDefault(); e.returnValue = ""; } });

  $("startBtn").disabled = true;
  renderSteps();
  show("start");
  DPRunner.warmUp(DATA[0]);
})();
