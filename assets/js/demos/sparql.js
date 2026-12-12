/* Module 4: SPARQL playground */
(function () {
  const R = window.MiniRDF;
  const DATA = `@prefix ex:   <http://example.org/ai#> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .

# ---------- Organizations ----------
ex:OpenAI         a ex:Organization ; rdfs:label "OpenAI" ;          ex:foundedYear 2015 ; ex:basedIn ex:SanFrancisco .
ex:GoogleDeepMind a ex:Organization ; rdfs:label "Google DeepMind" ; ex:foundedYear 2010 ; ex:basedIn ex:London .
ex:Meta           a ex:Organization ; rdfs:label "Meta" ;            ex:foundedYear 2004 ; ex:basedIn ex:MenloPark .
ex:Anthropic      a ex:Organization ; rdfs:label "Anthropic" ;       ex:foundedYear 2021 ; ex:basedIn ex:SanFrancisco .
ex:MistralAI      a ex:Organization ; rdfs:label "Mistral AI" ;      ex:foundedYear 2023 ; ex:basedIn ex:Paris .

ex:SanFrancisco ex:inCountry ex:USA .   ex:MenloPark ex:inCountry ex:USA .
ex:London ex:inCountry ex:UK .          ex:Paris ex:inCountry ex:France .

# ---------- Models ----------
ex:GPT3       a ex:LanguageModel ; rdfs:label "GPT-3" ;       ex:releasedBy ex:OpenAI ;         ex:releaseYear 2020 ; ex:parametersB 175 .
ex:GPT4       a ex:LanguageModel ; rdfs:label "GPT-4" ;       ex:releasedBy ex:OpenAI ;         ex:releaseYear 2023 .
ex:AlphaGo    a ex:GameAI ;        rdfs:label "AlphaGo" ;     ex:releasedBy ex:GoogleDeepMind ; ex:releaseYear 2016 .
ex:AlphaFold2 a ex:ProteinModel ;  rdfs:label "AlphaFold 2" ; ex:releasedBy ex:GoogleDeepMind ; ex:releaseYear 2020 .
ex:Gemini     a ex:LanguageModel ; rdfs:label "Gemini" ;      ex:releasedBy ex:GoogleDeepMind ; ex:releaseYear 2023 .
ex:Llama2     a ex:LanguageModel ; rdfs:label "Llama 2" ;     ex:releasedBy ex:Meta ;           ex:releaseYear 2023 ; ex:parametersB 70 ; ex:openWeights true .
ex:Claude     a ex:LanguageModel ; rdfs:label "Claude" ;      ex:releasedBy ex:Anthropic ;      ex:releaseYear 2023 .
ex:Mistral7B  a ex:LanguageModel ; rdfs:label "Mistral 7B" ;  ex:releasedBy ex:MistralAI ;      ex:releaseYear 2023 ; ex:parametersB 7 ; ex:openWeights true .

# ---------- People ----------
ex:GeoffreyHinton a ex:Person ; rdfs:label "Geoffrey Hinton" ; ex:wonAward ex:TuringAward, ex:NobelPhysics ; ex:advisorOf ex:IlyaSutskever .
ex:YannLeCun      a ex:Person ; rdfs:label "Yann LeCun" ;      ex:wonAward ex:TuringAward .
ex:YoshuaBengio   a ex:Person ; rdfs:label "Yoshua Bengio" ;   ex:wonAward ex:TuringAward .
ex:DemisHassabis  a ex:Person ; rdfs:label "Demis Hassabis" ;  ex:wonAward ex:NobelChemistry ; ex:cofounded ex:GoogleDeepMind .
ex:JohnJumper     a ex:Person ; rdfs:label "John Jumper" ;     ex:wonAward ex:NobelChemistry ; ex:contributedTo ex:AlphaFold2 .
ex:IlyaSutskever  a ex:Person ; rdfs:label "Ilya Sutskever" ;  ex:cofounded ex:OpenAI .
ex:DarioAmodei    a ex:Person ; rdfs:label "Dario Amodei" ;    ex:cofounded ex:Anthropic .
ex:ArthurMensch   a ex:Person ; rdfs:label "Arthur Mensch" ;   ex:cofounded ex:MistralAI .

# ---------- Schema bits ----------
ex:LanguageModel rdfs:subClassOf ex:AIModel .
ex:GameAI        rdfs:subClassOf ex:AIModel .
ex:ProteinModel  rdfs:subClassOf ex:AIModel .
ex:AIModel       rdfs:subClassOf ex:Software .
`;
  const parsed = R.parseTurtle(DATA, R.DEFAULT_PREFIXES);
  const prefixes = Object.assign({}, parsed.prefixes);
  const store = new R.Store(parsed.triples);
  document.getElementById("sqData").textContent = DATA;

  const P = "PREFIX ex: <http://example.org/ai#>\nPREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>\n\n";
  const EXAMPLES = [
    ["👋 First query", "SELECT ?model ?year\nWHERE {\n  ?model ex:releasedBy ex:OpenAI ;\n         ex:releaseYear ?year .\n}"],
    ["🔎 Peek at 10 triples", "SELECT ?s ?p ?o\nWHERE { ?s ?p ?o }\nLIMIT 10"],
    ["🏅 Who won what", "SELECT ?name ?award\nWHERE {\n  ?person a ex:Person ;\n          rdfs:label ?name ;\n          ex:wonAward ?award .\n}\nORDER BY ?name"],
    ["🧩 OPTIONAL", "# everyone, plus their award if any\nSELECT ?name ?award\nWHERE {\n  ?p a ex:Person ; rdfs:label ?name .\n  OPTIONAL { ?p ex:wonAward ?award }\n}"],
    ["🔤 regex FILTER", "SELECT ?label\nWHERE {\n  ?m rdfs:label ?label .\n  FILTER(regex(?label, \"^alpha\", \"i\"))\n}"],
    ["🌍 3-hop join", "# which countries are home to labs that released language models?\nSELECT DISTINCT ?country\nWHERE {\n  ?m a ex:LanguageModel ;\n     ex:releasedBy ?org .\n  ?org ex:basedIn ?city .\n  ?city ex:inCountry ?country .\n}"],
    ["🪜 Property path", "# every superclass of LanguageModel, any depth\nSELECT ?super\nWHERE { ex:LanguageModel rdfs:subClassOf+ ?super }"],
    ["📊 GROUP BY", "SELECT ?year (COUNT(?m) AS ?models)\nWHERE { ?m ex:releaseYear ?year }\nGROUP BY ?year\nORDER BY ?year"],
    ["❓ ASK", "# did Hinton win a Turing Award?\nASK { ex:GeoffreyHinton ex:wonAward ex:TuringAward }"],
  ];
  const ta = document.getElementById("sq");
  const exWrap = document.getElementById("sqExamples");
  EXAMPLES.forEach(([name, q]) => {
    const b = document.createElement("button"); b.className = "chip"; b.textContent = name;
    b.addEventListener("click", () => { ta.value = P + q; run(); });
    exWrap.appendChild(b);
  });
  ta.value = P + EXAMPLES[0][1];

  const gv = new GraphView("#sqGraph", { linkDistance: 110, nodeRadius: 12, hint: "matched triples · drag to explore" });
  const short = (k) => R.label(k, prefixes);

  // challenge reference answers (set of rows, values as keys; order of columns ignored)
  const CH = {
    "sq-1": ["SELECT ?m WHERE { ?m ex:releasedBy ex:OpenAI }", "SELECT ?l WHERE { ?m ex:releasedBy ex:OpenAI ; rdfs:label ?l }"],
    "sq-2": ["SELECT ?m ?y WHERE { ?m ex:releaseYear ?y FILTER(?y >= 2020) }", "SELECT ?l ?y WHERE { ?m ex:releaseYear ?y ; rdfs:label ?l FILTER(?y >= 2020) }"],
    "sq-3": ["SELECT DISTINCT ?p WHERE { ?p ex:cofounded ?o . ?m ex:releasedBy ?o ; a ex:LanguageModel }", "SELECT DISTINCT ?n WHERE { ?p ex:cofounded ?o ; rdfs:label ?n . ?m ex:releasedBy ?o ; a ex:LanguageModel }"],
    "sq-4": ["SELECT ?o (COUNT(?m) AS ?c) WHERE { ?m ex:releasedBy ?o } GROUP BY ?o", "SELECT ?l (COUNT(?m) AS ?c) WHERE { ?m ex:releasedBy ?o . ?o rdfs:label ?l } GROUP BY ?l"],
  };
  const sig = (res) => res.rows.map((r) => res.vars.map((v) => { const t = R.parseKey(r[v]); return t ? String(t.v) : ""; }).sort().join("|")).sort().join("\n");
  const CHSIG = {};
  for (const id in CH) CHSIG[id] = CH[id].map((q) => sig(R.query(P + q, store)));

  function run() {
    const out = document.getElementById("sqOut");
    const t0 = performance.now();
    try {
      const res = R.query(ta.value, store);
      const ms = (performance.now() - t0).toFixed(1);
      document.getElementById("sqTime").textContent = res.type === "ASK" ? `${ms} ms` : `${res.rows.length} row(s) · ${ms} ms`;
      out.className = "output";
      let used = [];
      if (res.type === "ASK") {
        out.innerHTML = `<div style="font-size:2rem;text-align:center;margin-top:2rem">${res.answer ? "✅ true" : "❌ false"}</div>`;
      } else if (!res.rows.length) {
        out.textContent = "No results. Remember: no results ≠ false (open world!). Check IRIs and spelling: names are case-sensitive.";
      } else {
        out.innerHTML = `<table class="result-table"><tr>${res.vars.map((v) => `<th>${v}</th>`).join("")}</tr>${res.rows.map((r) => `<tr>${res.vars.map((v) => `<td>${KGA.escapeHTML(r[v] ? R.compact(r[v], res.prefixes) : "")}</td>`).join("")}</tr>`).join("")}</table>`;
        used = [...new Set(res.rows.flatMap((r) => r.__t))];
      }
      if (res.type === "ASK") { const r2 = R.query(ta.value.replace(/\bASK\b/i, "SELECT *"), store); used = [...new Set(r2.rows.flatMap((r) => r.__t))]; }
      const sub = used.slice(0, 120).map((i) => store.triples[i]);
      gv.setData(GraphView.fromTriples(sub, { isLiteral: (o) => o[0] === '"', short, typePredicates: [R.TYPE], uniqueLiterals: false }));
      if (res.type === "SELECT") {
        const s = sig(res);
        for (const id in CHSIG) if (CHSIG[id].includes(s)) KGA.complete(id);
      }
    } catch (e) {
      out.className = "output err";
      out.textContent = "❌ " + e.message;
      document.getElementById("sqTime").textContent = "";
    }
  }
  document.getElementById("sqRun").addEventListener("click", run);
  ta.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); run(); }
    if (e.key === "Tab") { e.preventDefault(); document.execCommand("insertText", false, "  "); }
  });
  run();

  KGA.quiz("#quiz", [
    { q: "What does a variable shared by two triple patterns do?", opts: ["Nothing special", "Acts as a join: both must bind to the same value", "Creates a UNION", "Makes the pattern optional"], a: 1, why: "Shared variables are how SPARQL joins patterns." },
    { q: "You want all people, and their award only if they have one. Use…", opts: ["FILTER", "UNION", "OPTIONAL", "DISTINCT"], a: 2, why: "OPTIONAL is a left join: solutions survive even when the optional part has no match." },
    { q: "<code>?c rdfs:subClassOf* ex:AIModel</code> matches…", opts: ["Only direct subclasses", "AIModel itself and all its subclasses at any depth", "Only AIModel", "Superclasses of AIModel"], a: 1, why: "'*' means zero or more hops, so it includes AIModel (zero hops) plus every descendant class." },
    { q: "Which clause is required when you SELECT ?org together with COUNT(?m)?", opts: ["ORDER BY ?org", "GROUP BY ?org", "LIMIT", "OPTIONAL"], a: 1, why: "Non-aggregated variables in SELECT must appear in GROUP BY." },
    { q: "Your query returns no rows. In RDF's open world, that means…", opts: ["The statement is definitely false", "The graph has no matching data: it may be unknown", "The query engine crashed", "You need a CONSTRUCT"], a: 1, why: "Under the open world assumption, missing facts are unknown, not false." },
    { q: "What returns just <code>true</code> or <code>false</code>?", opts: ["SELECT", "CONSTRUCT", "ASK", "DESCRIBE"], a: 2, why: "ASK checks whether the pattern has at least one match." },
  ]);
})();
