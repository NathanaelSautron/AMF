/* ============================================================
   finance-prep · shared/js/formula-engine.js
   Moteur de Formules KaTeX (variables, exemple chiffré, lien QCM
   associés, et récapitulatif global imprimable PDF)
   ============================================================ */

import { $, $$, esc, highlightFigures } from "./utils.js";

export function renderLatexToHtml(tex, displayMode = true) {
  if (window.katex && typeof window.katex.renderToString === "function") {
    try {
      return window.katex.renderToString(String(tex || ""), {
        displayMode,
        throwOnError: false,
        strict: false
      });
    } catch (_) {}
  }
  return `<code class="fp-mono">${esc(tex)}</code>`;
}

export function renderFormulaCardHtml(fm, modLabel) {
  const varsHtml = (fm.vars || []).map(v => `
    <div class="fm-var-item">
      <span style="font-weight:700;color:var(--primary);flex-shrink:0">${renderLatexToHtml(v.sym, false)}</span>
      <span class="fp-muted">${esc(v.desc)}</span>
    </div>
  `).join("");

  return `
    <article class="fp-card fp-stack-sm" id="fm-${esc(fm.id)}">
      <div class="fp-row-between fp-wrap">
        <div>
          <div class="fp-xs fp-muted">${esc(modLabel)}</div>
          <h3 class="fp-h3" style="margin-top:2px">${esc(fm.name)}</h3>
        </div>
        <div class="fp-row fp-wrap" style="gap:6px">
          ${fm.tag ? `<span class="fp-badge fp-badge-accent">${esc(fm.tag)}</span>` : ""}
          ${fm.qcmIds && fm.qcmIds.length ? `<button type="button" class="fm-quiz-btn fp-btn fp-btn-sm fp-btn-subtle no-print" data-fmid="${esc(fm.id)}">QCM associés (${fm.qcmIds.length}) →</button>` : ""}
        </div>
      </div>

      ${fm.summary ? `<p class="fp-xs fp-muted">${esc(fm.summary)}</p>` : ""}

      <div class="fm-eq-box">${renderLatexToHtml(fm.latex, true)}</div>

      ${varsHtml ? `
        <div class="fp-stack-sm">
          <div class="fp-xs" style="font-weight:700">Variables</div>
          <div class="fm-var-grid">${varsHtml}</div>
        </div>
      ` : ""}

      ${fm.example ? `
        <div class="fm-example fp-stack-sm">
          <div class="fp-xs" style="font-weight:700;color:var(--accent-2, var(--primary))">Exemple chiffré</div>
          <div class="fp-xs" style="line-height:1.55">${highlightFigures(fm.example.given)}</div>
          ${fm.example.calcLatex ? `<div style="overflow-x:auto;padding:4px 0">${renderLatexToHtml(fm.example.calcLatex, false)}</div>` : ""}
          <div class="fp-xs" style="font-weight:600;color:var(--fg)">Résultat : ${highlightFigures(fm.example.result)}</div>
        </div>
      ` : ""}
    </article>
  `;
}

export function createFormulaEngine({ modules, platformTitle, onLaunchLinkedQuiz }) {
  let filterMod = "all";

  function bindCardEvents(containerEl, formulaList) {
    const byId = new Map(formulaList.map(f => [f.id, f]));
    $$(".fm-quiz-btn", containerEl).forEach(btn => btn.addEventListener("click", () => {
      const fm = byId.get(btn.dataset.fmid);
      if (fm && fm.qcmIds && fm.qcmIds.length && onLaunchLinkedQuiz) {
        onLaunchLinkedQuiz(fm.qcmIds, `QCM · ${fm.name}`);
      }
    }));
  }

  function renderModuleTab(containerEl, modIdx) {
    const mod = modules[modIdx];
    const list = (mod && mod.formulas) || [];
    if (!list.length) {
      containerEl.innerHTML = `
        <div class="fp-card fp-stack-sm">
          <h3 class="fp-h3">Formules · ${esc(mod.name)}</h3>
          <p class="fp-sm fp-muted">Ce module est principalement réglementaire ou qualitatif : aucune fiche formule quantitative n'y est requise pour l'instant.</p>
        </div>
      `;
      return;
    }

    containerEl.innerHTML = `
      <div class="fp-row-between fp-wrap no-print">
        <span class="fp-xs fp-muted"><strong>${list.length}</strong> formule${list.length > 1 ? "s" : ""} clé${list.length > 1 ? "s" : ""} avec variables et exemples chiffrés</span>
        <button type="button" id="fm-print-mod" class="fp-btn fp-btn-sm">Imprimer ces formules (PDF)</button>
      </div>
      <div class="fp-stack">
        ${list.map(fm => renderFormulaCardHtml(fm, `${mod.shortCode || `M${mod.number}`} · ${mod.name}`)).join("")}
      </div>
    `;
    const pBtn = $("#fm-print-mod", containerEl);
    if (pBtn) pBtn.addEventListener("click", () => window.print());
    bindCardEvents(containerEl, list);
  }

  function renderGlobalSheet(containerEl, opts = {}) {
    if (opts.modIdx !== undefined) filterMod = String(opts.modIdx);

    const modsWithFormulas = modules
      .map((m, idx) => ({ mod: m, idx, count: (m.formulas || []).length }))
      .filter(x => x.count > 0);

    const allFormulas = [];
    modsWithFormulas.forEach(({ mod, idx }) => {
      if (filterMod !== "all" && Number(filterMod) !== idx) return;
      mod.formulas.forEach(fm => allFormulas.push({ fm, mod }));
    });

    const totalAll = modsWithFormulas.reduce((acc, x) => acc + x.count, 0);

    containerEl.innerHTML = `
      <div class="fp-page-head">
        <div>
          <h1 class="fp-h1">Récapitulatif des Formules · ${esc(platformTitle)}</h1>
          <p class="fp-sub">${totalAll} fiches formules rendues en KaTeX avec définition des variables, exemples chiffrés et liens directs vers les QCM.</p>
        </div>
        <div class="fp-row fp-wrap no-print" style="gap:8px">
          ${totalAll > 0 ? `<button type="button" id="fm-print-all" class="fp-btn fp-btn-primary">Imprimer / PDF</button>` : ""}
        </div>
      </div>

      ${totalAll === 0 ? `
        <div class="fp-card fp-stack-sm">
          <h2 class="fp-h3">Rubrique Formules prête</h2>
          <p class="fp-sm fp-muted">Aucune fiche formule n'a encore été ajoutée pour cette certification. La structure JSON (champ <code>formulas[]</code> dans chaque module) et le rendu KaTeX imprimable sont prêts.</p>
        </div>
      ` : `
        <div class="fp-row fp-wrap no-print" style="gap:6px">
          <button type="button" class="fm-filter-btn fp-btn fp-btn-sm ${filterMod === "all" ? "fp-btn-primary" : ""}" data-f="all">Tous (${totalAll})</button>
          ${modsWithFormulas.map(({ mod, idx, count }) => `
            <button type="button" class="fm-filter-btn fp-btn fp-btn-sm ${filterMod === String(idx) ? "fp-btn-primary" : ""}" data-f="${idx}">${esc(mod.shortCode || `M${mod.number}`)} (${count})</button>
          `).join("")}
        </div>

        <div class="fp-stack">
          ${allFormulas.map(({ fm, mod }) => renderFormulaCardHtml(fm, `${mod.shortCode || `M${mod.number}`} · ${mod.name}`)).join("")}
        </div>
      `}
    `;

    const printBtn = $("#fm-print-all", containerEl);
    if (printBtn) printBtn.addEventListener("click", () => window.print());
    $$(".fm-filter-btn", containerEl).forEach(b => b.addEventListener("click", () => {
      filterMod = b.dataset.f;
      renderGlobalSheet(containerEl);
    }));
    bindCardEvents(containerEl, allFormulas.map(x => x.fm));

    if (opts.formulaId) {
      const target = document.getElementById(`fm-${opts.formulaId}`);
      if (target) target.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }

  return { renderModuleTab, renderGlobalSheet };
}
