/* Runs student JavaScript in a Web Worker, one test at a time. A test that runs
   past the time limit is stopped by terminating the worker, so an endless loop
   never freezes the page. */
window.JSRunner = (function () {
  "use strict";
  var LIMIT_MS = 2000;

  // Appended after the student's code (on its own lines, so error line numbers
  // match the student's editor).
  function runnerSource(name) {
    return "\n;(function () {\n" +
      "  var fn = typeof " + name + " === 'function' ? " + name + " : (typeof Solution === 'function' && Solution.prototype && typeof Solution.prototype." + name + " === 'function') ? function () { var s = new Solution(); return s." + name + ".apply(s, arguments); } : null;\n" +
      "  function fmt(v) { if (typeof v === 'string') return v; try { return JSON.stringify(v); } catch (e) { return String(v); } }\n" +
      "  function show(v) { return typeof v === 'number' || typeof v === 'boolean' ? String(v) : v === undefined ? 'undefined' : fmt(v); }\n" +
      "  function where(err) { var m = String(err && err.stack || '').match(/blob:[^\\s)]*:(\\d+):(\\d+)/); return m ? ' (line ' + m[1] + ')' : ''; }\n" +
      "  self.onmessage = function (e) {\n" +
      "    var m = e.data, logs = [], size = 0;\n" +
      "    var log = function () { var s = Array.prototype.map.call(arguments, fmt).join(' '); if (size < 4000) { logs.push(s); size += s.length + 1; } };\n" +
      "    console.log = console.info = console.warn = console.error = console.debug = log;\n" +
      "    var t0 = performance.now();\n" +
      "    try { var r = fn.apply(null, m.args); postMessage({ id: m.id, ok: true, value: show(r), ms: Math.round(performance.now() - t0), out: logs.join('\\n') }); }\n" +
      "    catch (err) { postMessage({ id: m.id, ok: false, err: (err && err.name ? err.name + ': ' + err.message : String(err)) + where(err), ms: Math.round(performance.now() - t0), out: logs.join('\\n') }); }\n" +
      "  };\n" +
      "  postMessage({ ready: true, found: !!fn });\n" +
      "})();\n";
  }

  function spawn(code, name) {
    return new Promise(function (resolve) {
      var url = URL.createObjectURL(new Blob([code + runnerSource(name)], { type: "text/javascript" }));
      var w = new Worker(url), settled = false;
      var finish = function (v) { if (settled) return; settled = true; clearTimeout(timer); URL.revokeObjectURL(url); resolve(v); };
      var timer = setTimeout(function () { w.terminate(); finish({ ok: false, kind: "load", text: "Your code did not finish loading within " + LIMIT_MS / 1000 + " s. Is there an endless loop outside the function?" }); }, LIMIT_MS);
      w.onerror = function (e) {
        e.preventDefault(); w.terminate();
        var msg = String(e.message || "Error").replace(/^Uncaught /, "");
        finish({ ok: false, kind: /SyntaxError/.test(msg) ? "syntax" : "load", text: msg + (e.lineno ? " (line " + e.lineno + ")" : "") });
      };
      w.onmessage = function (e) {
        if (!e.data || !e.data.ready) return;
        if (!e.data.found) { w.terminate(); finish({ ok: false, kind: "name", text: "No function named " + name + " was found. Keep the function name and parameters exactly as given." }); }
        else finish({ ok: true, worker: w });
      };
    });
  }

  function runOne(w, test) {
    return new Promise(function (resolve) {
      var timer = setTimeout(function () { w.terminate(); resolve({ status: "TLE", ms: LIMIT_MS, dead: true }); }, LIMIT_MS);
      w.onmessage = function (e) {
        var d = e.data; if (!d || d.id !== test.id) return;
        clearTimeout(timer);
        resolve(d.ok ? { status: "DONE", got: d.value, ms: d.ms, out: d.out } : { status: "ERR", err: d.err, ms: d.ms, out: d.out });
      };
      w.onerror = function (e) { e.preventDefault(); clearTimeout(timer); w.terminate(); resolve({ status: "ERR", err: String(e.message || "Error").replace(/^Uncaught /, ""), dead: true }); };
      w.postMessage({ id: test.id, args: test.args });
    });
  }

  // tests: [{ id, args, expected }] -> { ok, rows } or { ok: false, kind, text }
  async function run(name, code, tests, onProgress) {
    var w = null, rows = [];
    try {
      for (var k = 0; k < tests.length; k++) {
        if (!w) { var s = await spawn(code, name); if (!s.ok) return s; w = s.worker; }
        if (onProgress) onProgress(k + 1, tests.length);
        var r = await runOne(w, tests[k]);
        if (r.dead) w = null;
        var status = r.status === "DONE" ? (r.got === tests[k].expected ? "PASS" : "FAIL") : r.status;
        rows.push({ id: tests[k].id, status: status, got: r.got || "", ms: r.ms || 0, err: r.err || "", out: r.out || "" });
      }
      return { ok: true, rows: rows };
    } finally { if (w) w.terminate(); }
  }

  return { LIMIT_MS: LIMIT_MS, run: run };
})();
