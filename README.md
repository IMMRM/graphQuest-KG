# Graph Quest: Knowledge Graphs & Graph Engineering for AI

A free, interactive, static course that takes learners from **graph basics** to **GraphRAG, GNNs and agents with graph memory**.
Plain HTML, CSS and vanilla JavaScript. No framework, no build step, no backend: it runs anywhere, including GitHub Pages.

**🌐 Live site: [immrm.github.io/graphQuest-KG](https://immrm.github.io/graphQuest-KG/)**

## What's inside

| # | Module | Hands-on lab |
|---|--------|--------------|
| 1 | Graph Basics | Graph sandbox (live adjacency list/matrix), BFS vs DFS race |
| 2 | Knowledge Graphs 101 | Triple forge, pattern-matching queries |
| 3 | RDF & Linked Data | Turtle studio (live parser → graph, N-Triples, JSON-LD), bug hunt |
| 4 | SPARQL Playground | In-browser SPARQL engine (FILTER, OPTIONAL, UNION, GROUP BY, property paths) |
| 5 | Ontologies, RDFS & OWL | Forward-chaining reasoner with proofs, SHACL validator |
| 6 | Property Graphs & Cypher | In-browser Cypher engine (MATCH, var-length paths, aggregates, CREATE) |
| 7 | Graph Algorithms | Degree, betweenness, animated PageRank, communities, Dijkstra |
| 8 | Building KGs with LLMs | Text → KG pipeline (NER, coreference, relations, validation) |
| 9 | Entity Resolution | Similarity, blocking, threshold tuning with live precision/recall/F1 |
| 10 | Graph Embeddings & GNNs | Live TransE training + link prediction, message passing, node2vec walks |
| 11 | RAG & GraphRAG | Vector RAG vs GraphRAG arena (multi-hop, aggregation, global search) |
| 12 | Agents with Graph Memory | Chat agent with a temporal (bi-temporal) memory graph |
| 13 | Production & Capstone | Reference architecture, design-review game, skills checklist, final quiz |

Plus: XP, levels and badges (stored in `localStorage`), quizzes, a searchable glossary with hover definitions, a printable cheat sheet, light/dark theme.

## Run locally

Any static server works:

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

## Deploy to GitHub Pages

1. Push this folder to a GitHub repository (the files at the repo root).
2. Repository → **Settings → Pages** → *Build and deployment* → Source: **Deploy from a branch**, Branch: `main`, folder `/ (root)`.
3. Your site appears at `https://<user>.github.io/<repo>/` within a minute or two.

The `.nojekyll` file tells Pages to serve files as-is.

## Project structure

```
index.html            Home: curriculum map, tracks, progress & badges
glossary.html         Searchable glossary
cheatsheet.html       Turtle / SPARQL / Cypher / OWL / SHACL / algorithms cheat sheet
learn/*.html          The 13 modules
assets/css/style.css  Design system (dark + light themes)
assets/js/core.js     Navigation, XP/levels/badges, quizzes, challenges, tooltips
assets/js/graphview.js  Dependency-free force-directed SVG graph renderer
assets/js/rdf.js      Mini Turtle parser + SPARQL engine
assets/js/cypher.js   Mini Cypher engine over an in-memory property graph
assets/js/glossary.js Glossary data
assets/js/demos/*.js  One file per module lab
```

## Notes

- The SPARQL and Cypher engines are teaching-sized subsets, not full implementations.
- The LLM-extraction, GraphRAG and agent-memory labs run offline using deterministic stand-ins (patterns, TF-IDF), and say so on the page. The prompts and JSON shown are what you would use with a real model.
