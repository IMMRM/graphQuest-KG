/* ==========================================================
   MiniRDF: a small Turtle parser and SPARQL 1.1 subset engine
   written for teaching. Supports:
   Turtle: @prefix/PREFIX, ; , a, literals (@lang, ^^type), numbers,
           booleans, _:bnodes, [ ... ] blank node property lists.
   SPARQL: SELECT [DISTINCT] vars|*|(AGG(?x) AS ?y), WHERE { triple
           patterns, FILTER, OPTIONAL, UNION, property paths p* p+ p/q ^p },
           GROUP BY, ORDER BY [ASC|DESC], LIMIT, OFFSET, ASK.
   Terms are stored as N-Triples-like key strings:
     <http://iri>   "text"@en   "42"^^<http://www.w3.org/2001/XMLSchema#integer>   _:b1
   ========================================================== */
(function () {
  const XSD = "http://www.w3.org/2001/XMLSchema#";
  const RDF_NS = "http://www.w3.org/1999/02/22-rdf-syntax-ns#";
  const DEFAULT_PREFIXES = {
    rdf: RDF_NS, rdfs: "http://www.w3.org/2000/01/rdf-schema#", owl: "http://www.w3.org/2002/07/owl#", xsd: XSD,
    foaf: "http://xmlns.com/foaf/0.1/", schema: "https://schema.org/", ex: "http://example.org/", dbo: "http://dbpedia.org/ontology/",
    wd: "http://www.wikidata.org/entity/", wdt: "http://www.wikidata.org/prop/direct/", sh: "http://www.w3.org/ns/shacl#",
  };
  const TYPE = `<${RDF_NS}type>`;

  /* ---------------- tokenizer ---------------- */
  function tokenize(src) {
    const toks = [];
    let i = 0, line = 1;
    const re = {
      ws: /^[ \t\r]+/, nl: /^\n/, comment: /^#[^\n]*/,
      iri: /^<([^\s<>"{}|^`\\]*)>/,
      str3: /^("""[\s\S]*?"""|'''[\s\S]*?''')/,
      str: /^("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')/,
      lang: /^@[a-zA-Z]+(-[a-zA-Z0-9]+)*/,
      dt: /^\^\^/,
      num: /^[+-]?(\d+\.\d+|\.\d+|\d+)([eE][+-]?\d+)?/,
      v: /^[?$][A-Za-z_][\w]*/,
      bnode: /^_:[A-Za-z0-9_][\w\-]*/,
      pname: /^([A-Za-z][\w\-]*)?:((?:[\w\-%]|\.(?=[\w\-%]))*)/,
      word: /^[A-Za-z_][\w]*/,
      op: /^(\|\||&&|!=|<=|>=|[{}()\[\].;,=<>!*+\/^|-])/,
    };
    while (i < src.length) {
      const rest = src.slice(i);
      let m;
      if ((m = rest.match(re.nl))) { line++; i += 1; continue; }
      if ((m = rest.match(re.ws)) || (m = rest.match(re.comment))) { i += m[0].length; continue; }
      const push = (type, value, len) => { toks.push({ type, value, line }); i += len; };
      if ((m = rest.match(re.iri))) { push("IRI", m[1], m[0].length); continue; }
      if ((m = rest.match(re.str3))) { push("STR", m[0].slice(3, -3), m[0].length); line += (m[0].match(/\n/g) || []).length; continue; }
      if ((m = rest.match(re.str))) { push("STR", unescape(m[0].slice(1, -1)), m[0].length); continue; }
      if ((m = rest.match(re.lang))) { push("LANG", m[0].slice(1), m[0].length); continue; }
      if ((m = rest.match(re.dt))) { push("DT", "^^", 2); continue; }
      if ((m = rest.match(re.v))) { push("VAR", "?" + m[0].slice(1), m[0].length); continue; }
      if ((m = rest.match(re.bnode))) { push("BNODE", m[0], m[0].length); continue; }
      if ((m = rest.match(re.pname)) && m[0].length > 0 && (m[1] !== undefined || rest[0] === ":")) { push("PNAME", m[0], m[0].length); continue; }
      if ((m = rest.match(re.num)) && !/^[+-]/.test(rest) ) { push("NUM", m[0], m[0].length); continue; }
      if ((m = rest.match(re.word))) { push("WORD", m[0], m[0].length); continue; }
      if ((m = rest.match(re.op))) { push("OP", m[0], m[0].length); continue; }
      throw new Error(`Line ${line}: unexpected character '${rest[0]}'`);
    }
    toks.push({ type: "EOF", value: "", line });
    return toks;
  }
  function unescape(s) { return s.replace(/\\(.)/g, (_, c) => ({ n: "\n", t: "\t", r: "\r", '"': '"', "'": "'", "\\": "\\" }[c] || c)); }

  /* ---------------- term helpers ---------------- */
  const lit = (v, dt, lang) => lang ? `${JSON.stringify(String(v))}@${lang}` : dt && dt !== XSD + "string" ? `${JSON.stringify(String(v))}^^<${dt}>` : JSON.stringify(String(v));
  const numLit = (n) => lit(String(n), Number.isInteger(n) ? XSD + "integer" : XSD + "decimal");
  function parseKey(k) {
    if (k == null) return null;
    if (k[0] === "<") return { t: "iri", v: k.slice(1, -1) };
    if (k.startsWith("_:")) return { t: "bnode", v: k };
    const m = k.match(/^("(?:[^"\\]|\\.)*")(?:@([\w-]+)|\^\^<([^>]*)>)?$/);
    if (m) return { t: "lit", v: JSON.parse(m[1]), lang: m[2], dt: m[3] || (m[2] ? RDF_NS + "langString" : XSD + "string") };
    return { t: "unknown", v: k };
  }
  const isNumericDT = (dt) => /#(integer|decimal|double|float|int|long|short|nonNegativeInteger|positiveInteger|gYear)$/.test(dt || "");
  function compact(k, prefixes = DEFAULT_PREFIXES) {
    const t = parseKey(k);
    if (!t) return "";
    if (t.t === "iri") {
      if (t.v === RDF_NS + "type") return "a";
      let best = null;
      for (const p in prefixes) { const ns = prefixes[p]; if (t.v.startsWith(ns) && (!best || ns.length > prefixes[best].length)) best = p; }
      if (best != null) { const local = t.v.slice(prefixes[best].length); if (/^[\w\-]*$/.test(local)) return `${best}:${local}`; }
      return `<${t.v}>`;
    }
    if (t.t === "lit") {
      if (isNumericDT(t.dt) || t.dt === XSD + "boolean") return t.v;
      return JSON.stringify(t.v) + (t.lang ? "@" + t.lang : t.dt && t.dt !== XSD + "string" && t.dt !== RDF_NS + "langString" ? "^^" + compact(`<${t.dt}>`, prefixes) : "");
    }
    return t.v;
  }
  function label(k, prefixes) {
    // friendliest label for graphs: local name for IRIs, value for literals
    const t = parseKey(k);
    if (!t) return "";
    if (t.t === "iri") { if (t.v === RDF_NS + "type") return "a"; const c = compact(k, prefixes); return c.startsWith("<") ? t.v.replace(/^.*[\/#]/, "") || t.v : c; }
    if (t.t === "lit") return t.v + (t.lang ? "@" + t.lang : "");
    return t.v;
  }

  /* ---------------- shared term parsing ---------------- */
  class Parser {
    constructor(src, prefixes) { this.toks = tokenize(src); this.i = 0; this.prefixes = Object.assign({}, prefixes || {}); this.bn = 0; this.extra = []; }
    peek(o = 0) { return this.toks[this.i + o]; }
    next() { return this.toks[this.i++]; }
    is(type, value) { const t = this.peek(); return t.type === type && (value === undefined || (type === "WORD" ? t.value.toUpperCase() === value : t.value === value)); }
    accept(type, value) { if (this.is(type, value)) return this.next(); return null; }
    expect(type, value) { const t = this.next(); if (t.type !== type || (value !== undefined && (type === "WORD" ? t.value.toUpperCase() !== value : t.value !== value))) throw new Error(`Line ${t.line}: expected ${value || type} but found '${t.value || t.type}'`); return t; }
    expandPName(p, line) {
      const idx = p.indexOf(":"); const pre = p.slice(0, idx), local = p.slice(idx + 1);
      if (!(pre in this.prefixes)) throw new Error(`Line ${line}: unknown prefix '${pre}:'. Declare it with @prefix ${pre}: <...> .`);
      return `<${this.prefixes[pre]}${local}>`;
    }
    prefixDecl() {
      // after @prefix / PREFIX
      const p = this.expect("PNAME");
      const iri = this.expect("IRI");
      this.prefixes[p.value.slice(0, -1)] = iri.value;
    }
    term(allowVar) {
      const t = this.next();
      switch (t.type) {
        case "IRI": return `<${t.value}>`;
        case "PNAME": return this.expandPName(t.value, t.line);
        case "BNODE": return t.value;
        case "VAR": if (allowVar) return t.value; break;
        case "NUM": return lit(t.value, /[eE]/.test(t.value) ? XSD + "double" : t.value.includes(".") ? XSD + "decimal" : XSD + "integer");
        case "STR": {
          if (this.is("LANG")) return lit(t.value, null, this.next().value);
          if (this.accept("DT")) { const dt = this.term(false); return lit(t.value, dt.slice(1, -1)); }
          return lit(t.value);
        }
        case "WORD":
          if (t.value === "a") return TYPE;
          if (t.value === "true" || t.value === "false") return lit(t.value, XSD + "boolean");
          break;
        case "OP":
          if (t.value === "[") return this.blankPropList(allowVar);
          if (t.value === "(") throw new Error(`Line ${t.line}: RDF collections ( ... ) are not supported in this mini parser.`);
      }
      throw new Error(`Line ${t.line}: unexpected '${t.value || t.type}'`);
    }
    blankPropList(allowVar) {
      const b = `_:b${++this.bn}`;
      if (this.accept("OP", "]")) return b;
      this.predObjList(b, allowVar, this.extra);
      this.expect("OP", "]");
      return b;
    }
    verb(allowVar) {
      if (allowVar && this.is("VAR")) return this.next().value;
      if (!allowVar) return this.term(false);
      return this.path();
    }
    // property path: elt ('/' elt)* ; elt: '^'? primary ('*'|'+'|'?')?
    path() {
      const seq = [this.pathElt()];
      while (this.accept("OP", "/")) seq.push(this.pathElt());
      if (seq.length === 1 && !seq[0].mod && !seq[0].inv) return seq[0].p;
      return { seq };
    }
    pathElt() {
      const inv = !!this.accept("OP", "^");
      const p = this.term(false);
      let mod = null;
      if (this.is("OP", "*") || this.is("OP", "+")) mod = this.next().value;
      return { p, inv, mod };
    }
    predObjList(s, allowVar, out) {
      do {
        if (this.is("OP", ".") || this.is("OP", "]") || this.is("OP", "}")) break;
        const p = this.verb(allowVar);
        do { out.push([s, p, this.term(allowVar)]); } while (this.accept("OP", ","));
      } while (this.accept("OP", ";"));
    }
  }

  /* ---------------- Turtle ---------------- */
  function parseTurtle(src, basePrefixes) {
    const P = new Parser(src, basePrefixes || {});
    const triples = [];
    while (!P.is("EOF")) {
      const t = P.peek();
      if (t.type === "WORD" && /^@?prefix$/i.test(t.value) || (t.type === "LANG" && t.value === "prefix")) {
        const at = P.next().type === "LANG";
        P.prefixDecl();
        if (at) P.expect("OP", "."); else P.accept("OP", ".");
        continue;
      }
      if (t.type === "LANG" && t.value === "base") { P.next(); P.expect("IRI"); P.accept("OP", "."); continue; }
      const s = P.term(false);
      P.extra = [];
      const out = [];
      P.predObjList(s, false, out);
      triples.push(...P.extra, ...out);
      P.expect("OP", ".");
    }
    return { triples, prefixes: P.prefixes };
  }
  function toNTriples(triples) { return triples.map((t) => t.join(" ") + " .").join("\n"); }

  /* ---------------- SPARQL parser ---------------- */
  function parseSparql(src, basePrefixes) {
    const P = new Parser(src, Object.assign({}, DEFAULT_PREFIXES, basePrefixes || {}));
    P.hidden = 0;
    while (P.is("WORD", "PREFIX") || P.is("WORD", "BASE")) {
      if (P.accept("WORD", "BASE")) { P.expect("IRI"); continue; }
      P.next(); P.prefixDecl();
    }
    const q = { prefixes: P.prefixes };
    if (P.accept("WORD", "ASK")) { q.type = "ASK"; P.accept("WORD", "WHERE"); q.where = parseGroup(P); return q; }
    P.expect("WORD", "SELECT");
    q.type = "SELECT";
    q.distinct = !!(P.accept("WORD", "DISTINCT") || P.accept("WORD", "REDUCED"));
    q.vars = []; q.aggs = [];
    if (P.accept("OP", "*")) q.star = true;
    else {
      while (P.is("VAR") || P.is("OP", "(")) {
        if (P.accept("OP", "(")) {
          const expr = parseExpr(P);
          P.expect("WORD", "AS");
          const v = P.expect("VAR").value;
          P.expect("OP", ")");
          q.vars.push(v); q.aggs.push({ v, expr });
        } else q.vars.push(P.next().value);
      }
      if (!q.vars.length) throw new Error("SELECT needs at least one ?variable or *");
    }
    P.accept("WORD", "WHERE");
    q.where = parseGroup(P);
    if (P.accept("WORD", "GROUP")) { P.expect("WORD", "BY"); q.groupBy = []; while (P.is("VAR")) q.groupBy.push(P.next().value); }
    if (P.accept("WORD", "HAVING")) { P.expect("OP", "("); q.having = parseExpr(P); P.expect("OP", ")"); }
    if (P.accept("WORD", "ORDER")) {
      P.expect("WORD", "BY"); q.orderBy = [];
      for (;;) {
        if (P.is("WORD", "DESC") || P.is("WORD", "ASC")) { const d = P.next().value.toUpperCase() === "DESC"; P.expect("OP", "("); const e = parseExpr(P); P.expect("OP", ")"); q.orderBy.push({ e, desc: d }); }
        else if (P.is("VAR")) q.orderBy.push({ e: { type: "var", v: P.next().value }, desc: false });
        else break;
      }
    }
    for (;;) {
      if (P.accept("WORD", "LIMIT")) q.limit = +P.expect("NUM").value;
      else if (P.accept("WORD", "OFFSET")) q.offset = +P.expect("NUM").value;
      else break;
    }
    if (!P.is("EOF")) throw new Error(`Line ${P.peek().line}: unexpected '${P.peek().value}' after query`);
    return q;
  }
  function parseGroup(P) {
    P.expect("OP", "{");
    const g = { patterns: [], filters: [], optionals: [], unions: [], binds: [], order: [] };
    while (!P.accept("OP", "}")) {
      if (P.is("EOF")) throw new Error("Missing closing }");
      if (P.accept("WORD", "FILTER")) {
        let e;
        if (P.is("OP", "(")) { P.next(); e = parseExpr(P); P.expect("OP", ")"); } else e = parseExpr(P);
        g.filters.push(e); P.accept("OP", "."); continue;
      }
      if (P.accept("WORD", "OPTIONAL")) { g.order.push({ k: "opt", g: parseGroup(P) }); P.accept("OP", "."); continue; }
      if (P.accept("WORD", "BIND")) { P.expect("OP", "("); const e = parseExpr(P); P.expect("WORD", "AS"); const v = P.expect("VAR").value; P.expect("OP", ")"); g.order.push({ k: "bind", e, v }); P.accept("OP", "."); continue; }
      if (P.is("OP", "{")) {
        const alts = [parseGroup(P)];
        while (P.accept("WORD", "UNION")) alts.push(parseGroup(P));
        g.order.push({ k: "union", alts }); P.accept("OP", "."); continue;
      }
      const s = P.term(true);
      P.extra = [];
      const out = [];
      P.predObjList(s, true, out);
      for (const t of [...P.extra, ...out]) expandPath(P, t, g);
      if (!P.accept("OP", ".") && !P.is("OP", "}") && !P.is("WORD", "FILTER") && !P.is("WORD", "OPTIONAL")) throw new Error(`Line ${P.peek().line}: expected '.' or '}' but found '${P.peek().value}'`);
    }
    return g;
  }
  function expandPath(P, [s, p, o], g) {
    if (typeof p === "string") { g.order.push({ k: "tp", t: [s, p, o] }); return; }
    let cur = s;
    p.seq.forEach((el, i) => {
      const nxt = i === p.seq.length - 1 ? o : `?_h${++P.hidden}`;
      const [a, b] = el.inv ? [nxt, cur] : [cur, nxt];
      g.order.push({ k: "tp", t: [a, el.mod ? { p: el.p, mod: el.mod } : el.p, b] });
      cur = nxt;
    });
  }

  /* expressions */
  function parseExpr(P) { return parseOr(P); }
  function parseOr(P) { let l = parseAnd(P); while (P.accept("OP", "||")) l = { type: "or", l, r: parseAnd(P) }; return l; }
  function parseAnd(P) { let l = parseCmp(P); while (P.accept("OP", "&&")) l = { type: "and", l, r: parseCmp(P) }; return l; }
  function parseCmp(P) {
    const l = parseAdd(P);
    for (const op of ["=", "!=", "<=", ">=", "<", ">"]) if (P.accept("OP", op)) return { type: "cmp", op, l, r: parseAdd(P) };
    if (P.is("WORD", "IN") || (P.is("WORD", "NOT") && P.peek(1).value.toUpperCase() === "IN")) {
      const neg = !!P.accept("WORD", "NOT"); P.expect("WORD", "IN"); P.expect("OP", "(");
      const list = []; if (!P.is("OP", ")")) { do list.push(parseExpr(P)); while (P.accept("OP", ",")); }
      P.expect("OP", ")"); return { type: "in", neg, l, list };
    }
    return l;
  }
  function parseAdd(P) { let l = parseMul(P); for (;;) { if (P.accept("OP", "+")) l = { type: "arith", op: "+", l, r: parseMul(P) }; else if (P.is("OP", "-")) { P.next(); l = { type: "arith", op: "-", l, r: parseMul(P) }; } else return l; } }
  function parseMul(P) { let l = parseUnary(P); for (;;) { if (P.accept("OP", "*")) l = { type: "arith", op: "*", l, r: parseUnary(P) }; else if (P.accept("OP", "/")) l = { type: "arith", op: "/", l, r: parseUnary(P) }; else return l; } }
  function parseUnary(P) {
    if (P.accept("OP", "!")) return { type: "not", e: parseUnary(P) };
    if (P.accept("OP", "-")) return { type: "neg", e: parseUnary(P) };
    return parsePrimary(P);
  }
  const AGGS = ["COUNT", "SUM", "AVG", "MIN", "MAX", "SAMPLE", "GROUP_CONCAT"];
  function parsePrimary(P) {
    if (P.accept("OP", "(")) { const e = parseExpr(P); P.expect("OP", ")"); return e; }
    if (P.is("VAR")) return { type: "var", v: P.next().value };
    const t = P.peek();
    if (t.type === "WORD" && P.peek(1).type === "OP" && P.peek(1).value === "(" && !["true", "false"].includes(t.value)) {
      P.next(); P.next();
      const name = t.value.toUpperCase();
      if (AGGS.includes(name)) {
        const distinct = !!P.accept("WORD", "DISTINCT");
        let arg = null;
        if (P.accept("OP", "*")) arg = "*"; else arg = parseExpr(P);
        let sep = " ";
        if (P.accept("OP", ";")) { P.expect("WORD", "SEPARATOR"); P.expect("OP", "="); sep = P.expect("STR").value; }
        P.expect("OP", ")");
        return { type: "agg", name, distinct, arg, sep };
      }
      const args = [];
      if (!P.is("OP", ")")) { do args.push(parseExpr(P)); while (P.accept("OP", ",")); }
      P.expect("OP", ")");
      return { type: "fn", name, args };
    }
    return { type: "const", k: P.term(false) };
  }

  /* ---------------- evaluation ---------------- */
  function value(k) {
    const t = parseKey(k);
    if (!t) return undefined;
    if (t.t === "lit") {
      if (isNumericDT(t.dt)) return Number(t.v);
      if (t.dt === XSD + "boolean") return t.v === "true";
      return { lit: t.v, lang: t.lang, k };
    }
    return { node: k };
  }
  const str = (v) => v == null ? "" : typeof v === "object" ? (v.lit != null ? v.lit : parseKey(v.node).v) : String(v);
  function ebv(v) { if (v == null) return false; if (typeof v === "boolean") return v; if (typeof v === "number") return v !== 0 && !isNaN(v); if (v.lit != null) return v.lit.length > 0; return true; }
  function cmpVals(a, b) {
    if (typeof a === "number" && typeof b === "number") return a - b;
    const sa = str(a), sb = str(b);
    return sa < sb ? -1 : sa > sb ? 1 : 0;
  }
  function eq(a, b) {
    if (a == null || b == null) return false;
    if (typeof a === "object" && a.node && typeof b === "object" && b.node) return a.node === b.node;
    if (typeof a === "number" && typeof b === "number") return a === b;
    if (typeof a === "object" && typeof b === "object" && a.lit != null && b.lit != null) return a.lit === b.lit && (a.lang || "") === (b.lang || "");
    if (typeof a === "boolean" || typeof b === "boolean") return a === b;
    return false;
  }
  function evalExpr(e, b, aggCtx) {
    switch (e.type) {
      case "var": return b[e.v] != null ? value(b[e.v]) : undefined;
      case "const": return value(e.k);
      case "or": return ebv(evalExpr(e.l, b, aggCtx)) || ebv(evalExpr(e.r, b, aggCtx));
      case "and": return ebv(evalExpr(e.l, b, aggCtx)) && ebv(evalExpr(e.r, b, aggCtx));
      case "not": return !ebv(evalExpr(e.e, b, aggCtx));
      case "neg": return -evalExpr(e.e, b, aggCtx);
      case "arith": { const l = evalExpr(e.l, b, aggCtx), r = evalExpr(e.r, b, aggCtx); if (typeof l !== "number" || typeof r !== "number") return undefined; return e.op === "+" ? l + r : e.op === "-" ? l - r : e.op === "*" ? l * r : l / r; }
      case "cmp": {
        const l = evalExpr(e.l, b, aggCtx), r = evalExpr(e.r, b, aggCtx);
        if (l === undefined || r === undefined) return false;
        if (e.op === "=") return eq(l, r);
        if (e.op === "!=") return !eq(l, r);
        const c = cmpVals(l, r);
        return e.op === "<" ? c < 0 : e.op === ">" ? c > 0 : e.op === "<=" ? c <= 0 : c >= 0;
      }
      case "in": { const l = evalExpr(e.l, b, aggCtx); const f = e.list.some((x) => eq(l, evalExpr(x, b, aggCtx))); return e.neg ? !f : f; }
      case "agg": {
        if (!aggCtx) throw new Error(`${e.name}() can only be used in SELECT or HAVING`);
        let vals = e.arg === "*" ? aggCtx.map(() => 1) : aggCtx.map((r) => evalExpr(e.arg, r)).filter((v) => v !== undefined);
        if (e.distinct) { const seen = new Set(); vals = vals.filter((v) => { const k = typeof v === "object" ? (v.node || v.k) : String(v); if (seen.has(k)) return false; seen.add(k); return true; }); }
        switch (e.name) {
          case "COUNT": return vals.length;
          case "SUM": return vals.reduce((s, v) => s + (typeof v === "number" ? v : 0), 0);
          case "AVG": return vals.length ? vals.reduce((s, v) => s + (typeof v === "number" ? v : 0), 0) / vals.length : 0;
          case "MIN": return vals.length ? vals.reduce((m, v) => (cmpVals(v, m) < 0 ? v : m)) : undefined;
          case "MAX": return vals.length ? vals.reduce((m, v) => (cmpVals(v, m) > 0 ? v : m)) : undefined;
          case "SAMPLE": return vals[0];
          case "GROUP_CONCAT": return { lit: vals.map(str).join(e.sep) };
        }
        return undefined;
      }
      case "fn": {
        const a = e.args.map((x) => (e.name === "BOUND" ? null : evalExpr(x, b, aggCtx)));
        switch (e.name) {
          case "BOUND": return e.args[0].type === "var" && b[e.args[0].v] != null;
          case "STR": return { lit: str(a[0]) };
          case "LCASE": return { lit: str(a[0]).toLowerCase() };
          case "UCASE": return { lit: str(a[0]).toUpperCase() };
          case "STRLEN": return str(a[0]).length;
          case "CONTAINS": return str(a[0]).includes(str(a[1]));
          case "STRSTARTS": return str(a[0]).startsWith(str(a[1]));
          case "STRENDS": return str(a[0]).endsWith(str(a[1]));
          case "REGEX": try { return new RegExp(str(a[1]), str(a[2]).includes("i") ? "i" : "").test(str(a[0])); } catch (err) { throw new Error("Bad regex: " + str(a[1])); }
          case "LANG": return { lit: a[0] && a[0].lang || "" };
          case "LANGMATCHES": return str(a[1]) === "*" ? !!str(a[0]) : str(a[0]).toLowerCase().startsWith(str(a[1]).toLowerCase());
          case "ISIRI": case "ISURI": return !!(a[0] && a[0].node && a[0].node[0] === "<");
          case "ISLITERAL": return a[0] !== undefined && !(a[0] && a[0].node);
          case "ISBLANK": return !!(a[0] && a[0].node && a[0].node.startsWith("_:"));
          case "ABS": return Math.abs(a[0]);
          case "ROUND": return Math.round(a[0]);
          case "CONCAT": return { lit: a.map(str).join("") };
          case "IF": return ebv(a[0]) ? a[1] : a[2];
          case "COALESCE": return a.find((x) => x !== undefined);
          case "YEAR": { const m = str(a[0]).match(/^(\d{4})/); return m ? +m[1] : undefined; }
        }
        throw new Error(`Function ${e.name}() is not supported in this mini engine`);
      }
    }
    throw new Error("Bad expression");
  }
  function toKey(v) {
    if (v === undefined) return undefined;
    if (typeof v === "number") return numLit(Math.round(v * 1e6) / 1e6);
    if (typeof v === "boolean") return lit(String(v), XSD + "boolean");
    if (v.node) return v.node;
    if (v.k) return v.k;
    return lit(v.lit);
  }

  class Store {
    constructor(triples) {
      this.triples = triples;
      this.byS = new Map(); this.byP = new Map(); this.byO = new Map();
      triples.forEach((t, i) => {
        for (const [m, k] of [[this.byS, t[0]], [this.byP, t[1]], [this.byO, t[2]]]) { if (!m.has(k)) m.set(k, []); m.get(k).push(i); }
      });
    }
    match(s, p, o) {
      let cand = null;
      if (s && this.byS.has(s)) cand = this.byS.get(s); else if (s) return [];
      if (o) { const c = this.byO.get(o) || []; if (!cand || c.length < cand.length) cand = c; }
      if (p) { const c = this.byP.get(p) || []; if (!cand || c.length < cand.length) cand = c; }
      if (!cand) cand = this.triples.map((_, i) => i);
      return cand.filter((i) => { const t = this.triples[i]; return (!s || t[0] === s) && (!p || t[1] === p) && (!o || t[2] === o); });
    }
    nodes() { const s = new Set(); this.triples.forEach((t) => { s.add(t[0]); s.add(t[2]); }); return [...s]; }
  }

  const isVar = (x) => typeof x === "string" && x[0] === "?";
  function evalTP(store, [s, p, o], b) {
    const S = isVar(s) ? b[s] : s, O = isVar(o) ? b[o] : o;
    const out = [];
    if (typeof p === "object") {
      // property path p* or p+
      const step = (n, fwd) => store.match(fwd ? n : null, p.p, fwd ? null : n).map((i) => ({ n: store.triples[i][fwd ? 2 : 0], i }));
      const reach = (start, fwd) => {
        const seen = new Map(); const q = [];
        if (p.mod === "*") seen.set(start, []);
        for (const x of step(start, fwd)) if (!seen.has(x.n)) { seen.set(x.n, [x.i]); q.push(x.n); }
        while (q.length) { const u = q.shift(); for (const x of step(u, fwd)) if (!seen.has(x.n)) { seen.set(x.n, seen.get(u).concat(x.i)); q.push(x.n); } }
        return seen;
      };
      if (S) { for (const [n, ts] of reach(S, true)) if (!O || O === n) { const nb = Object.assign({}, b); if (isVar(o)) nb[o] = n; nb.__t = (b.__t || []).concat(ts); out.push(nb); } }
      else if (O) { for (const [n, ts] of reach(O, false)) { const nb = Object.assign({}, b); if (isVar(s)) nb[s] = n; nb.__t = (b.__t || []).concat(ts); out.push(nb); } }
      else for (const start of store.nodes()) for (const [n, ts] of reach(start, true)) { const nb = Object.assign({}, b); nb[s] = start; if (isVar(o)) { if (o === s && n !== start) continue; nb[o] = n; } nb.__t = (b.__t || []).concat(ts); out.push(nb); }
      return out;
    }
    const P = isVar(p) ? b[p] : p;
    for (const i of store.match(S, P, O)) {
      const t = store.triples[i];
      const nb = Object.assign({}, b);
      let ok = true;
      [[s, t[0]], [p, t[1]], [o, t[2]]].forEach(([term, val]) => { if (isVar(term)) { if (nb[term] != null && nb[term] !== val) ok = false; else nb[term] = val; } });
      if (ok) { nb.__t = (b.__t || []).concat(i); out.push(nb); }
    }
    return out;
  }
  function boundCount(tp, b) { return [tp[0], tp[2], typeof tp[1] === "string" ? tp[1] : null].filter((x) => x && (!isVar(x) || b[x] != null)).length; }
  function evalGroup(store, g, seeds) {
    let sols = seeds;
    // run triple patterns greedily (most-bound first), keeping other ops in order relative to them
    const tps = g.order.filter((x) => x.k === "tp").map((x) => x.t);
    const others = g.order.filter((x) => x.k !== "tp");
    const remaining = tps.slice();
    while (remaining.length) {
      const probe = sols[0] || {};
      remaining.sort((a, b) => boundCount(b, probe) - boundCount(a, probe));
      const tp = remaining.shift();
      const next = [];
      for (const b of sols) next.push(...evalTP(store, tp, b));
      sols = next;
      if (!sols.length) break;
    }
    for (const op of others) {
      if (op.k === "opt") {
        const next = [];
        for (const b of sols) { const r = evalGroup(store, op.g, [b]); if (r.length) next.push(...r); else next.push(b); }
        sols = next;
      } else if (op.k === "union") {
        const next = [];
        for (const b of sols) for (const alt of op.alts) next.push(...evalGroup(store, alt, [b]));
        sols = next;
      } else if (op.k === "bind") {
        sols = sols.map((b) => { const nb = Object.assign({}, b); const v = toKey(evalExpr(op.e, b)); if (v !== undefined) nb[op.v] = v; return nb; });
      }
    }
    for (const f of g.filters) sols = sols.filter((b) => { try { return ebv(evalExpr(f, b)); } catch (e) { if (/not supported|Bad regex|only be used/.test(e.message)) throw e; return false; } });
    return sols;
  }
  function collectVars(g, set = new Set()) {
    for (const op of g.order) {
      if (op.k === "tp") op.t.forEach((x) => { if (isVar(x) && !x.startsWith("?_h")) set.add(x); });
      else if (op.k === "opt") collectVars(op.g, set);
      else if (op.k === "union") op.alts.forEach((a) => collectVars(a, set));
      else if (op.k === "bind") set.add(op.v);
    }
    return set;
  }

  function query(src, triples, basePrefixes) {
    const q = parseSparql(src, basePrefixes);
    const store = triples instanceof Store ? triples : new Store(triples);
    let sols = evalGroup(store, q.where, [{}]);
    if (q.type === "ASK") return { type: "ASK", answer: sols.length > 0, prefixes: q.prefixes, rows: [], vars: [] };
    let vars = q.star ? [...collectVars(q.where)] : q.vars;
    const hasAgg = q.aggs.length > 0 || q.groupBy;
    if (hasAgg) {
      const groups = new Map();
      const gb = q.groupBy || [];
      for (const s of sols) { const key = gb.map((v) => s[v] || "").join("\u0001"); if (!groups.has(key)) groups.set(key, []); groups.get(key).push(s); }
      if (!groups.size && !gb.length) groups.set("", []);
      sols = [...groups.values()].map((rows) => {
        const out = { __t: rows.flatMap((r) => r.__t || []) };
        gb.forEach((v) => (out[v] = rows[0] && rows[0][v]));
        q.aggs.forEach(({ v, expr }) => (out[v] = toKey(evalExpr(expr, rows[0] || {}, rows))));
        out.__rows = rows;
        return out;
      });
      if (q.having) sols = sols.filter((s) => ebv(evalExpr(q.having, s, s.__rows)));
      const bad = q.vars.filter((v) => !gb.includes(v) && !q.aggs.some((a) => a.v === v));
      if (bad.length) throw new Error(`${bad.join(", ")} must appear in GROUP BY or inside an aggregate`);
    } else if (q.aggs.length === 0) {
      // nothing
    }
    if (!hasAgg && q.aggs.length) { /* unreachable */ }
    if (q.orderBy) {
      sols.sort((a, b) => {
        for (const { e, desc } of q.orderBy) {
          const va = evalExpr(e, a), vb = evalExpr(e, b);
          if (va === undefined && vb === undefined) continue;
          if (va === undefined) return desc ? 1 : -1;
          if (vb === undefined) return desc ? -1 : 1;
          const c = cmpVals(va, vb);
          if (c) return desc ? -c : c;
        }
        return 0;
      });
    }
    let rows = sols.map((s) => { const r = { __t: s.__t || [] }; vars.forEach((v) => (r[v] = s[v])); return r; });
    if (q.distinct) { const seen = new Set(); rows = rows.filter((r) => { const k = vars.map((v) => r[v] || "").join("\u0001"); if (seen.has(k)) return false; seen.add(k); return true; }); }
    if (q.offset) rows = rows.slice(q.offset);
    if (q.limit != null) rows = rows.slice(0, q.limit);
    return { type: "SELECT", vars, rows, prefixes: q.prefixes };
  }

  window.MiniRDF = { tokenize, parseTurtle, parseSparql, query, compact, label, parseKey, toNTriples, Store, DEFAULT_PREFIXES, TYPE, XSD, RDF_NS, lit, numLit };
})();
