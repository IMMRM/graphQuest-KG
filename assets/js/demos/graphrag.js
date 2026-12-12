/* Module 11: Vector RAG vs GraphRAG arena */
(function () {
  const DOCS = [
    { id: "c1", topic: "company profile", text: "Helios Robotics is a robotics company headquartered in Tallinn, Estonia. It builds autonomous machines for warehouses." },
    { id: "c2", topic: "leadership", text: "Helios Robotics is led by CEO Amara Osei, who joined the company in 2019." },
    { id: "c3", topic: "leadership", text: "Amara Osei studied mechanical engineering at Tallinn University of Technology before working at a drone startup." },
    { id: "c4", topic: "acquisition", text: "In 2024 Helios Robotics acquired Brightline, a computer-vision startup based in Riga." },
    { id: "c5", topic: "acquisition", text: "Brightline was founded by Leo Park, who studied computer science at Riga Technical University. Leo Park, the CEO of Brightline, stayed on after the acquisition as head of vision." },
    { id: "c6", topic: "products", text: "Helios Robotics makes the Atlas robotic arm and the Nova inventory drone. Atlas uses Brightline vision software." },
    { id: "c7", topic: "customers", text: "The Nova drone scans shelves at night. Warehouse operators in Germany and Poland use Nova." },
    { id: "c8", topic: "products", text: "Its newest product, Orbit, is a fleet-management platform sold by Helios Robotics." },
    { id: "c9", topic: "research", text: "Brightline has a university research partnership with Riga Technical University on depth cameras." },
  ];
  const T = [
    ["Helios Robotics", "HEADQUARTERED_IN", "Tallinn", "c1"], ["Tallinn", "LOCATED_IN", "Estonia", "c1"],
    ["Amara Osei", "CEO_OF", "Helios Robotics", "c2"], ["Amara Osei", "STUDIED_AT", "Tallinn University of Technology", "c3"],
    ["Helios Robotics", "ACQUIRED", "Brightline", "c4"], ["Brightline", "BASED_IN", "Riga", "c4"],
    ["Leo Park", "FOUNDED", "Brightline", "c5"], ["Leo Park", "STUDIED_AT", "Riga Technical University", "c5"], ["Leo Park", "CEO_OF", "Brightline", "c5"],
    ["Helios Robotics", "MAKES", "Atlas", "c6"], ["Helios Robotics", "MAKES", "Nova", "c6"], ["Atlas", "USES", "Brightline", "c6"],
    ["Nova", "USED_IN", "Germany", "c7"], ["Nova", "USED_IN", "Poland", "c7"], ["Helios Robotics", "MAKES", "Orbit", "c8"],
    ["Brightline", "PARTNERS_WITH", "Riga Technical University", "c9"],
  ];
  const TYPE = { "Helios Robotics": "Org", Brightline: "Org", "Amara Osei": "Person", "Leo Park": "Person", Tallinn: "Place", Estonia: "Place", Riga: "Place", Germany: "Place", Poland: "Place", "Tallinn University of Technology": "University", "Riga Technical University": "University", Atlas: "Product", Nova: "Product", Orbit: "Product" };
  const TCOL = { Org: "#5eead4", Person: "#f472b6", Place: "#fbbf24", University: "#60a5fa", Product: "#a78bfa" };

  const QUESTIONS = [
    { id: "single", label: "🎯 Single-hop", q: "Where is Helios Robotics headquartered?", gold: ["c1"], seed: "Helios Robotics", path: [["HEADQUARTERED_IN", 1], ["LOCATED_IN", 1]],
      cypher: "MATCH (c {name:'Helios Robotics'})-[:HEADQUARTERED_IN]->(city)\n      -[:LOCATED_IN]->(country)\nRETURN city.name, country.name",
      answer: "Tallinn, Estonia.", vecWrong: () => "The context doesn't say where the headquarters are." },
    { id: "multi", label: "🧩 Multi-hop", q: "Which university did the CEO of the company that acquired Brightline study at?", gold: ["c4", "c2", "c3"], seed: "Brightline", path: [["ACQUIRED", -1], ["CEO_OF", -1], ["STUDIED_AT", 1]],
      cypher: "MATCH (b {name:'Brightline'})<-[:ACQUIRED]-(c)\n      <-[:CEO_OF]-(ceo)-[:STUDIED_AT]->(u)\nRETURN c.name, ceo.name, u.name",
      answer: "Tallinn University of Technology (Helios Robotics acquired Brightline; its CEO Amara Osei studied there).",
      vecWrong: (ids) => (ids.includes("c5") || ids.includes("c9") ? "Riga Technical University. ❗ Plausible but wrong: that is where Brightline's own CEO, Leo Park, studied. The top chunks matched words like 'Brightline', 'CEO' and 'studied' but missed: " + ["c4", "c2", "c3"].filter((g) => !ids.includes(g)).join(", ") + ". The chain acquisition → CEO → education was broken." : "I can't find which university from the context.") },
    { id: "count", label: "🔢 Aggregation", q: "How many products does Helios Robotics make?", gold: ["c6", "c8"], seed: "Helios Robotics", path: [["MAKES", 1]], count: true,
      cypher: "MATCH (c {name:'Helios Robotics'})-[:MAKES]->(p)\nRETURN count(p) AS products, collect(p.name)",
      answer: "3 products: Atlas, Nova and Orbit." },
    { id: "global", label: "🌍 Global", q: "What are the main themes across all these documents?", global: true },
  ];

  /* ---------- vector retrieval (TF-IDF cosine) ---------- */
  const STOP = new Set("a an the is are was were of in on at to for and or by with its it this that these those what which who whom how many much did does do be been has have had from as after before into across all their there".split(" "));
  const stem = (w) => w.replace(/ied$/, "y").replace(/(ing|ed|es|s)$/, (m) => (w.length > 5 ? "" : m));
  const tok = (s) => s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w && !STOP.has(w)).map(stem);
  const dtoks = DOCS.map((d) => tok(d.text));
  const df = {}; dtoks.forEach((ts) => new Set(ts).forEach((t) => (df[t] = (df[t] || 0) + 1)));
  const idf = (t) => Math.log((DOCS.length + 1) / ((df[t] || 0) + 1)) + 1;
  const vec = (ts) => { const v = {}; ts.forEach((t) => (v[t] = (v[t] || 0) + 1)); for (const t in v) v[t] *= idf(t); return v; };
  const cos = (a, b) => { let d = 0, na = 0, nb = 0; for (const t in a) { na += a[t] ** 2; if (b[t]) d += a[t] * b[t]; } for (const t in b) nb += b[t] ** 2; return d / (Math.sqrt(na * nb) || 1); };
  const dvecs = dtoks.map(vec);
  const retrieve = (q, k) => DOCS.map((d, i) => ({ d, s: cos(vec(tok(q)), dvecs[i]) })).sort((a, b) => b.s - a.s).slice(0, k);

  /* ---------- graph ---------- */
  const gv = new GraphView("#grGraph", { linkDistance: 105, nodeRadius: 13 });
  const ents = [...new Set(T.flatMap((t) => [t[0], t[2]]))];
  gv.setData({ nodes: ents.map((e) => ({ id: e, color: TCOL[TYPE[e]], title: `${e} (${TYPE[e]})` })), edges: T.map((t, i) => ({ id: "t" + i, source: t[0], target: t[2], label: t[1] })) });

  function communities() {
    const adj = {}; ents.forEach((e) => (adj[e] = []));
    T.forEach(([a, , b]) => { adj[a].push(b); adj[b].push(a); });
    const lab = {}; ents.forEach((e, i) => (lab[e] = i));
    let seed = 3; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let it = 0; it < 10; it++) for (const v of ents.slice().sort(() => rnd() - 0.5)) {
      const c = {}; adj[v].forEach((n) => (c[lab[n]] = (c[lab[n]] || 0) + 1));
      const best = Math.max(...Object.values(c)); const cands = Object.keys(c).filter((k) => c[k] === best).map(Number);
      if (!cands.includes(lab[v])) lab[v] = cands[0];
    }
    const groups = {}; ents.forEach((e) => (groups[lab[e]] = (groups[lab[e]] || []).concat(e)));
    return Object.values(groups).map((members) => {
      const inner = T.filter((t) => members.includes(t[0]) && members.includes(t[2]));
      const deg = {}; inner.forEach((t) => { deg[t[0]] = (deg[t[0]] || 0) + 1; deg[t[2]] = (deg[t[2]] || 0) + 1; });
      const hub = members.slice().sort((a, b) => (deg[b] || 0) - (deg[a] || 0))[0];
      const rels = [...new Set(inner.map((t) => t[1]))];
      return { members, hub, rels, sources: [...new Set(inner.map((t) => t[3]))], inner };
    });
  }

  const k = document.getElementById("grK");
  let current = null;
  const ran = new Set();
  const esc = KGA.escapeHTML;

  function run(Q) {
    current = Q;
    const K = +k.value;
    document.getElementById("grKv").textContent = K;
    const vOut = document.getElementById("grVec"), gOut = document.getElementById("grGraphOut");
    // ---- vector side
    const hits = retrieve(Q.q, K), ids = hits.map((h) => h.d.id);
    let vAns, vOk;
    if (Q.global) {
      const topics = [...new Set(hits.map((h) => h.d.topic))];
      vAns = `Based on ${K} chunk(s), the documents discuss: ${topics.join(", ")}. ⚠️ Partial: only ${K} of ${DOCS.length} documents were seen, so the overall picture is guesswork.`;
      vOk = K >= DOCS.length;
    } else if (Q.count) {
      const names = ["Atlas", "Nova", "Orbit"].filter((n) => hits.some((h) => h.d.text.includes(n) && (h.d.text.includes("makes") || h.d.text.includes("product"))));
      vOk = names.length === 3;
      vAns = `${names.length} product(s)${names.length ? ": " + names.join(", ") : ""}.` + (vOk ? "" : " ❗ Wrong count: some product mentions weren't in the top-k chunks.");
      if (vOk) {
        let minK = 1; while (minK <= DOCS.length) { const h2 = retrieve(Q.q, minK); if (["Atlas", "Nova", "Orbit"].every((n) => h2.some((h) => h.d.text.includes(n) && (h.d.text.includes("makes") || h.d.text.includes("product"))))) break; minK++; }
        if (K === minK) KGA.complete("gr-k");
      }
    } else {
      vOk = Q.gold.every((g) => ids.includes(g));
      vAns = vOk ? Q.answer : Q.vecWrong(ids);
    }
    vOut.innerHTML = `<b>Q:</b> ${esc(Q.q)}<br><br><b>Retrieved (top-${K}):</b>` + hits.map((h) => `<div style="margin:.35rem 0;padding:.4rem .5rem;border:1px solid var(--border);border-radius:8px;${!Q.global && Q.gold && Q.gold.includes(h.d.id) ? "border-color:var(--good)" : ""}"><span class="pill">${h.d.id} · ${h.s.toFixed(2)}</span> ${esc(h.d.text)}</div>`).join("") +
      `<br><b>🤖 Answer (simulated from this context):</b><br><span class="${vOk ? "ok" : "no"}">${esc(vAns)}</span>`;

    // ---- graph side
    gv.clearHighlight();
    if (Q.global) {
      const cs = communities();
      gOut.innerHTML = `<b>Q:</b> ${esc(Q.q)}<br><br><b>Global search:</b> ${cs.length} communities detected (label propagation; real systems use Leiden). Each gets a summary at indexing time (template-generated here, LLM-written in practice), then the answer is map-reduced over all summaries:<br>` +
        cs.map((c, i) => `<div style="margin:.35rem 0;padding:.4rem .5rem;border:1px solid var(--border);border-radius:8px"><b>🫧 Community ${i + 1}: around ${esc(c.hub)}</b><br><span class="muted">${esc(c.members.join(", "))}</span><br>Relations: ${c.rels.map((r) => `<code>${r}</code>`).join(" ")} · sources ${c.sources.join(", ")}</div>`).join("") +
        `<br><b>🤖 Answer:</b><br><span class="ok">The corpus covers ${cs.length} themes: ${cs.map((c) => `the ${esc(c.hub)} cluster (${c.rels.slice(0, 2).map((r) => r.toLowerCase().replace(/_/g, " ")).join(", ")})`).join("; ")}. Every document contributed through its community.</span>`;
      const pal = GraphView.PALETTE;
      cs.forEach((c, i) => c.members.forEach((m) => gv.updateNode(m, { color: pal[i % pal.length] })));
      setTimeout(() => ents.forEach((e) => gv.updateNode(e, { color: TCOL[TYPE[e]] })), 6000);
      KGA.complete("gr-global");
    } else {
      // execute the path step by step
      let frontier = [Q.seed]; const facts = [], hlN = [Q.seed], hlE = [];
      const steps = [];
      for (const [pred, dir] of Q.path) {
        const next = [];
        T.forEach((t, i) => {
          if (t[1] !== pred) return;
          const [from, to] = dir === 1 ? [t[0], t[2]] : [t[2], t[0]];
          if (frontier.includes(from)) { next.push(to); facts.push(t); hlE.push("t" + i); hlN.push(to); }
        });
        steps.push({ pred, dir, found: next.slice() });
        frontier = next;
      }
      const ansText = Q.count ? `${frontier.length} products: ${frontier.join(", ")}.` : Q.answer;
      gOut.innerHTML = `<b>Q:</b> ${esc(Q.q)}<br><br><b>1. Entity linking:</b> "${esc(Q.seed)}" → node <code>${esc(Q.seed)}</code><br><b>2. Text2Cypher (LLM-generated query):</b><pre style="margin:.3rem 0">${esc(Q.cypher)}</pre><b>3. Traversal:</b><br>` +
        steps.map((s, i) => `&nbsp;&nbsp;hop ${i + 1}: ${s.dir === 1 ? "→" : "←"}[:${s.pred}] → ${s.found.map(esc).join(", ") || "∅"}`).join("<br>") +
        `<br><b>4. Facts sent to the LLM (with provenance):</b><br>` + facts.map((t) => `&nbsp;&nbsp;(${esc(t[0])}) -[:${t[1]}]-> (${esc(t[2])}) <span class="pill">${t[3]}</span>`).join("<br>") +
        `<br><br><b>🤖 Answer:</b><br><span class="ok">${esc(ansText)}</span>`;
      // animate highlight
      let s = 0;
      const tick = () => {
        const upto = Math.min(hlE.length, ++s);
        gv.highlight({ nodes: hlN.slice(0, upto + 1), edges: hlE.slice(0, upto) });
        if (s < hlE.length) setTimeout(tick, 600);
      };
      gv.highlight({ nodes: [Q.seed], edges: [] });
      setTimeout(tick, 500);
      if (Q.id === "multi") KGA.complete("gr-multi");
    }
    ran.add(Q.id);
  }

  const wrap = document.getElementById("grQs");
  QUESTIONS.forEach((Q) => { const b = document.createElement("button"); b.className = "chip"; b.textContent = `${Q.label}: ${Q.q}`; b.addEventListener("click", () => run(Q)); wrap.appendChild(b); });
  k.addEventListener("input", () => { document.getElementById("grKv").textContent = k.value; if (current) run(current); });
  document.getElementById("grDocs").addEventListener("click", () => {
    const c = document.getElementById("grCorpus"); c.hidden = !c.hidden;
    c.innerHTML = DOCS.map((d) => `<div><span class="pill">${d.id}</span> ${esc(d.text)}</div>`).join("");
  });
  run(QUESTIONS[1]);

  KGA.quiz("#quiz", [
    { q: "Why does vector RAG often fail on multi-hop questions?", opts: ["Embeddings are too small", "No single chunk is similar to the whole question, and distractors can score higher", "LLMs can't read more than one chunk", "Vector databases don't support filtering"], a: 1, why: "The evidence is spread across documents connected by entities, not by textual similarity." },
    { q: "GraphRAG 'global search' answers corpus-wide questions using…", opts: ["The single most similar chunk", "Pre-computed community summaries, map-reduced at query time", "Random sampling", "Only the ontology"], a: 1, why: "Communities (e.g. Leiden) are summarized offline, and the question is mapped over all summaries." },
    { q: "'How many products does X make?' is best answered by…", opts: ["Top-3 vector search", "A graph query with count()", "Asking the LLM without context", "Increasing chunk size"], a: 1, why: "Aggregations need complete, structured data; top-k retrieval only sees a sample." },
    { q: "In Text2Cypher, the LLM…", opts: ["Stores the graph", "Translates the question into a Cypher query, usually given the graph schema", "Computes embeddings", "Runs PageRank"], a: 1, why: "The generated query is executed against the graph and its results ground the answer." },
    { q: "A key benefit of keeping chunk IDs on every fact is…", opts: ["Faster indexing", "Citations and auditability of answers", "Smaller graphs", "No need for an LLM"], a: 1, why: "Provenance lets you show and verify where each claim came from." },
    { q: "Which statement about GraphRAG cost is true?", opts: ["It is always cheaper than vector RAG", "Indexing requires extra LLM calls for extraction and summaries, so use it where questions are relational or global", "It needs no maintenance", "It doesn't need entity resolution"], a: 1, why: "Graph construction and upkeep cost money; it pays off on the right question types." },
  ]);
})();
