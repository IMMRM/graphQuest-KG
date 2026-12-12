/* Module 1 labs: graph sandbox + BFS/DFS metro explorer */
(function () {
  /* ---------------- LAB 1: sandbox ---------------- */
  let nextId = 0;
  const letter = (i) => (i < 26 ? String.fromCharCode(65 + i) : String.fromCharCode(65 + (i % 26)) + Math.floor(i / 26));
  let pending = null;
  const dirBox = document.getElementById("sbDirected");
  const delBox = document.getElementById("sbDelete");

  const sb = new GraphView("#sbGraph", {
    directed: true, edgeLabels: false, nodeRadius: 15, linkDistance: 90,
    hint: "click background = add node · click two nodes = connect",
    groupColors: { n: "#5eead4" },
    onBgClick: (p) => {
      if (delBox.checked) return;
      const id = letter(nextId++);
      const d = sb.getData();
      d.nodes.push({ id, group: "n", x: p.x, y: p.y, inside: true });
      sb.setData(d); pending = null; sb.select(null); refresh();
    },
    onNodeClick: (n) => {
      if (delBox.checked) { sb.removeNode(n.id); pending = null; refresh(); return; }
      if (!pending) { pending = n.id; sb.select(n.id); return; }
      if (pending !== n.id) {
        const d = sb.getData();
        const exists = d.edges.some((e) => e.source === pending && e.target === n.id) || (!dirBox.checked && d.edges.some((e) => e.source === n.id && e.target === pending));
        if (!exists) d.edges.push({ source: pending, target: n.id });
        sb.setData(d);
      }
      pending = null; sb.select(null); refresh();
    },
  });

  function preset() {
    nextId = 5;
    sb.setData({
      nodes: ["A", "B", "C", "D", "E"].map((id) => ({ id, group: "n", inside: true })),
      edges: [{ source: "A", target: "B" }, { source: "B", target: "C" }, { source: "A", target: "D" }, { source: "D", target: "E" }],
    });
    refresh();
  }

  function hasDirectedCycle(nodes, edges) {
    const adj = {}; nodes.forEach((n) => (adj[n.id] = []));
    edges.forEach((e) => adj[e.source].push(e.target));
    const color = {};
    const dfs = (u) => { color[u] = 1; for (const v of adj[u]) { if (color[v] === 1) return true; if (!color[v] && dfs(v)) return true; } color[u] = 2; return false; };
    return nodes.some((n) => !color[n.id] && dfs(n.id));
  }

  function refresh() {
    const { nodes, edges } = sb.getData();
    const directed = dirBox.checked;
    const ids = nodes.map((n) => n.id).sort((a, b) => a.length - b.length || a.localeCompare(b));
    const adj = {}, indeg = {}, outdeg = {};
    ids.forEach((id) => { adj[id] = []; indeg[id] = 0; outdeg[id] = 0; });
    edges.forEach((e) => {
      adj[e.source].push(e.target); outdeg[e.source]++; indeg[e.target]++;
      if (!directed) adj[e.target].push(e.source);
    });
    const N = ids.length, E = edges.length;
    const maxE = directed ? N * (N - 1) : (N * (N - 1)) / 2;
    document.getElementById("sbStats").innerHTML =
      `<span class="stat"><b>${N}</b>nodes</span><span class="stat"><b>${E}</b>edges</span><span class="stat"><b>${maxE ? ((E / maxE) * 100).toFixed(1) : 0}%</b>density</span>`;
    document.getElementById("sbList").textContent = ids.length ? ids.map((id) => `${id}: [${adj[id].join(", ")}]`).join("\n") : "(empty: click the canvas to add nodes)";
    const pad = (s) => String(s).padStart(3);
    document.getElementById("sbMatrix").textContent = ids.length
      ? "   " + ids.map(pad).join("") + "\n" + ids.map((r) => pad(r) + ids.map((c) => pad(adj[r].includes(c) ? 1 : 0)).join("")).join("\n")
      : "(empty)";
    document.getElementById("sbDeg").textContent = ids.map((id) => directed
      ? `${id}: in=${indeg[id]} out=${outdeg[id]} total=${indeg[id] + outdeg[id]}`
      : `${id}: degree=${indeg[id] + outdeg[id]}`).join("\n") || "(empty)";
    if (ids.some((id) => indeg[id] + outdeg[id] >= 4)) KGA.complete("gb-hub");
    if (directed && hasDirectedCycle(nodes, edges)) KGA.complete("gb-cycle");
  }

  dirBox.addEventListener("change", () => { sb.opts.directed = dirBox.checked; sb.setData(sb.getData()); refresh(); });
  document.getElementById("sbClear").addEventListener("click", () => { nextId = 0; sb.setData({ nodes: [], edges: [] }); refresh(); });
  document.getElementById("sbRandom").addEventListener("click", () => {
    const n = 7 + Math.floor(Math.random() * 4);
    nextId = n;
    const nodes = Array.from({ length: n }, (_, i) => ({ id: letter(i), group: "n", inside: true }));
    const edges = [];
    for (let i = 1; i < n; i++) edges.push({ source: letter(Math.floor(Math.random() * i)), target: letter(i) });
    for (let k = 0; k < Math.floor(n / 2); k++) {
      const a = letter(Math.floor(Math.random() * n)), b = letter(Math.floor(Math.random() * n));
      if (a !== b && !edges.some((e) => e.source === a && e.target === b)) edges.push({ source: a, target: b });
    }
    sb.setData({ nodes, edges }); refresh();
  });
  preset();

  /* ---------------- LAB 2: BFS vs DFS ---------------- */
  const stations = ["Home", "Park", "Library", "Market", "Harbor", "Station", "Museum", "Zoo", "Stadium", "Castle", "Airport", "Beach"];
  const links = [["Home", "Park"], ["Home", "Station"], ["Park", "Library"], ["Park", "Zoo"], ["Library", "Market"], ["Market", "Harbor"], ["Harbor", "Beach"],
    ["Station", "Market"], ["Station", "Stadium"], ["Stadium", "Castle"], ["Castle", "Museum"], ["Market", "Museum"], ["Zoo", "Stadium"], ["Museum", "Airport"], ["Beach", "Airport"], ["Library", "Castle"]];
  const adj = {}; stations.forEach((s) => (adj[s] = []));
  links.forEach(([a, b]) => { adj[a].push(b); adj[b].push(a); });

  const tr = new GraphView("#trGraph", { directed: false, edgeLabels: false, nodeRadius: 12, linkDistance: 80, groupColors: { st: "#a78bfa" } });
  tr.setData({ nodes: stations.map((s) => ({ id: s, group: "st" })), edges: links.map(([a, b]) => ({ source: a, target: b })) });

  const fromSel = document.getElementById("trFrom"), toSel = document.getElementById("trTo");
  stations.forEach((s) => { fromSel.add(new Option(s, s)); toSel.add(new Option(s, s)); });
  fromSel.value = "Home"; toSel.value = "Museum";
  const log = document.getElementById("trLog");
  let timer = null;
  const lastLen = {};

  function run(kind) {
    clearInterval(timer);
    const start = fromSel.value, goal = toSel.value;
    const frontier = [start], parent = { [start]: null }, order = [];
    const visited = new Set();
    // Pre-compute the visit order so we can animate it.
    if (kind === "BFS") {
      visited.add(start);
      while (frontier.length) {
        const u = frontier.shift(); order.push(u);
        if (u === goal) break;
        for (const v of adj[u]) if (!visited.has(v)) { visited.add(v); parent[v] = u; frontier.push(v); }
      }
    } else {
      const stack = [start];
      while (stack.length) {
        const u = stack.pop();
        if (visited.has(u)) continue;
        visited.add(u); order.push(u);
        if (u === goal) break;
        for (const v of [...adj[u]].reverse()) if (!visited.has(v)) stack.push(v);
      }
    }
    // reconstruct DFS parents properly: parent = the node that expanded it when first visited
    if (kind === "DFS") {
      const par = { [start]: null }, seen = new Set(), st = [[start, null]];
      while (st.length) {
        const [u, p] = st.pop();
        if (seen.has(u)) continue;
        seen.add(u); par[u] = p;
        if (u === goal) break;
        for (const v of [...adj[u]].reverse()) if (!seen.has(v)) st.push([v, u]);
      }
      Object.keys(parent).forEach((k) => delete parent[k]);
      Object.assign(parent, par);
    }
    const path = [];
    for (let c = goal; c != null; c = parent[c]) path.unshift(c);
    let i = 0;
    log.textContent = `${kind} from ${start} to ${goal}\n${kind === "BFS" ? "queue (FIFO)" : "stack (LIFO)"} based\n\n`;
    tr.clearHighlight();
    const speed = 1000 - +document.getElementById("trSpeed").value;
    timer = setInterval(() => {
      if (i < order.length) {
        log.textContent += `visit #${i + 1}: ${order[i]}\n`;
        tr.highlight({ nodes: order.slice(0, i + 1), edges: [], dim: false });
        tr.select(order[i]);
        i++;
        log.scrollTop = log.scrollHeight;
      } else {
        clearInterval(timer);
        const pe = [];
        for (let k = 0; k < path.length - 1; k++) tr.edgesBetween(path[k], path[k + 1]).forEach((e) => pe.push(e.id));
        tr.highlight({ nodes: path, edges: pe });
        tr.select(null);
        log.textContent += `\n✅ Path (${path.length - 1} hops): ${path.join(" → ")}\nVisited ${order.length} of ${stations.length} stations.`;
        log.scrollTop = log.scrollHeight;
        const key = start + ">" + goal;
        lastLen[key] = lastLen[key] || {};
        lastLen[key][kind] = path.length - 1;
        if (lastLen[key].BFS != null && lastLen[key].DFS != null && lastLen[key].DFS > lastLen[key].BFS) KGA.complete("gb-race");
      }
    }, speed);
  }
  document.getElementById("trBfs").addEventListener("click", () => run("BFS"));
  document.getElementById("trDfs").addEventListener("click", () => run("DFS"));

  /* ---------------- quiz ---------------- */
  KGA.quiz("#quiz", [
    { q: "In a directed graph, node X has 3 arrows pointing to it and 2 arrows leaving it. What is its in-degree?", opts: ["2", "3", "5", "6"], a: 1, why: "In-degree counts incoming edges (3). Out-degree is 2, total degree 5." },
    { q: "Which representation is best for a sparse graph with 10 million nodes?", opts: ["Adjacency matrix", "Adjacency list", "A single long string", "A spreadsheet with one column per node"], a: 1, why: "An adjacency list uses O(N + E) memory. A 10M × 10M matrix would need 10¹⁴ cells." },
    { q: "Which traversal is guaranteed to find the fewest-hops path in an unweighted graph?", opts: ["DFS", "BFS", "Random walk", "Both always do"], a: 1, why: "BFS explores ring by ring, so the first time it reaches a node is via a shortest path." },
    { q: "Course prerequisites ('Calculus before ML') form which kind of graph?", opts: ["Undirected graph", "Bipartite graph", "DAG (directed acyclic graph)", "Complete graph"], a: 2, why: "Prerequisites have a direction and must not form cycles, otherwise no one could ever start!" },
    { q: "Why are explicit graphs a useful complement to LLMs?", opts: ["They are always faster than LLMs", "Facts are inspectable, updatable and traceable to sources", "They replace the need for any machine learning", "They store knowledge in neural weights"], a: 1, why: "LLM knowledge is implicit in weights. A graph makes each fact an explicit, editable, citable edge." },
  ]);
})();
