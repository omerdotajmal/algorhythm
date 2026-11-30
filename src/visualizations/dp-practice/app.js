/* DP interview practice: page logic. Nothing is stored anywhere; a reload or
   "Start again" begins blank from Question 1 with new hidden tests. */
(function () {
  "use strict";
  var HINT_COST = 1;   // marks taken off per hint opened
  var TESTS = 10;      // hidden tests per question, 1 mark each
  var LIMIT_MS = 2000; // per test, both languages

  // ---------- data ----------
  var DATA = (function () {
    var raw = atob(window.DPP_DATA.d), k = window.DPP_DATA.k, b = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) b[i] = raw.charCodeAt(i) ^ k.charCodeAt(i % k.length);
    return JSON.parse(new TextDecoder().decode(b));
  })();
  var REF = DATA.map(function (p) { return new Function(p.solutionJs + "\nreturn " + p.method + ";")(); });

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  function fmtTime(ms) { var s = Math.max(0, Math.round(ms / 1000)); var m = Math.floor(s / 60); return m + ":" + String(s % 60).padStart(2, "0"); }
  var LANG_NAME = { js: "JavaScript", java: "Java" };

  // ---------- state ----------
  var S = null;
  var lang = "js"; // current switch position
  function newAttemptCode() { var A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", s = ""; var r = new Uint32Array(4); crypto.getRandomValues(r); for (var i = 0; i < 4; i++) s += A[r[i] % A.length]; return s; }
  function hiddenFor(i, attempt) {
    return DPTests.hiddenTests(DATA[i].id, attempt).map(function (t) {
      return { id: t.id, args: t.args, expected: String(REF[i].apply(null, JSON.parse(JSON.stringify(t.args)))) };
    });
  }
  function fresh(name) {
    var attempt = newAttemptCode();
    return { name: name, attempt: attempt, started: Date.now(), finished: 0, q: 0, busy: false,
      per: DATA.map(function (p, i) { return { js: p.starterJs, paste: "", hints: 0, submitted: false, lang: null, passed: 0, marks: 0, rows: null, opened: 0, done: 0, hidden: hiddenFor(i, attempt) }; }) };
  }

  // ---------- screens ----------
  function show(id) { ["start", "quiz", "score"].forEach(function (s) { $(s).hidden = s !== id; }); document.body.dataset.screen = id; syncLang(); }

  function renderSteps() {
    $("steps").innerHTML = DATA.map(function (p, i) {
      var st = S && S.per[i].submitted ? "done" : S && i === S.q && !S.finished ? "cur" : "todo";
      var lab = "Q" + (i + 1) + (st === "done" ? " · " + S.per[i].marks + "/" + TESTS : "");
      return '<li class="' + st + '" title="' + esc(p.title) + '">' + lab + "</li>";
    }).join("");
  }

  // ---------- syntax colouring for model answers ----------
  var KW = new Set("class public private protected static final int long boolean char void new return if else for while do import null true false this break continue function let const var of typeof undefined".split(" "));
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

  // ---------- language switch ----------
  function syncLang() {
    $("langJs").classList.toggle("on", lang === "js");
    $("langJava").classList.toggle("on", lang === "java");
    var scr = document.body.dataset.screen;
    var locked = (S && scr === "quiz" && S.per[S.q].submitted) || scr === "score" || (S && S.busy);
    $("langJs").disabled = $("langJava").disabled = !!locked;
  }
  function setLang(l) {
    if (lang === l) return;
    lang = l; syncLang();
    if (S && document.body.dataset.screen === "quiz") renderWork();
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
      return '<div class="ex"><div class="ex-h">Example ' + (k + 1) + '</div><div class="ex-row"><b>Input</b><code>' + esc(DPTests.fmtArgs(p, s.args)) + '</code></div><div class="ex-row"><b>Output</b><code>' + esc(s.expected) + "</code></div>" + (s.why ? '<div class="ex-why">' + esc(s.why) + "</div>" : "") + "</div>";
    }).join("");
    $("cons").innerHTML = p.constraints.map(function (c) { return "<li>" + esc(c) + "</li>"; }).join("");
    renderHints();
    $("prob").scrollTo({ top: 0, behavior: "instant" });
    if (st.submitted) renderAfter(); else $("after").hidden = true;
    renderWork();
  }

  // the right-hand side: JavaScript editor or Java steps
  function renderWork() {
    var i = S.q, p = DATA[i], st = S.per[i];
    var l = st.submitted ? st.lang : lang;
    $("sig").textContent = l === "java" ? p.signature : p.signatureJs;
    $("jsPanel").hidden = l !== "js";
    document.querySelector(".work").classList.toggle("compact-out", l === "java" && !st.submitted);
    $("javaPanel").hidden = l !== "java";
    if (l === "js") {
      $("code").value = st.js;
      $("code").readOnly = st.submitted;
      $("editorWrap").classList.toggle("locked", st.submitted);
      updateGutter();
    } else {
      $("jSig").textContent = p.signature;
      $("jAttempt").textContent = S.attempt;
      $("paste").value = st.paste;
      $("paste").readOnly = st.submitted;
      checkPaste();
    }
    if (!st.submitted) {
      $("out").innerHTML = l === "js"
        ? '<p class="muted">Write your function in JavaScript, then <b>Run samples</b> to try the examples. When you are happy with it, <b>Submit</b> — the hidden tests decide your marks.</p>'
        : '<p class="muted">Run <code>Main.java</code> with your Solution on your computer, paste the answer block above, then <b>Submit</b>.</p>';
    }
    syncButtons(); syncLang();
  }

  function renderHints() {
    var i = S.q, p = DATA[i], st = S.per[i];
    $("hintList").innerHTML = p.hints.slice(0, st.hints).map(function (h, k) { return '<div class="hint"><span class="hint-n">Hint ' + (k + 1) + "</span>" + h + "</div>"; }).join("");
    var b = $("hintBtn");
    if (st.submitted || st.hints >= p.hints.length) b.hidden = true;
    else { b.hidden = false; b.textContent = "Show hint " + (st.hints + 1) + " of " + p.hints.length + "  (−" + HINT_COST + " mark)"; }
    $("hintNote").textContent = st.hints ? "Hints used: " + st.hints + " (−" + st.hints * HINT_COST + " mark" + (st.hints * HINT_COST === 1 ? "" : "s") + ")" : "Each hint you open takes " + HINT_COST + " mark off this question.";
  }

  function syncButtons() {
    if (!S) return;
    var st = S.per[S.q];
    $("runBtn").disabled = S.busy || st.submitted;
    $("resetBtn").disabled = S.busy || st.submitted;
    ["submitBtn", "submitJavaBtn"].forEach(function (id) {
      var b = $(id);
      if (st.submitted) { b.disabled = S.busy; b.textContent = S.q === DATA.length - 1 ? "See my score →" : "Next question →"; b.dataset.mode = "next"; }
      else { b.disabled = S.busy; b.textContent = "Submit"; b.dataset.mode = "submit"; }
    });
  }

  // ---------- JavaScript editor ----------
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
      if (a === z && !e.shiftKey) ta.setRangeText("    ", a, z, "end");
      else {
        var le = v.indexOf("\n", z - (z > a && v[z - 1] === "\n" ? 1 : 0)); if (le < 0) le = v.length;
        var block = v.slice(lineStart, le).split("\n").map(function (l) { return e.shiftKey ? l.replace(/^ {1,4}/, "") : "    " + l; });
        ta.setRangeText(block.join("\n"), lineStart, le, "select");
      }
      changed(); return;
    }
    if (e.key === "Enter" && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      var line = v.slice(lineStart, a), ind = (line.match(/^\s*/) || [""])[0];
      if (/[{(\[]\s*$/.test(line)) {
        if (/^\s*[}\])]/.test(v.slice(z))) { ta.setRangeText("\n" + ind + "    \n" + ind, a, z, "start"); ta.selectionStart = ta.selectionEnd = a + 1 + ind.length + 4; changed(); return; }
        ind += "    ";
      }
      ta.setRangeText("\n" + ind, a, z, "end"); changed(); return;
    }
    if (e.key === "}" && a === z) {
      var before = v.slice(lineStart, a);
      if (/^\s+$/.test(before)) { e.preventDefault(); ta.setRangeText("}", a - Math.min(4, before.length), a, "end"); changed(); return; }
    }
  }
  function changed() { if (S) S.per[S.q].js = $("code").value; updateGutter(); }

  // ---------- Java paste box ----------
  function checkPaste() {
    var st = S.per[S.q], el = $("pstat");
    if (st.submitted) { el.textContent = ""; return null; }
    var txt = $("paste").value;
    if (!txt.trim()) { el.className = "pstat"; el.textContent = ""; return null; }
    var r = DPTests.parseJavaOutput(txt, S.q + 1, S.attempt);
    if (!r.ok) {
      el.className = "pstat bad";
      el.textContent = r.headerSeen
        ? "This output is for Question " + r.headerSeen.q + ", attempt " + r.headerSeen.attempt + ". Download Main.java for Question " + (S.q + 1) + " from this page and run it again."
        : "Couldn't find the line “DPP Q" + (S.q + 1) + " " + S.attempt + "”. Copy everything from the first ===== line to the last one.";
      return r;
    }
    el.className = r.count === TESTS ? "pstat ok" : "pstat bad";
    el.textContent = "Found answers for " + r.count + " of " + TESTS + " hidden tests (Question " + (S.q + 1) + ", attempt " + S.attempt + ")." + (r.count === TESTS ? " Ready to submit." : " Missing answers count as wrong.");
    return r;
  }
  function mainJava() { var i = S.q; return DPTests.javaProgram(DATA[i], i + 1, S.attempt, S.per[i].hidden, LIMIT_MS); }
  function flash(id) { var el = $(id); el.hidden = false; clearTimeout(el._t); el._t = setTimeout(function () { el.hidden = true; }, 1600); }
  function copyText(text, flashId) {
    var done = function () { flash(flashId); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text); done(); });
    else { fallbackCopy(text); done(); }
  }
  function fallbackCopy(text) { var t = document.createElement("textarea"); t.value = text; document.body.appendChild(t); t.select(); try { document.execCommand("copy"); } catch (e) {} t.remove(); }

  // ---------- results ----------
  var STATUS = { PASS: ["ok", "Passed"], FAIL: ["bad", "Wrong answer"], TLE: ["tle", "Time limit (" + LIMIT_MS / 1000 + " s)"], ERR: ["bad", "Runtime error"], MISS: ["bad", "No answer"] };
  function sampleCards(rows) {
    var p = DATA[S.q];
    var pass = rows.filter(function (r) { return r.status === "PASS"; }).length;
    var html = '<div class="sum ' + (pass === rows.length ? "ok" : "bad") + '">Samples: ' + pass + " / " + rows.length + " passed" + (pass === rows.length ? " — now think about bigger inputs and edge cases before you submit." : "") + "</div>";
    return html + rows.map(function (r) {
      var s = p.samples[r.id], st = STATUS[r.status] || ["bad", r.status];
      return '<div class="case"><div class="case-h"><span class="pill ' + st[0] + '">' + st[1] + "</span> Example " + (r.id + 1) + '<span class="ms">' + r.ms + " ms</span></div>" +
        '<div class="kv"><b>Input</b><code>' + esc(DPTests.fmtArgs(p, s.args)) + "</code></div>" +
        '<div class="kv"><b>Expected</b><code>' + esc(s.expected) + "</code></div>" +
        (r.status === "PASS" || r.status === "FAIL" ? '<div class="kv"><b>Yours</b><code>' + esc(r.got) + "</code></div>" : "") +
        (r.err ? '<div class="kv"><b>Error</b><code class="errc">' + esc(r.err) + "</code></div>" : "") +
        (r.out ? '<div class="kv"><b>Printed</b><pre class="printed">' + esc(r.out) + "</pre></div>" : "") + "</div>";
    }).join("");
  }
  function hiddenTable(rows) {
    var p = DATA[S.q], hidden = S.per[S.q].hidden;
    return '<table class="tests"><thead><tr><th>#</th><th>Input</th><th>Expected</th><th>Yours</th><th>Result</th></tr></thead><tbody>' +
      rows.map(function (r, k) {
        var h = hidden[k], st = STATUS[r.status] || ["bad", r.status];
        var yours = r.status === "PASS" || r.status === "FAIL" ? "<code>" + esc(r.got) + "</code>" : r.err ? '<span class="errc">' + esc(r.err) + "</span>" : "—";
        return "<tr><td>" + (k + 1) + "</td><td><code>" + esc(DPTests.fmtArgs(p, h.args, true)) + "</code></td><td><code>" + esc(h.expected) + "</code></td><td>" + yours + '</td><td><span class="pill ' + st[0] + '">' + st[1] + "</span></td></tr>";
      }).join("") + "</tbody></table>";
  }
  function problemBox(kind, text) {
    var title = { syntax: "Syntax error", load: "Your code stopped while loading", name: "Function not found" }[kind] || "Problem";
    return '<div class="sum bad">' + title + '</div><pre class="cerr">' + esc(text) + "</pre>";
  }
  function progressBox(label) { return '<div class="prog"><span class="spin"></span><span id="progText">' + esc(label) + "</span></div>"; }

  // ---------- actions ----------
  async function runSamples() {
    if (S.busy) return;
    var i = S.q, p = DATA[i];
    S.busy = true; syncButtons(); syncLang();
    $("out").innerHTML = progressBox("Running…");
    try {
      var tests = p.samples.map(function (s) { return { id: s.id, args: s.args, expected: s.expected }; });
      var res = await JSRunner.run(p.method, S.per[i].js, tests, function (k, n) { var el = $("progText"); if (el) el.textContent = "Running example " + k + " of " + n + "…"; });
      if (S.q !== i) return;
      $("out").innerHTML = res.ok ? sampleCards(res.rows) : problemBox(res.kind, res.text);
    } catch (e) { $("out").innerHTML = problemBox("load", e.message || String(e)); }
    finally { S.busy = false; syncButtons(); syncLang(); }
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

  function lockIn(st, l, rows) {
    st.rows = rows; st.lang = l;
    st.passed = rows.filter(function (r) { return r.status === "PASS"; }).length;
    st.marks = Math.max(0, st.passed - st.hints * HINT_COST);
    st.submitted = true; st.done = Date.now();
    renderWork(); renderAfter(); renderHints(); renderSteps();
    setTimeout(function () { $("after").scrollIntoView({ behavior: "smooth", block: "start" }); }, 60);
  }

  async function submitJs() {
    if (S.busy) return;
    var i = S.q, p = DATA[i], st = S.per[i];
    var ok = await confirmBox("Submit Question " + (i + 1) + " (JavaScript)?",
      "<ul><li>Your code is checked against <b>" + TESTS + " hidden tests</b>, 1 mark each.</li>" +
      (st.hints ? "<li>Hints used: " + st.hints + " (−" + st.hints * HINT_COST + ").</li>" : "") +
      "<li>After submitting you <b>can't change</b> this answer. The model answer is shown.</li>" +
      "<li>If your code has a syntax error, nothing is used up — fix it and submit again.</li></ul>", "Submit");
    if (!ok) return;
    S.busy = true; syncButtons(); syncLang();
    $("out").innerHTML = progressBox("Running…");
    try {
      var res = await JSRunner.run(p.method, st.js, st.hidden, function (k, n) { var el = $("progText"); if (el) el.textContent = "Running hidden test " + k + " of " + n + "…"; });
      if (!res.ok) { $("out").innerHTML = problemBox(res.kind, res.text) + '<p class="muted">Nothing was used up. Fix it and submit again.</p>'; return; }
      S.busy = false;
      lockIn(st, "js", res.rows);
    } catch (e) { $("out").innerHTML = problemBox("load", e.message || String(e)); }
    finally { S.busy = false; syncButtons(); syncLang(); }
  }

  async function submitJava() {
    if (S.busy) return;
    var i = S.q, st = S.per[i];
    st.paste = $("paste").value;
    var r = checkPaste();
    if (!r || !r.ok) { $("pstat").className = "pstat bad"; if (!r) $("pstat").textContent = "Paste the answer block from your Main.java run first."; $("paste").focus(); return; }
    var missing = TESTS - r.count;
    var ok = await confirmBox("Submit Question " + (i + 1) + " (Java)?",
      "<ul><li>Your " + r.count + " answers are checked against the <b>" + TESTS + " hidden tests</b>, 1 mark each." + (missing ? " <b>" + missing + " missing</b> answer" + (missing > 1 ? "s count" : " counts") + " as wrong." : "") + "</li>" +
      (st.hints ? "<li>Hints used: " + st.hints + " (−" + st.hints * HINT_COST + ").</li>" : "") +
      "<li>After submitting you <b>can't change</b> this answer. The model answer is shown.</li></ul>", "Submit");
    if (!ok) return;
    var rows = st.hidden.map(function (h, k) {
      var a = r.answers[k + 1];
      if (a === undefined) return { id: h.id, status: "MISS", got: "", err: "" };
      if (a === "TLE") return { id: h.id, status: "TLE", got: "", err: "" };
      if (/^ERR\b/.test(a)) return { id: h.id, status: "ERR", got: "", err: a.replace(/^ERR\s*/, "") };
      return { id: h.id, status: a === h.expected ? "PASS" : "FAIL", got: a, err: "" };
    });
    lockIn(st, "java", rows);
  }

  function renderAfter() {
    var p = DATA[S.q], st = S.per[S.q];
    $("after").hidden = false;
    $("mark").innerHTML = "<b>" + st.marks + " / " + TESTS + " marks</b> — " + st.passed + " of " + TESTS + " hidden tests passed" + (st.hints ? ", " + st.hints + " hint" + (st.hints > 1 ? "s" : "") + " (−" + st.hints * HINT_COST + ")" : "") + " · " + LANG_NAME[st.lang] + ".";
    $("idea").innerHTML = p.idea;
    var first = st.lang === "java" ? "java" : "js";
    var card = function (l) { return '<div class="code-card" data-l="' + l + '"' + (l === first ? "" : " hidden") + '><span class="lang-tag">// model answer · ' + LANG_NAME[l] + "</span>" + highlight(l === "java" ? p.solution : p.solutionJs) + "</div>"; };
    $("model").innerHTML = '<div class="row-tabs"><button type="button" class="tab' + (first === "java" ? " on" : "") + '" data-l="java">Java</button><button type="button" class="tab' + (first === "js" ? " on" : "") + '" data-l="js">JavaScript</button></div>' + card("java") + card("js");
    $("cplx").textContent = p.complexity;
    $("brute").textContent = p.brute;
    $("follow").textContent = p.followUp;
    $("out").innerHTML = '<div class="sum ' + (st.passed === TESTS ? "ok" : "bad") + '">Hidden tests: ' + st.passed + " / " + TESTS + " passed</div>" + hiddenTable(st.rows);
  }

  function next() { if (S.q < DATA.length - 1) { S.q++; renderQuestion(); } else finish(); }

  function finish() {
    S.finished = Date.now();
    renderSteps();
    var total = 0, rows = DATA.map(function (p, i) {
      var st = S.per[i]; total += st.marks;
      return "<tr><td>" + (i + 1) + "</td><td>" + esc(p.title) + "</td><td>" + LANG_NAME[st.lang] + "</td><td>" + st.passed + " / " + TESTS + "</td><td>" + (st.hints ? "−" + st.hints * HINT_COST : "0") + "</td><td><b>" + st.marks + "</b></td><td>" + fmtTime(st.done - st.opened) + "</td></tr>";
    }).join("");
    var max = TESTS * DATA.length;
    $("scoreBig").textContent = total + " / " + max;
    $("scorePct").textContent = Math.round((100 * total) / max) + "%";
    $("scoreWho").textContent = S.name;
    $("scoreAttempt").textContent = S.attempt;
    $("scoreWhen").textContent = new Date(S.finished).toLocaleString() + " · total time " + fmtTime(S.finished - S.started);
    $("scoreRows").innerHTML = rows;
    show("score");
    window.scrollTo(0, 0);
  }

  function start() {
    var name = $("name").value.trim();
    if (!name) { $("name").focus(); return; }
    S = fresh(name);
    show("quiz");
    renderQuestion();
  }

  async function restart() {
    var ok = !S || S.finished ? true : await confirmBox("Start again?", "<p>Your code, hints and marks are cleared and you begin blank from Question 1, with new hidden tests.</p>", "Start again");
    if (!ok) return;
    var name = S ? S.name : "";
    S = null;
    $("name").value = name;
    $("startBtn").disabled = !name;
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
  $("langJs").onclick = function () { setLang("js"); };
  $("langJava").onclick = function () { setLang("java"); };
  $("name").addEventListener("input", function () { $("startBtn").disabled = !$("name").value.trim(); });
  $("name").addEventListener("keydown", function (e) { if (e.key === "Enter") start(); });
  $("startBtn").onclick = start;
  $("code").addEventListener("keydown", editorKeys);
  $("code").addEventListener("input", changed);
  $("code").addEventListener("scroll", function () { $("gutter").scrollTop = $("code").scrollTop; });
  $("paste").addEventListener("input", function () { if (S) { S.per[S.q].paste = $("paste").value; checkPaste(); } });
  $("runBtn").onclick = runSamples;
  $("submitBtn").onclick = function () { if (this.dataset.mode === "next") next(); else submitJs(); };
  $("submitJavaBtn").onclick = function () { if (this.dataset.mode === "next") next(); else submitJava(); };
  $("resetBtn").onclick = async function () {
    if (await confirmBox("Reset the code?", "<p>Your JavaScript for this question goes back to the starting template.</p>", "Reset")) { S.per[S.q].js = DATA[S.q].starterJs; $("code").value = S.per[S.q].js; updateGutter(); }
  };
  $("copyStarter").onclick = function () { copyText(DATA[S.q].starter, "copiedStarter"); };
  $("copyMain").onclick = function () { copyText(mainJava(), "copiedMain"); };
  $("dlMain").onclick = function () {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([mainJava()], { type: "text/x-java" }));
    a.download = "Main.java"; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  };
  $("model").addEventListener("click", function (e) {
    var b = e.target.closest(".tab"); if (!b) return;
    this.querySelectorAll(".tab").forEach(function (t) { t.classList.toggle("on", t === b); });
    this.querySelectorAll(".code-card").forEach(function (c) { c.hidden = c.dataset.l !== b.dataset.l; });
  });
  $("hintBtn").onclick = function () {
    var st = S.per[S.q];
    if (st.submitted || st.hints >= DATA[S.q].hints.length) return;
    st.hints++; renderHints();
    var last = $("hintList").lastElementChild; if (last) last.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };
  $("againBtn").onclick = restart;
  $("restartLink").onclick = function (e) { e.preventDefault(); restart(); };
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !$("modal").hidden) $("mCancel").click(); });
  window.addEventListener("beforeunload", function (e) { if (S && !S.finished) { e.preventDefault(); e.returnValue = ""; } });

  $("startBtn").disabled = true;
  renderSteps();
  show("start");
})();
