/* Module 13: architecture map, design review game, skills checklist, final quiz */
(function () {
  const C = [
    ["src", "📄 Sources", 0, 0.15, "Documents, databases, APIs, web pages, tickets, chat logs. Structured sources (CSV, SQL, APIs) are mapped deterministically (e.g. R2RML/RML for RDF, or plain ETL); unstructured ones go through LLM extraction."],
    ["ingest", "🔄 Ingestion & chunking", 1, 0.15, "Change detection (only re-process what changed), parsing (PDF, HTML, Office), chunking with overlap, metadata. Tools: Airflow/Dagster/Prefect, Unstructured, LlamaParse, Kafka for streaming."],
    ["onto", "🏛️ Ontology & SHACL", 1, 0.62, "The schema contract: classes, relations, constraints. Fed into extraction prompts and validation. Versioned in git; edited in Protégé or as code (LinkML, Pydantic)."],
    ["extract", "🏗️ LLM extraction", 2, 0.15, "Schema-guided NER + relation extraction with structured output, gleaning passes, confidence and evidence spans. Mix of large LLMs (hard cases) and small/fine-tuned models (volume)."],
    ["er", "🪞 Entity resolution", 3, 0.15, "Normalize, block, compare, cluster, merge; link to canonical IDs (Wikidata, internal master data). Splink, Zingg, Senzing, LLM-as-judge for the uncertain band."],
    ["validate", "✅ Validation & QA", 3, 0.62, "SHACL/constraint checks, anomaly detection, human review queue for low-confidence facts. Failing batches are quarantined, not loaded."],
    ["gdb", "🗄️ Graph database", 4, 0.3, "Neo4j, Neptune, GraphDB, Memgraph, TigerGraph... Stores entities, relations, provenance, temporal validity. Serves traversals and graph queries."],
    ["vec", "🔢 Vector index", 4, 0.72, "Embeddings of chunks, entities and community summaries (often inside the graph DB, or pgvector/Qdrant/Weaviate). Entry points for hybrid retrieval."],
    ["algo", "🧮 Graph analytics", 5, 0.75, "Offline jobs: Leiden communities + LLM summaries, PageRank, node embeddings, link prediction. Neo4j GDS, NetworkX, cuGraph, PyG/PyKEEN."],
    ["retr", "🎯 Retriever / agent", 5, 0.3, "Routes each question: vector search, local graph search, Text2Cypher, global community search. Often an agent loop with tools exposed via MCP."],
    ["llm", "🤖 LLM answer", 6, 0.3, "Generates the answer from retrieved facts with citations; guardrails check groundedness and permissions."],
    ["app", "💬 Apps & users", 7, 0.3, "Chat assistants, search, analytics dashboards, agents. User feedback flows back into evaluation and corrections."],
    ["eval", "📊 Eval & monitoring", 6, 0.75, "Test sets by question type, RAGAS-style metrics, Text2Cypher validity, latency/cost dashboards, KG quality metrics, drift alerts."],
  ];
  const E = [["src", "ingest"], ["ingest", "extract"], ["onto", "extract"], ["extract", "er"], ["er", "gdb"], ["onto", "validate"], ["validate", "gdb"], ["extract", "validate"], ["ingest", "vec"], ["gdb", "algo"], ["algo", "vec"], ["gdb", "retr"], ["vec", "retr"], ["retr", "llm"], ["llm", "app"], ["app", "eval"], ["llm", "eval"], ["eval", "extract"]];
  const gv = new GraphView("#archGraph", {
    edgeLabels: false, nodeRadius: 15, hint: "click a component",
    onNodeClick: (n) => { const c = C.find((x) => x[0] === n.id); document.getElementById("archInfo").innerHTML = `<h3 class="mt0">${c[1]}</h3><p>${c[4]}</p><p class="muted">Connected to: ${E.filter((e) => e.includes(n.id)).map((e) => C.find((x) => x[0] === (e[0] === n.id ? e[1] : e[0]))[1]).join(", ")}</p>`; gv.select(n.id); gv.highlight({ nodes: [n.id, ...E.filter((e) => e.includes(n.id)).flat()], edges: gv.edges.filter((e) => e.source === n.id || e.target === n.id).map((e) => e.id) }); },
  });
  const W = gv.w, H = gv.h;
  const cols = ["#94a3b8", "#60a5fa", "#e879f9", "#a78bfa", "#f472b6", "#4ade80", "#5eead4", "#fbbf24", "#fb923c", "#38bdf8", "#facc15", "#f87171", "#4ade80"];
  const POS = { src: [0.06, 0.05], ingest: [0.06, 0.17], onto: [0.55, 0.17], extract: [0.06, 0.30], er: [0.06, 0.43], validate: [0.55, 0.43], gdb: [0.06, 0.56], vec: [0.55, 0.56], algo: [0.55, 0.70], retr: [0.06, 0.70], llm: [0.06, 0.83], app: [0.06, 0.95], eval: [0.55, 0.88] };
  gv.setData({ nodes: C.map(([id, label], i) => ({ id, label, color: cols[i], r: 12, labelRight: true, fixed: true, pinned: true, x: 20 + POS[id][0] * (W - 40), y: 14 + POS[id][1] * (H - 40) })), edges: E.map(([a, b]) => ({ source: a, target: b })) });

  /* design review */
  const D = [
    { q: "A pharma consortium wants to integrate gene, drug and trial data from 12 partners, each with its own IDs, and run OWL reasoning over a shared ontology.", opts: ["Property graph with local IDs", "RDF triplestore with shared IRIs, OWL & SHACL", "A vector database", "A spreadsheet"], a: 1, why: "Cross-organization integration with shared vocabularies and reasoning is RDF's home turf." },
    { q: "Your GraphRAG answers 'how many open incidents does team X have?' wrongly ~40% of the time with vector retrieval.", opts: ["Increase top-k to 50", "Add Text2Cypher for aggregation questions, routed by question type", "Use a bigger chunk size", "Fine-tune the embedding model"], a: 1, why: "Aggregations need complete structured data via a query, not a sample of chunks." },
    { q: "After loading LLM-extracted facts, 'OpenAI', 'Open AI' and 'OpenAI, Inc.' appear as three nodes.", opts: ["Ignore it", "Add an entity resolution step with normalization, blocking and matching before loading", "Delete two at random", "Switch to RDF"], a: 1, why: "Entity resolution is the fix; deleting loses facts and switching models doesn't help." },
    { q: "A query MATCH (c:Country {name:'USA'})<-[:LIVES_IN]-(p) is slow: USA has 40M LIVES_IN edges.", opts: ["Supernode: filter earlier, add properties/relationship subtypes, or restructure", "Add more RAM and hope", "Remove the index on name", "Use OPTIONAL MATCH"], a: 0, why: "Supernodes need modeling and filtering strategies; brute force won't scale." },
    { q: "An agent's memory must answer 'what did we know about this customer on the day we approved their loan?'", opts: ["Overwrite facts on update", "Bi-temporal edges with valid time and transaction time", "Store only embeddings", "Keep the last 4 messages"], a: 1, why: "Auditing past beliefs needs transaction time, not just valid time." },
  ];
  const right = new Set();
  const dEl = document.getElementById("design");
  D.forEach((d, i) => {
    const box = document.createElement("div"); box.className = "quiz-q";
    box.innerHTML = `<h4>Review ${i + 1}. ${d.q}</h4><div class="opts"></div><div class="explain" style="display:none"></div>`;
    d.opts.forEach((o, oi) => {
      const b = document.createElement("button"); b.className = "opt"; b.textContent = o;
      b.addEventListener("click", () => {
        box.querySelectorAll(".opt").forEach((x) => x.classList.remove("correct", "wrong"));
        const ex = box.querySelector(".explain"); ex.style.display = "block";
        if (oi === d.a) { b.classList.add("correct"); ex.innerHTML = "✅ " + d.why; right.add(i); if (right.size === D.length) KGA.complete("pr-arch"); }
        else { b.classList.add("wrong"); ex.innerHTML = "❌ Not quite. Think about what the workload really needs, then try again."; }
      });
      box.querySelector(".opts").appendChild(b);
    });
    dEl.appendChild(box);
  });

  /* skills checklist */
  const SK = ["Explain nodes, edges, paths, BFS/DFS", "Model a domain as triples", "Read & write Turtle", "Write SPARQL with joins, OPTIONAL, GROUP BY", "Design a small ontology (RDFS/OWL)", "Validate data with SHACL", "Write Cypher MATCH/WHERE/RETURN & variable-length paths", "Pick RDF vs property graph for a use case",
    "Apply PageRank, betweenness, community detection", "Build an LLM extraction pipeline with a schema", "Resolve entities & measure precision/recall", "Train/use KG embeddings for link prediction", "Explain GNN message passing", "Build vector RAG and GraphRAG and compare them", "Give an agent temporal graph memory", "Evaluate a GraphRAG system with a test set"];
  const KEY = "graphquest.skills";
  let ticked = {}; try { ticked = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) {}
  const sEl = document.getElementById("skills");
  function renderSkills() {
    const n = SK.filter((_, i) => ticked[i]).length;
    sEl.innerHTML = `<div style="height:10px;background:var(--code-bg);border-radius:999px;overflow:hidden;margin-bottom:.8rem"><div style="height:100%;width:${(n / SK.length) * 100}%;background:linear-gradient(90deg,var(--accent),var(--accent-2))"></div></div><div class="grid grid-2" style="gap:.3rem">` +
      SK.map((s, i) => `<label style="color:var(--text);font-size:.92rem"><input type="checkbox" data-i="${i}" ${ticked[i] ? "checked" : ""}> ${s}</label>`).join("") + `</div><p class="muted" style="margin-bottom:0">${n}/${SK.length} skills</p>`;
    sEl.querySelectorAll("input").forEach((c) => c.addEventListener("change", () => { ticked[c.dataset.i] = c.checked; try { localStorage.setItem(KEY, JSON.stringify(ticked)); } catch (e) {} renderSkills(); }));
    if (n >= 12) KGA.complete("pr-skills");
  }
  renderSkills();

  KGA.quiz("#quiz", [
    { q: "Which pair is correct?", opts: ["SPARQL ↔ property graphs, Cypher ↔ RDF", "SPARQL ↔ RDF, Cypher/GQL ↔ property graphs", "Both are for relational DBs", "GraphQL ↔ RDF"], a: 1, why: "SPARQL queries RDF; Cypher and ISO GQL query labeled property graphs." },
    { q: "<code>ex:Dog rdfs:subClassOf ex:Animal</code> + <code>ex:rex a ex:Dog</code>. The reasoner adds…", opts: ["ex:Animal a ex:rex", "ex:rex a ex:Animal", "Nothing", "A SHACL violation"], a: 1, why: "Type inheritance (rdfs9)." },
    { q: "Best algorithm to find themes for GraphRAG global search?", opts: ["Dijkstra", "Leiden community detection", "BFS", "TransE"], a: 1, why: "Communities are summarized and map-reduced for global questions." },
    { q: "In an LLM extraction pipeline, what prevents invented predicates?", opts: ["Higher temperature", "A schema in the prompt plus validation", "Longer chunks", "Removing provenance"], a: 1, why: "Schema-guided extraction + validation stops schema drift." },
    { q: "Lowering an entity-resolution threshold tends to…", opts: ["Increase precision", "Increase recall but risk false merges", "Do nothing", "Remove blocking"], a: 1, why: "More pairs match: more true duplicates found, more wrong merges too." },
    { q: "TransE scores a triple (h, r, t) by…", opts: ["‖h + r − t‖", "h · r · t", "PageRank of h", "Jaccard(h, t)"], a: 0, why: "Smaller distance = more plausible triple." },
    { q: "Which question type benefits LEAST from GraphRAG over vector RAG?", opts: ["Multi-hop relational questions", "Aggregations", "Corpus-wide themes", "Find the paragraph that defines a term"], a: 3, why: "Simple single-passage lookups are vector RAG's strength." },
    { q: "Agent memory should mark 'lives in Lisbon' as expired after 'I moved to Berlin' because…", opts: ["Storage is expensive", "Temporal validity preserves history without contradictions", "Graphs can't hold two edges", "LLMs prefer short prompts"], a: 1, why: "Invalidate, don't delete: you keep history and avoid conflicting current facts." },
  ]);
})();
