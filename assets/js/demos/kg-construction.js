/* Module 8: text → KG pipeline (rule-based stand-in for an LLM extractor) */
(function () {
  const SAMPLES = {
    ai: "Demis Hassabis co-founded DeepMind in 2010. The company is based in London. Google acquired DeepMind in 2014. DeepMind developed AlphaGo and AlphaFold. Geoffrey Hinton was born in London. He studied at Cambridge University. OpenAI was founded by Sam Altman and Ilya Sutskever. It released ChatGPT in 2022. Microsoft invested in OpenAI.",
    startup: "Lena Ortiz and Raj Patel founded Quiverly Labs in 2021. The startup is headquartered in Toronto. Lena Ortiz is the CEO of Quiverly Labs. Raj Patel studied at University of Waterloo. Quiverly Labs released Inkwell in 2023. Northwind Ventures invested in Quiverly Labs. Maya Chen joined Quiverly Labs. She was born in Seattle.",
    tricky: "Mara Lind founded Vexo in 2019. She was born in Oslo. The company is based in Berlin. It developed Wisp. Jon Berg joined Vexo. He studied at Oslo University. Later, Berlin acquired Wisp.",
  };
  const PLACES = new Set(["London", "Paris", "Berlin", "Oslo", "Tokyo", "San Francisco", "New York", "Montreal", "Toronto", "Seattle", "Mountain View", "Menlo Park", "Zurich", "Beijing", "India", "USA", "UK", "France", "Germany", "Canada", "China", "Japan", "Boston", "Dublin", "Amsterdam", "Bangalore", "Singapore", "Sydney", "Madrid", "Rome", "Stockholm", "Helsinki", "Warsaw", "Austin", "Chicago", "Los Angeles"]);
  const ORGS = new Set(["Google", "OpenAI", "DeepMind", "Microsoft", "Meta", "Anthropic", "Apple", "Amazon", "IBM", "Nvidia", "Mistral", "Tesla", "Netflix", "Hugging Face", "Stanford", "MIT", "Oxford", "Cambridge"]);
  const ORG_SUFFIX = /\b(Inc|Corp|Corporation|Labs?|AI|Technologies|University|Institute|Research|Systems|Ventures|Capital|Group|College|Foundation|Company|Ltd|GmbH)\b|^University\b/;
  const PRODUCTS = new Set(["AlphaGo", "AlphaFold", "ChatGPT", "GPT-4", "Gemini", "Claude", "Llama", "BERT", "TensorFlow", "PyTorch", "Copilot", "Siri", "Alexa"]);
  const STOP = /^(The|In|A|An|Later|Then|After|Today|Meanwhile|Also|However|Finally|Soon|She|He|It|They|This|That|Its|Their|His|Her)\s+/;
  const PRONOUN_ONLY = /^(She|He|It|They|This|That)$/;

  const CAP = "([A-Z][\\w\\-]*(?: (?:[A-Z0-9][\\w\\-\\.]*|of|de|for|&))*)";
  const LIST = `(${CAP.slice(1, -1)}(?:(?:, and |, | and )${CAP.slice(1, -1)})*)`;
  const RULES = [
    { rel: "FOUNDED", re: new RegExp(`${LIST} (?:co-?founded|founded|started) ${CAP}`), s: 1, o: 2 },
    { rel: "FOUNDED", re: new RegExp(`${CAP} was (?:co-?)?founded by ${LIST}`), s: 2, o: 1 },
    { rel: "ACQUIRED", re: new RegExp(`${CAP} (?:acquired|bought|purchased) ${CAP}`), s: 1, o: 2 },
    { rel: "ACQUIRED", re: new RegExp(`${CAP} was (?:acquired|bought) by ${CAP}`), s: 2, o: 1 },
    { rel: "DEVELOPED", re: new RegExp(`${CAP} (?:developed|released|built|created|launched|introduced) ${LIST}`), s: 1, o: 2 },
    { rel: "WORKS_AT", re: new RegExp(`${CAP} (?:works at|works for|joined|is employed by) ${CAP}`), s: 1, o: 2 },
    { rel: "WORKS_AT", re: new RegExp(`${CAP} is (?:the|a|an) ([a-zA-Z ]+?) (?:of|at) ${CAP}`), s: 1, o: 3, role: 2 },
    { rel: "LOCATED_IN", re: new RegExp(`${CAP} (?:is|was) (?:based|headquartered|located) in ${CAP}`), s: 1, o: 2 },
    { rel: "BORN_IN", re: new RegExp(`${CAP} was born in ${CAP}`), s: 1, o: 2 },
    { rel: "INVESTED_IN", re: new RegExp(`${CAP} invested (?:[^.]*? )?in ${CAP}`), s: 1, o: 2 },
    { rel: "STUDIED_AT", re: new RegExp(`${CAP} (?:studied at|graduated from|attended) ${CAP}`), s: 1, o: 2 },
  ];
  const SCHEMA = {
    FOUNDED: [["PERSON", "ORG"], ["ORG"]], ACQUIRED: [["ORG"], ["ORG", "PRODUCT"]], DEVELOPED: [["ORG", "PERSON"], ["PRODUCT"]],
    WORKS_AT: [["PERSON"], ["ORG"]], LOCATED_IN: [["ORG"], ["PLACE"]], BORN_IN: [["PERSON"], ["PLACE"]], INVESTED_IN: [["PERSON", "ORG"], ["ORG"]], STUDIED_AT: [["PERSON"], ["ORG"]],
  };
  const SLOT_DEFAULT = { FOUNDED: ["PERSON", "ORG"], ACQUIRED: ["ORG", "ORG"], DEVELOPED: ["ORG", "PRODUCT"], WORKS_AT: ["PERSON", "ORG"], LOCATED_IN: ["ORG", "PLACE"], BORN_IN: ["PERSON", "PLACE"], INVESTED_IN: ["ORG", "ORG"], STUDIED_AT: ["PERSON", "ORG"] };
  const COLORS = { PERSON: "#f472b6", ORG: "#5eead4", PLACE: "#fbbf24", PRODUCT: "#a78bfa" };

  const clean = (e) => { let x = e.trim(); while (STOP.test(x)) x = x.replace(STOP, ""); return x.replace(/[.,]$/, ""); };
  const splitList = (s) => s.split(/, and |, | and /).map(clean).filter(Boolean);
  function guessType(name) {
    if (PLACES.has(name)) return "PLACE";
    if (PRODUCTS.has(name)) return "PRODUCT";
    if (ORGS.has(name) || ORG_SUFFIX.test(name)) return "ORG";
    if (/\d/.test(name)) return "PRODUCT";
    return null;
  }

  function extract(text, { coref = true } = {}) {
    const sentences = text.replace(/\s+/g, " ").trim().split(/(?<=[.!?])\s+(?=[A-Z])/).filter(Boolean);
    const types = new Map(); // entity → type
    const log = [], triples = [], corefs = [];
    let lastPerson = null, lastOrg = null;
    const setType = (n, t) => { if (!types.has(n)) types.set(n, guessType(n) || t); return types.get(n); };
    sentences.forEach((orig, si) => {
      let s = orig;
      if (coref) {
        const m = s.match(/^(She|He)\b/);
        if (m && lastPerson) { s = s.replace(/^(She|He)\b/, lastPerson); corefs.push({ si, from: m[1], to: lastPerson }); }
        const m2 = s.match(/^(It|The company|The startup|The lab|The firm)\b/);
        if (m2 && lastOrg) { s = s.replace(/^(It|The company|The startup|The lab|The firm)\b/, lastOrg); corefs.push({ si, from: m2[1], to: lastOrg }); }
      }
      log.push(`S${si + 1}: ${s}`);
      for (const r of RULES) {
        const m = s.match(r.re);
        if (!m) continue;
        const subs = splitList(m[r.s]).filter((x) => !PRONOUN_ONLY.test(x));
        const objs = splitList(m[r.o]).filter((x) => !PRONOUN_ONLY.test(x));
        for (const a of subs) for (const b of objs) {
          if (!a || !b || a === b) continue;
          const [ts, to] = SLOT_DEFAULT[r.rel];
          const sT = setType(a, ts), oT = setType(b, to);
          triples.push({ s: a, p: r.rel, o: b, sT, oT, si, evidence: orig, conf: corefs.some((c) => c.si === si) ? 0.78 : 0.92 });
          if (sT === "PERSON") lastPerson = a; if (sT === "ORG") lastOrg = a;
          if (oT === "ORG" && r.rel !== "STUDIED_AT" && r.rel !== "INVESTED_IN") lastOrg = lastOrg || b;
          if (r.rel === "FOUNDED" || r.rel === "WORKS_AT") lastOrg = b;
          if (r.role) triples.push({ s: a, p: "role", o: `"${m[r.role].trim()}"`, sT, oT: "LITERAL", si, evidence: orig, conf: 0.9, literal: true });
          const yr = s.match(/\bin (\d{4})\b/);
          if (yr && (r.rel === "FOUNDED" || r.rel === "DEVELOPED" || r.rel === "ACQUIRED")) {
            const prop = r.rel === "FOUNDED" ? "foundedYear" : r.rel === "DEVELOPED" ? "releaseYear" : "acquiredYear";
            if (!triples.some((t) => t.s === b && t.p === prop)) triples.push({ s: b, p: prop, o: yr[1], sT: oT, oT: "LITERAL", si, evidence: orig, conf: 0.9, literal: true });
          }
        }
        break;
      }
    });
    // re-type with final knowledge
    triples.forEach((t) => { t.sT = types.get(t.s) || t.sT; if (!t.literal) t.oT = types.get(t.o) || t.oT; });
    // validation
    triples.forEach((t) => {
      if (t.literal) { t.valid = true; return; }
      const sig = SCHEMA[t.p];
      t.valid = sig[0].includes(t.sT) && sig[1].includes(t.oT);
      if (!t.valid) t.reason = `${t.p} expects ${sig[0].join("|")} → ${sig[1].join("|")}, got ${t.sT} → ${t.oT}`;
    });
    return { sentences, triples, types, corefs, log };
  }

  const ta = document.getElementById("kcText");
  ta.value = SAMPLES.ai;
  let currentSample = "ai";
  document.querySelectorAll("[data-txt]").forEach((b) => b.addEventListener("click", () => { ta.value = SAMPLES[b.dataset.txt]; currentSample = b.dataset.txt; run(); }));
  ta.addEventListener("input", () => (currentSample = null));
  const gv = new GraphView("#kcGraph", { linkDistance: 110, nodeRadius: 13 });
  let timer = null;
  const corefRuns = {};

  function annotate(res) {
    let html = KGA.escapeHTML(ta.value);
    const ents = [...res.types.entries()].sort((a, b) => b[0].length - a[0].length);
    const placeholders = [];
    ents.forEach(([name, type], i) => {
      const re = new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "g");
      html = html.replace(re, () => { placeholders.push(`<span class="ent ent-${type}">${KGA.escapeHTML(name)}<small>${type}</small></span>`); return `\u0000${placeholders.length - 1}\u0000`; });
    });
    html = html.replace(/\b(1[89]\d\d|20\d\d)\b/g, '<span class="ent ent-DATE">$1<small>date</small></span>');
    html = html.replace(/\u0000(\d+)\u0000/g, (_, i) => placeholders[+i]);
    res.corefs.forEach((c) => { html = html.replace(new RegExp(`(^|[.!?] )(${c.from})\\b`), `$1<span class="ent" style="outline:1px dashed var(--accent-2)" title="resolved to ${KGA.escapeHTML(c.to)}">${c.from}<small>→ ${KGA.escapeHTML(c.to)}</small></span>`); });
    return html;
  }

  function run() {
    clearInterval(timer);
    const coref = document.getElementById("kcCoref").checked, validate = document.getElementById("kcValidate").checked;
    const res = extract(ta.value, { coref });
    const steps = document.querySelectorAll("#kcSteps .step");
    steps.forEach((s) => s.classList.remove("active", "done"));
    const keep = res.triples.filter((t) => !validate || t.valid);
    const speed = 950 - +document.getElementById("kcSpeed").value;
    const logEl = document.getElementById("kcLog");
    const logLines = [];
    const actions = [
      () => { logLines.push(`✂️ Split into ${res.sentences.length} sentences (our "chunks").`); },
      () => { logLines.push(coref ? `🔁 Resolved ${res.corefs.length} pronoun(s): ${res.corefs.map((c) => `"${c.from}" → ${c.to}`).join(", ") || "none"}` : "🔁 Coreference skipped (pronouns stay unresolved)."); },
      () => { document.getElementById("kcNer").innerHTML = annotate(res); logLines.push(`🏷️ Found ${res.types.size} entities: ${[...res.types].map(([n, t]) => `${n} (${t})`).join(", ")}`); },
      () => {
        logLines.push(`🔗 Extracted ${res.triples.length} candidate triples.`);
        document.getElementById("kcJson").textContent = JSON.stringify({ triples: res.triples.map((t) => ({ subject: { name: t.s, type: t.sT }, relation: t.p, object: t.literal ? t.o.replace(/"/g, "") : { name: t.o, type: t.oT }, evidence: t.evidence, confidence: t.conf })) }, null, 2);
      },
      () => {
        const bad = res.triples.filter((t) => !t.valid);
        logLines.push(validate ? `✅ Schema validation: ${res.triples.length - bad.length} valid, ${bad.length} rejected${bad.length ? ":\n   ❌ " + bad.map((t) => `(${t.s}, ${t.p}, ${t.o}) · ${t.reason}`).join("\n   ❌ ") : ""}` : `⚠️ Validation off: ${bad.length} invalid triple(s) will be loaded.`);
      },
      () => {
        const nodes = new Map(), edges = [];
        keep.forEach((t, i) => {
          if (!nodes.has(t.s)) nodes.set(t.s, { id: t.s, color: COLORS[t.sT] || "#94a3b8", title: `${t.s} (${t.sT})` });
          const oid = t.literal ? t.o + "#" + i : t.o;
          if (!nodes.has(oid)) nodes.set(oid, t.literal ? { id: oid, label: t.o.replace(/"/g, ""), shape: "rect", color: "#94a3b8" } : { id: oid, color: COLORS[t.oT] || "#94a3b8", title: `${t.o} (${t.oT})` });
          edges.push({ source: t.s, target: oid, label: t.p, color: t.valid ? undefined : "#f87171" });
        });
        gv.setData({ nodes: [...nodes.values()], edges });
        logLines.push(`🗄️ Loaded ${keep.length} triples into the graph, each with its evidence sentence as provenance.`);
        KGA.complete("kc-run");
        if (!currentSample && Object.values(SAMPLES).every((s) => s.trim() !== ta.value.trim()) && keep.filter((t) => t.valid && !t.literal).length >= 4) KGA.complete("kc-own");
        if (currentSample === "tricky") { corefRuns[coref] = keep.length; if (corefRuns.true != null && corefRuns.false != null && corefRuns.true !== corefRuns.false) KGA.complete("kc-coref"); }
      },
    ];
    document.getElementById("kcPrompt").textContent = `SYSTEM: Extract knowledge graph triples.
Entity types: Person, Organization, Place, Product
Relations: ${Object.entries(SCHEMA).map(([k, [a, b]]) => `${k} (${a.join("|")} → ${b.join("|")})`).join(", ")}
Return JSON: {"triples":[{"subject":{"name","type"},"relation","object":{"name","type"},"evidence","confidence"}]}
Rules: only listed relations · resolve pronouns · quote evidence · no outside knowledge.

USER: ${ta.value}`;
    let i = 0;
    const tick = () => {
      if (i > 0) steps[i - 1].classList.replace("active", "done");
      if (i >= actions.length) { clearInterval(timer); return; }
      steps[i].classList.add("active");
      actions[i]();
      logEl.textContent = logLines.join("\n");
      i++;
    };
    tick();
    timer = setInterval(tick, Math.max(60, speed));
  }
  document.getElementById("kcRun").addEventListener("click", run);
  run();

  KGA.quiz("#quiz", [
    { q: "What does coreference resolution do?", opts: ["Finds entity types", "Links pronouns and aliases ('she', 'the company') to the entity they refer to", "Removes duplicate documents", "Embeds sentences"], a: 1, why: "Without it, facts stated with pronouns are lost or attached to the wrong node." },
    { q: "Why give the LLM a list of allowed relations?", opts: ["To make the prompt longer", "To prevent schema drift from invented predicates and keep the graph queryable", "Because LLMs can't output JSON otherwise", "It speeds up inference"], a: 1, why: "Schema-guided extraction keeps predicates consistent so queries keep working." },
    { q: "Asking the model to return the supporting sentence for each triple gives you…", opts: ["Provenance", "Embeddings", "Communities", "Coreference"], a: 0, why: "Evidence spans let you trace, audit and cite every fact." },
    { q: "The LLM outputs <code>(London, ACQUIRED, Wisp)</code> where London is a Place. Best action?", opts: ["Load it anyway", "Reject or flag it during type validation", "Rename London", "Delete the document"], a: 1, why: "Type/shape validation catches impossible triples before they pollute the graph." },
    { q: "A 'gleaning' pass means…", opts: ["Deleting low-confidence triples", "Asking the model again whether it missed any entities or relations", "Compressing the graph", "Training a new model"], a: 1, why: "Extra passes improve recall; Microsoft GraphRAG uses this technique." },
    { q: "Which is a good use of smaller, cheaper models in KG construction?", opts: ["Nothing: always use the largest model", "High-volume NER or extraction where the schema is fixed", "Writing the ontology", "Running SPARQL"], a: 1, why: "Fast models (or fine-tuned/distilled extractors) handle volume; large LLMs handle hard cases." },
  ]);
})();
