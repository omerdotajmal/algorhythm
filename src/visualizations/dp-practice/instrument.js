// Inserts time-limit checks into student Java source without adding newlines,
// so javac line numbers stay the same. Loops get a check in the condition (or at
// the start of the body for while(true)/for(;;)); method, constructor and lambda
// bodies get a check on entry (catches runaway recursion).
(function (root) {
  const KW_BLOCK = new Set(["if", "for", "while", "switch", "catch", "synchronized", "try", "do", "else", "finally", "return", "new", "throw", "case", "assert"]);
  function lex(src) {
    const toks = []; let i = 0; const n = src.length;
    while (i < n) {
      const c = src[i];
      if (c === "/" && src[i + 1] === "/") { while (i < n && src[i] !== "\n") i++; continue; }
      if (c === "/" && src[i + 1] === "*") { i += 2; while (i < n && !(src[i] === "*" && src[i + 1] === "/")) i++; i += 2; continue; }
      if (/\s/.test(c)) { i++; continue; }
      if (c === '"' || c === "'") {
        const s = i; i++;
        while (i < n && src[i] !== c && src[i] !== "\n") { if (src[i] === "\\") i++; i++; }
        i++; toks.push({ t: "lit", v: src.slice(s, i), s, e: i }); continue;
      }
      if (/[A-Za-z_$]/.test(c)) { const s = i; while (i < n && /[A-Za-z0-9_$]/.test(src[i])) i++; toks.push({ t: "id", v: src.slice(s, i), s, e: i }); continue; }
      if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(src[i + 1] || ""))) { const s = i; i++; while (i < n && /[0-9A-Za-z_.]/.test(src[i])) i++; toks.push({ t: "num", v: src.slice(s, i), s, e: i }); continue; }
      if (c === "-" && src[i + 1] === ">") { toks.push({ t: "p", v: "->", s: i, e: i + 2 }); i += 2; continue; }
      if (c === ":" && src[i + 1] === ":") { toks.push({ t: "p", v: "::", s: i, e: i + 2 }); i += 2; continue; }
      toks.push({ t: "p", v: c, s: i, e: i + 1 }); i++;
    }
    return toks;
  }
  function match(toks, k) { // index of the bracket matching toks[k]
    const open = toks[k].v, close = { "(": ")", "{": "}", "[": "]" }[open]; let d = 0;
    for (let j = k; j < toks.length; j++) { if (toks[j].v === open && toks[j].t === "p") d++; else if (toks[j].v === close && toks[j].t === "p") { d--; if (!d) return j; } }
    return -1;
  }
  function openOf(toks, k) { // index of the bracket opening toks[k] (a closer)
    const close = toks[k].v, open = { ")": "(", "}": "{", "]": "[" }[close]; let d = 0;
    for (let j = k; j >= 0; j--) { if (toks[j].v === close && toks[j].t === "p") d++; else if (toks[j].v === open && toks[j].t === "p") { d--; if (!d) return j; } }
    return -1;
  }
  function instrument(src, CK) {
    CK = CK || "__T.t()";
    const toks = lex(src); const ins = [];
    const at = (pos, text) => ins.push({ pos, text });
    const bodyCheck = (k) => { // k = index of '{' starting a block
      const a = toks[k + 1], b = toks[k + 2];
      if (a && b && (a.v === "this" || a.v === "super") && b.v === "(") return; // constructor delegation must stay first
      at(toks[k].e, " " + CK + ";");
    };
    for (let k = 0; k < toks.length; k++) {
      const tk = toks[k];
      if (tk.t === "id" && (tk.v === "while" || tk.v === "for") && toks[k + 1] && toks[k + 1].v === "(") {
        const o = k + 1, c = match(toks, o); if (c < 0) continue;
        const body = toks[c + 1];
        if (tk.v === "while") {
          const isTrue = c === o + 2 && toks[o + 1].v === "true";
          if (isTrue && body && body.v === "{") { bodyCheck(c + 1); continue; }
          at(toks[o].e, "("); at(toks[c].s, ") && " + CK);
          continue;
        }
        // for: find depth-0 ';' inside the header
        const semis = []; let d = 0, colon = false;
        for (let j = o + 1; j < c; j++) {
          const v = toks[j].v; if (toks[j].t !== "p") continue;
          if (v === "(" || v === "[" || v === "{") d++; else if (v === ")" || v === "]" || v === "}") d--;
          else if (!d && v === ";") semis.push(j); else if (!d && v === ":") colon = true;
        }
        if (semis.length === 2) {
          const [s1, s2] = semis;
          if (s2 === s1 + 1) { // for(..;;..) — constant true: check in the body
            if (body && body.v === "{") bodyCheck(c + 1); else at(toks[s1].e, " " + CK);
          } else { at(toks[s1].e, " ("); at(toks[s2].s, ") && " + CK); }
        } else if (colon && body && body.v === "{") bodyCheck(c + 1);
        continue;
      }
      if (tk.t === "p" && tk.v === "{" && k > 0) {
        let p = k - 1;
        if (toks[p].v === "->") { bodyCheck(k); continue; }
        // skip a throws clause: ") throws A, B.C {"
        let q = p; while (q > 0 && (toks[q].t === "id" || toks[q].v === "," || toks[q].v === ".")) { if (toks[q].v === "throws") break; q--; }
        if (toks[q] && toks[q].v === "throws") p = q - 1;
        if (toks[p].v !== ")") continue;
        const o = openOf(toks, p); if (o < 1) continue;
        const name = toks[o - 1];
        if (name.t !== "id" || KW_BLOCK.has(name.v)) continue;
        // anonymous class: new Foo(...) {   /  new a.b.Foo<T>(...) {
        let r = o - 1; while (r > 0 && (toks[r].t === "id" || toks[r].v === "." || toks[r].v === "<" || toks[r].v === ">" || toks[r].v === ",")) { if (toks[r].v === "new") break; r--; }
        if (toks[r] && toks[r].v === "new") continue;
        bodyCheck(k);
      }
    }
    ins.sort((a, b) => b.pos - a.pos);
    let out = src; for (const x of ins) out = out.slice(0, x.pos) + x.text + out.slice(x.pos);
    return out;
  }
  // Blank out a package line (keeps line numbers) so the judge can find Solution.
  function stripPackage(src) { return src.replace(/^(\s*)package\s+[\w.]+\s*;/m, (m) => m.replace(/[^\n]/g, " ")); }
  const api = { instrument, stripPackage, lex };
  if (typeof module !== "undefined") module.exports = api; else root.DPInstrument = api;
})(this);
