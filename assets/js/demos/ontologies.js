/* Module 5 labs: forward-chaining RDFS/OWL reasoner + SHACL validator */
(function () {
  const R = window.MiniRDF;
  const NS = R.DEFAULT_PREFIXES;
  const I = (p, l) => `<${NS[p]}${l}>`;
  const TYPE = R.TYPE, SUBC = I("rdfs", "subClassOf"), SUBP = I("rdfs", "subPropertyOf"), DOM = I("rdfs", "domain"), RNG = I("rdfs", "range");
  const INV = I("owl", "inverseOf"), TRANS = I("owl", "TransitiveProperty"), SYM = I("owl", "SymmetricProperty");

  const ONTO = `@prefix ex:   <http://example.org/> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix owl:  <http://www.w3.org/2002/07/owl#> .

# ---- ontology (TBox) ----
ex:Dog    rdfs:subClassOf ex:Mammal .
ex:Cat    rdfs:subClassOf ex:Mammal .
ex:Person rdfs:subClassOf ex:Mammal .
ex:Mammal rdfs:subClassOf ex:Animal .
ex:owns   rdfs:domain ex:Person ; rdfs:range ex:Pet .
ex:hasMother  rdfs:subPropertyOf ex:hasParent .
ex:hasParent  owl:inverseOf ex:hasChild .
ex:ancestorOf a owl:TransitiveProperty .
ex:marriedTo  a owl:SymmetricProperty .

# ---- data (ABox) ----
ex:rex a ex:Dog .
ex:tom a ex:Cat .
ex:ana ex:owns ex:rex ; ex:marriedTo ex:ben ; ex:hasMother ex:eva .
ex:ben ex:owns ex:tom .
ex:eva ex:ancestorOf ex:ana .
ex:ana ex:ancestorOf ex:lia .
`;
  const RULES = [
    { id: "rdfs11", name: "subClassOf transitive", on: true },
    { id: "rdfs9", name: "type inheritance", on: true },
    { id: "rdfs2", name: "domain", on: true },
    { id: "rdfs3", name: "range", on: true },
    { id: "rdfs7", name: "subPropertyOf", on: true },
    { id: "inv", name: "owl:inverseOf", on: true },
    { id: "trans", name: "owl:TransitiveProperty", on: true },
    { id: "sym", name: "owl:SymmetricProperty", on: true },
  ];
  const rulesEl = document.getElementById("rules");
  RULES.forEach((r) => {
    const l = document.createElement("label");
    l.innerHTML = `<input type="checkbox" ${r.on ? "checked" : ""}> ${r.name} <span class="pill">${r.id}</span>`;
    l.querySelector("input").addEventListener("change", (e) => (r.on = e.target.checked));
    rulesEl.appendChild(l);
  });

  function reason(triples) {
    const key = (t) => t.join(" ");
    const all = new Map(triples.map((t) => [key(t), { t, asserted: true }]));
    const on = Object.fromEntries(RULES.map((r) => [r.id, r.on]));
    const add = (t, rule, from) => { const k = key(t); if (!all.has(k)) { all.set(k, { t, rule, from: from.map(key) }); return true; } return false; };
    let changed = true, rounds = 0;
    while (changed && rounds++ < 50) {
      changed = false;
      const ts = [...all.values()].map((x) => x.t);
      const by = (p) => ts.filter((t) => t[1] === p);
      const subc = by(SUBC), subp = by(SUBP), types = by(TYPE);
      if (on.rdfs11) for (const a of subc) for (const b of subc) if (a[2] === b[0]) changed = add([a[0], SUBC, b[2]], "rdfs11", [a, b]) || changed;
      if (on.rdfs9) for (const t of types) for (const s of subc) if (t[2] === s[0]) changed = add([t[0], TYPE, s[2]], "rdfs9", [t, s]) || changed;
      if (on.rdfs2) for (const d of by(DOM)) for (const t of ts) if (t[1] === d[0]) changed = add([t[0], TYPE, d[2]], "rdfs2", [d, t]) || changed;
      if (on.rdfs3) for (const r of by(RNG)) for (const t of ts) if (t[1] === r[0] && t[2][0] !== '"') changed = add([t[2], TYPE, r[2]], "rdfs3", [r, t]) || changed;
      if (on.rdfs7) for (const sp of subp) for (const t of ts) if (t[1] === sp[0]) changed = add([t[0], sp[2], t[2]], "rdfs7", [sp, t]) || changed;
      if (on.inv) for (const iv of by(INV)) for (const t of ts) {
        if (t[1] === iv[0] && t[2][0] !== '"') changed = add([t[2], iv[2], t[0]], "owl:inverseOf", [iv, t]) || changed;
        if (t[1] === iv[2] && t[2][0] !== '"') changed = add([t[2], iv[0], t[0]], "owl:inverseOf", [iv, t]) || changed;
      }
      if (on.trans) for (const tp of types.filter((t) => t[2] === TRANS)) { const es = by(tp[0]); for (const a of es) for (const b of es) if (a[2] === b[0] && a[0] !== b[2]) changed = add([a[0], tp[0], b[2]], "owl:TransitiveProperty", [tp, a, b]) || changed; }
      if (on.sym) for (const sp of types.filter((t) => t[2] === SYM)) for (const t of by(sp[0])) changed = add([t[2], sp[0], t[0]], "owl:SymmetricProperty", [sp, t]) || changed;
    }
    return all;
  }

  const ta = document.getElementById("onto");
  ta.value = ONTO;
  const gv = new GraphView("#ontoGraph", { linkDistance: 95, nodeRadius: 12 });
  let prefixes = NS, lastAll = null, showInferred = false;
  const schemaPreds = new Set([SUBC, SUBP, DOM, RNG, INV]);
  const short = (k) => R.label(k, prefixes);

  function draw() {
    let parsed;
    try { parsed = R.parseTurtle(ta.value, NS); } catch (e) { document.getElementById("inferred").innerHTML = `<span class="no">❌ ${KGA.escapeHTML(e.message)}</span>`; return null; }
    prefixes = parsed.prefixes;
    const hide = document.getElementById("hideSchema").checked;
    const keep = (t) => !hide || (!schemaPreds.has(t[1]) && !(t[1] === TYPE && (t[2] === TRANS || t[2] === SYM)));
    const items = showInferred && lastAll ? [...lastAll.values()] : parsed.triples.map((t) => ({ t, asserted: true }));
    const vis = items.filter((x) => keep(x.t));
    const data = GraphView.fromTriples(vis.map((x) => x.t), { isLiteral: (o) => o[0] === '"', short, typePredicates: [] , defaultGroup: "Thing" });
    // colour classes vs individuals
    const classes = new Set();
    parsed.triples.forEach((t) => { if (t[1] === SUBC) { classes.add(t[0]); classes.add(t[2]); } if (t[1] === TYPE) classes.add(t[2]); if (t[1] === DOM || t[1] === RNG) classes.add(t[2]); });
    const props = new Set(parsed.triples.filter((t) => schemaPreds.has(t[1]) && t[1] !== SUBC || (t[1] === TYPE && (t[2] === TRANS || t[2] === SYM))).map((t) => t[0]));
    data.nodes.forEach((n) => { n.group = classes.has(n.id) ? "Class" : props.has(n.id) ? "Property" : "Individual"; n.color = n.group === "Class" ? "#e879f9" : n.group === "Property" ? "#60a5fa" : "#5eead4"; });
    data.edges.forEach((e, i) => { if (!vis[i].asserted) e.inferred = true; });
    gv.setData(data);
    return parsed;
  }
  function run() {
    const parsed = draw(); if (!parsed) return;
    lastAll = reason(parsed.triples);
    showInferred = true;
    draw();
    const inf = [...lastAll.entries()].filter(([, v]) => !v.asserted);
    const out = document.getElementById("inferred");
    const fmt = (t) => t.map((x) => R.compact(x, prefixes)).join(" ");
    out.innerHTML = `<b>${inf.length} new triples inferred</b> from ${parsed.triples.length} asserted. Click one to see its proof.<br>` +
      inf.map(([k, v]) => `<div class="inf" data-k="${KGA.escapeHTML(k)}" style="cursor:pointer;color:var(--accent-3)">+ ${KGA.escapeHTML(fmt(v.t))} <span class="pill">${v.rule}</span></div>`).join("");
    out.querySelectorAll(".inf").forEach((d) => d.addEventListener("click", () => {
      const v = lastAll.get(d.dataset.k);
      const why = v.from.map((k) => { const x = lastAll.get(k); return `   ${x.asserted ? "📄 asserted" : "🧠 inferred"}: ${fmt(x.t)}`; }).join("\n");
      out.querySelectorAll(".why").forEach((w) => w.remove());
      const w = document.createElement("pre"); w.className = "why"; w.style.margin = ".3rem 0 .6rem"; w.textContent = `because (${v.rule}):\n${why}`;
      d.after(w);
      gv.highlight({ nodes: [v.t[0], v.t[2]], edges: gv.edges.filter((e) => e.source === v.t[0] && e.target === v.t[2]).map((e) => e.id) });
    }));
    if (RULES.every((r) => r.on)) KGA.complete("on-reason");
    const rex = "<http://example.org/rex>", person = "<http://example.org/Person>";
    if ([...lastAll.values()].some((v) => !v.asserted && v.t[0] === rex && v.t[1] === TYPE && v.t[2] === person)) {
      KGA.complete("on-surprise");
      KGA.toast("🐶 The reasoner now believes Rex is a Person, because ex:owns has rdfs:domain ex:Person!");
    }
  }
  document.getElementById("reason").addEventListener("click", run);
  document.getElementById("unreason").addEventListener("click", () => { showInferred = false; draw(); document.getElementById("inferred").textContent = "Showing asserted triples only."; });
  document.getElementById("hideSchema").addEventListener("change", draw);
  ta.addEventListener("input", () => { showInferred = false; clearTimeout(ta._t); ta._t = setTimeout(draw, 300); });
  draw();

  /* ---------------- SHACL ---------------- */
  const SHAPES = `@prefix sh:  <http://www.w3.org/ns/shacl#> .
@prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
@prefix ex:  <http://example.org/> .

ex:PersonShape a sh:NodeShape ;
  sh:targetClass ex:Person ;
  sh:property [ sh:path ex:name ;
                sh:minCount 1 ; sh:maxCount 1 ;
                sh:datatype xsd:string ] ;
  sh:property [ sh:path ex:age ;
                sh:datatype xsd:integer ;
                sh:minInclusive 0 ; sh:maxInclusive 150 ] ;
  sh:property [ sh:path ex:email ;
                sh:pattern "^[^@ ]+@[^@ ]+$" ] ;
  sh:property [ sh:path ex:worksFor ;
                sh:class ex:Organization ] .`;
  const DATA = `@prefix ex: <http://example.org/> .

ex:ana a ex:Person ; ex:name "Ana" ; ex:age 34 ;
    ex:email "ana@example.org" ; ex:worksFor ex:acme .

ex:ben a ex:Person ; ex:age "forty" ;
    ex:email "ben.example.org" .

ex:cleo a ex:Person ; ex:name "Cleo", "Cleopatra" ;
    ex:age 212 ; ex:worksFor ex:rome .

ex:acme a ex:Organization .
ex:rome a ex:City .`;
  const shTa = document.getElementById("shapes"), dTa = document.getElementById("shData");
  shTa.value = SHAPES; dTa.value = DATA;
  const SH = (l) => `<${NS.sh}${l}>`;
  const norm = (s) => s.replace(/\s+/g, " ").trim();

  function validate() {
    const rep = document.getElementById("shReport");
    let shapes, data;
    try { shapes = R.parseTurtle(shTa.value, NS); } catch (e) { rep.className = "output err"; rep.textContent = "Shapes: " + e.message; return; }
    try { data = R.parseTurtle(dTa.value, NS); } catch (e) { rep.className = "output err"; rep.textContent = "Data: " + e.message; return; }
    const st = new R.Store(shapes.triples), dt = new R.Store(data.triples);
    const obj = (store, s, p) => store.match(s, p, null).map((i) => store.triples[i][2]);
    const fmt = (k) => R.compact(k, Object.assign({}, data.prefixes, shapes.prefixes));
    const results = [];
    const isInstance = (node, cls) => {
      const seen = new Set(); const q = obj(dt, node, TYPE);
      while (q.length) { const c = q.shift(); if (c === cls) return true; if (seen.has(c)) continue; seen.add(c); q.push(...obj(dt, c, SUBC)); }
      return false;
    };
    let focusCount = 0;
    for (const i of st.match(null, SH("targetClass"), null)) {
      const [shape, , cls] = st.triples[i];
      const focus = dt.match(null, TYPE, cls).map((j) => dt.triples[j][0]);
      focusCount += focus.length;
      for (const ps of obj(st, shape, SH("property"))) {
        const path = obj(st, ps, SH("path"))[0];
        if (!path) continue;
        const c = (p) => obj(st, ps, SH(p))[0];
        const num = (p) => { const v = c(p); return v ? Number(R.parseKey(v).v) : null; };
        for (const f of focus) {
          const vals = obj(dt, f, path);
          const v = (msg) => results.push({ f, path, msg });
          const min = num("minCount"), max = num("maxCount");
          if (min != null && vals.length < min) v(`sh:minCount ${min}, found ${vals.length}`);
          if (max != null && vals.length > max) v(`sh:maxCount ${max}, found ${vals.length}`);
          for (const val of vals) {
            const t = R.parseKey(val);
            const dtp = c("datatype");
            if (dtp && !(t.t === "lit" && `<${t.dt}>` === dtp)) v(`value ${fmt(val)} is not of datatype ${fmt(dtp)}`);
            const cl = c("class");
            if (cl && !(t.t !== "lit" && isInstance(val, cl))) v(`value ${fmt(val)} is not an instance of ${fmt(cl)}`);
            const pat = c("pattern");
            if (pat && !new RegExp(R.parseKey(pat).v).test(String(t.v))) v(`value ${fmt(val)} does not match pattern ${R.parseKey(pat).v}`);
            const lo = num("minInclusive"), hi = num("maxInclusive");
            if (lo != null && t.t === "lit" && !isNaN(+t.v) && +t.v < lo) v(`value ${t.v} < sh:minInclusive ${lo}`);
            if (hi != null && t.t === "lit" && !isNaN(+t.v) && +t.v > hi) v(`value ${t.v} > sh:maxInclusive ${hi}`);
          }
        }
      }
    }
    rep.className = "output";
    if (!results.length) {
      rep.innerHTML = `<span class="ok">✅ sh:conforms true</span> · ${focusCount} focus node(s) checked.`;
      const people = ["ana", "ben", "cleo"].every((n) => data.triples.some((t) => t[0] === `<http://example.org/${n}>` && t[1] === TYPE && t[2] === "<http://example.org/Person>"));
      if (people && norm(shTa.value) === norm(SHAPES)) KGA.complete("on-shacl");
    } else {
      rep.innerHTML = `<span class="no">❌ sh:conforms false · ${results.length} violation(s)</span>\n` + results.map((r) => `• ${KGA.escapeHTML(fmt(r.f))} → ${KGA.escapeHTML(fmt(r.path))}: ${KGA.escapeHTML(r.msg)}`).join("\n");
    }
  }
  [shTa, dTa].forEach((t) => t.addEventListener("input", () => { clearTimeout(t._t); t._t = setTimeout(validate, 250); }));
  validate();

  KGA.quiz("#quiz", [
    { q: "Given <code>ex:Dog rdfs:subClassOf ex:Animal</code> and <code>ex:rex a ex:Dog</code>, a reasoner infers…", opts: ["ex:Animal a ex:rex", "ex:rex a ex:Animal", "ex:Dog a ex:rex", "Nothing"], a: 1, why: "Type inheritance (rdfs9): instances of a subclass are instances of the superclass." },
    { q: "<code>ex:owns rdfs:domain ex:Person</code>. The data says <code>ex:robot7 ex:owns ex:car</code>. What happens?", opts: ["Validation error", "The triple is deleted", "The reasoner infers ex:robot7 a ex:Person", "Nothing"], a: 2, why: "RDFS domain is an inference rule, not a constraint. Use SHACL to reject such data." },
    { q: "If <code>ex:partOf</code> is an owl:TransitiveProperty and wheel partOf car, car partOf fleet, then…", opts: ["fleet partOf wheel", "wheel partOf fleet", "car partOf wheel", "Nothing new"], a: 1, why: "Transitivity chains: a→b and b→c gives a→c." },
    { q: "Which assumption makes OWL treat missing facts as unknown?", opts: ["Closed world assumption", "Open world assumption", "Unique name assumption", "Markov assumption"], a: 1, why: "OWL follows the open world assumption; SHACL validation behaves closed-world." },
    { q: "The best tool to enforce 'every Person must have exactly one name' is…", opts: ["rdfs:range", "owl:SymmetricProperty", "SHACL sh:minCount 1 / sh:maxCount 1", "A SPARQL ASK"], a: 2, why: "SHACL shapes describe closed-world constraints and produce violation reports." },
    { q: "In an LLM-powered extraction pipeline, the ontology mainly serves as…", opts: ["Training data for the LLM", "The allowed schema given in the prompt and used for validation", "A replacement for embeddings", "A visualization theme"], a: 1, why: "Ontologies constrain what the model may output; SHACL then checks it." },
  ]);
})();
