/* Runs student Java in the browser: CheerpJ (a Java VM in WebAssembly) runs the
   real javac from javac8.jar, then the checker class for the current question.
   Every job goes through one queue, so compiles and runs never overlap. */
window.DPRunner = (function () {
  "use strict";
  var LIMIT_MS = 1500; // time limit per test
  var KEEP_MS = 6000;  // gap between keep-warm compiles while the page is open
  var CP = "/files/";
  // javac slows down sharply (to ~45 s a compile) once it has sat unused for some
  // seconds, so a tiny class is recompiled in the background to keep it fast.
  var KEEP_SRC = "class __Ka { int f(int[] a, String s) { int r = 0; for (int i = 0; i < a.length; i++) { r = Math.max(r, a[i]); } " +
    "switch (r) { case 1: r++; break; default: r--; } int[][] d = new int[2][3]; java.util.List<Integer> l = new java.util.ArrayList<>(); " +
    "l.add(r); while (r > 5) r /= 2; return r + s.charAt(0) + d[1][2] + l.get(0) + (s.isEmpty() ? 1 : 0); } " +
    "boolean g(long x) { return x % 2 == 0 && new StringBuilder().append(x).length() > 0; } " +
    "static Object h(int id) { switch (id) { case 0: return new __Ka().f(new int[]{1, 2, 3}, \"ab\"); } return \"x\"; } }";
  // Compiled at start-up so javac meets the constructs students typically write.
  var WARM_SRC = [
    "import java.util.*;",
    "class Solution {",
    "    private long[] memo;",
    "    private Map<String, Integer> cache = new HashMap<>();",
    "    public int rob(int[] nums) {",
    "        int n = nums.length;",
    "        if (n == 0) return 0;",
    "        int[] pre = new int[n + 1];",
    "        for (int i = 1; i <= n; i++) pre[i] = pre[i - 1] + Math.min(nums[i - 1], 7) * (i % 3);",
    "        memo = new long[n + 2];",
    "        Arrays.fill(memo, -1L);",
    "        long f = fib(Math.min(n + 1, 40));",
    "        boolean[] seen = new boolean[(int) Math.min(f, 50L) + 1];",
    "        seen[0] = true;",
    "        for (int x : nums) for (int s = 1; s < seen.length; s++) seen[s] = seen[s - 1] ^ (x % 2 == 0);",
    "        String a = \"tomato\", b = \"potato\";",
    "        int[][] t = new int[a.length() + 1][b.length() + 1];",
    "        for (int i = 1; i <= a.length(); i++)",
    "            for (int j = 1; j <= b.length(); j++)",
    "                t[i][j] = a.charAt(i - 1) == b.charAt(j - 1) ? t[i - 1][j - 1] + 1 : Math.max(t[i - 1][j], t[i][j - 1]);",
    "        List<Integer> list = new ArrayList<>();",
    "        for (int i = 0; i < Math.min(3, n); i++) list.add(nums[i]);",
    "        Collections.sort(list);",
    "        Integer boxed = cache.get(a + \",\" + b);",
    "        if (boxed == null) cache.put(a + \",\" + b, t[a.length()][b.length()]);",
    "        StringBuilder sb = new StringBuilder();",
    "        sb.append(list.size()).append(':').append(Integer.MAX_VALUE > 0);",
    "        Integer[] boxes = {3, 1, 2};",
    "        Arrays.sort(boxes, (x, y) -> Integer.compare(x, y));",
    "        int r = pre[n];",
    "        while (r < 0) r++;",
    "        do { r += 0; } while (r < 0);",
    "        return r + (sb.length() > 100 ? 1 : 0) + (seen[0] ? 0 : 1) + (int) (f % 2);",
    "    }",
    "    private long fib(int i) {",
    "        if (i < 2) return i;",
    "        if (memo[i] != -1L) return memo[i];",
    "        return memo[i] = fib(i - 1) + fib(i - 2);",
    "    }",
    "    static long helper(long x, double y, char c, String s) {",
    "        return (long) (x * y) + c + s.length() + s.substring(0, Math.min(1, s.length())).indexOf('a') + Long.MAX_VALUE % 7;",
    "    }",
    "}",
  ].join("\n");
  // Runtime files javac needs; fetched in parallel at start-up instead of one by one.
  var PRELOAD = {"/lt/8/jre/lib/rt.jar":[0,131072,10223616,10878976,11403264,12189696,12320768,12713984,15073280,15335424,15466496,15597568,17563648,17956864,18350080,18612224,18743296,18874368,19005440,19136512,20840448,20971520,21102592,21626880,21757952,21889024,22151168,22937600,23068672,23592960,23724032,27000832],"/lt/etc/users":[0,131072],"/lt/etc/localtime":[],"/lt/8/jre/lib/cheerpj-awt.jar":[0,131072],"/lt/8/lib/ext/meta-index":[0,131072],"/lt/8/lib/ext":[],"/lt/8/lib/ext/index.list":[],"/lt/8/lib/ext/localedata.jar":[0,131072,1048576,1179648],"/lt/8/jre/lib/jsse.jar":[0,131072,786432,917504],"/lt/8/jre/lib/jce.jar":[0,131072],"/lt/8/jre/lib/charsets.jar":[0,131072,1703936,1835008],"/lt/8/jre/lib/resources.jar":[0,131072,1048576,1179648],"/lt/8/jre/lib/javaws.jar":[0,131072,1441792,1703936],"/lt/8/lib/ext/sunec.jar":[0,131072],"/lt/8/lib/ext/sunjce_provider.jar":[0,262144],"/lt/8/lib/ext/zipfs.jar":[0,131072],"/lt/8/jre/lib/meta-index":[0,131072],"/lt/8/jre/lib":[],"/lt/8/lib/ct.sym":[0,131072,5898240,6422528,7340032,7733248,8257536,8388608,15728640,17432576]};

  var state = { phase: "idle", detail: "" };
  var listeners = [];
  function setPhase(phase, detail) {
    state.phase = phase; state.detail = detail || "";
    listeners.forEach(function (f) { try { f(state); } catch (e) {} });
  }
  var initP = null;
  var queue = Promise.resolve();
  function serial(fn) { var p = queue.then(fn, fn); queue = p.catch(function () {}); return p; }
  function consoleEl() { return document.getElementById("console"); }

  var keepOn = false, keepTimer = null;
  function scheduleKeep() {
    clearTimeout(keepTimer);
    if (keepOn) keepTimer = setTimeout(keepTick, KEEP_MS);
  }
  function keepTick() {
    if (!keepOn || document.hidden || state.phase !== "ready") return scheduleKeep();
    serial(async function () {
      if (state.phase !== "ready") return;
      var con = consoleEl(), before = con.textContent;
      try { await cheerpjRunMain("com.sun.tools.javac.Main", "/str/javac8.jar", "-proc:none", "-g:none", "-nowarn", "-d", CP, "/str/__Ka.java"); } catch (e) {}
      con.textContent = before;
    }).then(scheduleKeep, scheduleKeep);
  }
  document.addEventListener("visibilitychange", function () { if (!document.hidden && keepOn) { clearTimeout(keepTimer); keepTick(); } });

  function init() {
    if (initP) return initP;
    initP = (async function () {
      try { if (window.CJ_READY) await window.CJ_READY; }
      catch (e) { throw new Error("your browser could not download the Java runtime from cjrtnc.leaningtech.com (" + e.message + ")."); }
      if (typeof cheerpjInit !== "function") throw new Error("your browser could not start the Java runtime (CheerpJ).");
      setPhase("loading", "Loading Java…");
      var jarP = fetch("javac8.jar").then(function (r) { if (!r.ok) throw new Error("javac8.jar: HTTP " + r.status); return r.arrayBuffer(); });
      try { await cheerpjInit({ status: "none", preloadResources: PRELOAD }); }
      catch (e) { throw new Error("the Java runtime (CheerpJ) failed to start: " + (e && e.message ? e.message : e)); }
      cheerpOSAddStringFile("/str/javac8.jar", new Uint8Array(await jarP));
    })();
    initP.catch(function (e) { setPhase("error", e.message || String(e)); });
    return initP;
  }

  async function javac(files) {
    var con = consoleEl(); con.textContent = "";
    var args = ["com.sun.tools.javac.Main", "/str/javac8.jar", "-proc:none", "-g:none", "-nowarn", "-encoding", "UTF-8", "-d", CP].concat(files);
    var code = await cheerpjRunMain.apply(null, args);
    return { code: code, log: con.textContent };
  }

  // Turn javac output into something a student can act on.
  function tidyCompile(log, signature) {
    var lines = log.replace(/\r/g, "").split("\n");
    var judgeErr = lines.some(function (l) { return l.indexOf("/str/__Judge.java") === 0; });
    var own = [], skip = false;
    for (var i = 0; i < lines.length; i++) {
      var l = lines[i];
      if (l.indexOf("/str/__Judge.java") === 0) { skip = true; continue; }
      if (l.indexOf("/str/") === 0) skip = false;
      if (skip) continue;
      if (/^\d+ errors?$/.test(l) || /^Note: /.test(l)) continue;
      own.push(l.replace(/^\/str\//, ""));
    }
    var text = own.join("\n").trim();
    if (judgeErr) {
      var msg = "The checker could not call your method. Keep the class named Solution and the method exactly:\n    " + signature;
      text = text ? text + "\n\n" + msg : msg;
    }
    return text || log.trim();
  }

  function parseRows(txt) {
    var un = function (s) { return s.replace(/\\(\\|t|n)/g, function (m, c) { return c === "t" ? "\t" : c === "n" ? "\n" : "\\"; }); };
    return txt.split("\n").filter(Boolean).map(function (l) {
      var f = l.split("\t");
      return { id: +f[0], status: f[1], got: un(f[2] || ""), ms: +f[3], err: un(f[4] || ""), out: un(f[5] || "") };
    });
  }

  async function compileAndRun(problem, src, mode, onProgress) {
    await init();
    var clean = DPInstrument.stripPackage(src);
    cheerpOSAddStringFile("/str/Solution.java", DPInstrument.instrument(clean));
    cheerpOSAddStringFile("/str/__Judge.java", problem.judge);
    setPhase("busy", "Compiling…");
    var c = await javac(["/str/Solution.java", "/str/__Judge.java"]);
    if (c.code !== 0) {
      // Compile the untouched code again so error messages show the student's own lines.
      cheerpOSAddStringFile("/str/Solution.java", clean);
      var c2 = await javac(["/str/Solution.java", "/str/__Judge.java"]);
      if (c2.code !== 0) return { ok: false, kind: "compile", text: tidyCompile(c2.log, problem.signature) };
      return { ok: false, kind: "internal", text: "Your code compiles, but the checker could not add its time-limit checks to it. Please show this code to your teacher.\n\n" + tidyCompile(c.log, problem.signature) };
    }
    setPhase("busy", mode === "s" ? "Running sample tests…" : "Running hidden tests…");
    var out = CP + "r" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8) + ".txt";
    var con = consoleEl(); con.textContent = "";
    var mo = new MutationObserver(function () {
      var m = con.textContent.match(/@@(\d+)\/(\d+)\s*$/);
      if (m && onProgress) onProgress(+m[1], +m[2]);
    });
    mo.observe(con, { childList: true, subtree: true, characterData: true });
    try { await cheerpjRunMain("__Judge", CP, out, mode, String(LIMIT_MS)); }
    finally { mo.disconnect(); }
    var txt = null;
    try { txt = await (await cjFileBlob(out)).text(); } catch (e) {}
    if (!txt || con.textContent.indexOf("@@done") < 0) {
      var tail = con.textContent.replace(/@@\d+\/\d+\n?/g, "").trim();
      return { ok: false, kind: "runtime", text: "The tests stopped before finishing" + (/exit/i.test(src) ? " — did your code call System.exit()?" : ".") + (tail ? "\n\n" + tail : "") };
    }
    return { ok: true, rows: parseRows(txt) };
  }

  function run(problem, src, mode, onProgress) {
    return serial(async function () {
      try { return await compileAndRun(problem, src, mode, onProgress); }
      finally { if (state.phase !== "error") setPhase("ready"); scheduleKeep(); }
    });
  }

  // At start-up compile and run the first checker, then compile twice more: the
  // first javac run in a fresh page is slow (about a minute) while the Java VM
  // warms up; once warm, a compile takes a second or two.
  function warmUp(problem) {
    return serial(async function () {
      try {
        await init();
        cheerpOSAddStringFile("/str/__Ka.java", KEEP_SRC);
        setPhase("warming", "Warming up the Java compiler (step 1 of 3)…");
        cheerpOSAddStringFile("/str/Solution.java", DPInstrument.instrument(WARM_SRC));
        cheerpOSAddStringFile("/str/__Judge.java", problem.judge);
        var c = await javac(["/str/Solution.java", "/str/__Judge.java"]);
        if (c.code === 0) await cheerpjRunMain("__Judge", CP, CP + "warm.txt", "s", String(LIMIT_MS));
        setPhase("warming", "Warming up the Java compiler (step 2 of 3)…");
        await javac(["/str/Solution.java", "/str/__Judge.java"]);
        setPhase("warming", "Warming up the Java compiler (step 3 of 3)…");
        await javac(["/str/__Ka.java"]);
        consoleEl().textContent = "";
        setPhase("ready");
        keepOn = true; scheduleKeep();
      } catch (e) { setPhase("error", e.message || String(e)); }
    });
  }

  return {
    LIMIT_MS: LIMIT_MS,
    state: state,
    onPhase: function (f) { listeners.push(f); f(state); },
    init: init,
    warmUp: warmUp,
    run: run,
    keepWarm: function (on) { keepOn = !!on && state.phase !== "error"; scheduleKeep(); },
  };
})();
