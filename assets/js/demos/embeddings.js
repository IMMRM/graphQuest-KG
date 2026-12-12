/* Module 10: TransE trainer + GNN message passing + random walks */
(function () {
  /* ---------------- TransE ---------------- */
  const caps = [["Paris", "France"], ["Berlin", "Germany"], ["Rome", "Italy"], ["Madrid", "Spain"], ["Tokyo", "Japan"], ["Beijing", "China"], ["Ottawa", "Canada"], ["Washington", "USA"]];
  const cont = { France: "Europe", Germany: "Europe", Italy: "Europe", Spain: "Europe", Japan: "Asia", China: "Asia", Canada: "NorthAmerica", USA: "NorthAmerica" };
  const TRAIN = [];
  caps.forEach(([c, k]) => { if (c !== "Ottawa") TRAIN.push([c, "capitalOf", k]); TRAIN.push([k, "partOf", cont[k]]); TRAIN.push([c, "cityIn", cont[k]]); });
  const ENTS = [...new Set(TRAIN.flatMap((t) => [t[0], t[2]]))];
  const RELS = ["capitalOf", "partOf", "cityIn"];
  const kind = (e) => (cont[e] ? "country" : ["Europe", "Asia", "NorthAmerica"].includes(e) ? "continent" : "city");
  const KCOL = { city: "#5eead4", country: "#a78bfa", continent: "#fbbf24" };
  let E, R, epoch, losses, seed = 7, timer = null;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  function init() {
    E = {}; R = {}; epoch = 0; losses = [];
    ENTS.forEach((e) => (E[e] = [rnd() * 2 - 1, rnd() * 2 - 1]));
    RELS.forEach((r) => (R[r] = [(rnd() * 2 - 1) * 0.3, (rnd() * 2 - 1) * 0.3]));
    draw(); drawLoss();
    document.getElementById("teInfo").textContent = "epoch 0";
  }
  const dist = (h, r, t) => Math.hypot(E[h][0] + R[r][0] - E[t][0], E[h][1] + R[r][1] - E[t][1]);
  function trainEpoch() {
    const lr = +document.getElementById("teLr").value, margin = +document.getElementById("teMargin").value;
    let L = 0;
    for (const [h, r, t] of TRAIN) {
      let h2 = h, t2 = t;
      if (rnd() < 0.5) { do t2 = ENTS[(rnd() * ENTS.length) | 0]; while (t2 === t); } else { do h2 = ENTS[(rnd() * ENTS.length) | 0]; while (h2 === h); }
      const dp = dist(h, r, t), dn = dist(h2, r, t2), l = margin + dp - dn;
      if (l > 0) {
        L += l;
        const gp = [0, 1].map((i) => (E[h][i] + R[r][i] - E[t][i]) / (dp || 1e-6));
        const gn = [0, 1].map((i) => (E[h2][i] + R[r][i] - E[t2][i]) / (dn || 1e-6));
        for (const i of [0, 1]) { E[h][i] -= lr * gp[i]; E[t][i] += lr * gp[i]; R[r][i] -= lr * (gp[i] - gn[i]); E[h2][i] += lr * gn[i]; E[t2][i] -= lr * gn[i]; }
      }
    }
    epoch++; L /= TRAIN.length; losses.push(L);
    document.getElementById("teInfo").textContent = `epoch ${epoch} · avg loss ${L.toFixed(3)}`;
    if (L < 0.05 && epoch > 20) KGA.complete("emb-train");
    return L;
  }
  const cv = document.getElementById("teCanvas"), ctx = cv.getContext("2d");
  const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  function draw() {
    const W = cv.width, H = cv.height;
    ctx.clearRect(0, 0, W, H);
    const xs = ENTS.map((e) => E[e][0]), ys = ENTS.map((e) => E[e][1]);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const s = Math.min((W - 160) / (maxX - minX || 1), (H - 100) / (maxY - minY || 1));
    const P = (v) => [80 + (v[0] - minX) * s + ((W - 160) - (maxX - minX) * s) / 2, 50 + (v[1] - minY) * s + ((H - 100) - (maxY - minY) * s) / 2];
    // grid
    ctx.strokeStyle = css("--border"); ctx.lineWidth = 1; ctx.globalAlpha = 0.4;
    for (let x = 0; x < W; x += 60) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y < H; y += 60) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    ctx.globalAlpha = 1;
    // capitalOf translation arrows from each capital (incl. Ottawa = the prediction)
    caps.forEach(([c, k]) => {
      const a = P(E[c]), b = P([E[c][0] + R.capitalOf[0], E[c][1] + R.capitalOf[1]]);
      ctx.strokeStyle = c === "Ottawa" ? "#f472b6" : "rgba(94,234,212,.55)"; ctx.lineWidth = c === "Ottawa" ? 3 : 2;
      ctx.setLineDash(c === "Ottawa" ? [6, 4] : []);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      ctx.beginPath(); ctx.moveTo(b[0], b[1]); ctx.lineTo(b[0] - 10 * Math.cos(ang - 0.4), b[1] - 10 * Math.sin(ang - 0.4)); ctx.lineTo(b[0] - 10 * Math.cos(ang + 0.4), b[1] - 10 * Math.sin(ang + 0.4)); ctx.closePath(); ctx.fillStyle = ctx.strokeStyle; ctx.fill();
      ctx.setLineDash([]);
    });
    ENTS.forEach((e) => {
      const [x, y] = P(E[e]);
      ctx.beginPath(); ctx.arc(x, y, 9, 0, 7); ctx.fillStyle = KCOL[kind(e)]; ctx.fill();
      ctx.font = "600 20px Inter, system-ui, sans-serif"; ctx.fillStyle = css("--text"); ctx.fillText(e, x + 12, y + 6);
    });
    ctx.font = "18px Inter, system-ui, sans-serif";
    let lx = 16;
    [["city", KCOL.city], ["country", KCOL.country], ["continent", KCOL.continent], ["→ capitalOf vector", "rgba(94,234,212,.8)"], ["⇢ Ottawa + capitalOf (prediction)", "#f472b6"]].forEach(([t, c], i) => {
      if (i < 3) { ctx.beginPath(); ctx.arc(lx + 6, H - 20, 6, 0, 7); ctx.fillStyle = c; ctx.fill(); lx += 16; }
      ctx.fillStyle = i < 3 ? css("--muted") : c; ctx.fillText(t, lx, H - 14); lx += ctx.measureText(t).width + 22;
    });
  }
  function drawLoss() {
    const c = document.getElementById("teLoss"), g = c.getContext("2d");
    g.clearRect(0, 0, c.width, c.height);
    if (!losses.length) return;
    const max = Math.max(...losses, 0.1);
    g.strokeStyle = "#a78bfa"; g.lineWidth = 2; g.beginPath();
    losses.forEach((l, i) => { const x = (i / Math.max(1, losses.length - 1)) * c.width, y = c.height - (l / max) * (c.height - 10) - 5; i ? g.lineTo(x, y) : g.moveTo(x, y); });
    g.stroke();
    g.fillStyle = css("--muted"); g.font = "20px Inter, sans-serif"; g.fillText("loss", 8, 22);
  }
  document.getElementById("teTrain").addEventListener("click", (ev) => {
    if (timer) { clearInterval(timer); timer = null; ev.target.textContent = "▶ Train"; return; }
    ev.target.textContent = "⏸ Pause";
    timer = setInterval(() => { for (let k = 0; k < 3; k++) trainEpoch(); draw(); drawLoss(); if (epoch >= 600) { clearInterval(timer); timer = null; ev.target.textContent = "▶ Train"; } }, 40);
  });
  document.getElementById("teStep").addEventListener("click", () => { trainEpoch(); draw(); drawLoss(); });
  document.getElementById("teReset").addEventListener("click", () => { seed = Math.floor(Math.random() * 1e6) + 1; init(); });
  const hs = document.getElementById("teHead"), rs = document.getElementById("teRel");
  ENTS.concat(["Ottawa"]).filter((v, i, a) => a.indexOf(v) === i).forEach((e) => hs.add(new Option(e, e)));
  RELS.forEach((r) => rs.add(new Option(r, r)));
  hs.value = "Ottawa"; rs.value = "capitalOf";
  document.getElementById("tePredict").addEventListener("click", () => {
    if (!epoch) { document.getElementById("teOut").textContent = "Train the model first (the vectors are still random)."; return; }
    const h = hs.value, r = rs.value;
    const cands = ENTS.filter((e) => e !== h).map((t) => [t, dist(h, r, t)]).sort((a, b) => a[1] - b[1]);
    const known = new Set(TRAIN.filter((t) => t[0] === h && t[1] === r).map((t) => t[2]));
    document.getElementById("teOut").innerHTML = `<b>(${h}, ${r}, ?)</b> ranked by ‖h + r − t‖:<br>` + cands.slice(0, 8).map(([t, d], i) => `${i + 1}. ${t} <span class="muted">${d.toFixed(3)}</span>${known.has(t) ? " <span class='pill'>seen in training</span>" : ""}${h === "Ottawa" && r === "capitalOf" && t === "Canada" ? " <span class='ok'>← held-out truth</span>" : ""}`).join("<br>");
    if (h === "Ottawa" && r === "capitalOf" && cands.slice(0, 2).some(([t]) => t === "Canada")) KGA.complete("emb-predict");
  });
  init();

  /* ---------------- GNN message passing ---------------- */
  const MP_E = [["A", "B"], ["B", "C"], ["C", "D"], ["D", "E"], ["E", "F"], ["F", "G"], ["G", "H"], ["H", "A"], ["B", "I"], ["I", "J"], ["F", "J"], ["C", "K"], ["K", "G"]];
  const MP_N = [...new Set(MP_E.flat())];
  const nbr = {}; MP_N.forEach((n) => (nbr[n] = [])); MP_E.forEach(([a, b]) => { nbr[a].push(b); nbr[b].push(a); });
  let feat, layers;
  const mp = new GraphView("#mpGraph", { directed: false, edgeLabels: false, nodeRadius: 18, linkDistance: 80 });
  const hex = (v) => "#" + v.map((x) => Math.round(Math.max(0, Math.min(1, x)) * 255).toString(16).padStart(2, "0")).join("");
  function mpReset() {
    feat = {}; layers = 0;
    MP_N.forEach((n) => (feat[n] = [0.45, 0.45, 0.5]));
    feat.A = [1, 0.1, 0.1]; feat.E = [0.1, 0.25, 1];
    mp.setData({ nodes: MP_N.map((n) => ({ id: n, color: hex(feat[n]), inside: true })), edges: MP_E.map(([a, b]) => ({ source: a, target: b })) });
    document.getElementById("mpInfo").textContent = "layer 0 · A is red, E is blue";
  }
  document.getElementById("mpStep").addEventListener("click", () => {
    const next = {};
    MP_N.forEach((v) => { const g = [v, ...nbr[v]]; next[v] = [0, 1, 2].map((i) => g.reduce((s, u) => s + feat[u][i], 0) / g.length); });
    feat = next; layers++;
    MP_N.forEach((n) => mp.updateNode(n, { color: hex(feat[n]) }));
    const mean = [0, 1, 2].map((i) => MP_N.reduce((s, n) => s + feat[n][i], 0) / MP_N.length);
    const variance = MP_N.reduce((s, n) => s + [0, 1, 2].reduce((t, i) => t + (feat[n][i] - mean[i]) ** 2, 0), 0) / MP_N.length;
    document.getElementById("mpInfo").textContent = `layer ${layers} · feature variance ${variance.toFixed(4)}${variance < 0.002 ? " · ⚠️ over-smoothed: nodes are indistinguishable" : ""}`;
    if (layers >= 2) KGA.complete("gnn-2");
    if (variance < 0.002) KGA.complete("gnn-smooth");
  });
  document.getElementById("mpReset").addEventListener("click", mpReset);
  mpReset();

  document.getElementById("rwGo").addEventListener("click", () => {
    const q = +document.getElementById("rwQ").value, p = 1;
    const walks = MP_N.slice(0, 6).map((start) => {
      const w = [start];
      let prev = null;
      for (let k = 0; k < 7; k++) {
        const cur = w[w.length - 1];
        const ws = nbr[cur].map((x) => (x === prev ? 1 / p : prev && nbr[prev].includes(x) ? 1 : 1 / q));
        const tot = ws.reduce((a, b) => a + b, 0); let r = Math.random() * tot, i = 0;
        while (r > ws[i]) { r -= ws[i]; i++; }
        prev = cur; w.push(nbr[cur][i]);
      }
      return w.join(" → ");
    });
    document.getElementById("rwOut").textContent = walks.join("\n") + `\n\nThese "sentences" go to word2vec (skip-gram). Nodes sharing contexts get similar vectors.`;
  });

  KGA.quiz("#quiz", [
    { q: "In TransE, a true triple (h, r, t) should satisfy…", opts: ["h · t = r", "h + r ≈ t", "h × r = t", "h = t"], a: 1, why: "TransE models a relation as a translation vector in embedding space." },
    { q: "Why can't TransE model symmetric relations well?", opts: ["It is too slow", "h + r = t and t + r = h together force r ≈ 0", "It needs node features", "It only works in 2D"], a: 1, why: "Symmetry needs r and −r to be equal, i.e. r = 0. ComplEx or RotatE handle it." },
    { q: "node2vec learns embeddings from…", opts: ["Adjacency matrix inversion", "Biased random walks fed to a word2vec-style model", "Labels only", "SPARQL queries"], a: 1, why: "Walks act like sentences; co-occurring nodes get similar vectors." },
    { q: "After 3 GNN layers, a node's representation depends on…", opts: ["Only itself", "Its 1-hop neighbours", "Its neighbourhood up to 3 hops", "The whole graph always"], a: 2, why: "Each layer adds one hop of receptive field." },
    { q: "Stacking too many GNN layers can cause…", opts: ["Over-smoothing: node vectors become indistinguishable", "Underfitting the adjacency matrix", "Infinite loops", "Negative edge weights"], a: 0, why: "Repeated averaging washes out differences between nodes." },
    { q: "Link prediction is used for…", opts: ["Rendering graphs", "Completing a KG with likely missing facts (e.g. new drug–disease links)", "Parsing Turtle", "Deduplicating records only"], a: 1, why: "KGs are always incomplete; embeddings score candidate triples." },
  ]);
})();
