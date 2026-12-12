/* ==========================================================
   MiniCypher: a teaching-sized Cypher engine over an in-memory
   property graph. Supports:
   MATCH / OPTIONAL MATCH with node & relationship patterns,
     labels, inline {props}, directions, types A|B, var-length *1..3
   WHERE with AND/OR/NOT/XOR, comparisons, IN, STARTS WITH, ENDS WITH,
     CONTAINS, =~, IS [NOT] NULL, pattern predicates (a)-[:R]->(b)
   CREATE nodes/relationships, SET n.prop = value
   RETURN [DISTINCT] expr [AS alias] with count/collect/sum/avg/min/max,
     ORDER BY ... [DESC], SKIP, LIMIT
   Functions: labels, type, size, length, toLower, toUpper, id,
     coalesce, nodes, relationships, startNode, endNode, keys, exists
   ========================================================== */
(function () {
  function tokenize(src) {
    const toks = []; let i = 0, line = 1;
    while (i < src.length) {
      const c = src[i], rest = src.slice(i);
      if (c === "\n") { line++; i++; continue; }
      if (/\s/.test(c)) { i++; continue; }
      if (rest.startsWith("//")) { while (i < src.length && src[i] !== "\n") i++; continue; }
      let m;
      if ((m = rest.match(/^("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/))) { toks.push({ t: "str", v: m[0].slice(1, -1).replace(/\\(.)/g, "$1"), line }); i += m[0].length; continue; }
      if ((m = rest.match(/^\d+(\.\d+)?(?!\.\.)/)) || (m = rest.match(/^\d+/))) { toks.push({ t: "num", v: Number(m[0]), line }); i += m[0].length; continue; }
      if ((m = rest.match(/^`([^`]+)`/))) { toks.push({ t: "id", v: m[1], line }); i += m[0].length; continue; }
      if ((m = rest.match(/^[A-Za-z_][\w]*/))) { toks.push({ t: "id", v: m[0], line }); i += m[0].length; continue; }
      if ((m = rest.match(/^\$[A-Za-z_]\w*/))) { toks.push({ t: "param", v: m[0].slice(1), line }); i += m[0].length; continue; }
      if ((m = rest.match(/^(\.\.|<>|<=|>=|=~|!=|[()\[\]{}:,.\-<>=*|+\/%])/))) { toks.push({ t: "op", v: m[0], line }); i += m[0].length; continue; }
      throw new Error(`Line ${line}: unexpected character '${c}'`);
    }
    toks.push({ t: "eof", v: "", line });
    return toks;
  }
  const KW = (t, w) => t.t === "id" && t.v.toUpperCase() === w;

  class Parser {
    constructor(src) { this.k = tokenize(src); this.i = 0; }
    peek(o = 0) { return this.k[this.i + o]; }
    next() { return this.k[this.i++]; }
    isOp(v, o = 0) { const t = this.peek(o); return t.t === "op" && t.v === v; }
    isKw(w, o = 0) { return KW(this.peek(o), w); }
    acceptOp(v) { if (this.isOp(v)) return this.next(); return null; }
    acceptKw(w) { if (this.isKw(w)) return this.next(); return null; }
    expectOp(v) { const t = this.next(); if (t.t !== "op" || t.v !== v) throw new Error(`Line ${t.line}: expected '${v}' but found '${t.v || "end of query"}'`); return t; }
    expectKw(w) { const t = this.next(); if (!KW(t, w)) throw new Error(`Line ${t.line}: expected ${w} but found '${t.v || "end of query"}'`); return t; }
    ident() { const t = this.next(); if (t.t !== "id") throw new Error(`Line ${t.line}: expected a name but found '${t.v || "end"}'`); return t.v; }

    query() {
      const clauses = [];
      while (this.peek().t !== "eof") {
        if (this.isKw("MATCH") || (this.isKw("OPTIONAL") && this.isKw("MATCH", 1))) {
          const optional = !!this.acceptKw("OPTIONAL"); this.expectKw("MATCH");
          const patterns = [this.chain()]; while (this.acceptOp(",")) patterns.push(this.chain());
          let where = null; if (this.acceptKw("WHERE")) where = this.expr();
          clauses.push({ k: "match", optional, patterns, where });
        } else if (this.acceptKw("CREATE")) {
          const patterns = [this.chain()]; while (this.acceptOp(",")) patterns.push(this.chain());
          clauses.push({ k: "create", patterns });
        } else if (this.acceptKw("SET")) {
          const items = [];
          do { const v = this.ident(); this.expectOp("."); const p = this.ident(); this.expectOp("="); items.push({ v, p, e: this.expr() }); } while (this.acceptOp(","));
          clauses.push({ k: "set", items });
        } else if (this.isKw("RETURN") || this.isKw("WITH")) {
          const kind = this.next().v.toUpperCase();
          const distinct = !!this.acceptKw("DISTINCT");
          const items = [];
          if (this.acceptOp("*")) items.push({ star: true });
          else do { const start = this.i; const e = this.expr(); let alias = null; if (this.acceptKw("AS")) alias = this.ident(); else alias = this.k.slice(start, this.i).map((t) => (t.t === "str" ? JSON.stringify(t.v) : t.v)).join("").replace(/\.(?=\w)/g, "."); items.push({ e, alias }); } while (this.acceptOp(","));
          const c = { k: kind === "RETURN" ? "return" : "with", distinct, items };
          if (this.acceptKw("ORDER")) { this.expectKw("BY"); c.order = []; do { const e = this.expr(); let desc = false; if (this.acceptKw("DESC") || this.acceptKw("DESCENDING")) desc = true; else this.acceptKw("ASC") || this.acceptKw("ASCENDING"); c.order.push({ e, desc }); } while (this.acceptOp(",")); }
          if (this.acceptKw("SKIP")) c.skip = this.next().v;
          if (this.acceptKw("LIMIT")) c.limit = this.next().v;
          if (kind === "WITH" && this.acceptKw("WHERE")) c.where = this.expr();
          clauses.push(c);
        } else {
          const t = this.peek();
          throw new Error(`Line ${t.line}: unexpected '${t.v}'. Clauses supported: MATCH, OPTIONAL MATCH, WHERE, CREATE, SET, WITH, RETURN`);
        }
      }
      if (!clauses.length) throw new Error("Empty query");
      return clauses;
    }
    chain() {
      let pathVar = null;
      if (this.peek().t === "id" && this.isOp("=", 1)) { pathVar = this.ident(); this.next(); }
      const nodes = [this.node()], rels = [];
      while (this.isOp("-") || (this.isOp("<") && this.isOp("-", 1))) { rels.push(this.rel()); nodes.push(this.node()); }
      return { nodes, rels, pathVar };
    }
    node() {
      this.expectOp("(");
      const n = { v: null, labels: [], props: null };
      if (this.peek().t === "id") n.v = this.ident();
      while (this.acceptOp(":")) n.labels.push(this.ident());
      if (this.isOp("{")) n.props = this.map();
      this.expectOp(")");
      return n;
    }
    rel() {
      const r = { v: null, types: [], props: null, dir: "both", min: 1, max: 1 };
      let left = false;
      if (this.acceptOp("<")) left = true;
      this.expectOp("-");
      if (this.acceptOp("[")) {
        if (this.peek().t === "id") r.v = this.ident();
        if (this.acceptOp(":")) { r.types.push(this.ident()); while (this.acceptOp("|")) { this.acceptOp(":"); r.types.push(this.ident()); } }
        if (this.acceptOp("*")) {
          r.min = 1; r.max = 6;
          if (this.peek().t === "num") { r.min = this.next().v; r.max = r.min; }
          if (this.acceptOp("..")) { r.max = this.peek().t === "num" ? this.next().v : 6; }
          r.max = Math.min(r.max, 8);
        }
        if (this.isOp("{")) r.props = this.map();
        this.expectOp("]");
      }
      this.expectOp("-");
      const right = !!this.acceptOp(">");
      if (left && right) throw new Error("A relationship cannot point both ways");
      r.dir = left ? "in" : right ? "out" : "both";
      return r;
    }
    map() {
      this.expectOp("{"); const m = {};
      if (!this.isOp("}")) do { const k = this.ident(); this.expectOp(":"); m[k] = this.expr(); } while (this.acceptOp(","));
      this.expectOp("}"); return m;
    }
    expr() { return this.or(); }
    or() { let l = this.xor(); while (this.acceptKw("OR")) l = { k: "or", l, r: this.xor() }; return l; }
    xor() { let l = this.and(); while (this.acceptKw("XOR")) l = { k: "xor", l, r: this.and() }; return l; }
    and() { let l = this.not(); while (this.acceptKw("AND")) l = { k: "and", l, r: this.not() }; return l; }
    not() { if (this.acceptKw("NOT")) return { k: "not", e: this.not() }; return this.cmp(); }
    cmp() {
      let l = this.add();
      for (;;) {
        const t = this.peek();
        if (t.t === "op" && ["=", "<>", "!=", "<", ">", "<=", ">=", "=~"].includes(t.v)) { this.next(); l = { k: "cmp", op: t.v === "!=" ? "<>" : t.v, l, r: this.add() }; continue; }
        if (this.isKw("IN")) { this.next(); l = { k: "in", l, r: this.add() }; continue; }
        if (this.isKw("STARTS")) { this.next(); this.expectKw("WITH"); l = { k: "sw", l, r: this.add() }; continue; }
        if (this.isKw("ENDS")) { this.next(); this.expectKw("WITH"); l = { k: "ew", l, r: this.add() }; continue; }
        if (this.isKw("CONTAINS")) { this.next(); l = { k: "contains", l, r: this.add() }; continue; }
        if (this.isKw("IS")) { this.next(); const neg = !!this.acceptKw("NOT"); this.expectKw("NULL"); l = { k: "isnull", neg, e: l }; continue; }
        return l;
      }
    }
    add() { let l = this.mul(); for (;;) { if (this.isOp("+") || (this.isOp("-") && !this.isOp("-", 1) && !this.isOp("[", 1))) { const op = this.next().v; l = { k: "arith", op, l, r: this.mul() }; } else return l; } }
    mul() { let l = this.unary(); for (;;) { if (this.isOp("*") || this.isOp("/") || this.isOp("%")) { const op = this.next().v; l = { k: "arith", op, l, r: this.unary() }; } else return l; } }
    unary() { if (this.isOp("-")) { this.next(); return { k: "neg", e: this.unary() }; } return this.postfix(); }
    postfix() {
      let e = this.primary();
      for (;;) {
        if (this.isOp(".") && this.peek(1).t === "id") { this.next(); e = { k: "prop", e, p: this.ident() }; }
        else if (this.isOp("[")) { this.next(); const idx = this.expr(); this.expectOp("]"); e = { k: "index", e, idx }; }
        else return e;
      }
    }
    primary() {
      const t = this.peek();
      if (t.t === "op" && t.v === "(") {
        // pattern predicate or parenthesised expression?
        const save = this.i;
        try { const c = this.chain(); if (c.rels.length) return { k: "pattern", chain: c }; } catch (e) { /* not a pattern */ }
        this.i = save; this.next(); const e = this.expr(); this.expectOp(")"); return e;
      }
      if (t.t === "num" || t.t === "str") { this.next(); return { k: "lit", v: t.v }; }
      if (t.t === "op" && t.v === "[") { this.next(); const items = []; if (!this.isOp("]")) do items.push(this.expr()); while (this.acceptOp(",")); this.expectOp("]"); return { k: "list", items }; }
      if (t.t === "op" && t.v === "{") { const m = this.map(); return { k: "map", m }; }
      if (t.t === "id") {
        const up = t.v.toUpperCase();
        if (up === "TRUE" || up === "FALSE") { this.next(); return { k: "lit", v: up === "TRUE" }; }
        if (up === "NULL") { this.next(); return { k: "lit", v: null }; }
        if (this.isOp("(", 1)) {
          this.next(); this.next();
          const name = up; let distinct = false, args = [];
          if (this.acceptKw("DISTINCT")) distinct = true;
          if (this.acceptOp("*")) args = ["*"];
          else if (!this.isOp(")")) do args.push(this.expr()); while (this.acceptOp(","));
          this.expectOp(")");
          return { k: "fn", name, args, distinct };
        }
        this.next(); return { k: "var", v: t.v };
      }
      throw new Error(`Line ${t.line}: unexpected '${t.v || "end of query"}' in expression`);
    }
  }

  const AGG = new Set(["COUNT", "COLLECT", "SUM", "AVG", "MIN", "MAX"]);
  const hasAgg = (e) => !e || typeof e !== "object" ? false : (e.k === "fn" && AGG.has(e.name)) || Object.values(e).some((v) => (Array.isArray(v) ? v.some(hasAgg) : typeof v === "object" && v && hasAgg(v)));

  class Graph {
    constructor(data) {
      this.nodes = new Map(); this.rels = new Map(); this.nextId = 1;
      (data.nodes || []).forEach((n) => this.nodes.set(n.id, { id: n.id, labels: n.labels || [], props: Object.assign({}, n.props) }));
      (data.rels || []).forEach((r, i) => { const id = r.id || "r" + i; this.rels.set(id, { id, type: r.type, start: r.start, end: r.end, props: Object.assign({}, r.props) }); });
      this.reindex();
    }
    reindex() { this.out = new Map(); this.in = new Map(); for (const r of this.rels.values()) { (this.out.get(r.start) || this.out.set(r.start, []).get(r.start)).push(r); (this.in.get(r.end) || this.in.set(r.end, []).get(r.end)).push(r); } }
    clone() { return new Graph({ nodes: [...this.nodes.values()], rels: [...this.rels.values()] }); }
  }

  function cmp(a, b) {
    if (a == null && b == null) return 0; if (a == null) return 1; if (b == null) return -1;
    if (typeof a === "number" && typeof b === "number") return a - b;
    return String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0;
  }
  function eq(a, b) {
    if (a == null || b == null) return null;
    if (a && typeof a === "object" && b && typeof b === "object") {
      if (a.__node || b.__node) return a.__node === b.__node;
      if (a.__rel || b.__rel) return a.__rel === b.__rel;
      return JSON.stringify(a) === JSON.stringify(b);
    }
    return a === b;
  }

  function run(src, graph, { mutate = false } = {}) {
    const clauses = new Parser(src).query();
    const G = mutate ? graph : graph.clone();
    let rows = [{}];
    let result = null; const created = { nodes: 0, rels: 0, props: 0 };

    const ev = (e, b, group) => {
      switch (e.k) {
        case "lit": return e.v;
        case "list": return e.items.map((x) => ev(x, b, group));
        case "map": { const o = {}; for (const k in e.m) o[k] = ev(e.m[k], b, group); return o; }
        case "var": if (!(e.v in b)) throw new Error(`Variable '${e.v}' not defined`); return b[e.v];
        case "prop": { const o = ev(e.e, b, group); if (o == null) return null; if (o.__node) return G.nodes.get(o.__node).props[e.p] ?? null; if (o.__rel) return G.rels.get(o.__rel).props[e.p] ?? null; return o[e.p] ?? null; }
        case "index": { const o = ev(e.e, b, group), i = ev(e.idx, b, group); return Array.isArray(o) ? o[i < 0 ? o.length + i : i] ?? null : o ? o[i] ?? null : null; }
        case "or": return !!ev(e.l, b, group) || !!ev(e.r, b, group);
        case "xor": return !!ev(e.l, b, group) !== !!ev(e.r, b, group);
        case "and": return !!ev(e.l, b, group) && !!ev(e.r, b, group);
        case "not": return !ev(e.e, b, group);
        case "neg": return -ev(e.e, b, group);
        case "arith": { const l = ev(e.l, b, group), r = ev(e.r, b, group); if (l == null || r == null) return null; if (e.op === "+") return (Array.isArray(l) ? l.concat(r) : l + r); if (e.op === "-") return l - r; if (e.op === "*") return l * r; if (e.op === "/") return l / r; return l % r; }
        case "cmp": {
          const l = ev(e.l, b, group), r = ev(e.r, b, group);
          if (e.op === "=") return eq(l, r) === true;
          if (e.op === "<>") return eq(l, r) === false;
          if (l == null || r == null) return false;
          if (e.op === "=~") return new RegExp("^(?:" + r + ")$").test(String(l));
          const c = cmp(l, r); return e.op === "<" ? c < 0 : e.op === ">" ? c > 0 : e.op === "<=" ? c <= 0 : c >= 0;
        }
        case "in": { const l = ev(e.l, b, group), r = ev(e.r, b, group); return Array.isArray(r) && r.some((x) => eq(x, l) === true); }
        case "sw": { const l = ev(e.l, b, group), r = ev(e.r, b, group); return l != null && r != null && String(l).startsWith(r); }
        case "ew": { const l = ev(e.l, b, group), r = ev(e.r, b, group); return l != null && r != null && String(l).endsWith(r); }
        case "contains": { const l = ev(e.l, b, group), r = ev(e.r, b, group); return l != null && r != null && String(l).includes(r); }
        case "isnull": { const v = ev(e.e, b, group); return e.neg ? v != null : v == null; }
        case "pattern": return matchChains([e.chain], b).length > 0;
        case "fn": {
          if (AGG.has(e.name)) {
            if (!group) throw new Error(`${e.name.toLowerCase()}() is an aggregate: use it in RETURN or WITH`);
            let vals = e.args[0] === "*" ? group.map(() => 1) : group.map((g) => ev(e.args[0], g)).filter((v) => v != null);
            if (e.distinct) { const s = new Set(); vals = vals.filter((v) => { const k = JSON.stringify(v); if (s.has(k)) return false; s.add(k); return true; }); }
            switch (e.name) {
              case "COUNT": return vals.length;
              case "COLLECT": return vals;
              case "SUM": return vals.reduce((a, x) => a + x, 0);
              case "AVG": return vals.length ? vals.reduce((a, x) => a + x, 0) / vals.length : null;
              case "MIN": return vals.length ? vals.reduce((a, x) => (cmp(x, a) < 0 ? x : a)) : null;
              case "MAX": return vals.length ? vals.reduce((a, x) => (cmp(x, a) > 0 ? x : a)) : null;
            }
          }
          const a = e.args.map((x) => ev(x, b, group));
          switch (e.name) {
            case "LABELS": return a[0] && a[0].__node ? G.nodes.get(a[0].__node).labels.slice() : null;
            case "TYPE": return a[0] && a[0].__rel ? G.rels.get(a[0].__rel).type : null;
            case "ID": case "ELEMENTID": return a[0] ? a[0].__node || a[0].__rel : null;
            case "SIZE": return a[0] == null ? null : a[0].length;
            case "LENGTH": return a[0] == null ? null : a[0].__path ? a[0].rels.length : a[0].length;
            case "TOLOWER": return a[0] == null ? null : String(a[0]).toLowerCase();
            case "TOUPPER": return a[0] == null ? null : String(a[0]).toUpperCase();
            case "TOSTRING": return a[0] == null ? null : String(a[0]);
            case "TOINTEGER": return a[0] == null ? null : parseInt(a[0], 10);
            case "ROUND": return a[0] == null ? null : Math.round(a[0]);
            case "ABS": return Math.abs(a[0]);
            case "COALESCE": return a.find((x) => x != null) ?? null;
            case "KEYS": return a[0] && a[0].__node ? Object.keys(G.nodes.get(a[0].__node).props) : a[0] && a[0].__rel ? Object.keys(G.rels.get(a[0].__rel).props) : null;
            case "NODES": return a[0] && a[0].__path ? a[0].nodes.map((id) => ({ __node: id })) : null;
            case "RELATIONSHIPS": return a[0] && a[0].__path ? a[0].rels.map((id) => ({ __rel: id })) : null;
            case "STARTNODE": return a[0] && a[0].__rel ? { __node: G.rels.get(a[0].__rel).start } : null;
            case "ENDNODE": return a[0] && a[0].__rel ? { __node: G.rels.get(a[0].__rel).end } : null;
            case "EXISTS": return a[0] != null && a[0] !== false;
            case "HEAD": return a[0] && a[0].length ? a[0][0] : null;
            case "LAST": return a[0] && a[0].length ? a[0][a[0].length - 1] : null;
            case "RANGE": { const out = []; for (let x = a[0]; x <= a[1]; x += a[2] || 1) out.push(x); return out; }
          }
          throw new Error(`Function ${e.name.toLowerCase()}() is not supported here`);
        }
      }
      throw new Error("Unsupported expression");
    };

    const nodeOk = (pn, id, b) => {
      const n = G.nodes.get(id);
      if (!pn.labels.every((l) => n.labels.includes(l))) return false;
      if (pn.props) for (const k in pn.props) if (eq(n.props[k], ev(pn.props[k], b)) !== true) return false;
      return true;
    };
    const relOk = (pr, r, b) => {
      if (pr.types.length && !pr.types.includes(r.type)) return false;
      if (pr.props) for (const k in pr.props) if (eq(r.props[k], ev(pr.props[k], b)) !== true) return false;
      return true;
    };
    const steps = (id, pr) => {
      const out = [];
      if (pr.dir !== "in") for (const r of G.out.get(id) || []) out.push({ r, to: r.end });
      if (pr.dir !== "out") for (const r of G.in.get(id) || []) if (!(pr.dir === "both" && r.start === r.end)) out.push({ r, to: r.start });
      return out;
    };

    function matchChains(chains, seed) {
      let sols = [Object.assign({}, seed, { __used: new Set(seed.__used || []), __hl: (seed.__hl || []).slice() })];
      for (const ch of chains) {
        const next = [];
        for (const s of sols) matchChain(ch, s, next);
        sols = next;
      }
      return sols;
    }
    function matchChain(ch, b0, out) {
      const first = ch.nodes[0];
      const cands = first.v && b0[first.v] ? [b0[first.v].__node] : [...G.nodes.keys()];
      for (const id of cands) {
        if (!id || !G.nodes.has(id) || !nodeOk(first, id, b0)) continue;
        const b = Object.assign({}, b0, { __used: new Set(b0.__used), __hl: b0.__hl.concat("n:" + id) });
        if (first.v) b[first.v] = { __node: id };
        extend(ch, 0, id, b, out, { nodes: [id], rels: [] });
      }
    }
    function extend(ch, i, cur, b, out, path) {
      if (i === ch.rels.length) { const nb = Object.assign({}, b); if (ch.pathVar) nb[ch.pathVar] = { __path: true, nodes: path.nodes.slice(), rels: path.rels.slice() }; out.push(nb); return; }
      const pr = ch.rels[i], pn = ch.nodes[i + 1];
      const finish = (to, relIds, b2, p2) => {
        if (pn.v && b2[pn.v]) { if (b2[pn.v].__node !== to) return; }
        if (!nodeOk(pn, to, b2)) return;
        const nb = Object.assign({}, b2, { __used: new Set(b2.__used), __hl: b2.__hl.concat("n:" + to, ...relIds.map((r) => "r:" + r)) });
        relIds.forEach((r) => nb.__used.add(r));
        if (pn.v) nb[pn.v] = { __node: to };
        if (pr.v) nb[pr.v] = pr.min === 1 && pr.max === 1 ? { __rel: relIds[0] } : relIds.map((r) => ({ __rel: r }));
        extend(ch, i + 1, to, nb, out, { nodes: p2.nodes.concat(to), rels: p2.rels.concat(relIds) });
      };
      if (pr.min === 1 && pr.max === 1) {
        for (const { r, to } of steps(cur, pr)) {
          if (b.__used.has(r.id) || !relOk(pr, r, b)) continue;
          if (pr.v && b[pr.v] && b[pr.v].__rel !== r.id) continue;
          finish(to, [r.id], b, path);
        }
      } else {
        const dfs = (node, relIds, depth) => {
          if (depth >= pr.min) finish(node, relIds, b, path);
          if (depth === pr.max) return;
          for (const { r, to } of steps(node, pr)) {
            if (relIds.includes(r.id) || b.__used.has(r.id) || !relOk(pr, r, b)) continue;
            dfs(to, relIds.concat(r.id), depth + 1);
          }
        };
        if (pr.min === 0) finish(cur, [], b, path);
        dfs(cur, [], 0);
      }
    }

    function project(c, rows) {
      let items = c.items;
      if (items.length === 1 && items[0].star) {
        const vars = [...new Set(rows.flatMap((r) => Object.keys(r).filter((k) => !k.startsWith("__"))))];
        items = vars.map((v) => ({ e: { k: "var", v }, alias: v }));
      }
      const cols = items.map((it) => it.alias);
      let out;
      if (items.some((it) => hasAgg(it.e))) {
        const keys = items.filter((it) => !hasAgg(it.e));
        const groups = new Map();
        for (const r of rows) {
          const kv = keys.map((it) => ev(it.e, r));
          const key = JSON.stringify(kv);
          if (!groups.has(key)) groups.set(key, { kv, rows: [] });
          groups.get(key).rows.push(r);
        }
        if (!groups.size && !keys.length) groups.set("[]", { kv: [], rows: [] });
        out = [...groups.values()].map((g) => {
          const o = { __hl: g.rows.flatMap((r) => r.__hl || []) };
          let ki = 0;
          items.forEach((it) => { o[it.alias] = hasAgg(it.e) ? ev(it.e, g.rows[0] || {}, g.rows) : g.kv[ki++]; });
          // keep bindings for ORDER BY on original vars
          if (g.rows[0]) for (const k in g.rows[0]) if (!(k in o)) o[k] = g.rows[0][k];
          return o;
        });
      } else {
        out = rows.map((r) => { const o = Object.assign({}, r); items.forEach((it) => { o[it.alias] = ev(it.e, r); }); return o; });
      }
      if (c.distinct) { const s = new Set(); out = out.filter((r) => { const k = JSON.stringify(cols.map((x) => r[x])); if (s.has(k)) return false; s.add(k); return true; }); }
      if (c.order) out.sort((a, b2) => { for (const { e, desc } of c.order) { let va, vb; try { va = ev(e, a); vb = ev(e, b2); } catch (err) { va = a[e.v]; vb = b2[e.v]; } const d = cmp(va, vb); if (d) return desc ? -d : d; } return 0; });
      if (c.skip) out = out.slice(c.skip);
      if (c.limit != null) out = out.slice(0, c.limit);
      return { cols, out };
    }

    for (const c of clauses) {
      if (c.k === "match") {
        const next = [];
        for (const r of rows) {
          let ms = matchChains(c.patterns, r);
          if (c.where) ms = ms.filter((m) => !!ev(c.where, m));
          if (ms.length) next.push(...ms);
          else if (c.optional) { const nb = Object.assign({}, r); c.patterns.forEach((p) => { p.nodes.forEach((n) => { if (n.v && !(n.v in nb)) nb[n.v] = null; }); p.rels.forEach((x) => { if (x.v && !(x.v in nb)) nb[x.v] = null; }); }); next.push(nb); }
        }
        rows = next;
      } else if (c.k === "create") {
        for (const r of rows) {
          r.__hl = r.__hl || [];
          for (const ch of c.patterns) {
            const ids = ch.nodes.map((pn) => {
              if (pn.v && r[pn.v]) return r[pn.v].__node;
              const id = "n" + (G.nextId++) + "_new";
              const props = {}; if (pn.props) for (const k in pn.props) props[k] = ev(pn.props[k], r);
              G.nodes.set(id, { id, labels: pn.labels.slice(), props }); created.nodes++;
              if (pn.v) r[pn.v] = { __node: id };
              r.__hl.push("n:" + id);
              return id;
            });
            ch.rels.forEach((pr, i) => {
              if (pr.types.length !== 1) throw new Error("CREATE needs exactly one relationship type, e.g. -[:KNOWS]->");
              if (pr.dir === "both") throw new Error("CREATE needs a direction: use -> or <-");
              const id = "r" + (G.nextId++) + "_new";
              const props = {}; if (pr.props) for (const k in pr.props) props[k] = ev(pr.props[k], r);
              const [s, t] = pr.dir === "out" ? [ids[i], ids[i + 1]] : [ids[i + 1], ids[i]];
              G.rels.set(id, { id, type: pr.types[0], start: s, end: t, props }); created.rels++;
              if (pr.v) r[pr.v] = { __rel: id };
              r.__hl.push("r:" + id);
            });
          }
        }
        G.reindex();
      } else if (c.k === "set") {
        for (const r of rows) for (const it of c.items) {
          const o = r[it.v]; if (!o) continue;
          const target = o.__node ? G.nodes.get(o.__node) : G.rels.get(o.__rel);
          target.props[it.p] = ev(it.e, r); created.props++;
        }
      } else if (c.k === "with") {
        const { out } = project(c, rows);
        rows = out.map((o) => { const nb = { __hl: o.__hl || [] }; c.items.forEach((it) => { nb[it.alias] = o[it.alias]; }); return nb; });
        if (c.where) rows = rows.filter((r) => !!ev(c.where, r));
      } else if (c.k === "return") {
        const { cols, out } = project(c, rows);
        result = { cols, rows: out.map((o) => cols.map((x) => o[x])), hl: out.flatMap((o) => o.__hl || []) };
      }
    }
    if (!result) result = { cols: [], rows: [], hl: rows.flatMap((r) => r.__hl || []) };
    result.created = created;
    result.graph = G;
    return result;
  }

  function fmt(v, G) {
    if (v == null) return "null";
    if (Array.isArray(v)) return "[" + v.map((x) => fmt(x, G)).join(", ") + "]";
    if (typeof v === "object") {
      if (v.__node) { const n = G.nodes.get(v.__node); const p = Object.entries(n.props).slice(0, 3).map(([k, x]) => `${k}: ${JSON.stringify(x)}`).join(", "); return `(:${n.labels.join(":")} {${p}})`; }
      if (v.__rel) { const r = G.rels.get(v.__rel); const p = Object.entries(r.props).map(([k, x]) => `${k}: ${JSON.stringify(x)}`).join(", "); return `[:${r.type}${p ? " {" + p + "}" : ""}]`; }
      if (v.__path) return `<path of ${v.rels.length} hops>`;
      return "{" + Object.entries(v).map(([k, x]) => `${k}: ${fmt(x, G)}`).join(", ") + "}";
    }
    if (typeof v === "string") return JSON.stringify(v);
    if (typeof v === "number") return String(Math.round(v * 1000) / 1000);
    return String(v);
  }

  window.MiniCypher = { tokenize, Parser, Graph, run, fmt };
})();
