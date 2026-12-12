/* Stepper: a tiny step-by-step algorithm animator on a fixed-layout SVG graph.
   new Stepper(el, { nodes:[{id,x,y}], edges:[[a,b,w]], directed, weights, height }, frames)
   Each frame: { n:{id:{fill,r,ring,badge}}, e:{key:{c,w,label}}, cap:html, side:html } */
(function () {
  const NS = "http://www.w3.org/2000/svg";
  const C = { idle: "#64748b", front: "#f59e0b", done: "#34d399", path: "#60a5fa", hot: "#f472b6", edge: "#475569" };

  class Stepper {
    constructor(el, G, frames) {
      this.el = typeof el === "string" ? document.querySelector(el) : el;
      this.G = G; this.frames = frames; this.i = 0; this.timer = null;
      this.el.classList.add("stepper");
      this.el.innerHTML = `
        <div class="st-main">
          <svg class="st-svg" viewBox="0 0 ${G.width || 580} ${G.height || 300}" role="img" aria-label="algorithm animation"></svg>
          <div class="st-side"></div>
        </div>
        <div class="st-cap" aria-live="polite"></div>
        <div class="st-ctl">
          <button class="btn small ghost" data-a="first" title="Restart">⏮</button>
          <button class="btn small ghost" data-a="prev" title="Back one step">◀ Back</button>
          <button class="btn small primary" data-a="play">▶ Play</button>
          <button class="btn small ghost" data-a="next" title="Forward one step">Next ▶</button>
          <button class="btn small ghost" data-a="last" title="Skip to the end">⏭</button>
          <span class="st-count"></span>
          <label class="st-speed">speed <input type="range" min="300" max="2400" step="100" value="${G.speed || 1300}" style="direction:rtl"></label>
        </div>
        ${G.legend ? `<div class="st-legend">${G.legend.map(([c, t]) => `<span><i style="background:${C[c] || c}"></i>${t}</span>`).join("")}</div>` : ""}`;
      this.svg = this.el.querySelector("svg");
      this._build();
      this.el.querySelector(".st-ctl").addEventListener("click", (ev) => {
        const a = ev.target.closest("[data-a]"); if (!a) return;
        const act = a.dataset.a;
        if (act === "play") return this.toggle();
        this.stop();
        if (act === "first") this.go(0);
        if (act === "prev") this.go(this.i - 1);
        if (act === "next") this.go(this.i + 1);
        if (act === "last") this.go(this.frames.length - 1);
      });
      this.speed = this.el.querySelector(".st-speed input");
      this.go(0);
    }
    static key(a, b) { return a < b ? a + "|" + b : b + "|" + a; }
    _build() {
      const G = this.G, svg = this.svg;
      const defs = document.createElementNS(NS, "defs");
      defs.innerHTML = `<marker id="${this._mid = "st" + Math.random().toString(36).slice(2, 8)}" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="context-stroke"/></marker>`;
      svg.appendChild(defs);
      this.pos = {}; G.nodes.forEach((n) => (this.pos[n.id] = n));
      this.edgeEls = {};
      for (const [a, b, w] of G.edges) {
        const k = G.directed ? a + ">" + b : Stepper.key(a, b);
        const g = document.createElementNS(NS, "g");
        const line = document.createElementNS(NS, "line");
        line.setAttribute("class", "st-edge");
        if (G.directed) line.setAttribute("marker-end", `url(#${this._mid})`);
        const lbl = document.createElementNS(NS, "text"); lbl.setAttribute("class", "st-elabel");
        g.append(line, lbl); svg.appendChild(g);
        this.edgeEls[k] = { line, lbl, a, b, w };
      }
      this.nodeEls = {};
      for (const n of G.nodes) {
        const g = document.createElementNS(NS, "g"); g.setAttribute("class", "st-node");
        const ring = document.createElementNS(NS, "circle"); ring.setAttribute("class", "st-ring"); ring.setAttribute("cx", n.x); ring.setAttribute("cy", n.y);
        const c = document.createElementNS(NS, "circle"); c.setAttribute("cx", n.x); c.setAttribute("cy", n.y);
        const t = document.createElementNS(NS, "text"); t.setAttribute("x", n.x); t.setAttribute("y", n.y + 5); t.setAttribute("class", "st-label"); t.textContent = n.label || n.id;
        const badge = document.createElementNS(NS, "text"); badge.setAttribute("class", "st-badge"); badge.setAttribute("x", n.x);
        g.append(ring, c, t, badge); svg.appendChild(g);
        this.nodeEls[n.id] = { c, ring, badge, n };
      }
    }
    render() {
      const f = this.frames[this.i], G = this.G;
      for (const k in this.edgeEls) {
        const E = this.edgeEls[k], s = (f.e && f.e[k]) || {};
        const A = this.pos[E.a], B = this.pos[E.b];
        const ra = this._rad(f, E.a), rb = this._rad(f, E.b);
        const dx = B.x - A.x, dy = B.y - A.y, L = Math.hypot(dx, dy) || 1;
        const both = G.directed && this.edgeEls[E.b + ">" + E.a];
        const off = both ? 7 : 0, px = (-dy / L) * off, py = (dx / L) * off;
        const x1 = A.x + px + (dx / L) * ra, y1 = A.y + py + (dy / L) * ra, x2 = B.x + px - (dx / L) * (rb + (G.directed ? 3 : 0)), y2 = B.y + py - (dy / L) * (rb + (G.directed ? 3 : 0));
        E.line.setAttribute("x1", x1); E.line.setAttribute("y1", y1); E.line.setAttribute("x2", x2); E.line.setAttribute("y2", y2);
        E.line.style.stroke = s.c ? (C[s.c] || s.c) : C.edge;
        E.line.style.strokeWidth = s.w || 2;
        E.line.style.opacity = s.dim ? 0.25 : 1;
        const label = s.label != null ? s.label : G.weights && E.w != null ? String(E.w) : "";
        E.lbl.textContent = label;
        const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2, ox = (-dy / L) * (11 + off * 1.6), oy = (dx / L) * (11 + off * 1.6);
        E.lbl.setAttribute("x", mx + ox); E.lbl.setAttribute("y", my + oy + 4);
        E.lbl.classList.toggle("hot", s.label != null);
      }
      for (const id in this.nodeEls) {
        const N = this.nodeEls[id], s = (f.n && f.n[id]) || {};
        const r = this._rad(f, id);
        N.c.setAttribute("r", r); N.c.style.r = r + "px";
        N.c.style.fill = s.fill ? (C[s.fill] || s.fill) : C.idle;
        N.c.style.opacity = s.dim ? 0.35 : 1;
        N.ring.setAttribute("r", r + 6); N.ring.style.r = r + 6 + "px";
        N.ring.style.opacity = s.ring ? 1 : 0;
        N.badge.textContent = s.badge != null ? s.badge : "";
        N.badge.setAttribute("y", N.n.y - r - 9);
      }
      this.el.querySelector(".st-cap").innerHTML = f.cap || "";
      this.el.querySelector(".st-side").innerHTML = f.side || "";
      this.el.querySelector(".st-count").textContent = `Step ${this.i + 1} / ${this.frames.length}`;
      const last = this.i === this.frames.length - 1;
      if (last && this.G.onEnd) this.G.onEnd();
    }
    _rad(f, id) { const s = (f.n && f.n[id]) || {}; return s.r || this.G.r || 18; }
    go(i) { this.i = Math.max(0, Math.min(this.frames.length - 1, i)); this.render(); }
    toggle() { this.timer ? this.stop() : this.play(); }
    play() {
      if (this.i >= this.frames.length - 1) this.go(0);
      const btn = this.el.querySelector('[data-a="play"]'); btn.textContent = "⏸ Pause";
      const tick = () => {
        if (this.i >= this.frames.length - 1) return this.stop();
        this.go(this.i + 1);
        this.timer = setTimeout(tick, +this.speed.value);
      };
      this.timer = setTimeout(tick, +this.speed.value);
    }
    stop() { clearTimeout(this.timer); this.timer = null; const b = this.el.querySelector('[data-a="play"]'); if (b) b.textContent = "▶ Play"; }
  }

  /* Frame builder: mutable state + snapshots */
  class Frames {
    constructor(directed) { this.n = {}; this.e = {}; this.list = []; this.directed = directed; }
    k(a, b) { return this.directed ? a + ">" + b : Stepper.key(a, b); }
    node(id, s) { this.n[id] = Object.assign({}, this.n[id], s); return this; }
    edge(a, b, s) { const k = this.k(a, b); this.e[k] = Object.assign({}, this.e[k], s); return this; }
    clearEdgeLabels() { for (const k in this.e) delete this.e[k].label; }
    snap(cap, side) { this.list.push({ n: JSON.parse(JSON.stringify(this.n)), e: JSON.parse(JSON.stringify(this.e)), cap, side }); return this; }
  }

  Stepper.COLORS = C;
  Stepper.Frames = Frames;
  Stepper.chips = (items, cls = "") => items.length ? items.map((x) => `<span class="st-chip ${cls}">${x}</span>`).join("") : `<span class="muted">(empty)</span>`;
  window.Stepper = Stepper;
})();
