/* Module 3 labs: Turtle studio + bug hunt */
(function () {
  const R = window.MiniRDF;
  const EX = {
    ada: `@prefix ex:   <http://example.org/> .
@prefix foaf: <http://xmlns.com/foaf/0.1/> .
@prefix xsd:  <http://www.w3.org/2001/XMLSchema#> .

ex:ada a foaf:Person ;
    foaf:name "Ada Lovelace"@en ;
    ex:birthDate "1815-12-10"^^xsd:date ;
    ex:wrote ex:NoteG ;
    foaf:knows ex:babbage, ex:faraday .

ex:babbage a foaf:Person ;
    foaf:name "Charles Babbage" ;
    ex:designed ex:AnalyticalEngine .

ex:NoteG ex:describes ex:AnalyticalEngine .
ex:ada ex:address [ ex:city "London" ; ex:country "UK" ] .`,
    schema: `@prefix schema: <https://schema.org/> .
@prefix ex: <http://example.org/> .

ex:headphones a schema:Product ;
    schema:name "Nebula X2 Headphones" ;
    schema:brand ex:acme ;
    schema:offers [
        a schema:Offer ;
        schema:price 129.99 ;
        schema:priceCurrency "EUR"
    ] ;
    schema:aggregateRating [ schema:ratingValue 4.6 ; schema:reviewCount 812 ] .

ex:acme a schema:Organization ; schema:name "ACME Audio" .`,
    wikidata: `@prefix wd:  <http://www.wikidata.org/entity/> .
@prefix wdt: <http://www.wikidata.org/prop/direct/> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .

# Wikidata uses opaque IDs: Q = item, P = property
wd:Q7259 rdfs:label "Ada Lovelace"@en ;
    wdt:P31  wd:Q5 ;        # instance of: human
    wdt:P19  wd:Q84 ;       # place of birth: London
    wdt:P106 wd:Q170790 .   # occupation: mathematician

wd:Q5 rdfs:label "human"@en .
wd:Q84 rdfs:label "London"@en .
wd:Q170790 rdfs:label "mathematician"@en .`,
    me: `@prefix ex:   <http://example.org/> .
@prefix foaf: <http://xmlns.com/foaf/0.1/> .

ex:me a foaf:Person ;
    foaf:name "Your Name" ;
    ex:learning ex:KnowledgeGraphs ;
    foaf:knows ex:friend1 ;
    ex:livesIn [ ex:city "Your City" ] .

# add more triples below: hobbies, skills, projects...
`,
  };
  const P = "@prefix ex: <http://example.org/> .\n\n";
  const STEPS = {
    1: "<http://example.org/ada> <http://example.org/knows> <http://example.org/babbage> .",
    2: P + "ex:ada ex:knows ex:babbage .",
    3: P + 'ex:ada ex:name "Ada Lovelace" .\nex:ada ex:born 1815 .',
    4: P + "ex:ada a ex:Person .",
    5: P + 'ex:ada a ex:Person ;\n       ex:name "Ada Lovelace" ;\n       ex:born 1815 .',
    6: P + "ex:ada ex:knows ex:babbage , ex:faraday .",
    7: P + 'ex:ada ex:address [ ex:city "London" ] .',
  };
  const ta = document.getElementById("ttl");
  const status = document.getElementById("ttlStatus");
  const gv = new GraphView("#ttlGraph", { linkDistance: 100, nodeRadius: 13 });
  let usedTemplate = false;

  function toJSONLD(triples) {
    const subj = new Map();
    for (const [s, p, o] of triples) {
      const sid = s.startsWith("_:") ? s : s.slice(1, -1);
      if (!subj.has(sid)) subj.set(sid, { "@id": sid });
      const node = subj.get(sid);
      const t = R.parseKey(o);
      if (p === R.TYPE) { (node["@type"] = node["@type"] || []).push(t.v); continue; }
      const pk = p.slice(1, -1);
      const val = t.t === "lit" ? Object.assign({ "@value": t.v }, t.lang ? { "@language": t.lang } : t.dt && !t.dt.endsWith("#string") ? { "@type": t.dt } : {}) : { "@id": t.v };
      (node[pk] = node[pk] || []).push(val);
    }
    return JSON.stringify([...subj.values()], null, 2);
  }

  function update() {
    try {
      const { triples, prefixes } = R.parseTurtle(ta.value, R.DEFAULT_PREFIXES);
      const short = (k) => R.label(k, prefixes);
      gv.setData(GraphView.fromTriples(triples, { isLiteral: (o) => o[0] === '"', short, typePredicates: [R.TYPE] }));
      status.className = "output";
      const bn = triples.some((t) => t[0].startsWith("_:") || t[2].startsWith("_:"));
      status.innerHTML = `✅ Parsed <b>${triples.length}</b> triples · ${Object.keys(prefixes).length} prefixes known${bn ? " · contains blank nodes" : ""}`;
      document.getElementById("ntOut").textContent = R.toNTriples(triples);
      document.getElementById("jsonOut").textContent = toJSONLD(triples);
      const knows = triples.some((t) => t[1] === "<http://xmlns.com/foaf/0.1/knows>");
      if (usedTemplate && triples.length >= 8 && knows && bn) KGA.complete("rdf-me");
    } catch (e) {
      status.className = "output err";
      status.textContent = "❌ " + e.message;
    }
  }
  let t;
  ta.addEventListener("input", () => { clearTimeout(t); t = setTimeout(update, 250); });
  ta.addEventListener("keydown", (e) => { if (e.key === "Tab") { e.preventDefault(); document.execCommand("insertText", false, "    "); } });
  document.querySelectorAll("[data-ex]").forEach((b) => b.addEventListener("click", () => { ta.value = EX[b.dataset.ex]; if (b.dataset.ex === "me") usedTemplate = true; update(); }));
  document.querySelectorAll("[data-step]").forEach((b) => b.addEventListener("click", () => {
    ta.value = STEPS[b.dataset.step]; update();
    ta.closest(".lab").scrollIntoView({ behavior: "smooth", block: "start" });
  }));
  ta.value = STEPS[5]; update();

  // Bug hunt
  const bug = document.getElementById("bug"), bugOut = document.getElementById("bugOut");
  function checkBug() {
    try {
      const { triples } = R.parseTurtle(bug.value);
      if (triples.length === 7) { bugOut.className = "output"; bugOut.textContent = "✅ 7 triples. All bugs squashed! 🐛🔨"; KGA.complete("rdf-bug"); }
      else { bugOut.className = "output"; bugOut.textContent = `Parses, but gives ${triples.length} triples (need 7). Did ex:field get both of its values?`; }
    } catch (e) { bugOut.className = "output err"; bugOut.textContent = "❌ " + e.message; }
  }
  bug.addEventListener("input", checkBug); checkBug();

  KGA.quiz("#quiz", [
    { q: "Which RDF term type can <b>never</b> be a subject?", opts: ["IRI", "Blank node", "Literal", "All of them can"], a: 2, why: "In RDF 1.1, literals can only appear in the object position." },
    { q: "In Turtle, what does <code>;</code> do?", opts: ["Ends the document", "Repeats the subject for the next predicate–object pair", "Repeats subject and predicate", "Starts a comment"], a: 1, why: "';' keeps the subject. ',' keeps subject and predicate. '.' ends the statement." },
    { q: "What does <code>ex:ada a foaf:Person .</code> mean?", opts: ["ada has an attribute 'a'", "ada is of type (rdf:type) foaf:Person", "ada is a blank node", "ada knows a person"], a: 1, why: "'a' is Turtle shorthand for rdf:type." },
    { q: "Why are predicates IRIs in RDF?", opts: ["To save space", "So the meaning of a relationship is globally unambiguous across datasets", "Because SPARQL requires URLs to be clickable", "It is optional and rarely done"], a: 1, why: "A shared predicate IRI like foaf:name means the same thing everywhere, so independent datasets merge cleanly." },
    { q: "Which format is JSON with a <code>@context</code>, widely used for schema.org markup?", opts: ["N-Triples", "RDF/XML", "JSON-LD", "Turtle"], a: 2, why: "JSON-LD maps JSON keys to IRIs via @context, and search engines read it from web pages." },
    { q: "How would you attach a confidence score to a single LLM-extracted triple most directly?", opts: ["Put it in the subject IRI", "RDF-star quoted triples (RDF 1.2)", "You can't", "Use a longer literal"], a: 1, why: "RDF-star lets a triple be the subject of another triple: << s p o >> ex:confidence 0.82." },
  ]);
})();
