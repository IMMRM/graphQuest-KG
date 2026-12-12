/* Module 9: entity resolution lab */
(function () {
  const REC = [
    { id: "r1", name: "Jonathan Smith", email: "jon.smith@acme.com", city: "Boston", src: "CRM" },
    { id: "r2", name: "Jon Smith", email: "jon.smith@acme.com", city: "Boston", src: "Billing" },
    { id: "r3", name: "Smith, Jonathan", email: "jsmith@gmail.com", city: "Boston", src: "Support" },
    { id: "r4", name: "John Smyth", email: "john.smyth@initech.com", city: "Austin", src: "CRM" },
    { id: "r5", name: "María García", email: "maria.garcia@globex.com", city: "Madrid", src: "CRM" },
    { id: "r6", name: "Maria Garcia", email: "mgarcia@globex.com", city: "Madrid", src: "Billing" },
    { id: "r7", name: "Mark Garcia", email: "mark.g@umbrella.com", city: "Chicago", src: "Support" },
    { id: "r8", name: "Wei Zhang", email: "wei.zhang@hooli.com", city: "Seattle", src: "CRM" },
    { id: "r9", name: "Zhang Wei", email: "wzhang@hooli.com", city: "Seattle", src: "Support" },
    { id: "r10", name: "Wei Chen", email: "wei.chen@hooli.com", city: "Seattle", src: "Billing" },
    { id: "r11", name: "Priya Nair", email: "priya@piedpiper.com", city: "Palo Alto", src: "CRM" },
    { id: "r12", name: "Priya N.", email: "priya@piedpiper.com", city: "Palo Alto", src: "Billing" },
  ];
  const TRUTH = { r1: 0, r2: 0, r3: 0, r4: 1, r5: 2, r6: 2, r7: 3, r8: 4, r9: 4, r10: 5, r11: 6, r12: 6 };

  function jaro(a, b) {
    if (a === b) return 1;
    const la = a.length, lb = b.length; if (!la || !lb) return 0;
    const md = Math.max(0, Math.floor(Math.max(la, lb) / 2) - 1);
    const am = Array(la).fill(false), bm = Array(lb).fill(false); let m = 0;
    for (let i = 0; i < la; i++) for (let j = Math.max(0, i - md); j < Math.min(lb, i + md + 1); j++) if (!bm[j] && a[i] === b[j]) { am[i] = bm[j] = true; m++; break; }
    if (!m) return 0;
    let t = 0, k = 0;
    for (let i = 0; i < la; i++) if (am[i]) { while (!bm[k]) k++; if (a[i] !== b[k]) t++; k++; }
    return (m / la + m / lb + (m - t / 2) / m) / 3;
  }
  const jw = (a, b) => { const j = jaro(a, b); let p = 0; while (p < 4 && a[p] && a[p] === b[p]) p++; return j + p * 0.1 * (1 - j); };
  const norm = (s) => { s = s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); if (s.includes(",")) s = s.split(",").reverse().join(" "); return s.replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim(); };
  const toks = (s) => norm(s).split(" ");
  const jac = (a, b) => { const A = new Set(a), B = new Set(b); let i = 0; A.forEach((x) => B.has(x) && i++); return i / (A.size + B.size - i); };
  const softTok = (a, b) => {
    const A = toks(a), B = toks(b); const [S, L] = A.length <= B.length ? [A, B] : [B, A];
    let tot = 0;
    for (const s of S) { let best = 0; for (const l of L) { let v = jw(s, l); if ((s.length === 1 && l[0] === s) || (l.length === 1 && s[0] === l)) v = Math.max(v, 0.9); best = Math.max(best, v); } tot += best; }
    return tot / S.length;
  };
  const local = (e) => e.split("@")[0].replace(/[^a-z]/g, "");
  function score(a, b, sim) {
    if (sim === "jw") return { s: jw(norm(a.name), norm(b.name)), why: `JW("${norm(a.name)}", "${norm(b.name)}")` };
    if (sim === "jac") return { s: jac(toks(a.name), toks(b.name)), why: `Jaccard(${toks(a.name).join("+")}, ${toks(b.name).join("+")})` };
    const n = Math.min(softTok(a.name, b.name), softTok(b.name, a.name)), e = jw(local(a.email), local(b.email)), c = a.city === b.city ? 1 : 0;
    return { s: 0.55 * n + 0.3 * e + 0.15 * c, why: `0.55·name ${n.toFixed(2)} + 0.30·email ${e.toFixed(2)} + 0.15·city ${c}` };
  }
  const blockKey = { none: () => "*", city: (r) => r.city, first: (r) => toks(r.name)[0][0], domain: (r) => r.email.split("@")[1] };

  const gv = new GraphView("#erGraph", { directed: false, linkDistance: 90, nodeRadius: 14 });
  const els = { sim: document.getElementById("erSim"), block: document.getElementById("erBlock"), t: document.getElementById("erT") };
  let lastClusters = null, lastF1 = 0;

  function compute() {
    const sim = els.sim.value, bk = blockKey[els.block.value], T = +els.t.value;
    document.getElementById("erTv").textContent = T.toFixed(2);
    const pairs = [];
    let comparisons = 0;
    for (let i = 0; i < REC.length; i++) for (let j = i + 1; j < REC.length; j++) {
      const a = REC[i], b = REC[j];
      if (bk(a) !== bk(b)) continue;
      comparisons++;
      const { s, why } = score(a, b, sim);
      pairs.push({ a, b, s, why });
    }
    const matches = pairs.filter((p) => p.s >= T);
    // connected components
    const parent = {}; REC.forEach((r) => (parent[r.id] = r.id));
    const find = (x) => (parent[x] === x ? x : (parent[x] = find(parent[x])));
    matches.forEach((p) => (parent[find(p.a.id)] = find(p.b.id)));
    const clusters = {}; REC.forEach((r) => (clusters[find(r.id)] = (clusters[find(r.id)] || []).concat(r)));
    // pairwise metrics on transitive closure
    let tp = 0, fp = 0, fn = 0;
    for (let i = 0; i < REC.length; i++) for (let j = i + 1; j < REC.length; j++) {
      const pred = find(REC[i].id) === find(REC[j].id), truth = TRUTH[REC[i].id] === TRUTH[REC[j].id];
      if (pred && truth) tp++; else if (pred) fp++; else if (truth) fn++;
    }
    const P = tp + fp ? tp / (tp + fp) : 1, R = tp + fn ? tp / (tp + fn) : 1, F = P + R ? (2 * P * R) / (P + R) : 0;
    lastClusters = clusters; lastF1 = F;
    const total = (REC.length * (REC.length - 1)) / 2;
    document.getElementById("erStats").innerHTML = `<span class="stat"><b>${comparisons}</b>/ ${total} comparisons</span><span class="stat"><b>${Object.keys(clusters).length}</b>clusters</span><span class="stat"><b>${P.toFixed(2)}</b>precision</span><span class="stat"><b>${R.toFixed(2)}</b>recall</span><span class="stat" style="border-color:${F === 1 ? "var(--good)" : "var(--border)"}"><b>${F.toFixed(2)}</b>F1</span>`;
    const pal = GraphView.PALETTE;
    const cid = Object.keys(clusters);
    gv.setData({
      nodes: REC.map((r) => ({ id: r.id, label: r.name, color: pal[cid.indexOf(find(r.id)) % pal.length], title: `${r.name}\n${r.email}\n${r.city} · from ${r.src}` })),
      edges: matches.map((p) => ({ source: p.a.id, target: p.b.id, label: p.s.toFixed(2), color: TRUTH[p.a.id] === TRUTH[p.b.id] ? "#4ade80" : "#f87171", width: 2.5 })),
    });
    const sorted = pairs.slice().sort((x, y) => y.s - x.s);
    document.getElementById("erPairs").innerHTML = `<b>Candidate pairs (${pairs.length})</b>, best first. ✔ = above threshold.<br>` + sorted.map((p) => `<div style="opacity:${p.s >= T ? 1 : 0.45}">${p.s >= T ? "✔" : "·"} <b>${p.s.toFixed(2)}</b> ${KGA.escapeHTML(p.a.name)} ⇄ ${KGA.escapeHTML(p.b.name)}<br><span class="muted" style="font-size:.75rem">&nbsp;&nbsp;${KGA.escapeHTML(p.why)}</span></div>`).join("");
    if (sim === "jw" && F >= 0.6) KGA.complete("er-jw");
    if (F >= 0.999) KGA.complete("er-f1");
    if (els.block.value !== "none" && sim === "combo" && P === 1 && R < 1) {
      // would this threshold be perfect without blocking?
      KGA.complete("er-block");
    }
  }
  [els.sim, els.block].forEach((e) => e.addEventListener("change", compute));
  els.t.addEventListener("input", compute);
  document.getElementById("erMerge").addEventListener("click", () => {
    const out = document.getElementById("erPairs");
    const golden = Object.values(lastClusters).map((rs, i) => {
      const best = rs.slice().sort((a, b) => b.name.replace(/[.,]/g, "").length - a.name.replace(/[.,]/g, "").length)[0];
      return { id: "golden_" + (i + 1), name: norm(best.name).replace(/\b\w/g, (c) => c.toUpperCase()), emails: [...new Set(rs.map((r) => r.email))], city: rs[0].city, sources: rs.map((r) => r.id) };
    });
    out.innerHTML = `<b>${golden.length} golden records</b> (Turtle):<pre style="margin-top:.4rem">${KGA.escapeHTML(golden.map((g) => `ex:${g.id} a ex:Customer ;\n    ex:name "${g.name}" ;\n    ex:email ${g.emails.map((e) => `"${e}"`).join(", ")} ;\n    ex:city "${g.city}" .\n${g.sources.map((s) => `ex:${s} owl:sameAs ex:${g.id} .`).join("\n")}`).join("\n\n"))}</pre>`;
    const nodes = REC.map((r) => ({ id: r.id, label: r.name, color: "#94a3b8", r: 10 })).concat(golden.map((g) => ({ id: g.id, label: "⭐ " + g.name, color: "#fbbf24", r: 17 })));
    const edges = golden.flatMap((g) => g.sources.map((s) => ({ source: s, target: g.id, label: "sameAs" })));
    gv.opts.directed = true; gv.setData({ nodes, edges }); gv.opts.directed = false;
    if (lastF1 >= 0.999) KGA.complete("er-merge");
  });
  compute();

  KGA.quiz("#quiz", [
    { q: "Why do ER systems use blocking?", opts: ["To improve precision", "To avoid comparing all N² pairs", "To normalize names", "To create golden records"], a: 1, why: "Blocking limits comparisons to records sharing a cheap key, at some risk of missing matches." },
    { q: "Which measure handles 'Zhang Wei' vs 'Wei Zhang' best?", opts: ["Jaro-Winkler on the full string", "Token-set similarity (e.g. Jaccard or sorted tokens)", "Exact match", "Soundex on the first word"], a: 1, why: "Token-based measures ignore word order." },
    { q: "Lowering the match threshold usually…", opts: ["Raises precision, lowers recall", "Raises recall, lowers precision", "Raises both", "Has no effect"], a: 1, why: "More pairs pass: you find more true duplicates but also merge more wrong ones." },
    { q: "How should merges be recorded in an RDF KG?", opts: ["Delete duplicates permanently", "Link records to a canonical entity, e.g. with owl:sameAs, keeping sources", "Rename every IRI to a random ID", "Store them in a separate CSV only"], a: 1, why: "sameAs links keep provenance and make merges reversible." },
    { q: "Where do LLMs fit best in entity resolution?", opts: ["Comparing every pair", "Judging the ambiguous middle band of candidate pairs", "Replacing blocking", "Computing Jaccard"], a: 1, why: "They bring world knowledge for hard cases but are too costly for all pairs." },
    { q: "A→B and B→C are matched, so A, B, C form one cluster, although A and C are clearly different. This risk comes from…", opts: ["Blocking", "Transitive closure / connected components", "Normalization", "Precision"], a: 1, why: "Chaining pairwise matches can fuse unrelated records; better clustering (e.g. correlation clustering) helps." },
  ]);
})();
