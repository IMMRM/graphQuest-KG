/* Module 7: graph algorithm lab */
(function () {
  const E = [
    ["Ava", "Bo", 2], ["Ava", "Cleo", 1], ["Bo", "Cleo", 2], ["Bo", "Emi", 2], ["Cleo", "Dev", 1], ["Dev", "Emi", 3], ["Ava", "Emi", 9], ["Bo", "Dev", 4],
    ["Finn", "Gia", 1], ["Finn", "Hugo", 2], ["Gia", "Hugo", 1], ["Gia", "Ines", 3], ["Hugo", "Jay", 2], ["Ines", "Jay", 1], ["Finn", "Jay", 8],
    ["Kai", "Lea", 1], ["Lea", "Max", 2], ["Max", "Nia", 1], ["Kai", "Nia", 2], ["Kai", "Max", 7],
    ["Dev", "Omar", 3], ["Cleo", "Omar", 4], ["Omar", "Finn", 2], ["Omar", "Gia", 4], ["Omar", "Kai", 3],
  ];
  const nodes = [...new Set(E.flatMap(([a, b]) => [a, b]))];
  const adj = {}; nodes.forEach((n) => (adj[n] = []));
  E.forEach(([a, b, w]) => { adj[a].push({ n: b, w }); adj[b].push({ n: a, w }); });
  const BASE = "#60a5fa";

  const gv = new GraphView("#alGraph", {
    directed: false, linkDistance: 80, nodeRadius: 13, charge: 2200,
    onNodeClick: (n) => { guess = n.id; gv.select(n.id); KGA.toast(`Your guess: ${n.id}`); },
  });
  let guess = null, timer = null;
  function reset() {
    clearInterval(timer);
    gv.setData({ nodes: nodes.map((id) => ({ id, color: BASE, r: 13 })), edges: E.map(([a, b, w]) => ({ source: a, target: b, label: String(w), id: a + "-" + b })) });
    gv.clearHighlight();
    explain("Pick an algorithm above. Click a node to make your betweenness guess.");
    document.getElementById("alTable").textContent = "";
  }
  const explain = (h) => (document.getElementById("alExplain").innerHTML = h);
  const table = (rows, label) => {
    document.getElementById("alTable").innerHTML = `<table class="result-table"><tr><th>#</th><th>node</th><th>${label}</th></tr>${rows.map(([n, v], i) => `<tr><td>${i + 1}</td><td>${n}</td><td>${typeof v === "number" ? v.toFixed(3) : v}</td></tr>`).join("")}</table>`;
  };
  const sizeBy = (score) => {
    const vals = Object.values(score), max = Math.max(...vals), min = Math.min(...vals);
    nodes.forEach((n) => { const t = max === min ? 0.5 : (score[n] - min) / (max - min); gv.updateNode(n, { r: 9 + t * 17, color: `hsl(${200 - t * 160}, 85%, ${55 + t * 5}%)` }); });
  };
  const ranked = (score) => Object.entries(score).sort((a, b) => b[1] - a[1]);

  function degree() {
    const s = {}; nodes.forEach((n) => (s[n] = adj[n].length));
    sizeBy(s); table(ranked(s), "degree");
    explain("<b>Degree centrality</b> = number of connections. Simple and fast, but it treats every neighbour equally and ignores the bigger picture.");
  }
  function betweenness() {
    // Brandes (unweighted)
    const CB = {}; nodes.forEach((n) => (CB[n] = 0));
    for (const s of nodes) {
      const S = [], P = {}, sigma = {}, d = {};
      nodes.forEach((n) => { P[n] = []; sigma[n] = 0; d[n] = -1; });
      sigma[s] = 1; d[s] = 0; const Q = [s];
      while (Q.length) { const v = Q.shift(); S.push(v); for (const { n: w } of adj[v]) { if (d[w] < 0) { Q.push(w); d[w] = d[v] + 1; } if (d[w] === d[v] + 1) { sigma[w] += sigma[v]; P[w].push(v); } } }
      const delta = {}; nodes.forEach((n) => (delta[n] = 0));
      while (S.length) { const w = S.pop(); for (const v of P[w]) delta[v] += (sigma[v] / sigma[w]) * (1 + delta[w]); if (w !== s) CB[w] += delta[w]; }
    }
    nodes.forEach((n) => (CB[n] /= 2));
    sizeBy(CB); const r = ranked(CB); table(r, "betweenness");
    explain(`<b>Betweenness</b> counts how many shortest paths pass through a node. <b>${r[0][0]}</b> is the broker: remove them and the network splits into islands.`);
    if (guess) { if (guess === r[0][0]) { KGA.complete("al-bridge"); KGA.toast("🎯 Correct guess!"); } else KGA.toast(`You guessed ${guess}. The top broker is ${r[0][0]}.`); }
  }
  function pagerank() {
    document.getElementById("prCtl").hidden = false;
    const d = +document.getElementById("damp").value, N = nodes.length;
    let pr = {}; nodes.forEach((n) => (pr[n] = 1 / N));
    let it = 0;
    clearInterval(timer);
    timer = setInterval(() => {
      const next = {}; let diff = 0;
      nodes.forEach((v) => { next[v] = (1 - d) / N + d * adj[v].reduce((s, { n: u }) => s + pr[u] / adj[u].length, 0); diff += Math.abs(next[v] - pr[v]); });
      pr = next; it++;
      sizeBy(pr); table(ranked(pr), "PageRank");
      explain(`<b>PageRank</b> iteration <b>${it}</b> · total change ${diff.toExponential(2)} · d = ${d}<br>Each round, every node splits its rank among its neighbours; ${((1 - d) * 100).toFixed(0)}% "teleports" uniformly.`);
      if (diff < 1e-6 || it >= 60) { clearInterval(timer); explain(document.getElementById("alExplain").innerHTML + `<br>✅ Converged after ${it} iterations.`); KGA.complete("al-pr"); }
    }, 220);
  }
  function rng(seed) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647); }
  function community() {
    const lab = {}; nodes.forEach((n, i) => (lab[n] = i));
    const rand = rng(42); let it = 0;
    const palette = GraphView.PALETTE;
    const paint = () => { const ids = [...new Set(Object.values(lab))]; nodes.forEach((n) => gv.updateNode(n, { color: palette[ids.indexOf(lab[n]) % palette.length], r: 13 })); };
    clearInterval(timer);
    timer = setInterval(() => {
      const order = nodes.slice().sort(() => rand() - 0.5);
      let changed = 0;
      for (const v of order) {
        const cnt = {};
        adj[v].forEach(({ n }) => (cnt[lab[n]] = (cnt[lab[n]] || 0) + 1));
        const best = Math.max(...Object.values(cnt));
        const cands = Object.keys(cnt).filter((k) => cnt[k] === best).map(Number);
        const pick = cands.includes(lab[v]) ? lab[v] : cands[Math.floor(rand() * cands.length)];
        if (pick !== lab[v]) { lab[v] = pick; changed++; }
      }
      it++; paint();
      const groups = {}; nodes.forEach((n) => (groups[lab[n]] = (groups[lab[n]] || []).concat(n)));
      // modularity
      const m = E.length; let Q = 0;
      for (const a of nodes) for (const b of nodes) if (lab[a] === lab[b]) { const A = adj[a].some((x) => x.n === b) ? 1 : 0; Q += A - (adj[a].length * adj[b].length) / (2 * m); }
      Q /= 2 * m;
      explain(`<b>Label propagation</b> round ${it}: ${changed} node(s) changed label.<br>Communities: <b>${Object.keys(groups).length}</b> · modularity Q = <b>${Q.toFixed(3)}</b>`);
      document.getElementById("alTable").innerHTML = Object.values(groups).map((g, i) => `<div><b>Community ${i + 1}</b>: ${g.join(", ")}</div>`).join("");
      if (!changed || it > 15) clearInterval(timer);
    }, 600);
  }
  function dijkstra(src, dst) {
    const dist = {}, prev = {}, done = new Set();
    nodes.forEach((n) => (dist[n] = Infinity)); dist[src] = 0;
    while (done.size < nodes.length) {
      let u = null; for (const n of nodes) if (!done.has(n) && (u === null || dist[n] < dist[u])) u = n;
      if (dist[u] === Infinity) break; done.add(u);
      for (const { n, w } of adj[u]) if (dist[u] + w < dist[n]) { dist[n] = dist[u] + w; prev[n] = u; }
    }
    const path = []; for (let c = dst; c; c = prev[c]) path.unshift(c);
    // fewest hops (BFS)
    const par = { [src]: null }, q = [src];
    while (q.length) { const u = q.shift(); for (const { n } of adj[u]) if (!(n in par)) { par[n] = u; q.push(n); } }
    const hp = []; for (let c = dst; c != null; c = par[c]) hp.unshift(c);
    const cost = (p) => p.slice(1).reduce((s, n, i) => s + adj[p[i]].find((x) => x.n === n).w, 0);
    const es = []; for (let i = 0; i < path.length - 1; i++) gv.edgesBetween(path[i], path[i + 1]).forEach((e) => es.push(e.id));
    gv.highlight({ nodes: path, edges: es });
    explain(`<b>Dijkstra</b> cheapest: ${path.join(" → ")} · <b>cost ${dist[dst]}</b>, ${path.length - 1} hops<br>Fewest hops (BFS): ${hp.join(" → ")} · cost ${cost(hp)}, ${hp.length - 1} hops`);
    table(Object.entries(dist).sort((x, y) => x[1] - y[1]).map(([k, v]) => [k, String(v)]), `cost from ${src}`);
    if (path.length > hp.length) KGA.complete("al-path");
  }

  document.querySelectorAll("[data-algo]").forEach((b) => b.addEventListener("click", () => {
    clearInterval(timer);
    document.getElementById("prCtl").hidden = b.dataset.algo !== "pagerank";
    document.getElementById("djCtl").hidden = b.dataset.algo !== "dijkstra";
    gv.clearHighlight();
    ({ degree, betweenness, pagerank, community, dijkstra: () => { explain("Choose two people and press <b>Find cheapest path</b>. Try Ava → Emi or Finn → Jay."); } })[b.dataset.algo]();
  }));
  const f = document.getElementById("djFrom"), t = document.getElementById("djTo");
  nodes.forEach((n) => { f.add(new Option(n, n)); t.add(new Option(n, n)); });
  f.value = "Ava"; t.value = "Emi";
  document.getElementById("djGo").addEventListener("click", () => { nodes.forEach((n) => gv.updateNode(n, { color: BASE, r: 13 })); dijkstra(f.value, t.value); });
  document.getElementById("damp").addEventListener("input", (e) => { document.getElementById("dVal").textContent = e.target.value; });
  document.getElementById("damp").addEventListener("change", pagerank);
  document.getElementById("alReset").addEventListener("click", reset);
  reset();

  KGA.quiz("#quiz", [
    { q: "Which centrality best identifies a node that connects otherwise separate groups?", opts: ["Degree", "Betweenness", "Closeness", "Clustering coefficient"], a: 1, why: "Betweenness counts shortest paths running through a node: brokers between groups score highest." },
    { q: "In PageRank, what does the damping factor d (≈0.85) control?", opts: ["The number of iterations", "Probability of following a link vs. teleporting randomly", "Edge weights", "The number of communities"], a: 1, why: "With probability d the surfer follows a link, otherwise teleports; this guarantees convergence." },
    { q: "Dijkstra's algorithm requires…", opts: ["A DAG", "Non-negative edge weights", "An undirected graph", "Unit weights"], a: 1, why: "Negative weights break the greedy 'finalize the cheapest node' step (use Bellman-Ford instead)." },
    { q: "Microsoft GraphRAG uses which algorithm to build its community hierarchy?", opts: ["PageRank", "Dijkstra", "Leiden", "BFS"], a: 2, why: "Leiden finds well-connected communities, which are then summarized by an LLM." },
    { q: "A modularity score close to 0 means…", opts: ["Very strong community structure", "Communities are no denser than random", "The graph is disconnected", "All nodes have the same degree"], a: 1, why: "Modularity compares within-community edges to what's expected at random." },
    { q: "Seeding PageRank with entities mentioned in a user question is called…", opts: ["Global PageRank", "Personalized PageRank", "Label propagation", "Eigen decomposition"], a: 1, why: "Personalized PageRank teleports only to seed nodes, ranking facts near the question's entities." },
  ]);
})();
