/* ==========================================================
   Graph Quest core: navigation, progress/XP, quizzes,
   challenges, glossary tooltips, toasts and confetti.
   ========================================================== */
(function () {
  const ROOT = document.body.dataset.root || "./";
  const STORE_KEY = "graphquest.v1";

  const MODULES = [
    { id: "graph-basics", short: "Graph Basics", n: 1, emoji: "🔵", title: "Graph Basics", sub: "Nodes, edges, paths and why graphs rule", level: "beginner", mins: 20 },
    { id: "kg-101", short: "KG 101", n: 2, emoji: "🧠", title: "Knowledge Graphs 101", sub: "Triples, entities, relations and the KG mindset", level: "beginner", mins: 20 },
    { id: "rdf", short: "RDF", n: 3, emoji: "🔗", title: "RDF & Linked Data", sub: "IRIs, Turtle, namespaces and the semantic web", level: "beginner", mins: 25 },
    { id: "sparql", short: "SPARQL", n: 4, emoji: "🔍", title: "SPARQL Playground", sub: "Query triples with patterns, filters and joins", level: "beginner", mins: 30 },
    { id: "ontologies", short: "Ontologies & OWL", n: 5, emoji: "🏛️", title: "Ontologies, RDFS & OWL", sub: "Schemas, inference, reasoners and SHACL", level: "intermediate", mins: 30 },
    { id: "property-graphs", short: "Property Graphs", n: 6, emoji: "⚡", title: "Property Graphs & Cypher", sub: "Labels, properties, MATCH and GQL", level: "intermediate", mins: 30 },
    { id: "algorithms", short: "Algorithms", n: 7, emoji: "🧮", title: "Graph Algorithms", sub: "Shortest paths, PageRank, centrality, communities", level: "intermediate", mins: 25 },
    { id: "kg-construction", short: "KG Construction", n: 8, emoji: "🏗️", title: "Building KGs with LLMs", sub: "NER, relation extraction and schema-guided prompts", level: "intermediate", mins: 30 },
    { id: "entity-resolution", short: "Entity Resolution", n: 9, emoji: "🪞", title: "Entity Resolution", sub: "Blocking, similarity, clustering and merging", level: "intermediate", mins: 25 },
    { id: "embeddings", short: "Embeddings & GNNs", n: 10, emoji: "🌌", title: "Graph Embeddings & GNNs", sub: "TransE, node2vec, message passing, link prediction", level: "advanced", mins: 35 },
    { id: "graphrag", short: "GraphRAG", n: 11, emoji: "📚", title: "RAG & GraphRAG", sub: "Vector RAG vs graph retrieval, local & global search", level: "advanced", mins: 35 },
    { id: "agent-memory", short: "Agent Memory", n: 12, emoji: "🤖", title: "Agents with Graph Memory", sub: "Temporal KGs, tool use and memory that reasons", level: "advanced", mins: 30 },
    { id: "production", short: "Production", n: 13, emoji: "🚀", title: "Production & Capstone", sub: "Graph DBs, scaling, evaluation and your portfolio", level: "advanced", mins: 30 },
  ];
  const PREREQS = [
    ["graph-basics", "kg-101"], ["kg-101", "rdf"], ["rdf", "sparql"], ["rdf", "ontologies"], ["kg-101", "property-graphs"],
    ["graph-basics", "algorithms"], ["property-graphs", "algorithms"], ["kg-101", "kg-construction"], ["ontologies", "kg-construction"],
    ["kg-construction", "entity-resolution"], ["algorithms", "embeddings"], ["kg-construction", "graphrag"], ["embeddings", "graphrag"],
    ["property-graphs", "graphrag"], ["sparql", "graphrag"], ["graphrag", "agent-memory"], ["agent-memory", "production"], ["entity-resolution", "production"],
  ];
  const LEVELS = ["Node Novice", "Edge Explorer", "Triple Tamer", "Query Wizard", "Ontology Architect", "Graph Engineer", "GraphRAG Guru", "Knowledge Grandmaster"];
  const XP_PER_LEVEL = 200;

  const BADGES = [
    { id: "first-node", ico: "🌱", name: "First Node", desc: "Earn your first XP", test: (s) => s.xp > 0 },
    { id: "first-module", ico: "🎓", name: "Graduate", desc: "Complete any module", test: (s) => Object.keys(s.done).length >= 1 },
    { id: "beginner", ico: "🟢", name: "Foundations", desc: "Finish all beginner modules", test: (s) => MODULES.filter((m) => m.level === "beginner").every((m) => s.done[m.id]) },
    { id: "intermediate", ico: "🟡", name: "Practitioner", desc: "Finish all intermediate modules", test: (s) => MODULES.filter((m) => m.level === "intermediate").every((m) => s.done[m.id]) },
    { id: "advanced", ico: "🔴", name: "Graph Engineer", desc: "Finish all advanced modules", test: (s) => MODULES.filter((m) => m.level === "advanced").every((m) => s.done[m.id]) },
    { id: "quiz-ace", ico: "💯", name: "Quiz Ace", desc: "Score 100% on a quiz", test: (s) => Object.values(s.quiz).some((v) => v >= 1) },
    { id: "sparql", short: "SPARQL", ico: "🔍", name: "SPARQL Sleuth", desc: "Solve every SPARQL challenge", test: (s) => ["sq-1", "sq-2", "sq-3", "sq-4"].every((c) => s.ch[c]) },
    { id: "cypher", ico: "⚡", name: "Cypher Hacker", desc: "Solve every Cypher challenge", test: (s) => ["cy-1", "cy-2", "cy-3", "cy-4"].every((c) => s.ch[c]) },
    { id: "reasoner", ico: "🧙", name: "Reasoner", desc: "Run the OWL reasoner", test: (s) => s.ch["on-reason"] },
    { id: "builder", ico: "🏗️", name: "Graph Builder", desc: "Build a KG from your own text", test: (s) => s.ch["kc-own"] },
    { id: "challenger", ico: "🏆", name: "Challenger", desc: "Complete 15 lab challenges", test: (s) => Object.keys(s.ch).length >= 15 },
    { id: "grandmaster", ico: "👑", name: "Grandmaster", desc: "Complete all 13 modules", test: (s) => MODULES.every((m) => s.done[m.id]) },
  ];

  /* ---------- state ---------- */
  function load() {
    try { return Object.assign({ xp: 0, done: {}, quiz: {}, ch: {}, qa: {}, badges: [] }, JSON.parse(localStorage.getItem(STORE_KEY) || "{}")); }
    catch (e) { return { xp: 0, done: {}, quiz: {}, ch: {}, qa: {}, badges: [] }; }
  }
  let state = load();
  function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) {} renderXP(); checkBadges(); }
  function levelInfo(xp) {
    const lvl = Math.floor(xp / XP_PER_LEVEL);
    return { lvl: lvl + 1, title: LEVELS[Math.min(lvl, LEVELS.length - 1)], into: xp % XP_PER_LEVEL, pct: ((xp % XP_PER_LEVEL) / XP_PER_LEVEL) * 100 };
  }
  function addXP(n, why) {
    const before = levelInfo(state.xp).lvl;
    state.xp += n;
    save();
    toast(`+${n} XP${why ? " · " + why : ""}`);
    const after = levelInfo(state.xp);
    if (after.lvl > before) { toast(`⬆️ Level ${after.lvl}: ${after.title}!`); confetti(); }
  }
  function checkBadges() {
    for (const b of BADGES) {
      if (!state.badges.includes(b.id) && b.test(state)) {
        state.badges.push(b.id);
        try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) {}
        toast(`${b.ico} Badge unlocked: <b>${b.name}</b>`);
      }
    }
  }

  /* ---------- UI helpers ---------- */
  let toastWrap;
  function toast(html) {
    if (!toastWrap) { toastWrap = document.createElement("div"); toastWrap.className = "toast-wrap"; toastWrap.setAttribute("aria-live", "polite"); document.body.appendChild(toastWrap); }
    const t = document.createElement("div"); t.className = "toast"; t.innerHTML = html;
    toastWrap.appendChild(t);
    setTimeout(() => { t.style.transition = "opacity .4s"; t.style.opacity = "0"; setTimeout(() => t.remove(), 400); }, 2600);
  }

  function confetti() {
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const c = document.createElement("canvas"); c.className = "confetti";
    c.width = innerWidth; c.height = innerHeight; document.body.appendChild(c);
    const ctx = c.getContext("2d");
    const cols = ["#5eead4", "#a78bfa", "#fbbf24", "#f472b6", "#60a5fa", "#4ade80"];
    const ps = Array.from({ length: 140 }, () => ({ x: innerWidth / 2 + (Math.random() - 0.5) * 200, y: innerHeight * 0.35, vx: (Math.random() - 0.5) * 14, vy: Math.random() * -14 - 4, s: Math.random() * 6 + 4, c: cols[(Math.random() * cols.length) | 0], r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3, shape: Math.random() < 0.5 }));
    let f = 0;
    (function draw() {
      ctx.clearRect(0, 0, c.width, c.height);
      for (const p of ps) {
        p.vy += 0.35; p.x += p.vx; p.y += p.vy; p.vx *= 0.99; p.r += p.vr;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c;
        if (p.shape) ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); else { ctx.beginPath(); ctx.arc(0, 0, p.s / 2.5, 0, 7); ctx.fill(); }
        ctx.restore();
      }
      if (++f < 150) requestAnimationFrame(draw); else c.remove();
    })();
  }

  function escapeHTML(s) { return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }

  /* ---------- theme ---------- */
  function applyTheme(t) { document.documentElement.setAttribute("data-theme", t); try { localStorage.setItem("graphquest.theme", t); } catch (e) {} }
  (function () { let t = null; try { t = localStorage.getItem("graphquest.theme"); } catch (e) {} if (t) applyTheme(t); })();

  /* ---------- top bar ---------- */
  const LOGO = `<svg class="brand-logo" viewBox="0 0 32 32" aria-hidden="true"><defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5eead4"/><stop offset="1" stop-color="#a78bfa"/></linearGradient></defs><g stroke="url(#lg)" stroke-width="2"><line x1="8" y1="9" x2="23" y2="7"/><line x1="8" y1="9" x2="13" y2="24"/><line x1="23" y1="7" x2="13" y2="24"/><line x1="23" y1="7" x2="26" y2="21"/><line x1="13" y1="24" x2="26" y2="21"/></g><circle cx="8" cy="9" r="4" fill="#5eead4"/><circle cx="23" cy="7" r="3.2" fill="#a78bfa"/><circle cx="13" cy="24" r="3.6" fill="#f472b6"/><circle cx="26" cy="21" r="3" fill="#fbbf24"/></svg>`;

  function renderTopbar() {
    const page = document.body.dataset.page || "";
    const bar = document.createElement("header");
    bar.className = "topbar";
    bar.innerHTML = `
      <div class="topbar-inner">
        <a class="brand" href="${ROOT}index.html">${LOGO}<span>Graph Quest <small>· KGs for AI</small></span></a>
        <nav class="nav-links" aria-label="Main">
          <a href="${ROOT}index.html#path" class="${page === "home" ? "active" : ""}">Learning path</a>
          <a href="${ROOT}cheatsheet.html" class="${page === "cheatsheet" ? "active" : ""}">Cheat sheet</a>
          <a href="${ROOT}glossary.html" class="${page === "glossary" ? "active" : ""}">Glossary</a>
          <button id="themeBtn" title="Toggle light/dark theme" aria-label="Toggle theme">🌓</button>
          <a class="xp-pill" href="${ROOT}index.html#progress" title="Your XP and level"><span id="xpVal">0 XP</span><span class="lvl" id="lvlVal">Lv 1</span></a>
        </nav>
      </div>
      <div class="progress-strip"><div id="readProgress"></div></div>`;
    document.body.prepend(bar);
    bar.querySelector("#themeBtn").addEventListener("click", () => applyTheme(document.documentElement.getAttribute("data-theme") === "light" ? "dark" : "light"));
    addEventListener("scroll", () => {
      const h = document.documentElement;
      const pct = (h.scrollTop / Math.max(1, h.scrollHeight - h.clientHeight)) * 100;
      bar.querySelector("#readProgress").style.width = pct + "%";
    }, { passive: true });
    renderXP();
  }
  function renderXP() {
    const x = document.getElementById("xpVal"); if (!x) return;
    const li = levelInfo(state.xp);
    x.textContent = `${state.xp} XP`;
    document.getElementById("lvlVal").textContent = `Lv ${li.lvl}`;
    document.getElementById("lvlVal").parentElement.title = `${li.title}: ${li.into}/${XP_PER_LEVEL} XP to next level`;
  }

  function renderFooter() {
    const f = document.createElement("footer");
    f.className = "site-footer";
    f.innerHTML = `Graph Quest: a free, open, static course on knowledge graphs & graph engineering for AI. Built with plain HTML, CSS and JavaScript. Progress is saved only in your browser. <br><a href="${ROOT}index.html">Home</a> · <a href="${ROOT}glossary.html">Glossary</a> · <a href="${ROOT}cheatsheet.html">Cheat sheet</a> · <a href="#" id="resetProgress">Reset progress</a><br><span class="dev-credit">Developed by immrm · <a href="https://github.com/IMMRM" target="_blank" rel="noopener">GitHub</a></span>`;
    document.body.appendChild(f);
    f.querySelector("#resetProgress").addEventListener("click", (e) => {
      e.preventDefault();
      const a = e.currentTarget;
      if (!a.dataset.armed) { a.dataset.armed = "1"; a.textContent = "Click again to erase all XP, badges & progress"; setTimeout(() => { delete a.dataset.armed; a.textContent = "Reset progress"; }, 4000); return; }
      try { localStorage.removeItem(STORE_KEY); localStorage.removeItem("graphquest.skills"); } catch (err) {}
      state = load(); location.reload();
    });
  }

  /* ---------- module page chrome ---------- */
  function renderModuleChrome() {
    const id = document.body.dataset.module;
    if (!id) return;
    const idx = MODULES.findIndex((m) => m.id === id);
    const mod = MODULES[idx];
    const article = document.querySelector("article");
    // TOC
    const toc = document.querySelector(".toc");
    if (toc) {
      const hs = [...article.querySelectorAll("h2")];
      hs.forEach((h, i) => { if (!h.id) h.id = "s" + (i + 1) + "-" + h.textContent.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40); });
      toc.innerHTML = `<h4>On this page</h4><ol>${hs.map((h) => `<li><a href="#${h.id}">${escapeHTML(h.textContent)}</a></li>`).join("")}</ol>
        <h4>All modules</h4><ol class="mod-list">${MODULES.map((m) => `<li><a href="${m.id}.html" class="${m.id === id ? "current" : ""} ${state.done[m.id] ? "done" : ""}"><span>${m.emoji}</span><span>${m.n}. ${m.title}</span></a></li>`).join("")}</ol>`;
      const links = [...toc.querySelectorAll("ol:first-of-type a")];
      const obs = new IntersectionObserver((ents) => {
        ents.forEach((en) => { if (en.isIntersecting) { links.forEach((l) => l.classList.toggle("current", l.getAttribute("href") === "#" + en.target.id)); } });
      }, { rootMargin: "-20% 0px -70% 0px" });
      hs.forEach((h) => obs.observe(h));
    }
    // kicker
    const kick = document.querySelector(".module-hero .kicker");
    if (kick && mod) kick.innerHTML = `<span class="badge lvl-${mod.level}">${mod.level}</span><span>Module ${mod.n} of ${MODULES.length}</span><span>·</span><span>⏱ ~${mod.mins} min</span>${state.done[id] ? '<span class="ok">· ✓ completed</span>' : ""}`;
    // pager
    const prev = MODULES[idx - 1], next = MODULES[idx + 1];
    const pager = document.createElement("nav");
    pager.className = "pager";
    pager.innerHTML = (prev ? `<a href="${prev.id}.html"><small>← Previous</small>${prev.emoji} ${prev.title}</a>` : `<a href="${ROOT}index.html"><small>← Back</small>🗺️ Learning path</a>`) +
      (next ? `<a class="next" href="${next.id}.html"><small>Next →</small>${next.emoji} ${next.title}</a>` : `<a class="next" href="${ROOT}index.html#progress"><small>Finish →</small>👑 See your badges</a>`);
    article.appendChild(pager);
  }

  /* ---------- challenges ---------- */
  function initChallenges() {
    document.querySelectorAll(".challenge[data-ch]").forEach((c) => {
      const xp = +c.dataset.xp || 25;
      if (!c.querySelector(".xp")) { const s = document.createElement("span"); s.className = "xp"; s.textContent = `+${xp} XP`; c.appendChild(s); }
      if (state.ch[c.dataset.ch]) c.classList.add("done");
    });
  }
  function complete(chId) {
    document.querySelectorAll(`.challenge[data-ch="${chId}"]`).forEach((c) => c.classList.add("done"));
    if (state.ch[chId]) return false;
    const c = document.querySelector(`.challenge[data-ch="${chId}"]`);
    const xp = c ? +c.dataset.xp || 25 : 25;
    state.ch[chId] = true;
    addXP(xp, "challenge complete");
    return true;
  }

  /* ---------- quizzes ---------- */
  function quiz(selector, questions, { pass = 0.7 } = {}) {
    const root = typeof selector === "string" ? document.querySelector(selector) : selector;
    const modId = document.body.dataset.module || "misc";
    root.classList.add("quiz");
    let answered = 0, correct = 0;
    function build() {
      answered = 0; correct = 0;
      root.innerHTML = "";
      questions.forEach((q, qi) => {
        const box = document.createElement("div");
        box.className = "quiz-q";
        box.innerHTML = `<h4>Q${qi + 1}. ${q.q}</h4><div class="opts"></div><div class="explain">${q.why || ""}</div>`;
        const opts = box.querySelector(".opts");
        // shuffle answer order so the correct option isn't always in the same slot
        const order = q.opts.map((_, i) => i).sort(() => Math.random() - 0.5);
        const shown = order.map((i) => q.opts[i]);
        const correctIdx = order.indexOf(q.a);
        shown.forEach((o, oi) => {
          const b = document.createElement("button");
          b.className = "opt"; b.innerHTML = o;
          b.addEventListener("click", () => {
            if (box.classList.contains("answered")) return;
            box.classList.add("answered");
            answered++;
            opts.querySelectorAll(".opt").forEach((x, xi) => { x.disabled = true; if (xi === correctIdx) x.classList.add("correct"); });
            const key = `${modId}:${qi}`;
            if (oi === correctIdx) {
              correct++;
              if (!state.qa[key]) { state.qa[key] = 1; addXP(10, "correct answer"); }
            } else b.classList.add("wrong");
            if (answered === questions.length) finish();
          });
          opts.appendChild(b);
        });
        root.appendChild(box);
      });
      const sum = document.createElement("div");
      sum.className = "quiz-summary card";
      sum.innerHTML = `<span class="muted">Answer all ${questions.length} questions. Score ${Math.ceil(pass * 100)}%+ to complete this module.</span>`;
      root.appendChild(sum);
    }
    function finish() {
      const score = correct / questions.length;
      const sum = root.querySelector(".quiz-summary");
      state.quiz[modId] = Math.max(state.quiz[modId] || 0, score);
      let msg = `<b style="font-size:1.3rem">${correct}/${questions.length}</b>`;
      if (score >= pass) {
        msg += ` <span class="ok">Module complete! 🎉</span>`;
        if (!state.done[modId]) { state.done[modId] = true; addXP(50, "module complete"); confetti(); }
        else save();
      } else {
        msg += ` <span class="no">Almost there. Review the sections above and try again.</span>`;
        save();
      }
      sum.innerHTML = msg + ` <button class="btn small">↻ Retry quiz</button>`;
      sum.querySelector("button").addEventListener("click", build);
    }
    build();
  }

  /* ---------- glossary tooltips ---------- */
  function initGlossary() {
    const G = window.GLOSSARY || {};
    let tip;
    const find = (el) => {
      const k = (el.dataset.term || el.textContent).toLowerCase().trim();
      return G[k] || G[k.replace(/s$/, "")] || null;
    };
    document.querySelectorAll("dfn").forEach((d) => {
      const entry = find(d);
      if (!entry) return;
      d.tabIndex = 0;
      const show = () => {
        if (!tip) { tip = document.createElement("div"); tip.className = "tooltip"; tip.setAttribute("role", "tooltip"); document.body.appendChild(tip); }
        tip.innerHTML = `<b>${entry.t}</b><br>${entry.d}`;
        const r = d.getBoundingClientRect();
        tip.style.left = Math.min(innerWidth - 340, Math.max(10, r.left)) + "px";
        tip.style.top = (r.bottom + 8 + 120 > innerHeight ? r.top - 8 - tip.offsetHeight : r.bottom + 8) + "px";
        tip.classList.add("show");
      };
      const hide = () => tip && tip.classList.remove("show");
      d.addEventListener("mouseenter", show); d.addEventListener("focus", show);
      d.addEventListener("mouseleave", hide); d.addEventListener("blur", hide);
    });
  }

  /* ---------- tabs ---------- */
  function initTabs() {
    document.querySelectorAll("[data-tabs]").forEach((wrap) => {
      const btns = wrap.querySelectorAll(".tabs button");
      const panes = wrap.querySelectorAll("[data-pane]");
      btns.forEach((b) => b.addEventListener("click", () => {
        btns.forEach((x) => x.classList.toggle("active", x === b));
        panes.forEach((p) => (p.hidden = p.dataset.pane !== b.dataset.tab));
      }));
    });
  }

  /* ---------- copy buttons on code blocks ---------- */
  function initCopy() {
    document.querySelectorAll("article pre, main pre").forEach((pre) => {
      if (pre.closest(".output") || pre.id) return;
      const b = document.createElement("button");
      b.className = "copy-btn"; b.type = "button"; b.textContent = "Copy";
      b.addEventListener("click", () => {
        const code = pre.querySelector("code"); const text = code ? code.innerText : pre.innerText.replace(/Copy$/, "");
        (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => { b.textContent = "Copied ✓"; setTimeout(() => (b.textContent = "Copy"), 1200); }).catch(() => { b.textContent = "Select & copy"; });
      });
      pre.appendChild(b);
    });
  }

  /* ---------- public API ---------- */
  window.KGA = {
    MODULES, PREREQS, BADGES, LEVELS, XP_PER_LEVEL,
    get state() { return state; },
    levelInfo, addXP, complete, quiz, toast, confetti, escapeHTML,
    save,
  };

  document.addEventListener("DOMContentLoaded", () => {
    renderTopbar();
    renderModuleChrome();
    initChallenges();
    initGlossary();
    initTabs();
    initCopy();
    renderFooter();
    checkBadges();
  });
})();
