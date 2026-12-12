/* Module 2 labs: triple forge + pattern matching */
(function () {
  const PACKS = {
    ai: [
      ["Geoffrey_Hinton", "type", "Person"], ["Yoshua_Bengio", "type", "Person"], ["Yann_LeCun", "type", "Person"],
      ["Geoffrey_Hinton", "wonAward", "Turing_Award"], ["Yoshua_Bengio", "wonAward", "Turing_Award"], ["Yann_LeCun", "wonAward", "Turing_Award"],
      ["Yann_LeCun", "worksAt", "Meta"], ["Yoshua_Bengio", "worksAt", "Mila"], ["Geoffrey_Hinton", "wonAward", "Nobel_Prize_Physics"],
      ["Yann_LeCun", "invented", "CNN"], ["Geoffrey_Hinton", "coAuthored", "Backpropagation_Paper"], ["Backpropagation_Paper", "year", "1986"],
      ["Mila", "locatedIn", "Montreal"], ["Meta", "type", "Company"], ["Mila", "type", "Lab"], ["Turing_Award", "type", "Award"],
    ],
    movies: [
      ["Inception", "type", "Movie"], ["Interstellar", "type", "Movie"], ["Christopher_Nolan", "type", "Person"],
      ["Christopher_Nolan", "directed", "Inception"], ["Christopher_Nolan", "directed", "Interstellar"],
      ["Leonardo_DiCaprio", "actedIn", "Inception"], ["Matthew_McConaughey", "actedIn", "Interstellar"], ["Hans_Zimmer", "composed", "Inception"],
      ["Hans_Zimmer", "composed", "Interstellar"], ["Inception", "releaseYear", "2010"], ["Interstellar", "releaseYear", "2014"], ["Interstellar", "genre", "Sci-Fi"], ["Inception", "genre", "Sci-Fi"],
    ],
    bio: [
      ["Aspirin", "type", "Drug"], ["Ibuprofen", "type", "Drug"], ["Headache", "type", "Disease"], ["Inflammation", "type", "Disease"],
      ["Aspirin", "treats", "Headache"], ["Ibuprofen", "treats", "Headache"], ["Ibuprofen", "treats", "Inflammation"],
      ["Aspirin", "targets", "COX1"], ["Ibuprofen", "targets", "COX2"], ["COX1", "type", "Protein"], ["COX2", "type", "Protein"],
      ["COX2", "involvedIn", "Inflammation"], ["Aspirin", "sideEffect", "Stomach_Bleeding"], ["PTGS2", "encodes", "COX2"], ["PTGS2", "type", "Gene"],
    ],
  };
  let triples = PACKS.ai.slice();
  let typed = 0;
  const gv = new GraphView("#tfGraph", { linkDistance: 95, nodeRadius: 13 });

  function render() {
    gv.setData(GraphView.fromTriples(triples));
    const ents = new Set(), preds = new Set();
    triples.forEach(([s, p, o]) => { ents.add(s); preds.add(p); if (!/^(".*"|-?\d+(\.\d+)?)$/.test(o)) ents.add(o); });
    document.getElementById("tfStats").innerHTML = `<span class="stat"><b>${triples.length}</b>triples</span><span class="stat"><b>${ents.size}</b>entities</span><span class="stat"><b>${preds.size}</b>predicates</span>`;
    const out = document.getElementById("tfList");
    out.innerHTML = triples.map((t, i) => `<div data-i="${i}" style="cursor:pointer">(${t.map(KGA.escapeHTML).join(", ")}) <span style="color:var(--bad)" data-del="${i}" title="delete">✕</span></div>`).join("") || "(no triples yet)";
  }
  document.getElementById("tfList").addEventListener("click", (e) => {
    if (e.target.dataset.del != null) { triples.splice(+e.target.dataset.del, 1); render(); return; }
    const row = e.target.closest("[data-i]");
    if (row) gv.highlight({ edges: ["t" + row.dataset.i], nodes: [] });
  });
  document.getElementById("tfAdd").addEventListener("click", () => {
    const clean = (id) => document.getElementById(id).value.trim().replace(/\s+/g, "_");
    const s = clean("tfS"), p = clean("tfP"), o = clean("tfO");
    if (!s || !p || !o) { KGA.toast("Fill in subject, predicate and object."); return; }
    triples.push([s, p, o]); typed++;
    document.getElementById("tfO").value = "";
    render();
    gv.highlight({ edges: ["t" + (triples.length - 1)], nodes: [s] });
    if (typed >= 5) KGA.complete("kg-forge");
  });
  ["tfS", "tfP", "tfO"].forEach((id) => document.getElementById(id).addEventListener("keydown", (e) => { if (e.key === "Enter") document.getElementById("tfAdd").click(); }));
  document.querySelectorAll("[data-pack]").forEach((b) => b.addEventListener("click", () => { triples = PACKS[b.dataset.pack].slice(); render(); }));
  document.getElementById("tfClear").addEventListener("click", () => { triples = []; render(); });
  render();

  /* pattern matching */
  function match(patterns) {
    let sols = [{}];
    for (const pat of patterns) {
      const next = [];
      for (const sol of sols) {
        triples.forEach((t, ti) => {
          const b = Object.assign({}, sol); let ok = true;
          for (let k = 0; k < 3 && ok; k++) {
            const term = pat[k];
            if (term.startsWith("?")) { if (b[term] != null && b[term] !== t[k]) ok = false; else b[term] = t[k]; }
            else if (term !== t[k]) ok = false;
          }
          if (ok) { b.__t = (sol.__t || []).concat(ti); next.push(b); }
        });
      }
      sols = next;
    }
    return sols;
  }
  document.getElementById("qRun").addEventListener("click", () => {
    const v = (id) => document.getElementById(id).value.trim().replace(/\s+/g, "_") || "?_";
    const pats = [[v("q1s"), v("q1p"), v("q1o")]];
    if (document.getElementById("q2on").checked) pats.push([v("q2s"), v("q2p"), v("q2o")]);
    const sols = match(pats);
    const vars = [...new Set(pats.flat().filter((t) => t.startsWith("?")))];
    const out = document.getElementById("qOut");
    if (!sols.length) { out.textContent = "No matches. Check spelling (it is case-sensitive) or load the AI history pack."; gv.clearHighlight(); return; }
    out.innerHTML = `<table class="result-table"><tr>${vars.map((x) => `<th>${x}</th>`).join("")}</tr>${sols.map((s) => `<tr>${vars.map((x) => `<td>${KGA.escapeHTML(s[x] || "")}</td>`).join("")}</tr>`).join("")}</table><div class="muted" style="margin-top:.4rem">${sols.length} solution(s). Matching edges are highlighted in the graph above.</div>`;
    const es = sols.flatMap((s) => s.__t.map((i) => "t" + i));
    const ns = sols.flatMap((s) => s.__t.flatMap((i) => [triples[i][0], triples[i][2]]));
    gv.highlight({ edges: es, nodes: ns });
    if (pats.length === 2) KGA.complete("kg-join");
  });

  KGA.quiz("#quiz", [
    { q: "In the triple <code>(Paris, capitalOf, France)</code>, what is <code>capitalOf</code>?", opts: ["Subject", "Predicate", "Object", "Literal"], a: 1, why: "The middle element is the predicate: the typed relationship between subject and object." },
    { q: "Which of these objects is a <em>literal</em>?", opts: ["France", "Person", "1815", "Ada_Lovelace"], a: 2, why: "Literals are plain values (numbers, strings, dates). The others are entities or classes." },
    { q: "What does the pattern <code>(?x, worksAt, Meta)</code> return?", opts: ["Everything Meta works at", "Every entity that works at Meta", "All predicates about Meta", "Nothing: patterns need two variables"], a: 1, why: "?x is a variable; the engine binds it to every subject that has a worksAt edge to Meta." },
    { q: "Biggest advantage of a KG over a fixed-column table when knowledge keeps evolving?", opts: ["Smaller files", "You can add new predicates without changing a schema up front", "No need for IDs", "It automatically trains a neural network"], a: 1, why: "Triples share one shape, so new kinds of facts just become new predicates." },
    { q: "Two patterns share the variable <code>?person</code>. What operation is that?", opts: ["A union", "A join", "A sort", "A filter"], a: 1, why: "Shared variables must take the same value in both patterns: that is a join, the basis of multi-hop queries." },
  ]);
})();
