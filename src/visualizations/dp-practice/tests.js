/* Hidden tests for each attempt (seeded, so the same attempt code always gives the
   same tests), display helpers, and the Main.java test program for Java mode. */
(function (root) {
  "use strict";

  function seedOf(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seedStr) {
    var a = seedOf(seedStr);
    return function () { a = (a + 0x6d2b79f5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  // Each generator returns 10 argument lists, small edge cases first, then large inputs
  // that only an efficient (polynomial) solution finishes within the time limit.
  var GEN = {
    rob: function (R) {
      return [[[7]], [[4, 9]], [[0, 0, 0, 0]], [[2, 1, 1, 2]], [R.arr(20, 0, 400)],
        [R.arr(45, 0, 400)], [R.arr(60, 0, 400)], [R.arr(75, 0, 400)], [R.arr(90, 0, 400)], [R.arr(100, 0, 400)]];
    },
    coins: function (R) {
      return [[[3], 0], [[4], 7], [[1, 3, 4], 6], [[2147483647, 5], 15],
        [[2, 5, 10], R.int(300, 499)], [R.distinct(3, 7, 30), R.int(450, 600)], [[6, 10], 2 * R.int(350, 499) + 1],
        [[1, 2, 5, 10, 20, 50, 100, 200], R.int(900, 999)], [R.pick([31, 37, 41, 43, 47, 53, 59], 5), R.int(900, 1000)],
        [R.distinct(12, 20, 150), R.int(950, 1000)]];
    },
    ways: function (R) {
      return [[0, [7]], [3, [2]], [4, [1, 2]], [12, [3, 5, 7]],
        [R.int(250, 300), [1, 2, 5, 10, 20, 50, 100, 200]], [R.int(450, 500), [3, 7, 11, 13]],
        [R.int(500, 600), [2, 3, 5, 7, 11, 13, 17]], [5 * R.int(150, 200), [5, 10, 25, 50]],
        [2 * R.int(300, 499) + 1, [4, 6, 8]], [R.int(900, 1000), R.distinct(12, 15, 300)]];
    },
    edit: function (R) {
      return [["", ""], ["table", ""], ["same", "same"], ["kitten", "sitting"],
        [R.word(25, "abcd"), R.word(27, "abcd")], [R.word(40, "abcde"), R.word(36, "abcde")],
        [R.word(60, "acgt"), R.word(65, "acgt")], [R.word(100, "abcdefgh"), R.word(95, "abcdefgh")],
        [R.word(150, "xyz"), R.word(140, "xyz")], [R.word(200, "abcdefghijklmnopqrstuvwxyz"), R.word(200, "abcdefghijklmnopqrstuvwxyz")]];
    },
    part: function (R) {
      var evenSum = function (a) { var s = a.reduce(function (x, y) { return x + y; }, 0); if (s % 2) a[0] = a[0] === 100 ? 99 : a[0] + 1; return a; };
      return [[[7]], [[4, 4]], [[1, 2, 5]], [[3, 1, 1, 2, 2, 1]], [[1, 2, 3, 4, 5, 6, 7]],
        [[100].concat(new Array(30).fill(2))],
        [R.shuffle([2].concat(R.arr(39, 1, 25).map(function (x) { return 4 * x; })))],
        [evenSum(R.arr(100, 1, 100))],
        [R.shuffle([2].concat(R.arr(99, 1, 25).map(function (x) { return 4 * x; })))],
        [evenSum(R.arr(100, 1, 100))]];
    },
  };

  function helpers(r) {
    var int = function (a, b) { return a + Math.floor(r() * (b - a + 1)); };
    return {
      int: int,
      arr: function (n, a, b) { var x = []; for (var i = 0; i < n; i++) x.push(int(a, b)); return x; },
      word: function (n, alpha) { var s = ""; for (var i = 0; i < n; i++) s += alpha[int(0, alpha.length - 1)]; return s; },
      distinct: function (n, a, b) { var s = {}, out = []; while (out.length < n) { var v = int(a, b); if (!s[v]) { s[v] = 1; out.push(v); } } return out; },
      pick: function (list, n) { var c = list.slice(), out = []; while (out.length < n) out.push(c.splice(int(0, c.length - 1), 1)[0]); return out; },
      shuffle: function (a) { for (var i = a.length - 1; i > 0; i--) { var j = int(0, i); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; },
    };
  }

  // tests for one problem in one attempt: [{ id, args }]
  function hiddenTests(problemId, attempt) {
    var R = helpers(rng(attempt + ":" + problemId));
    return GEN[problemId](R).map(function (args, i) { return { id: 100 + i, args: args }; });
  }

  // ---------- display ----------
  function typeOf(v) { return Array.isArray(v) ? "int[]" : typeof v === "string" ? "String" : "int"; }
  function show(v) { return Array.isArray(v) ? "[" + v.join(", ") + "]" : typeof v === "string" ? JSON.stringify(v) : String(v); }
  function showShort(v) {
    if (Array.isArray(v) && v.length > 16) return "[" + v.slice(0, 12).join(", ") + ", … ] (" + v.length + " numbers)";
    if (typeof v === "string" && v.length > 40) return JSON.stringify(v.slice(0, 32) + "…") + " (" + v.length + " letters)";
    return show(v);
  }
  function fmtArgs(p, args, short) { return args.map(function (a, i) { return p.params[i].name + " = " + (short ? showShort : show)(a); }).join(", "); }

  // ---------- Java test program ----------
  function jlit(v) { return Array.isArray(v) ? "new int[]{" + v.join(", ") + "}" : typeof v === "string" ? JSON.stringify(v) : String(v); }
  function wrap(line, width, indent) { // keep long array literals readable
    if (line.length <= width) return line;
    var out = [], cur = "";
    line.split(", ").forEach(function (part, i, all) {
      var piece = part + (i < all.length - 1 ? "," : "");
      if ((cur + " " + piece).length > width && cur) { out.push(cur); cur = indent + piece; }
      else cur = cur ? cur + " " + piece : piece;
    });
    out.push(cur);
    return out.join("\n");
  }
  function javaProgram(p, qNum, attempt, hidden, limitMs) {
    var call = function (args) { return "() -> new Solution()." + p.method + "(" + args.map(jlit).join(", ") + ")"; };
    var L = [];
    L.push("import java.util.*;");
    L.push("import java.util.concurrent.*;");
    L.push("");
    L.push("/*");
    L.push(" * DP Interview Practice - Question " + qNum + ": " + p.title);
    L.push(" * Attempt " + attempt + ". The tests are different for every attempt.");
    L.push(" *");
    L.push(" * 1. Save this file as Main.java in the same folder as your Solution.java");
    L.push(" *    (or paste your class Solution at the bottom of this file).");
    L.push(" * 2. Compile and run:");
    L.push(" *        javac Main.java Solution.java      (or just: javac Main.java)");
    L.push(" *        java Main");
    L.push(" * 3. Copy the lines from \"=====\" to \"=====\" into the page and submit.");
    L.push(" * Please don't edit this file. Each test has a " + limitMs / 1000 + " s time limit.");
    L.push(" *");
    L.push(" * Your method must be:  " + p.signature);
    L.push(" */");
    L.push("public class Main {");
    L.push("    static final long LIMIT_MS = " + limitMs + ";");
    L.push("");
    L.push("    public static void main(String[] args) {");
    L.push("        List<Callable<Object>> examples = new ArrayList<>();");
    L.push("        List<Callable<Object>> tests = new ArrayList<>();");
    L.push("        String[] expected = {" + p.samples.map(function (s) { return JSON.stringify(s.expected); }).join(", ") + "};");
    p.samples.forEach(function (s) { L.push(wrap("        examples.add(" + call(s.args) + ");", 110, "            ")); });
    hidden.forEach(function (t) { L.push(wrap("        tests.add(" + call(t.args) + ");", 110, "            ")); });
    L.push("");
    L.push("        ExecutorService pool = Executors.newCachedThreadPool(r -> {");
    L.push("            Thread t = new Thread(null, r, \"test\", 1L << 29);");
    L.push("            t.setDaemon(true);");
    L.push("            return t;");
    L.push("        });");
    L.push("        System.out.println(\"Examples (checked here, not scored):\");");
    L.push("        for (int i = 0; i < examples.size(); i++) {");
    L.push("            String got = run(pool, examples.get(i));");
    L.push("            System.out.println(\"  Example \" + (i + 1) + \": \" + (got.equals(expected[i]) ? \"PASS\" : \"FAIL\")");
    L.push("                    + \"   expected \" + expected[i] + \", got \" + got);");
    L.push("        }");
    L.push("        System.out.println();");
    L.push("        System.out.println(\"===== copy from this line =====\");");
    L.push("        System.out.println(\"DPP Q" + qNum + " " + attempt + "\");");
    L.push("        for (int i = 0; i < tests.size(); i++) {");
    L.push("            System.out.println(\"H\" + (i + 1) + \" \" + run(pool, tests.get(i)));");
    L.push("        }");
    L.push("        System.out.println(\"===== to this line =====\");");
    L.push("        System.exit(0);");
    L.push("    }");
    L.push("");
    L.push("    static String run(ExecutorService pool, Callable<Object> test) {");
    L.push("        Future<Object> f = pool.submit(test);");
    L.push("        try {");
    L.push("            return String.valueOf(f.get(LIMIT_MS, TimeUnit.MILLISECONDS));");
    L.push("        } catch (TimeoutException e) {");
    L.push("            f.cancel(true);");
    L.push("            return \"TLE\";");
    L.push("        } catch (ExecutionException e) {");
    L.push("            return \"ERR \" + String.valueOf(e.getCause()).replace('\\n', ' ');");
    L.push("        } catch (InterruptedException e) {");
    L.push("            return \"ERR interrupted\";");
    L.push("        }");
    L.push("    }");
    L.push("}");
    L.push("");
    return L.join("\n");
  }

  // Read the block the student pasted from the Java program's output.
  function parseJavaOutput(text, qNum, attempt) {
    var lines = String(text || "").replace(/\r/g, "").split("\n");
    var head = -1, got = {}, headerSeen = null;
    for (var i = 0; i < lines.length; i++) {
      var m = lines[i].trim().match(/^DPP Q(\d+) ([A-Z0-9]+)$/);
      if (m) { headerSeen = { q: +m[1], attempt: m[2] }; if (+m[1] === qNum && m[2] === attempt) head = i; }
    }
    if (head < 0) return { ok: false, headerSeen: headerSeen };
    for (var j = head + 1; j < lines.length; j++) {
      var l = lines[j].trim();
      if (/^=====/.test(l)) break;
      var h = l.match(/^H(\d+) (.*)$/);
      if (h && !(h[1] in got)) got[+h[1]] = h[2].trim();
    }
    return { ok: true, answers: got, count: Object.keys(got).length };
  }

  var api = { hiddenTests: hiddenTests, fmtArgs: fmtArgs, show: show, javaProgram: javaProgram, parseJavaOutput: parseJavaOutput, typeOf: typeOf };
  if (typeof module !== "undefined") module.exports = api; else root.DPTests = api;
})(this);
