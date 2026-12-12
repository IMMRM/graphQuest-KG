/* Module 7: step-by-step algorithm animations */
(function () {
  const F = Stepper.Frames, chips = Stepper.chips;
  // Two friend groups joined through E
  const NODES = [
    { id: "A", x: 60, y: 70 }, { id: "B", x: 60, y: 230 }, { id: "C", x: 180, y: 80 }, { id: "D", x: 180, y: 220 },
    { id: "E", x: 300, y: 150 }, { id: "F", x: 420, y: 80 }, { id: "G", x: 420, y: 220 }, { id: "H", x: 530, y: 150 },
  ];
  const EDGES = [["A", "B", 4], ["A", "C", 2], ["A", "D", 7], ["B", "D", 1], ["C", "D", 3], ["C", "E", 8], ["D", "E", 2], ["E", "F", 3], ["E", "G", 6], ["F", "G", 1], ["F", "H", 5], ["G", "H", 2]];
  const IDS = NODES.map((n) => n.id);
  const adj = {}; IDS.forEach((n) => (adj[n] = []));
  EDGES.forEach(([a, b, w]) => { adj[a].push({ n: b, w }); adj[b].push({ n: a, w }); });
  IDS.forEach((n) => adj[n].sort((x, y) => (x.n < y.n ? -1 : 1)));
  const G = (extra) => Object.assign({ nodes: NODES, edges: EDGES, width: 590, height: 300 }, extra);
  const side = (title, body) => `<div class="st-box"><div class="st-title">${title}</div>${body}</div>`;
  const done = (id) => () => KGA.complete(id);

  /* ---------- BFS ---------- */
  function bfs() {
    const f = new F(), dist = { A: 0 }, q = ["A"], order = [];
    f.node("A", { fill: "front", badge: "0" });
    f.snap("We start at <b>A</b>. It is <b>0 hops</b> from itself. A goes into the <b>queue</b>, a waiting line where the first in is the first out.", side("Queue (waiting line)", chips(q)) + side("Finished", chips(order)));
    while (q.length) {
      const u = q.shift();
      f.node(u, { ring: true });
      const fresh = [];
      for (const { n: v } of adj[u]) if (!(v in dist)) { dist[v] = dist[u] + 1; q.push(v); fresh.push(v); f.node(v, { fill: "front", badge: String(dist[v]) }).edge(u, v, { c: "front", w: 4 }); }
      f.snap(fresh.length
        ? `Take <b>${u}</b> from the front of the line. Its new neighbours <b>${fresh.join(", ")}</b> are ${dist[u] + 1} hop${dist[u] + 1 > 1 ? "s" : ""} from A, so they join the back of the line.`
        : `Take <b>${u}</b> from the front of the line. All its neighbours were already found, so nothing new.`,
        side("Queue (waiting line)", chips(q)) + side("Finished", chips(order)));
      order.push(u); f.node(u, { fill: "done", ring: false });
    }
    f.snap("🎉 Done! Each number is the <b>fewest hops</b> from A. The ripple reached the nearest nodes first, then the next layer, and so on. The orange edges form the <b>BFS tree</b>.", side("Queue (waiting line)", chips(q)) + side("Visit order", chips(order)));
    return f.list;
  }

  /* ---------- DFS ---------- */
  function dfs() {
    const f = new F(), seen = new Set(), stack = [], order = [];
    const S = () => side("Stack (your trail of chalk)", chips(stack.slice().reverse())) + side("Visit order", chips(order));
    function visit(u, from) {
      seen.add(u); stack.push(u); order.push(u);
      f.node(u, { fill: "front", ring: true, badge: "#" + order.length });
      if (from) f.edge(from, u, { c: "front", w: 4 });
      f.snap(from ? `From <b>${from}</b>, go deeper to the first unvisited neighbour: <b>${u}</b>.` : `Start at <b>A</b> and mark it visited. Put it on the <b>stack</b>, a pile where the last thing added comes off first.`, S());
      f.node(u, { ring: false });
      for (const { n: v } of adj[u]) if (!seen.has(v)) { visit(v, u); f.node(u, { ring: true }); f.snap(`Back at <b>${u}</b>. Does it have any unvisited neighbours left?`, S()); f.node(u, { ring: false }); }
      stack.pop(); f.node(u, { fill: "done" });
      f.snap(`<b>${u}</b> is a dead end now: every neighbour is visited. <b>Backtrack</b> by taking it off the stack.`, S());
    }
    visit("A", null);
    f.snap("🎉 Done! DFS dives as deep as it can down one path before backtracking. The badges show the order it found each node. Compare that with BFS, which went layer by layer.", S());
    // Trim repeated "back at" frames that immediately precede a dead end of the same node
    return f.list.filter((fr, i, arr) => !(fr.cap.startsWith("Back at") && arr[i + 1] && arr[i + 1].cap.includes("dead end") && arr[i + 1].cap.includes(fr.cap.match(/<b>(\w)<\/b>/)[1] + "</b> is a dead")));
  }

  /* ---------- Dijkstra ---------- */
  function dijkstra() {
    const f = new F(), dist = {}, prev = {}, fin = new Set();
    IDS.forEach((n) => { dist[n] = Infinity; f.node(n, { badge: "∞" }); });
    dist.A = 0; f.node("A", { fill: "front", badge: "0" });
    const tbl = () => side("Cheapest cost found so far", `<table class="st-table">${IDS.map((n) => `<tr class="${fin.has(n) ? "fin" : ""}"><td>${n}</td><td>${dist[n] === Infinity ? "∞" : dist[n]}</td><td>${fin.has(n) ? "✔ final" : prev[n] ? "via " + prev[n] : ""}</td></tr>`).join("")}</table>`);
    f.snap("Numbers on the roads are <b>costs</b> (think toll fees). We know A costs <b>0</b>. Everything else is <b>∞</b> (unknown) for now.", tbl());
    while (fin.size < IDS.length) {
      let u = null; for (const n of IDS) if (!fin.has(n) && (u === null || dist[n] < dist[u])) u = n;
      fin.add(u); f.node(u, { fill: "done", ring: true });
      if (prev[u]) f.edge(prev[u], u, { c: "done", w: 4 });
      const upd = [];
      for (const { n: v, w } of adj[u]) if (!fin.has(v) && dist[u] + w < dist[v]) {
        if (prev[v]) f.edge(prev[v], v, { c: null, w: 2 });
        upd.push(`${v}: ${dist[v] === Infinity ? "∞" : dist[v]} → <b>${dist[u] + w}</b>`);
        dist[v] = dist[u] + w; prev[v] = u; f.node(v, { fill: "front", badge: String(dist[v]) }).edge(u, v, { c: "front", w: 3 });
      }
      f.snap(`Pick the cheapest unfinished node: <b>${u}</b> (cost ${dist[u]}). Nothing can beat that, so it's <b>final ✔</b>. ` +
        (upd.length ? `Going through ${u} makes these cheaper: ${upd.join(", ")}.` : `No neighbour gets cheaper through ${u}.`), tbl());
      f.node(u, { ring: false });
    }
    const path = []; for (let c = "H"; c; c = prev[c]) path.unshift(c);
    IDS.forEach((n) => f.node(n, { fill: path.includes(n) ? "path" : "done" }));
    for (const k in f.e) f.e[k] = { c: null, w: 2, dim: true };
    for (let i = 0; i < path.length - 1; i++) f.edge(path[i], path[i + 1], { c: "path", w: 6, dim: false });
    f.snap(`🎉 Cheapest route from A to H: <b>${path.join(" → ")}</b>, total cost <b>${dist.H}</b>. That's ${path.length - 1} hops! The fewest-hops route A → C → E → F → H costs 18. <b>Cheap beats short.</b>`, tbl());
    return f.list;
  }

  /* ---------- Degree ---------- */
  function degree() {
    const f = new F(), deg = {};
    f.snap("Who is the most popular? Let's simply <b>count each person's friends</b> (their connections).", "");
    for (const u of IDS) {
      for (const k in f.e) f.e[k] = { c: null, w: 2 };
      deg[u] = adj[u].length;
      f.node(u, { ring: true, fill: "front", badge: String(deg[u]) });
      adj[u].forEach(({ n }) => f.edge(u, n, { c: "front", w: 4 }));
      f.snap(`<b>${u}</b> has <b>${deg[u]}</b> connection${deg[u] > 1 ? "s" : ""}: ${adj[u].map((x) => x.n).join(", ")}.`, side("Degree so far", chips(Object.entries(deg).map(([k, v]) => `${k}: ${v}`))));
      f.node(u, { ring: false, fill: "idle" });
    }
    for (const k in f.e) f.e[k] = { c: null, w: 2 };
    const max = Math.max(...Object.values(deg));
    IDS.forEach((n) => f.node(n, { r: 12 + deg[n] * 3, fill: deg[n] === max ? "hot" : "path" }));
    f.snap(`🎉 Bigger circle = more connections. <b>D</b> and <b>E</b> tie with ${max}. Degree is quick, but it can't tell them apart. Is one of them more <em>important</em>? Betweenness will tell us.`, side("Degree", chips(Object.entries(deg).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}: ${v}`))));
    return f.list;
  }

  /* ---------- Betweenness ---------- */
  function betweenness() {
    const f = new F(), score = {}; IDS.forEach((n) => { score[n] = 0; f.node(n, { badge: "0" }); });
    const fmt = (x) => (Math.round(x * 10) / 10).toString();
    function allShortest(s, t) {
      const d = { [s]: 0 }, P = {}, q = [s];
      while (q.length) { const u = q.shift(); for (const { n: v } of adj[u]) { if (!(v in d)) { d[v] = d[u] + 1; q.push(v); P[v] = []; } if (d[v] === d[u] + 1) P[v].push(u); } }
      const out = []; const walk = (v, acc) => { if (v === s) return out.push([s, ...acc]); P[v].forEach((p) => walk(p, [v, ...acc])); }; walk(t, []);
      return out;
    }
    f.snap("Imagine every pair of people sending each other a message along the <b>shortest route</b>. Each time a message passes <em>through</em> someone, that person scores a point.", "");
    for (let i = 0; i < IDS.length; i++) for (let j = i + 1; j < IDS.length; j++) {
      const s = IDS[i], t = IDS[j], paths = allShortest(s, t);
      for (const k in f.e) f.e[k] = { c: null, w: 2, dim: true };
      IDS.forEach((n) => f.node(n, { fill: "idle", ring: false }));
      f.node(s, { fill: "front" }).node(t, { fill: "front" });
      const mids = {};
      for (const p of paths) {
        for (let x = 0; x < p.length - 1; x++) f.edge(p[x], p[x + 1], { c: "path", w: 4, dim: false });
        p.slice(1, -1).forEach((m) => (mids[m] = (mids[m] || 0) + 1 / paths.length));
      }
      Object.entries(mids).forEach(([m, v]) => { score[m] += v; f.node(m, { fill: "hot", ring: true, badge: fmt(score[m]) }); });
      const midTxt = Object.keys(mids).length ? Object.entries(mids).map(([m, v]) => `<b>${m}</b> +${fmt(v)}`).join(", ") : "nobody in the middle (they're direct neighbours)";
      f.snap(`<b>${s} → ${t}</b>: ${paths.length} shortest route${paths.length > 1 ? "s (points are split between them)" : ""}. ${midTxt}.`, side("Points so far", chips(Object.entries(score).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}: ${fmt(v)}`))));
    }
    for (const k in f.e) f.e[k] = { c: null, w: 2 };
    const max = Math.max(...Object.values(score));
    IDS.forEach((n) => f.node(n, { ring: false, fill: score[n] === max ? "hot" : "path", r: 12 + (score[n] / max) * 16 }));
    f.snap(`🎉 <b>E</b> is the <b>broker</b>: every message between the two groups must pass through E. Remove E and the network splits in two. Degree said D and E tie; betweenness shows E matters more.`, side("Betweenness", chips(Object.entries(score).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}: ${fmt(v)}`))));
    return f.list;
  }

  /* ---------- PageRank ---------- */
  const PR_NODES = [{ id: "A", x: 450, y: 75 }, { id: "B", x: 500, y: 245 }, { id: "C", x: 280, y: 175 }, { id: "D", x: 90, y: 85 }, { id: "E", x: 100, y: 255 }];
  const PR_EDGES = [["A", "B"], ["A", "C"], ["B", "C"], ["C", "A"], ["D", "C"], ["E", "C"], ["E", "D"]];
  function pagerank() {
    const f = new F(true), N = 5, d = 0.85, ids = PR_NODES.map((n) => n.id);
    const out = {}, inn = {}; ids.forEach((n) => { out[n] = []; inn[n] = []; });
    PR_EDGES.forEach(([a, b]) => { out[a].push(b); inn[b].push(a); });
    let pr = {}; ids.forEach((n) => (pr[n] = 1 / N));
    const R = (v) => 14 + Math.sqrt(v) * 46;
    const paint = () => ids.forEach((n) => f.node(n, { r: R(pr[n]), badge: pr[n].toFixed(2), fill: "path" }));
    const tbl = () => side("PageRank", `<table class="st-table">${ids.slice().sort((a, b) => pr[b] - pr[a]).map((n) => `<tr><td>${n}</td><td>${pr[n].toFixed(3)}</td><td>${inn[n].length} vote${inn[n].length === 1 ? "" : "s"} in</td></tr>`).join("")}</table>`);
    paint();
    f.snap("Five web pages. An arrow is a <b>link</b>, which works like a <b>vote</b>. Everyone starts with the same score: 1 ÷ 5 = <b>0.20</b>.", tbl());
    const recv = {}; ids.forEach((n) => (recv[n] = 0));
    for (const u of ids) {
      f.clearEdgeLabels(); for (const k in f.e) f.e[k].c = null;
      ids.forEach((n) => f.node(n, { ring: n === u }));
      const share = pr[u] / out[u].length;
      out[u].forEach((v) => { recv[v] += share; f.edge(u, v, { c: "front", w: 4, label: share.toFixed(2) }); });
      f.snap(`<b>${u}</b> has ${pr[u].toFixed(2)} to give and ${out[u].length} outgoing link${out[u].length > 1 ? "s" : ""}, so each link carries <b>${share.toFixed(2)}</b>.`, side("Received this round", chips(ids.map((n) => `${n}: ${recv[n].toFixed(2)}`))));
    }
    f.clearEdgeLabels(); for (const k in f.e) f.e[k].c = null; ids.forEach((n) => f.node(n, { ring: false }));
    const next = {}; ids.forEach((n) => (next[n] = (1 - d) / N + d * recv[n]));
    pr = next; paint();
    f.snap(`New score = what you received × 0.85, plus a small equal share (0.03) for everyone. That's the "<b>teleport</b>": a bored surfer sometimes jumps to a random page. <b>C</b> grows because it got 4 votes.`, tbl());
    for (let it = 2; it <= 40; it++) {
      const nx = {}; let diff = 0;
      ids.forEach((v) => { nx[v] = (1 - d) / N + d * inn[v].reduce((s, u) => s + pr[u] / out[u].length, 0); diff += Math.abs(nx[v] - pr[v]); });
      pr = nx; paint();
      const conv = diff < 0.002;
      f.snap(conv
        ? `🎉 Round ${it}: the scores have stopped changing (<b>converged</b>). Look at <b>A</b>: only 1 vote, yet it ranks 2nd, because its one vote comes from C, the most popular page. <b>A vote from an important page is worth more.</b>`
        : `Round ${it}: repeat the same thing. Popular pages pass more score to the pages they vote for. Total change this round: ${diff.toFixed(3)}.`, tbl());
      if (conv) break;
    }
    return f.list;
  }

  /* ---------- Label propagation ---------- */
  function labelprop() {
    const f = new F(), PAL = ["#f87171", "#fb923c", "#facc15", "#4ade80", "#60a5fa", "#a78bfa", "#f472b6", "#2dd4bf"];
    const NAMES = ["red", "orange", "yellow", "green", "blue", "purple", "pink", "teal"];
    const lab = {}; IDS.forEach((n, i) => { lab[n] = i; f.node(n, { fill: PAL[i] }); });
    const dot = (l) => `<i class="st-dot" style="background:${PAL[l]}"></i>`;
    f.snap("Everyone starts wearing their <b>own colour</b>, a <b>label</b>. One by one, each person looks at their friends and switches to the colour <b>most of their friends</b> wear. If there's a tie, they keep their own colour if it's in the tie, or pick the first one in the list.", "");
    const order = ["A", "D", "G", "B", "E", "H", "C", "F"];
    for (let round = 1; round <= 3; round++) {
      let changed = 0;
      for (const v of order) {
        const cnt = {}; adj[v].forEach(({ n }) => (cnt[lab[n]] = (cnt[lab[n]] || 0) + 1));
        const best = Math.max(...Object.values(cnt));
        const cands = Object.keys(cnt).filter((k) => cnt[k] === best).map(Number);
        const pick = cands.includes(lab[v]) ? lab[v] : Math.min(...cands);
        for (const k in f.e) f.e[k] = { c: null, w: 2 };
        IDS.forEach((n) => f.node(n, { ring: n === v, dim: n !== v && !adj[v].some((x) => x.n === n) }));
        adj[v].forEach(({ n }) => f.edge(v, n, { c: "front", w: 3 }));
        const before = lab[v]; lab[v] = pick; if (pick !== before) changed++;
        f.node(v, { fill: PAL[pick] });
        if (round === 1 || pick !== before) f.snap(`Round ${round}: <b>${v}</b>'s friends wear ${Object.entries(cnt).map(([l, c]) => `${dot(l)}${NAMES[l]} ×${c}`).join(", ")}. ` +
          (pick === before ? `${v} keeps ${NAMES[pick]}.` : `${v} switches to <b>${NAMES[pick]}</b>.`), side("Friends' colours", Object.entries(cnt).map(([l, c]) => `<div>${dot(l)} ${NAMES[l]} × ${c}</div>`).join("")));
      }
      if (!changed) {
        for (const k in f.e) f.e[k] = { c: null, w: 2 };
        IDS.forEach((n) => f.node(n, { ring: false, dim: false }));
        const groups = {}; IDS.forEach((n) => (groups[lab[n]] = (groups[lab[n]] || []).concat(n)));
        f.snap(`🎉 Round ${round}: nobody wants to change any more, so we stop. <b>${Object.keys(groups).length} communities</b> appeared on their own: ${Object.entries(groups).map(([l, g]) => `${dot(l)} {${g.join(", ")}}`).join(" and ")}. Nobody told the algorithm where the groups were!`, side("Communities", Object.entries(groups).map(([l, g]) => `<div>${dot(l)} ${g.join(", ")}</div>`).join("")));
        break;
      }
    }
    IDS.forEach((n) => f.node(n, { dim: false }));
    return f.list;
  }

  const L = { front: ["front", "found / waiting"], done: ["done", "finished"], cur: ["hot", "ring = current"] };
  new Stepper("#stBFS", G({ legend: [["idle", "not found yet"], L.front, L.done], onEnd: done("al-bfs") }), bfs());
  new Stepper("#stDFS", G({ legend: [["idle", "not visited"], ["front", "on the trail"], ["done", "dead end, backtracked"]] }), dfs());
  new Stepper("#stDijkstra", G({ weights: true, legend: [["idle", "unknown cost"], ["front", "best guess so far"], ["done", "final cost ✔"], ["path", "cheapest route"]], onEnd: done("al-dij") }), dijkstra());
  new Stepper("#stDegree", G({ legend: [["front", "counting"], ["hot", "most connections"]], speed: 1000 }), degree());
  new Stepper("#stBetween", G({ legend: [["front", "sender / receiver"], ["path", "shortest route"], ["hot", "in the middle: +points"]], speed: 900 }), betweenness());
  new Stepper("#stPR", { nodes: PR_NODES, edges: PR_EDGES, directed: true, width: 590, height: 310, legend: [["front", "votes flowing"], ["path", "page (size = score)"]], onEnd: done("al-prs") }, pagerank());
  new Stepper("#stLP", G({ legend: [["front", "looking at friends"]], onEnd: done("al-lp") }), labelprop());
})();
