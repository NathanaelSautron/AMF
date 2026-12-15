/* ============================================================
   finance-prep · shared/js/calc-engine.js
   Moteur d'exercices de calcul pas à pas, vignettes d'éthique
   et tableaux comparatifs (IFRS vs US GAAP) pour CFA® & FRM®
   ============================================================ */

import { $, $$, esc, highlightFigures } from "./utils.js";
import { renderLatexToHtml } from "./formula-engine.js";

export function createCalcEngine({ store, onProgressChange }) {
  const revealedSteps = new Map(); // exId -> number of revealed steps

  function renderCalculations(containerEl, mod) {
    const list = (mod && mod.calculations) || [];
    const state = store.get();
    if (!list.length) {
      containerEl.innerHTML = `<div class="fp-card fp-sm fp-muted">Aucun exercice de calcul disponible pour ce topic.</div>`;
      return;
    }

    containerEl.innerHTML = `
      <div class="fp-stack">
        ${list.map(ex => {
          const shown = revealedSteps.get(ex.id) || 0;
          const totalSteps = (ex.steps || []).length;
          const isDone = !!state.calcDone[ex.id];
          return `
            <article class="fp-card fp-stack-sm">
              <div class="fp-row-between fp-wrap">
                <div>
                  <div class="fp-row fp-wrap" style="gap:6px">
                    <span class="fp-badge fp-badge-primary">${esc(ex.category || "Calcul guidé")}</span>
                    ${isDone ? `<span class="fp-badge fp-badge-success">✓ Résolu</span>` : ""}
                  </div>
                  <h3 class="fp-h3" style="margin-top:6px">${esc(ex.title)}</h3>
                </div>
                <label class="fp-row fp-xs" style="cursor:pointer;gap:6px">
                  <input type="checkbox" class="calc-done-cb" data-id="${esc(ex.id)}" ${isDone ? "checked" : ""} />
                  <span>Maîtrisé</span>
                </label>
              </div>

              <div class="fp-sm" style="line-height:1.6">${highlightFigures(ex.prompt)}</div>

              ${ex.inputs && ex.inputs.length ? `
                <div class="fm-var-grid">
                  ${ex.inputs.map(inp => `
                    <div class="fm-var-item">
                      <strong style="color:var(--primary)">${esc(inp.label)}</strong>
                      <span>${esc(inp.value)}</span>
                    </div>
                  `).join("")}
                </div>
              ` : ""}

              ${shown > 0 ? `
                <div class="fp-stack-sm" style="margin-top:4px">
                  ${ex.steps.slice(0, shown).map((st, idx) => `
                    <div class="calc-step fp-stack-sm">
                      <div class="fp-xs" style="font-weight:700;color:var(--primary)">Étape ${idx + 1} · ${esc(st.title)}</div>
                      <div class="fp-xs" style="line-height:1.55">${highlightFigures(st.detail)}</div>
                      ${st.latex ? `<div style="overflow-x:auto;padding:4px 0">${renderLatexToHtml(st.latex, false)}</div>` : ""}
                    </div>
                  `).join("")}
                </div>
              ` : ""}

              ${shown >= totalSteps && ex.answer ? `
                <div class="fp-card fp-card-sm surf-success fp-stack-sm">
                  <div class="fp-xs" style="font-weight:700;color:var(--success)">Réponse finale : ${highlightFigures(ex.answer)}</div>
                  ${ex.trap ? `<div class="fp-xs fp-muted"><strong>Piège d'examen :</strong> ${highlightFigures(ex.trap)}</div>` : ""}
                </div>
              ` : ""}

              <div class="fp-row fp-wrap" style="gap:8px;padding-top:6px">
                ${shown < totalSteps
                  ? `<button type="button" class="calc-next-btn fp-btn fp-btn-sm fp-btn-primary" data-id="${esc(ex.id)}" data-max="${totalSteps}">${shown === 0 ? "Dévoiler l'étape 1 →" : `Étape suivante (${shown + 1}/${totalSteps}) →`}</button>`
                  : `<button type="button" class="calc-reset-btn fp-btn fp-btn-sm" data-id="${esc(ex.id)}">Masquer la résolution</button>`}
                ${shown < totalSteps ? `<button type="button" class="calc-all-btn fp-btn fp-btn-sm" data-id="${esc(ex.id)}" data-max="${totalSteps}">Tout révéler</button>` : ""}
              </div>
            </article>
          `;
        }).join("")}
      </div>
    `;

    $$(".calc-next-btn", containerEl).forEach(b => b.addEventListener("click", () => {
      const id = b.dataset.id;
      const cur = revealedSteps.get(id) || 0;
      revealedSteps.set(id, Math.min(Number(b.dataset.max), cur + 1));
      renderCalculations(containerEl, mod);
    }));
    $$(".calc-all-btn", containerEl).forEach(b => b.addEventListener("click", () => {
      revealedSteps.set(b.dataset.id, Number(b.dataset.max));
      renderCalculations(containerEl, mod);
    }));
    $$(".calc-reset-btn", containerEl).forEach(b => b.addEventListener("click", () => {
      revealedSteps.set(b.dataset.id, 0);
      renderCalculations(containerEl, mod);
    }));
    $$(".calc-done-cb", containerEl).forEach(cb => cb.addEventListener("change", e => {
      const id = e.target.dataset.id;
      if (e.target.checked) state.calcDone[id] = true;
      else delete state.calcDone[id];
      store.save();
      if (onProgressChange) onProgressChange();
      renderCalculations(containerEl, mod);
    }));
  }

  function renderCases(containerEl, mod) {
    const list = (mod && mod.cases) || [];
    if (!list.length) {
      containerEl.innerHTML = `<div class="fp-card fp-sm fp-muted">Aucune étude de cas disponible pour ce topic.</div>`;
      return;
    }
    containerEl.innerHTML = `
      <div class="fp-stack">
        ${list.map(c => `
          <article class="fp-card fp-stack-sm">
            <div class="fp-row-between fp-wrap">
              <span class="fp-badge fp-badge-accent">${esc(c.standard || "Cas pratique")}</span>
              <span class="fp-xs fp-muted">${esc(c.theme || "")}</span>
            </div>
            <h3 class="fp-h3">${esc(c.title)}</h3>
            <p class="fp-sm" style="line-height:1.6">${esc(c.scenario)}</p>
            <div class="fp-xs" style="font-weight:700;color:var(--primary)">Question : ${esc(c.question)}</div>
            <details class="fp-card fp-card-sm surf-primary" style="margin-top:4px">
              <summary style="cursor:pointer;font-size:13px;font-weight:700;user-select:none">Voir l'analyse éthique &amp; la conclusion</summary>
              <div class="fp-stack-sm" style="margin-top:10px">
                <div class="fp-xs" style="font-weight:700;color:${c.verdict === "Violation" ? "var(--error)" : "var(--success)"}">Verdict : ${esc(c.verdict)}</div>
                <div class="fp-xs" style="line-height:1.55">${esc(c.analysis)}</div>
                ${c.recommended ? `<div class="fp-xs fp-muted"><strong>Conduite recommandée :</strong> ${esc(c.recommended)}</div>` : ""}
              </div>
            </details>
          </article>
        `).join("")}
      </div>
    `;
  }

  function renderComparison(containerEl, mod) {
    const comp = mod && mod.comparison;
    if (!comp || !comp.rows || !comp.rows.length) {
      containerEl.innerHTML = `<div class="fp-card fp-sm fp-muted">Aucun tableau comparatif pour ce topic.</div>`;
      return;
    }
    containerEl.innerHTML = `
      <div class="fp-card fp-stack">
        <div>
          <h3 class="fp-h3">${esc(comp.title)}</h3>
          ${comp.subtitle ? `<p class="fp-xs fp-muted" style="margin-top:3px">${esc(comp.subtitle)}</p>` : ""}
        </div>
        <div class="fp-table-wrap">
          <table class="fp-table" style="min-width:620px">
            <thead>
              <tr>
                ${comp.columns.map(col => `<th>${esc(col)}</th>`).join("")}
              </tr>
            </thead>
            <tbody>
              ${comp.rows.map(r => `
                <tr>
                  <td style="font-weight:600">${esc(r.topic)}</td>
                  <td>${highlightFigures(r.colA)}</td>
                  <td>${highlightFigures(r.colB)}</td>
                  <td class="fp-xs fp-muted">${highlightFigures(r.impact)}</td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  return { renderCalculations, renderCases, renderComparison };
}
