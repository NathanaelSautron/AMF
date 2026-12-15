/* ============================================================
   finance-prep · shared/js/mindmap-engine.js
   Moteur interactif de cartes mentales SVG (pan/zoom, pliage,
   Active Recall flouté, vue arbre mobile) — partagé AMF / CFA® / FRM®
   ============================================================ */

import { $, $$, esc } from "./utils.js";

const BRANCH_VARS = ["--chart-1", "--chart-2", "--chart-3", "--chart-4", "--chart-5", "--chart-6"];

export function createMindMapEngine({ modules, store, onProgressChange, onLaunchQuiz }) {
  const ui = {
    m: 0,
    i: 0,
    viewMode: window.innerWidth < 768 ? "tree" : "svg",
    recall: false,
    revealed: new Set(),
    collapsed: new Set(),
    highlightId: null,
    tx: 40,
    ty: 40,
    scale: 1,
    containerEl: null,
    embedded: false
  };

  function getBranchColor(idx) {
    const cs = getComputedStyle(document.documentElement);
    return cs.getPropertyValue(BRANCH_VARS[idx % BRANCH_VARS.length]).trim() || cs.getPropertyValue("--primary").trim() || "#1d2bd8";
  }

  function initCollapsedTop(rootNode) {
    ui.collapsed.clear();
    function walk(node, id, depth) {
      if (depth >= 2 && node[1] && node[1].length) ui.collapsed.add(id);
      if (node[1]) node[1].forEach((c, idx) => walk(c, `${id}-${idx}`, depth + 1));
    }
    walk(rootNode, `${ui.m}-${ui.i}`, 0);
  }

  function expandAncestorsOf(targetId) {
    const parts = String(targetId).split("-");
    for (let k = 2; k < parts.length; k++) {
      ui.collapsed.delete(parts.slice(0, k).join("-"));
    }
  }

  function wrapText(str, maxChars) {
    const words = String(str || "").split(/\s+/);
    const lines = [];
    let cur = "";
    for (const w of words) {
      if ((cur + " " + w).trim().length > maxChars && cur) {
        lines.push(cur);
        cur = w;
      } else {
        cur = cur ? `${cur} ${w}` : w;
      }
    }
    if (cur) lines.push(cur);
    return lines.length ? lines : [""];
  }

  function buildLayoutTree(rawNode, id, depth, branchIdx) {
    const label = rawNode[0];
    const rawChildren = rawNode[1] || [];
    const isCollapsed = ui.collapsed.has(id);
    const maxChars = depth === 0 ? 22 : (depth === 1 ? 26 : 34);
    const lines = wrapText(label, maxChars);
    const fontSize = depth === 0 ? 14 : (depth === 1 ? 12.5 : 12);
    const lineH = fontSize * 1.32;
    const maxLineLen = Math.max(...lines.map(l => l.length));
    const padX = depth === 0 ? 16 : 12;
    const padY = depth === 0 ? 10 : 7;
    const w = Math.max(88, Math.min(275, maxLineLen * (fontSize * 0.56) + padX * 2 + (rawChildren.length ? 16 : 0)));
    const h = Math.max(30, lines.length * lineH + padY * 2);

    const children = isCollapsed
      ? []
      : rawChildren.map((ch, idx) => buildLayoutTree(ch, `${id}-${idx}`, depth + 1, depth === 0 ? idx : branchIdx));

    const vGap = depth === 0 ? 18 : 10;
    let subH = h;
    if (children.length) {
      const childrenTotalH = children.reduce((acc, c) => acc + c.subH, 0) + vGap * (children.length - 1);
      subH = Math.max(h, childrenTotalH);
    }

    return {
      id,
      label,
      lines,
      depth,
      branchIdx,
      w,
      h,
      fontSize,
      lineH,
      subH,
      hasHiddenChildren: rawChildren.length > 0 && isCollapsed,
      childCount: rawChildren.length,
      isLeaf: rawChildren.length === 0,
      children,
      x: 0,
      y: 0
    };
  }

  function assignCoords(node, x, topY) {
    node.x = x;
    node.y = topY + (node.subH - node.h) / 2;
    if (!node.children.length) return;
    const hGap = node.depth === 0 ? 48 : 34;
    const vGap = node.depth === 0 ? 18 : 10;
    const totalChildH = node.children.reduce((acc, c) => acc + c.subH, 0) + vGap * (node.children.length - 1);
    let curY = topY + (node.subH - totalChildH) / 2;
    for (const ch of node.children) {
      assignCoords(ch, x + node.w + hGap, curY);
      curY += ch.subH + vGap;
    }
  }

  function computeBBox(node, acc) {
    acc.minX = Math.min(acc.minX, node.x);
    acc.minY = Math.min(acc.minY, node.y);
    acc.maxX = Math.max(acc.maxX, node.x + node.w);
    acc.maxY = Math.max(acc.maxY, node.y + node.h);
    node.children.forEach(c => computeBBox(c, acc));
  }

  function applySvgTransform() {
    const g = $("#mm-viewport", ui.containerEl);
    if (g) g.setAttribute("transform", `translate(${ui.tx.toFixed(1)}, ${ui.ty.toFixed(1)}) scale(${ui.scale.toFixed(3)})`);
  }

  function fitSvgToStage(focusNode) {
    const svg = $("#mm-svg", ui.containerEl);
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const sw = rect.width || 800;
    const sh = rect.height || 520;
    if (focusNode) {
      ui.scale = 1.05;
      ui.tx = sw / 2 - (focusNode.x + focusNode.w / 2) * ui.scale;
      ui.ty = sh / 2 - (focusNode.y + focusNode.h / 2) * ui.scale;
      applySvgTransform();
      return;
    }
    const bbox = ui._bbox;
    if (!bbox) return;
    const bw = Math.max(100, bbox.maxX - bbox.minX);
    const bh = Math.max(100, bbox.maxY - bbox.minY);
    const pad = 28;
    ui.scale = Math.max(0.32, Math.min(1.15, Math.min((sw - pad * 2) / bw, (sh - pad * 2) / bh)));
    ui.tx = (sw - bw * ui.scale) / 2 - bbox.minX * ui.scale;
    ui.ty = (sh - bh * ui.scale) / 2 - bbox.minY * ui.scale;
    applySvgTransform();
  }

  function drawSvg(shouldFit) {
    const svg = $("#mm-svg", ui.containerEl);
    if (!svg) return;
    const mod = modules[ui.m];
    const mp = (mod && mod.maps && mod.maps[ui.i]) || null;
    if (!mp) return;

    const tree = buildLayoutTree(mp.r, `${ui.m}-${ui.i}`, 0, 0);
    assignCoords(tree, 0, 0);
    const bbox = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
    computeBBox(tree, bbox);
    ui._bbox = bbox;

    const cs = getComputedStyle(document.documentElement);
    const bgCard = cs.getPropertyValue("--card").trim() || "#ffffff";
    const bgMain = cs.getPropertyValue("--bg").trim() || "#f6f7fb";
    const fg = cs.getPropertyValue("--fg").trim() || "#14161f";
    const border = cs.getPropertyValue("--border").trim() || "#dfe2ec";
    const primary = cs.getPropertyValue("--primary").trim() || "#1d2bd8";
    const primaryFg = cs.getPropertyValue("--primary-fg").trim() || "#ffffff";
    const warning = cs.getPropertyValue("--warning").trim() || "#b45309";

    const links = [];
    const nodes = [];
    let focusTarget = null;

    function walkDraw(n) {
      if (ui.highlightId && n.id === ui.highlightId) focusTarget = n;
      for (const ch of n.children) {
        const x1 = n.x + n.w;
        const y1 = n.y + n.h / 2;
        const x2 = ch.x;
        const y2 = ch.y + ch.h / 2;
        const cx = (x1 + x2) / 2;
        const col = getBranchColor(ch.branchIdx);
        links.push(`<path d="M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}" fill="none" stroke="${col}" stroke-opacity="0.55" stroke-width="${n.depth === 0 ? 2.2 : 1.5}" />`);
        walkDraw(ch);
      }

      const bCol = n.depth === 0 ? primary : getBranchColor(n.branchIdx);
      const isHi = ui.highlightId && n.id === ui.highlightId;
      const isMasked = ui.recall && n.isLeaf && n.depth >= 2 && !ui.revealed.has(n.id);

      let fill = bgCard;
      let stroke = border;
      let textColor = fg;
      let strokeW = 1.1;
      if (n.depth === 0) {
        fill = primary;
        stroke = primary;
        textColor = primaryFg;
      } else if (n.depth === 1) {
        fill = bgMain;
        stroke = bCol;
        strokeW = 1.6;
      }
      if (isHi) {
        stroke = warning;
        strokeW = 2.6;
      }

      const textY0 = n.y + (n.h - n.lines.length * n.lineH) / 2 + n.fontSize * 0.85;
      const tspans = n.lines.map((ln, li) => `<tspan x="${n.x + (n.depth === 0 ? 14 : 11)}" y="${(textY0 + li * n.lineH).toFixed(1)}">${esc(ln)}</tspan>`).join("");
      const badge = n.childCount > 0
        ? `<g transform="translate(${n.x + n.w - 11}, ${n.y + n.h / 2})">
             <circle r="7.5" fill="${n.hasHiddenChildren ? bCol : bgMain}" stroke="${bCol}" stroke-width="1.2" />
             <text text-anchor="middle" dy="3.5" font-size="10" font-weight="700" fill="${n.hasHiddenChildren ? "#ffffff" : bCol}">${n.hasHiddenChildren ? "+" : "−"}</text>
           </g>`
        : "";

      nodes.push(`
        <g class="mm-node" data-nid="${n.id}" data-leaf="${n.isLeaf ? "1" : "0"}" data-hasch="${n.childCount > 0 ? "1" : "0"}">
          <rect class="mm-box" x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="${n.depth === 0 ? 10 : 8}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeW}" />
          ${n.depth >= 2 ? `<rect x="${n.x}" y="${n.y + 4}" width="3.5" height="${Math.max(8, n.h - 8)}" rx="2" fill="${bCol}" />` : ""}
          <text font-size="${n.fontSize}" font-weight="${n.depth <= 1 ? "600" : "400"}" fill="${textColor}" class="${isMasked ? "mm-recall-mask" : "mm-recall-revealed"}">${tspans}</text>
          ${badge}
        </g>
      `);
    }
    walkDraw(tree);

    svg.innerHTML = `<g id="mm-viewport">${links.join("")}${nodes.join("")}</g>`;
    if (shouldFit) fitSvgToStage(focusTarget);
    else applySvgTransform();

    $$(".mm-node", svg).forEach(g => {
      g.addEventListener("click", e => {
        e.stopPropagation();
        if (ui._dragged) return;
        const nid = g.dataset.nid;
        const isLeaf = g.dataset.leaf === "1";
        const hasCh = g.dataset.hasch === "1";
        if (ui.recall && isLeaf) {
          if (ui.revealed.has(nid)) ui.revealed.delete(nid);
          else ui.revealed.add(nid);
          drawSvg(false);
          return;
        }
        if (hasCh) {
          if (ui.collapsed.has(nid)) ui.collapsed.delete(nid);
          else ui.collapsed.add(nid);
          drawSvg(false);
        }
      });
    });
  }

  function bindSvgPanZoom() {
    const svg = $("#mm-svg", ui.containerEl);
    if (!svg) return;
    let dragging = false;
    let sx = 0, sy = 0, ox = 0, oy = 0;

    svg.addEventListener("pointerdown", e => {
      if (e.target.closest(".mm-node")) return;
      dragging = true;
      ui._dragged = false;
      sx = e.clientX;
      sy = e.clientY;
      ox = ui.tx;
      oy = ui.ty;
      svg.classList.add("dragging");
      svg.setPointerCapture(e.pointerId);
    });
    svg.addEventListener("pointermove", e => {
      if (!dragging) return;
      const dx = e.clientX - sx;
      const dy = e.clientY - sy;
      if (Math.hypot(dx, dy) > 4) ui._dragged = true;
      ui.tx = ox + dx;
      ui.ty = oy + dy;
      applySvgTransform();
    });
    const end = () => {
      dragging = false;
      svg.classList.remove("dragging");
      setTimeout(() => { ui._dragged = false; }, 20);
    };
    svg.addEventListener("pointerup", end);
    svg.addEventListener("pointercancel", end);
    svg.addEventListener("wheel", e => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      const rect = svg.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const nextScale = Math.max(0.25, Math.min(2.2, ui.scale * factor));
      const ratio = nextScale / ui.scale;
      ui.tx = mx - (mx - ui.tx) * ratio;
      ui.ty = my - (my - ui.ty) * ratio;
      ui.scale = nextScale;
      applySvgTransform();
    }, { passive: false });
  }

  function renderTreeHtml(node, id, depth, branchIdx) {
    const ch = node[1] || [];
    const isCollapsed = ui.collapsed.has(id);
    const isLeaf = ch.length === 0;
    const isMasked = ui.recall && isLeaf && depth >= 2 && !ui.revealed.has(id);
    const isHi = ui.highlightId && id === ui.highlightId;
    const col = depth === 0 ? "var(--primary)" : `var(${BRANCH_VARS[branchIdx % BRANCH_VARS.length]})`;

    if (depth === 0) {
      return `
        <div class="fp-stack-sm">
          <div class="fp-card fp-card-sm" style="background:var(--primary);color:var(--primary-fg);font-weight:700">${esc(node[0])}</div>
          <div class="fp-stack-sm">${ch.map((c, idx) => renderTreeHtml(c, `${id}-${idx}`, 1, idx)).join("")}</div>
        </div>
      `;
    }

    return `
      <div class="${depth > 1 ? "mm-tree-branch" : ""}" style="${depth > 1 ? `border-color:${col}` : ""}">
        <div class="mm-tree-item fp-row-between" data-nid="${id}" data-leaf="${isLeaf ? "1" : "0"}" data-hasch="${ch.length ? "1" : "0"}"
             style="padding:8px 11px;border-radius:8px;cursor:pointer;border:1px solid ${isHi ? "var(--warning)" : "var(--border)"};background:${depth === 1 ? "var(--bg)" : "var(--card)"};margin-top:5px">
          <span class="${isMasked ? "mm-recall-mask" : "mm-recall-revealed"}" style="font-size:${depth === 1 ? "13.5px" : "13px"};font-weight:${depth === 1 ? "600" : "400"}">${esc(node[0])}</span>
          ${ch.length ? `<span class="fp-badge fp-badge-muted tabular-nums">${isCollapsed ? `+${ch.length}` : "−"}</span>` : ""}
        </div>
        ${ch.length && !isCollapsed ? `<div>${ch.map((c, idx) => renderTreeHtml(c, `${id}-${idx}`, depth + 1, branchIdx)).join("")}</div>` : ""}
      </div>
    `;
  }

  function render(containerEl, opts = {}) {
    ui.containerEl = containerEl;
    ui.embedded = !!opts.embedded;

    // Ensure current module has maps
    if (typeof opts.m === "number") {
      ui.m = opts.m;
      ui.i = typeof opts.i === "number" ? opts.i : 0;
      ui.revealed.clear();
      ui.highlightId = opts.highlightId || null;
      const mp0 = modules[ui.m] && modules[ui.m].maps && modules[ui.m].maps[ui.i];
      if (mp0) {
        initCollapsedTop(mp0.r);
        if (ui.highlightId) expandAncestorsOf(ui.highlightId);
      }
    } else if (!modules[ui.m] || !(modules[ui.m].maps || []).length) {
      const firstWithMaps = modules.findIndex(m => (m.maps || []).length > 0);
      ui.m = firstWithMaps >= 0 ? firstWithMaps : 0;
      ui.i = 0;
      const mp0 = modules[ui.m] && modules[ui.m].maps && modules[ui.m].maps[0];
      if (mp0) initCollapsedTop(mp0.r);
    } else if (ui.collapsed.size === 0 && !opts._keepState) {
      const mp0 = modules[ui.m].maps[ui.i];
      if (mp0) initCollapsedTop(mp0.r);
    }

    if (typeof opts.recall === "boolean") {
      ui.recall = opts.recall;
      ui.revealed.clear();
    }

    const mod = modules[ui.m];
    const mapsList = (mod && mod.maps) || [];
    if (!mapsList.length) {
      containerEl.innerHTML = `<div class="fp-card fp-sm fp-muted">Aucune carte mentale disponible pour ce module.</div>`;
      return;
    }
    if (ui.i >= mapsList.length) ui.i = 0;
    const mp = mapsList[ui.i];
    const state = store.get();
    const mapKey = `${ui.m}-${ui.i}`;
    const mastered = !!state.mapMastered[mapKey];
    const modsWithMaps = modules.map((m, idx) => ({ m, idx })).filter(x => (x.m.maps || []).length > 0);

    containerEl.innerHTML = `
      ${!ui.embedded ? `
        <div class="fp-page-head">
          <div>
            <h1 class="fp-h1">Cartes mentales interactives</h1>
            <p class="fp-sub">Clique sur un nœud pour plier/déplier · Active le mode <strong>Active Recall</strong> pour flouter les feuilles et te tester.</p>
          </div>
          <div class="fp-row fp-wrap" style="gap:6px">
            <select id="mm-mod-sel" class="fp-select">
              ${modsWithMaps.map(({ m, idx }) => `<option value="${idx}" ${idx === ui.m ? "selected" : ""}>M${m.number} · ${esc(m.name)} (${m.maps.length})</option>`).join("")}
            </select>
          </div>
        </div>
      ` : ""}

      <div class="fp-row fp-wrap" style="justify-content:space-between;gap:10px">
        <div class="fp-row fp-wrap" style="gap:6px">
          ${mapsList.map((item, idx) => {
            const done = !!state.mapMastered[`${ui.m}-${idx}`];
            return `<button type="button" class="mm-pick-btn fp-btn fp-btn-sm ${idx === ui.i ? "fp-btn-primary" : ""}" data-i="${idx}">${done ? "✓ " : ""}${esc(item.t)}</button>`;
          }).join("")}
        </div>
        <div class="fp-row fp-wrap" style="gap:6px">
          <button type="button" id="mm-toggle-recall" class="fp-btn fp-btn-sm ${ui.recall ? "fp-btn-primary" : ""}">${ui.recall ? "Active Recall : ON" : "Active Recall"}</button>
          <button type="button" id="mm-expand-all" class="fp-btn fp-btn-sm">Tout déplier</button>
          <button type="button" id="mm-collapse-lvl" class="fp-btn fp-btn-sm">Vue synthèse</button>
          <button type="button" id="mm-toggle-mode" class="fp-btn fp-btn-sm">${ui.viewMode === "svg" ? "Vue Arbre" : "Vue Carte SVG"}</button>
        </div>
      </div>

      <div class="fp-card fp-card-sm fp-row-between fp-wrap">
        <div class="fp-row fp-wrap" style="gap:8px">
          <strong class="fp-sm">${esc(mp.t)}</strong>
          <span class="fp-xs fp-muted">· ${esc(mod.name)}</span>
          ${ui.recall ? `<span class="fp-badge fp-badge-warning">Clique sur un nœud flouté pour révéler</span>` : ""}
        </div>
        <div class="fp-row fp-wrap" style="gap:8px">
          <label class="fp-row fp-xs" style="cursor:pointer;gap:6px">
            <input type="checkbox" id="mm-mastered-cb" ${mastered ? "checked" : ""} />
            <span>Carte maîtrisée</span>
          </label>
          ${onLaunchQuiz ? `<button type="button" id="mm-quiz-mod" class="fp-btn fp-btn-sm fp-btn-subtle">QCM de ce module →</button>` : ""}
        </div>
      </div>

      ${ui.viewMode === "svg" ? `
        <div class="mm-stage">
          <svg id="mm-svg" role="img" aria-label="Carte mentale : ${esc(mp.t)}"></svg>
          <div class="mm-toolbar">
            <button type="button" id="mm-zoom-out" class="fp-btn fp-btn-sm" title="Dézoomer">−</button>
            <button type="button" id="mm-zoom-fit" class="fp-btn fp-btn-sm" title="Recentrer">Recentrer</button>
            <button type="button" id="mm-zoom-in" class="fp-btn fp-btn-sm" title="Zoomer">+</button>
          </div>
        </div>
      ` : `
        <div class="fp-card" id="mm-tree-box">${renderTreeHtml(mp.r, `${ui.m}-${ui.i}`, 0, 0)}</div>
      `}
    `;

    const rerender = () => render(containerEl, { embedded: ui.embedded, _keepState: true });

    const modSel = $("#mm-mod-sel", containerEl);
    if (modSel) {
      modSel.addEventListener("change", e => {
        render(containerEl, { m: Number(e.target.value), i: 0, embedded: ui.embedded });
      });
    }

    $$(".mm-pick-btn", containerEl).forEach(b => b.addEventListener("click", () => {
      render(containerEl, { m: ui.m, i: Number(b.dataset.i), embedded: ui.embedded });
    }));

    $("#mm-toggle-recall", containerEl).addEventListener("click", () => {
      ui.recall = !ui.recall;
      ui.revealed.clear();
      if (ui.recall) ui.collapsed.clear();
      rerender();
    });

    $("#mm-expand-all", containerEl).addEventListener("click", () => {
      ui.collapsed.clear();
      rerender();
    });

    $("#mm-collapse-lvl", containerEl).addEventListener("click", () => {
      initCollapsedTop(mp.r);
      rerender();
    });

    $("#mm-toggle-mode", containerEl).addEventListener("click", () => {
      ui.viewMode = ui.viewMode === "svg" ? "tree" : "svg";
      rerender();
    });

    $("#mm-mastered-cb", containerEl).addEventListener("change", e => {
      if (e.target.checked) state.mapMastered[mapKey] = true;
      else delete state.mapMastered[mapKey];
      store.save();
      if (onProgressChange) onProgressChange();
      rerender();
    });

    const qBtn = $("#mm-quiz-mod", containerEl);
    if (qBtn && onLaunchQuiz) {
      qBtn.addEventListener("click", () => onLaunchQuiz(ui.m));
    }

    if (ui.viewMode === "svg") {
      drawSvg(true);
      bindSvgPanZoom();
      $("#mm-zoom-in", containerEl).addEventListener("click", () => { ui.scale = Math.min(2.2, ui.scale * 1.18); applySvgTransform(); });
      $("#mm-zoom-out", containerEl).addEventListener("click", () => { ui.scale = Math.max(0.25, ui.scale / 1.18); applySvgTransform(); });
      $("#mm-zoom-fit", containerEl).addEventListener("click", () => fitSvgToStage(null));
    } else {
      $$(".mm-tree-item", containerEl).forEach(row => row.addEventListener("click", () => {
        const nid = row.dataset.nid;
        const isLeaf = row.dataset.leaf === "1";
        const hasCh = row.dataset.hasch === "1";
        if (ui.recall && isLeaf) {
          if (ui.revealed.has(nid)) ui.revealed.delete(nid);
          else ui.revealed.add(nid);
          rerender();
          return;
        }
        if (hasCh) {
          if (ui.collapsed.has(nid)) ui.collapsed.delete(nid);
          else ui.collapsed.add(nid);
          rerender();
        }
      }));
    }
  }

  window.addEventListener("fp:themechange", () => {
    if (ui.containerEl && ui.viewMode === "svg" && $("#mm-svg", ui.containerEl)) {
      drawSvg(false);
    }
  });

  return { render };
}
