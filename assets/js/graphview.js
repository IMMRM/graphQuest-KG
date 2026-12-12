/* ==========================================================
   GraphView: a tiny dependency-free force-directed graph
   renderer (SVG). Used by every lab on the site.

   const gv = new GraphView(el, { directed: true });
   gv.setData({ nodes: [{id, label, group}], edges: [{source, target, label}] });
   ========================================================== */
(function () {
  const SVGNS = "http://www.w3.org/2000/svg";
  const PALETTE = ["#5eead4", "#a78bfa", "#fbbf24", "#f472b6", "#60a5fa", "#4ade80", "#fb923c", "#e879f9", "#38bdf8", "#facc15", "#f87171", "#94a3b8"];
  let instanceCount = 0;

  function el(tag, attrs, parent) {
    const e = document.createElementNS(SVGNS, tag);
    if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  class GraphView {
    constructor(container, opts = {}) {
      this.container = typeof container === "string" ? document.querySelector(container) : container;
      this.opts = Object.assign({
        directed: true,
        edgeLabels: true,
        nodeRadius: 16,
        linkDistance: 110,
        charge: 2600,
        gravity: 0.015,
        groupColors: {},
        onNodeClick: null,
        onBgClick: null,
        onNodeHover: null,
        hint: "drag nodes · scroll to zoom · drag background to pan",
        clamp: true,
      }, opts);
      this.id = ++instanceCount;
      this.nodes = [];
      this.edges = [];
      this.nodeMap = new Map();
      this.groupIndex = new Map();
      this.alpha = 0;
      this.view = { x: 0, y: 0, k: 1 };
      this._build();
      this._loop = this._loop.bind(this);
      this._raf = null;
    }

    /* ---------- setup ---------- */
    _build() {
      const c = this.container;
      c.classList.add("graph-box");
      this.svg = el("svg", { role: "img", "aria-label": "Interactive graph visualization" }, c);
      const defs = el("defs", null, this.svg);
      const mk = (name, cls) => {
        const m = el("marker", { id: `gv${this.id}-${name}`, viewBox: "0 0 10 10", refX: "9", refY: "5", markerWidth: "7", markerHeight: "7", orient: "auto-start-reverse" }, defs);
        el("path", { d: "M0,0 L10,5 L0,10 z", class: cls }, m);
      };
      mk("arrow", "gv-arrow"); mk("arrow-hl", "gv-arrow-hl"); mk("arrow-inf", "gv-arrow-inf");
      this.root = el("g", null, this.svg);
      this.gEdges = el("g", null, this.root);
      this.gLabels = el("g", null, this.root);
      this.gNodes = el("g", null, this.root);
      if (this.opts.hint) {
        const h = document.createElement("div");
        h.className = "hint"; h.textContent = this.opts.hint;
        c.appendChild(h);
      }
      this._measure();
      if (window.ResizeObserver) {
        new ResizeObserver(() => { this._measure(); this.reheat(0.3); }).observe(c);
      }
      this._bindPointer();
    }

    _measure() {
      const r = this.container.getBoundingClientRect();
      this.w = Math.max(200, r.width);
      this.h = Math.max(160, r.height);
      this.svg.setAttribute("viewBox", `0 0 ${this.w} ${this.h}`);
    }

    color(group) {
      if (group == null) group = "default";
      if (this.opts.groupColors[group]) return this.opts.groupColors[group];
      if (!this.groupIndex.has(group)) this.groupIndex.set(group, this.groupIndex.size);
      return PALETTE[this.groupIndex.get(group) % PALETTE.length];
    }

    /* ---------- data ---------- */
    setData(data, { keepView = true } = {}) {
      const old = this.nodeMap;
      this.nodeMap = new Map();
      this.nodes = (data.nodes || []).map((n) => {
        const prev = old.get(n.id);
        const node = Object.assign({}, n);
        if (prev) { node.x = prev.x; node.y = prev.y; node.vx = prev.vx; node.vy = prev.vy; }
        if (n.x != null && n.fixed) { node.fx = n.x; node.fy = n.y; }
        this.nodeMap.set(node.id, node);
        return node;
      });
      this.edges = (data.edges || []).filter((e) => this.nodeMap.has(e.source) && this.nodeMap.has(e.target)).map((e, i) => Object.assign({ id: e.id || `${e.source}|${e.label || ""}|${e.target}|${i}` }, e));
      // place new nodes near a neighbour
      for (const n of this.nodes) {
        if (n.x != null) continue;
        const nb = this.edges.map((e) => (e.source === n.id ? e.target : e.target === n.id ? e.source : null)).filter(Boolean).map((id) => this.nodeMap.get(id)).find((m) => m && m.x != null);
        const cx = nb ? nb.x : this.w / 2, cy = nb ? nb.y : this.h / 2;
        const a = Math.random() * Math.PI * 2, d = nb ? 40 : Math.random() * Math.min(this.w, this.h) * 0.3;
        n.x = cx + Math.cos(a) * d; n.y = cy + Math.sin(a) * d; n.vx = 0; n.vy = 0;
      }
      this._computeCurves();
      this._render();
      if (!keepView) this.view = { x: 0, y: 0, k: 1 };
      this._applyView();
      this.reheat(old.size ? 0.6 : 1);
    }

    addNode(n) { const d = this.getData(); if (!this.nodeMap.has(n.id)) d.nodes.push(n); this.setData(d); }
    addEdge(e) { const d = this.getData(); d.edges.push(e); this.setData(d); }
    removeNode(id) { const d = this.getData(); d.nodes = d.nodes.filter((n) => n.id !== id); d.edges = d.edges.filter((e) => e.source !== id && e.target !== id); this.setData(d); }
    getData() {
      return {
        nodes: this.nodes.map((n) => { const c = Object.assign({}, n); delete c.vx; delete c.vy; delete c.fx; delete c.fy; delete c._el; return c; }),
        edges: this.edges.map((e) => { const c = Object.assign({}, e); delete c._el; delete c._lab; delete c._curve; return c; }),
      };
    }
    updateNode(id, props) {
      const n = this.nodeMap.get(id); if (!n) return;
      Object.assign(n, props);
      this._styleNode(n);
    }

    _computeCurves() {
      const groups = new Map();
      for (const e of this.edges) {
        const key = e.source < e.target ? e.source + "\u0000" + e.target : e.target + "\u0000" + e.source;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(e);
      }
      for (const [key, list] of groups) {
        const first = key.split("\u0000")[0];
        list.forEach((e, i) => {
          if (e.source === e.target) { e._curve = 0; e._loop = i; return; }
          let off = list.length === 1 ? 0 : (i - (list.length - 1) / 2) * 36;
          if (e.source !== first) off = -off;
          e._curve = off;
        });
      }
    }

    /* ---------- rendering ---------- */
    _render() {
      this.gEdges.textContent = ""; this.gLabels.textContent = ""; this.gNodes.textContent = "";
      for (const e of this.edges) {
        e._el = el("path", { class: "gv-edge" + (e.inferred ? " inferred" : "") + (e.cls ? " " + e.cls : "") }, this.gEdges);
        if (e.width) e._el.style.strokeWidth = e.width;
        if (e.color) e._el.style.stroke = e.color;
        if (this.opts.directed && e.directed !== false) e._el.setAttribute("marker-end", `url(#gv${this.id}-${e.inferred ? "arrow-inf" : "arrow"})`);
        if (this.opts.edgeLabels && e.label) {
          e._lab = el("text", { class: "gv-elabel" + (e.inferred ? " inferred" : ""), "text-anchor": "middle", dy: "-3" }, this.gLabels);
          e._lab.textContent = e.label;
        }
        const t = el("title", null, e._el); t.textContent = `${this.label(e.source)} —${e.label || ""}→ ${this.label(e.target)}`;
      }
      for (const n of this.nodes) {
        const g = el("g", { class: "gv-node", tabindex: "0" }, this.gNodes);
        g.dataset.id = n.id;
        n._el = g;
        if (n.shape === "rect") {
          el("rect", { rx: 6, ry: 6 }, g);
          const t = el("text", { "text-anchor": "middle", dy: "4" }, g);
          t.textContent = n.label != null ? n.label : n.id;
        } else {
          el("circle", null, g);
          const t = el("text", { "text-anchor": "middle" }, g);
          t.textContent = n.label != null ? n.label : n.id;
        }
        const tt = el("title", null, g); tt.textContent = n.title || (n.label != null ? n.label : n.id);
        this._styleNode(n);
        g.addEventListener("keydown", (ev) => { if (ev.key === "Enter" && this.opts.onNodeClick) this.opts.onNodeClick(n, ev); });
      }
      this._tick(true);
    }

    label(id) { const n = this.nodeMap.get(id); return n ? (n.label != null ? n.label : n.id) : id; }

    _r(n) { return n.r != null ? n.r : this.opts.nodeRadius; }

    _styleNode(n) {
      const g = n._el; if (!g) return;
      const fill = n.color || this.color(n.group);
      const text = g.querySelector("text");
      if (n.shape === "rect") {
        const rect = g.querySelector("rect");
        const label = n.label != null ? String(n.label) : String(n.id);
        const w = Math.max(30, label.length * 7 + 14);
        n._w = w; n._h = 22;
        rect.setAttribute("x", -w / 2); rect.setAttribute("y", -11); rect.setAttribute("width", w); rect.setAttribute("height", 22);
        rect.style.fill = fill; rect.style.fillOpacity = n.opacity != null ? n.opacity : 0.9;
        text.style.fill = "#0b1020"; text.style.stroke = "none";
        text.textContent = label;
      } else {
        const c = g.querySelector("circle");
        const r = this._r(n);
        c.setAttribute("r", r);
        c.style.fill = fill;
        c.style.fillOpacity = n.opacity != null ? n.opacity : 1;
        text.setAttribute("y", r + 14);
        text.textContent = n.label != null ? n.label : n.id;
        if (n.labelRight) { text.setAttribute("x", r + 7); text.setAttribute("y", 4); text.setAttribute("text-anchor", "start"); }
        if (n.inside) { text.setAttribute("y", 4); text.style.fill = "#0b1020"; text.style.stroke = "none"; }
      }
    }

    _tick(force) {
      for (const n of this.nodes) n._el && n._el.setAttribute("transform", `translate(${n.x.toFixed(1)},${n.y.toFixed(1)})`);
      for (const e of this.edges) {
        const s = this.nodeMap.get(e.source), t = this.nodeMap.get(e.target);
        if (!s || !t) continue;
        let d, lx, ly;
        if (s === t) {
          const r = this._r(s), k = 1 + (e._loop || 0) * 0.5;
          const x = s.x, y = s.y - r;
          d = `M${x - 6},${y} C${x - 30 * k},${y - 45 * k} ${x + 30 * k},${y - 45 * k} ${x + 6},${y}`;
          lx = x; ly = y - 34 * k;
        } else {
          const dx = t.x - s.x, dy = t.y - s.y;
          const len = Math.hypot(dx, dy) || 1;
          const nx = -dy / len, ny = dx / len;
          const cx = (s.x + t.x) / 2 + nx * e._curve, cy = (s.y + t.y) / 2 + ny * e._curve;
          // shorten end to node border
          const tr = t.shape === "rect" ? Math.min(t._w / 2, 14) + 4 : this._r(t) + 3;
          const sr = s.shape === "rect" ? 8 : this._r(s);
          const ex = cx - t.x, ey = cy - t.y, el2 = Math.hypot(ex, ey) || 1;
          const sx2 = cx - s.x, sy2 = cy - s.y, sl = Math.hypot(sx2, sy2) || 1;
          const x1 = s.x + (sx2 / sl) * sr, y1 = s.y + (sy2 / sl) * sr;
          const x2 = t.x + (ex / el2) * tr, y2 = t.y + (ey / el2) * tr;
          d = e._curve ? `M${x1},${y1} Q${cx},${cy} ${x2},${y2}` : `M${x1},${y1} L${x2},${y2}`;
          lx = 0.25 * s.x + 0.5 * cx + 0.25 * t.x; ly = 0.25 * s.y + 0.5 * cy + 0.25 * t.y;
        }
        e._el.setAttribute("d", d);
        if (e._lab) { e._lab.setAttribute("x", lx.toFixed(1)); e._lab.setAttribute("y", ly.toFixed(1)); }
      }
    }

    /* ---------- physics ---------- */
    reheat(a = 0.8) {
      this.alpha = Math.max(this.alpha, a);
      if (!this._raf) this._raf = requestAnimationFrame(this._loop);
    }

    _loop() {
      this._raf = null;
      this._step();
      this._tick();
      this.alpha *= 0.985;
      if (this.alpha > 0.005 || this._dragging) this._raf = requestAnimationFrame(this._loop);
    }

    _step() {
      const N = this.nodes, a = this.alpha, o = this.opts;
      const cx = this.w / 2, cy = this.h / 2;
      const charge = o.charge * (N.length > 40 ? 0.6 : 1);
      for (let i = 0; i < N.length; i++) {
        const p = N[i];
        for (let j = i + 1; j < N.length; j++) {
          const q = N[j];
          let dx = q.x - p.x, dy = q.y - p.y;
          let d2 = dx * dx + dy * dy;
          if (d2 < 0.01) { dx = Math.random() - 0.5; dy = Math.random() - 0.5; d2 = 0.5; }
          if (d2 > 160000) continue;
          const f = (charge * 6 * a) / d2;
          const d = Math.sqrt(d2);
          const fx = (dx / d) * f, fy = (dy / d) * f;
          p.vx -= fx; p.vy -= fy; q.vx += fx; q.vy += fy;
        }
      }
      for (const e of this.edges) {
        const s = this.nodeMap.get(e.source), t = this.nodeMap.get(e.target);
        if (!s || !t || s === t) continue;
        const dx = t.x - s.x, dy = t.y - s.y;
        const d = Math.hypot(dx, dy) || 1;
        const L = e.length || o.linkDistance;
        const f = (d - L) * 0.04 * a * (e.strength || 1);
        const fx = (dx / d) * f, fy = (dy / d) * f;
        s.vx += fx; s.vy += fy; t.vx -= fx; t.vy -= fy;
      }
      for (const n of N) {
        n.vx += (cx - n.x) * o.gravity * a;
        n.vy += (cy - n.y) * o.gravity * a;
        if (n.fx != null) { n.x = n.fx; n.y = n.fy; n.vx = n.vy = 0; continue; }
        n.vx *= 0.6; n.vy *= 0.6;
        n.x += Math.max(-30, Math.min(30, n.vx));
        n.y += Math.max(-30, Math.min(30, n.vy));
        if (o.clamp) {
          const r = this._r(n) + 6;
          n.x = Math.max(r, Math.min(this.w - r, n.x));
          n.y = Math.max(r, Math.min(this.h - r - 14, n.y));
        }
      }
    }

    /* ---------- interaction ---------- */
    _toGraph(ev) {
      const r = this.svg.getBoundingClientRect();
      const sx = ((ev.clientX - r.left) / r.width) * this.w;
      const sy = ((ev.clientY - r.top) / r.height) * this.h;
      return { x: (sx - this.view.x) / this.view.k, y: (sy - this.view.y) / this.view.k, sx, sy };
    }
    _applyView() { this.root.setAttribute("transform", `translate(${this.view.x},${this.view.y}) scale(${this.view.k})`); }

    _bindPointer() {
      let drag = null;
      this.svg.addEventListener("pointerdown", (ev) => {
        const g = ev.target.closest(".gv-node");
        const p = this._toGraph(ev);
        if (g) {
          const n = this.nodeMap.get(g.dataset.id);
          drag = { type: "node", n, start: p, moved: false };
          n.fx = n.x; n.fy = n.y;
          this._dragging = true; this.reheat(0.3);
        } else {
          drag = { type: "pan", start: p, vx: this.view.x, vy: this.view.y, moved: false };
        }
        this.svg.setPointerCapture(ev.pointerId);
      });
      this.svg.addEventListener("pointermove", (ev) => {
        if (!drag) {
          if (this.opts.onNodeHover) {
            const g = ev.target.closest(".gv-node");
            const id = g ? g.dataset.id : null;
            if (id !== this._hoverId) { this._hoverId = id; this.opts.onNodeHover(id ? this.nodeMap.get(id) : null); }
          }
          return;
        }
        const p = this._toGraph(ev);
        const dist = Math.hypot(p.sx - drag.start.sx, p.sy - drag.start.sy);
        if (dist > 4) drag.moved = true;
        if (drag.type === "node") {
          drag.n.fx = p.x; drag.n.fy = p.y; this.reheat(0.25);
        } else if (drag.moved) {
          this.view.x = drag.vx + (p.sx - drag.start.sx);
          this.view.y = drag.vy + (p.sy - drag.start.sy);
          this._applyView();
        }
      });
      const end = (ev) => {
        if (!drag) return;
        const p = this._toGraph(ev);
        if (drag.type === "node") {
          if (!drag.n.pinned) { drag.n.fx = null; drag.n.fy = null; }
          this._dragging = false;
          if (!drag.moved && this.opts.onNodeClick) this.opts.onNodeClick(drag.n, ev);
        } else if (!drag.moved && this.opts.onBgClick) {
          this.opts.onBgClick(p, ev);
        }
        drag = null;
      };
      this.svg.addEventListener("pointerup", end);
      this.svg.addEventListener("pointercancel", end);
      this.svg.addEventListener("wheel", (ev) => {
        if (!ev.ctrlKey && !ev.metaKey && !this.container.matches(":hover")) return;
        ev.preventDefault();
        const p = this._toGraph(ev);
        const k = Math.max(0.3, Math.min(3, this.view.k * (ev.deltaY < 0 ? 1.12 : 1 / 1.12)));
        this.view.x = p.sx - p.x * k; this.view.y = p.sy - p.y * k; this.view.k = k;
        this._applyView();
      }, { passive: false });
    }

    resetView() { this.view = { x: 0, y: 0, k: 1 }; this._applyView(); }

    /* ---------- highlighting ---------- */
    highlight({ nodes = [], edges = [], dim = true } = {}) {
      const ns = new Set(nodes), es = new Set(edges);
      for (const n of this.nodes) {
        n._el.classList.toggle("hl", ns.has(n.id));
        n._el.classList.toggle("dim", dim && (ns.size || es.size) > 0 && !ns.has(n.id));
      }
      for (const e of this.edges) {
        const on = es.has(e.id) || es.has(e);
        e._el.classList.toggle("hl", on);
        e._el.classList.toggle("dim", dim && (ns.size || es.size) > 0 && !on);
        if (e._lab) e._lab.classList.toggle("dim", dim && (ns.size || es.size) > 0 && !on);
        if (this.opts.directed && e.directed !== false) e._el.setAttribute("marker-end", `url(#gv${this.id}-${on ? "arrow-hl" : e.inferred ? "arrow-inf" : "arrow"})`);
      }
    }
    clearHighlight() { this.highlight({ nodes: [], edges: [] }); }
    select(id) { for (const n of this.nodes) n._el.classList.toggle("sel", n.id === id); }
    selectMany(ids) { const s = new Set(ids); for (const n of this.nodes) n._el.classList.toggle("sel", s.has(n.id)); }
    edgesBetween(a, b, undirected = true) { return this.edges.filter((e) => (e.source === a && e.target === b) || (undirected && e.source === b && e.target === a)); }
  }

  /* Convert [[s,p,o], ...] into {nodes, edges}. Literals (numbers, quoted text,
     or objects flagged by isLiteral) become rectangles. Type triples colour nodes. */
  GraphView.fromTriples = function (triples, opts = {}) {
    const isLit = opts.isLiteral || ((o) => /^(".*"|'.*'|-?\d+(\.\d+)?)$/.test(String(o)));
    const typePreds = new Set(opts.typePredicates || ["type", "a", "rdf:type", "isA"]);
    const showTypes = opts.showTypes !== false;
    const short = opts.short || ((x) => x);
    const nodes = new Map(), edges = [];
    const types = {};
    const classes = new Set();
    for (const [s, p, o] of triples) if (typePreds.has(p)) { types[s] = types[s] || short(o); classes.add(o); }
    const add = (id, lit) => {
      if (nodes.has(id)) return;
      nodes.set(id, lit
        ? { id, label: short(String(id)).replace(/^["']|["']$/g, ""), shape: "rect", group: "literal", color: "#94a3b8" }
        : { id, label: short(id), group: classes.has(id) ? "Class" : types[id] || opts.defaultGroup || "Thing", color: classes.has(id) ? (opts.classColor || "#e879f9") : undefined });
    };
    triples.forEach(([s, p, o], i) => {
      if (!showTypes && typePreds.has(p)) { add(s, false); return; }
      const lit = isLit(o);
      const oid = lit ? `${o}` + (opts.uniqueLiterals !== false ? `#${i}` : "") : o;
      add(s, false);
      if (lit) { if (!nodes.has(oid)) { nodes.set(oid, { id: oid, label: String(o).replace(/^["']|["']$/g, ""), shape: "rect", group: "literal", color: "#94a3b8" }); } }
      else add(o, false);
      edges.push({ source: s, target: oid, label: short(p), triple: i, id: `t${i}` });
    });
    return { nodes: [...nodes.values()], edges };
  };

  GraphView.PALETTE = PALETTE;
  window.GraphView = GraphView;
})();
