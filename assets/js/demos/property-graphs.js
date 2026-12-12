/* Module 6: Cypher playground */
(function () {
  const C = window.MiniCypher;
  const P = (id, name, role, age) => ({ id, labels: ["Person"], props: { name, role, age } });
  const DATA = {
    nodes: [
      P("ana", "Ana", "Data Scientist", 31), P("ben", "Ben", "ML Engineer", 27), P("chen", "Chen", "CTO", 38), P("dara", "Dara", "Founder", 45),
      P("eli", "Eli", "Researcher", 29), P("fay", "Fay", "Investor", 52), P("gus", "Gus", "Engineer", 24), P("hana", "Hana", "Product Manager", 33),
      { id: "nimbus", labels: ["Company"], props: { name: "Nimbus", founded: 2019, industry: "AI assistants" } },
      { id: "graphly", labels: ["Company"], props: { name: "Graphly", founded: 2021, industry: "Graph databases" } },
      { id: "quanta", labels: ["Company"], props: { name: "Quanta", founded: 2016, industry: "Fintech" } },
      { id: "python", labels: ["Skill"], props: { name: "Python" } }, { id: "gml", labels: ["Skill"], props: { name: "Graph ML" } },
      { id: "cypher", labels: ["Skill"], props: { name: "Cypher" } }, { id: "llms", labels: ["Skill"], props: { name: "LLMs" } },
    ],
    rels: [
      ["ana", "WORKS_AT", "nimbus", { since: 2021 }], ["ben", "WORKS_AT", "nimbus", { since: 2022 }], ["hana", "WORKS_AT", "nimbus", { since: 2020 }],
      ["chen", "WORKS_AT", "graphly", { since: 2021 }], ["eli", "WORKS_AT", "graphly", { since: 2023 }], ["gus", "WORKS_AT", "quanta", { since: 2024 }],
      ["dara", "FOUNDED", "nimbus", {}], ["chen", "FOUNDED", "graphly", {}],
      ["fay", "INVESTED_IN", "nimbus", { amountM: 5 }], ["fay", "INVESTED_IN", "graphly", { amountM: 12 }],
      ["ana", "KNOWS", "ben", {}], ["ben", "KNOWS", "chen", {}], ["chen", "KNOWS", "dara", {}], ["ana", "KNOWS", "hana", {}],
      ["hana", "KNOWS", "eli", {}], ["eli", "KNOWS", "gus", {}], ["dara", "KNOWS", "fay", {}],
      ["ana", "HAS_SKILL", "python", { level: 5 }], ["ana", "HAS_SKILL", "gml", { level: 4 }], ["ben", "HAS_SKILL", "python", { level: 4 }],
      ["ben", "HAS_SKILL", "llms", { level: 5 }], ["chen", "HAS_SKILL", "cypher", { level: 5 }], ["chen", "HAS_SKILL", "gml", { level: 5 }],
      ["eli", "HAS_SKILL", "gml", { level: 3 }], ["eli", "HAS_SKILL", "llms", { level: 4 }], ["gus", "HAS_SKILL", "python", { level: 3 }],
      ["hana", "HAS_SKILL", "llms", { level: 2 }], ["chen", "MENTORS", "eli", {}], ["dara", "MENTORS", "ana", {}],
    ].map(([start, type, end, props], i) => ({ id: "r" + i, start, end, type, props })),
  };
  let G = new C.Graph(DATA);
  const colors = { Person: "#5eead4", Company: "#a78bfa", Skill: "#fbbf24" };
  const gv = new GraphView("#cyGraph", { linkDistance: 110, nodeRadius: 12, charge: 3000 });
  function draw() {
    gv.setData({
      nodes: [...G.nodes.values()].map((n) => ({ id: n.id, label: n.props.name || n.props.title || n.id, color: n.id.endsWith("_new") ? "#f472b6" : colors[n.labels[0]] || "#94a3b8", title: `(:${n.labels.join(":")} ${JSON.stringify(n.props)})`, r: n.labels[0] === "Company" ? 15 : 11 })),
      edges: [...G.rels.values()].map((r) => ({ id: r.id, source: r.start, target: r.end, label: r.type })),
    });
  }
  draw();

  const EX = [
    ["👋 Everyone", "MATCH (p:Person)\nRETURN p.name, p.role, p.age\nORDER BY p.age DESC"],
    ["🏢 Who works where", "MATCH (p:Person)-[w:WORKS_AT]->(c:Company)\nRETURN p.name, c.name, w.since"],
    ["🤝 Colleagues of Ana", "MATCH (ana:Person {name: 'Ana'})-[:WORKS_AT]->(c)<-[:WORKS_AT]-(col)\nRETURN col.name AS colleague, c.name AS company"],
    ["💡 Recommend friends", "// friends-of-friends Ana doesn't know yet\nMATCH (a:Person {name: 'Ana'})-[:KNOWS]->()-[:KNOWS]->(fof)\nWHERE NOT (a)-[:KNOWS]->(fof) AND fof <> a\nRETURN DISTINCT fof.name AS suggestion"],
    ["💰 Total investment", "MATCH (i:Person)-[inv:INVESTED_IN]->(c:Company)\nRETURN i.name, sum(inv.amountM) AS totalM, collect(c.name) AS portfolio"],
    ["🧠 Skill census", "MATCH (p:Person)-[h:HAS_SKILL]->(s:Skill)\nRETURN s.name AS skill, count(p) AS people, avg(h.level) AS avgLevel\nORDER BY people DESC"],
    ["🛤️ Path from Gus to Fay", "MATCH path = (g:Person {name: 'Gus'})-[:KNOWS*1..6]-(f:Person {name: 'Fay'})\nRETURN length(path) AS hops, nodes(path) AS route\nORDER BY hops LIMIT 3"],
    ["✍️ CREATE yourself", "MATCH (c:Company {name: 'Graphly'}), (s:Skill {name: 'Cypher'})\nCREATE (me:Person {name: 'You', role: 'Graph Engineer'})-[:WORKS_AT {since: 2026}]->(c),\n       (me)-[:HAS_SKILL {level: 1}]->(s)\nRETURN me"],
  ];
  const ta = document.getElementById("cy");
  const wrap = document.getElementById("cyExamples");
  EX.forEach(([n, q]) => { const b = document.createElement("button"); b.className = "chip"; b.textContent = n; b.addEventListener("click", () => { ta.value = q; run(); }); wrap.appendChild(b); });
  ta.value = EX[0][1];

  const sigVal = (v, g) => (v && v.__node ? g.nodes.get(v.__node).props.name : Array.isArray(v) ? v.map((x) => sigVal(x, g)).join(",") : String(v));
  const sig = (res) => res.rows.map((r) => r.map((v) => sigVal(v, res.graph)).sort().join("|")).sort().join("\n");
  const base = new C.Graph(DATA);
  const REF = {
    "cy-1": ["MATCH (p:Person)-[:WORKS_AT]->(:Company {name:'Nimbus'}) RETURN p.name"],
    "cy-2": ["MATCH (p:Person)-[h:HAS_SKILL]->(:Skill {name:'Graph ML'}) WHERE h.level >= 4 RETURN p.name"],
    "cy-3": ["MATCH (:Person {name:'Ana'})-[:KNOWS*1..3]->(f) RETURN DISTINCT f.name", "MATCH (a:Person {name:'Ana'})-[:KNOWS*1..3]-(f) WHERE f <> a RETURN DISTINCT f.name"],
    "cy-4": ["MATCH (p:Person)-[:WORKS_AT]->(c:Company) RETURN c.name, count(p)"],
  };
  const REFSIG = {};
  for (const k in REF) REFSIG[k] = REF[k].map((q) => sig(C.run(q, base)));

  function run() {
    const out = document.getElementById("cyOut");
    const t0 = performance.now();
    try {
      const res = C.run(ta.value, G, { mutate: true });
      const ms = (performance.now() - t0).toFixed(1);
      const c = res.created;
      document.getElementById("cyInfo").textContent = `${res.rows.length} row(s) · ${ms} ms` + (c.nodes || c.rels || c.props ? ` · created ${c.nodes} nodes, ${c.rels} rels, set ${c.props} props` : "");
      out.className = "output";
      out.innerHTML = res.cols.length
        ? `<table class="result-table"><tr>${res.cols.map((x) => `<th>${KGA.escapeHTML(x)}</th>`).join("")}</tr>${res.rows.map((r) => `<tr>${r.map((v) => `<td>${KGA.escapeHTML(C.fmt(v, G))}</td>`).join("")}</tr>`).join("")}</table>` + (res.rows.length ? "" : "<div class='muted'>No rows matched.</div>")
        : "Done (no RETURN clause).";
      if (c.nodes || c.rels) draw();
      const hl = res.hl;
      gv.highlight({ nodes: hl.filter((x) => x.startsWith("n:")).map((x) => x.slice(2)), edges: hl.filter((x) => x.startsWith("r:")).map((x) => x.slice(2)) });
      if (!c.nodes && !c.rels) { const s = sig(res); for (const k in REFSIG) if (REFSIG[k].includes(s)) KGA.complete(k); }
    } catch (e) {
      out.className = "output err"; out.textContent = "❌ " + e.message;
      document.getElementById("cyInfo").textContent = "";
    }
  }
  document.getElementById("cyRun").addEventListener("click", run);
  document.getElementById("cyReset").addEventListener("click", () => { G = new C.Graph(DATA); draw(); KGA.toast("Graph reset"); });
  ta.addEventListener("keydown", (e) => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); run(); } });
  run();

  KGA.quiz("#quiz", [
    { q: "In a labeled property graph, where can properties live?", opts: ["Only on nodes", "Only on relationships", "On both nodes and relationships", "Only in a separate table"], a: 2, why: "Both nodes and relationships carry key–value properties, e.g. WORKS_AT {since: 2021}." },
    { q: "What does <code>(a)-[:KNOWS*2..3]->(b)</code> match?", opts: ["Exactly one KNOWS edge", "Paths of 2 or 3 KNOWS hops from a to b", "a knows b 2 or 3 times", "All KNOWS relationships in the graph"], a: 1, why: "*min..max specifies a variable-length path." },
    { q: "<code>RETURN c.name, count(p)</code> groups by…", opts: ["Nothing: it errors", "c.name, implicitly", "p", "You must write GROUP BY"], a: 1, why: "Cypher groups implicitly by all non-aggregated return expressions." },
    { q: "Which ISO standard (2024) is a graph query language based largely on Cypher?", opts: ["SPARQL 1.2", "GQL (ISO/IEC 39075)", "SQL-92", "GraphQL"], a: 1, why: "GQL is the ISO graph query language. (GraphQL is an unrelated API query language.)" },
    { q: "A big advantage of RDF over property graphs is…", opts: ["Faster traversals", "Global identifiers and standard reasoning for cross-organization data", "Relationship properties", "No need for a query language"], a: 1, why: "IRIs, RDFS/OWL and SHACL are built for merging and reasoning across sources." },
    { q: "'Index-free adjacency' means…", opts: ["The database has no indexes at all", "Nodes point directly to their relationships, so hops don't need index lookups", "Edges are stored in an adjacency matrix", "Queries can't use WHERE"], a: 1, why: "Each hop follows a direct pointer, so traversal cost doesn't grow with total graph size." },
  ]);
})();
