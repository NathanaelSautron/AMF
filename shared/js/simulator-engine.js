/* ============================================================
   finance-prep · shared/js/simulator-engine.js
   Simulateur de score pondéré & suivi des examens blancs
   Supporte AMF (double seuil Cat. A ≥ 27/33 & Cat. C ≥ 70/87)
   et CFA® Level I (10 topics S1/S2 · projection /180 vs MPS indicatif)
   ============================================================ */

import { $, $$, esc, showToast } from "./utils.js";

export function createSimulatorEngine({
  mode, // "amf" | "cfa"
  modules,
  store,
  exportFilename,
  subtitle,
  mockFields,
  appendixHtml,
  onLaunchExam,
  onLaunchModuleQuiz,
  onOpenModule,
  onProgressChange
}) {
  function getModuleRate(k) {
    const state = store.get();
    const man = state.manualRates[k];
    if (man !== null && man !== "" && !Number.isNaN(Number(man))) {
      return { rate: Number(man), source: "manual" };
    }
    const stat = state.qcmByMod[k];
    if (stat && stat.total > 0) {
      return { rate: Math.round((stat.ok / stat.total) * 100), source: "auto", ok: stat.ok, total: stat.total };
    }
    return { rate: null, source: "none" };
  }

  function computeProjection() {
    if (mode === "amf") {
      let a = 0, c = 0, wA = 0, wC = 0, evalMods = 0;
      modules.forEach((mod, k) => {
        const eff = getModuleRate(k);
        if (eff.rate === null) return;
        evalMods++;
        const r = eff.rate / 100;
        const wa = mod.weights.catA || 0;
        const wc = mod.weights.catC || 0;
        if (wa) { a += wa * r; wA += wa; }
        if (wc) { c += wc * r; wC += wc; }
      });
      const projA = wA ? (a / wA) * 33 : null;
      const projC = wC ? (c / wC) * 87 : null;
      return {
        hasData: evalMods > 0,
        evalMods,
        a: projA,
        c: projC,
        passA: projA !== null && projA >= 27,
        passC: projC !== null && projC >= 70,
        pass: projA !== null && projC !== null && projA >= 27 && projC >= 70
      };
    }

    // CFA® Level I weighted projection (10 topics, midpoint weights summing to 100%, /180)
    let weightedSum = 0, weightSeen = 0;
    let s1Sum = 0, s1W = 0, s2Sum = 0, s2W = 0;
    let evalMods = 0;
    modules.forEach((mod, k) => {
      const eff = getModuleRate(k);
      if (eff.rate === null) return;
      evalMods++;
      const w = mod.weightMid || 10;
      weightedSum += eff.rate * w;
      weightSeen += w;
      if (mod.session === 1) { s1Sum += eff.rate * w; s1W += w; }
      else { s2Sum += eff.rate * w; s2W += w; }
    });
    const pct = weightSeen ? weightedSum / weightSeen : null;
    const score180 = pct !== null ? (pct / 100) * 180 : null;
    const s1Pct = s1W ? Math.round(s1Sum / s1W) : null;
    const s2Pct = s2W ? Math.round(s2Sum / s2W) : null;
    return {
      hasData: evalMods > 0,
      evalMods,
      pct,
      score180,
      s1Pct,
      s2Pct,
      pass: pct !== null && pct >= 70
    };
  }

  function render(containerEl) {
    const state = store.get();
    const proj = computeProjection();

    const projCardHtml = mode === "amf" ? `
      <div class="fp-card fp-col-5 fp-stack">
        <div class="fp-row-between">
          <h2 class="fp-h3">Score projeté (pondéré)</h2>
          <span class="fp-badge ${!proj.hasData ? "fp-badge-muted" : (proj.pass ? "fp-badge-success" : "fp-badge-warning")}">
            ${!proj.hasData ? "En attente de QCM" : (proj.pass ? "Seuils atteints" : `${proj.evalMods}/${modules.length} modules`)}
          </span>
        </div>
        <div class="fp-grid fp-grid-2" style="gap:10px">
          <div style="padding:12px;border-radius:10px;background:var(--bg);border:1px solid var(--border)">
            <div class="fp-xs fp-muted">Catégorie A (seuil 27/33)</div>
            <div class="fp-serif tabular-nums" style="font-size:26px;font-weight:700;margin-top:4px;color:${proj.a === null ? "var(--muted)" : (proj.passA ? "var(--success)" : "var(--error)")}">${proj.a !== null ? proj.a.toFixed(1).replace(".", ",") : "—"} <span class="fp-xs fp-muted">/ 33</span></div>
            <div class="fp-xs fp-muted tabular-nums">${proj.a !== null ? `${Math.round(proj.a / 33 * 100)} % estimé` : "Aucun module A évalué"}</div>
          </div>
          <div style="padding:12px;border-radius:10px;background:var(--bg);border:1px solid var(--border)">
            <div class="fp-xs fp-muted">Catégorie C (seuil 70/87)</div>
            <div class="fp-serif tabular-nums" style="font-size:26px;font-weight:700;margin-top:4px;color:${proj.c === null ? "var(--muted)" : (proj.passC ? "var(--success)" : "var(--error)")}">${proj.c !== null ? proj.c.toFixed(1).replace(".", ",") : "—"} <span class="fp-xs fp-muted">/ 87</span></div>
            <div class="fp-xs fp-muted tabular-nums">${proj.c !== null ? `${Math.round(proj.c / 87 * 100)} % estimé` : "Aucun module C évalué"}</div>
          </div>
        </div>
        <div class="fp-row-between fp-wrap" style="gap:8px">
          <p class="fp-xs fp-muted">${proj.hasData ? `Pondéré sur les ${proj.evalMods}/12 modules évalués (barème officiel AMF).` : "Fais un QCM ou saisis un taux manuel ci-dessous pour activer la projection."}</p>
          ${onLaunchExam ? `<button type="button" id="sim-launch-exam" class="fp-btn fp-btn-sm fp-btn-primary">Examen blanc 120 QCM</button>` : ""}
        </div>
      </div>
    ` : mode === "frm" ? `
      <div class="fp-card fp-card-accent fp-col-5 fp-stack">
        <div class="fp-row-between">
          <h2 class="fp-h3">Score projeté FRM® Part I &amp; II</h2>
          <span class="fp-badge ${!proj.hasData ? "fp-badge-muted" : (proj.pass ? "fp-badge-success" : "fp-badge-warning")}">
            ${!proj.hasData ? "En attente de QCM" : (proj.pass ? "Au-dessus du repère ~70 %" : `${proj.evalMods}/${modules.length} domaines`)}
          </span>
        </div>
        <div class="fp-grid fp-grid-2" style="gap:10px">
          <div style="padding:12px;border-radius:10px;background:var(--bg);border:1px solid var(--border)">
            <div class="fp-xs fp-muted">Part I pondéré (/100)</div>
            <div class="fp-serif tabular-nums" style="font-size:26px;font-weight:700;margin-top:4px;color:${proj.s1Pct === null ? "var(--muted)" : (proj.s1Pct >= 70 ? "var(--success)" : "var(--warning)")}">${proj.s1Pct !== null ? Math.round(proj.s1Pct) : "—"} <span class="fp-xs fp-muted">/ 100</span></div>
            <div class="fp-xs fp-muted tabular-nums">${proj.s1Pct !== null ? `${proj.s1Pct} % (4 domaines)` : "Aucun domaine Part I évalué"}</div>
          </div>
          <div style="padding:12px;border-radius:10px;background:var(--bg);border:1px solid var(--border)">
            <div class="fp-xs fp-muted">Part II pondéré (/80)</div>
            <div class="fp-serif tabular-nums" style="font-size:26px;font-weight:700;margin-top:4px;color:${proj.s2Pct === null ? "var(--muted)" : (proj.s2Pct >= 70 ? "var(--success)" : "var(--warning)")}">${proj.s2Pct !== null ? Math.round((proj.s2Pct / 100) * 80) : "—"} <span class="fp-xs fp-muted">/ 80</span></div>
            <div class="fp-xs fp-muted tabular-nums">${proj.s2Pct !== null ? `${proj.s2Pct} % (5 domaines)` : "Aucun domaine Part II évalué"}</div>
          </div>
        </div>
        <div class="fp-row-between fp-wrap" style="gap:8px">
          <p class="fp-xs fp-muted">Repère indicatif (~70 %) : le seuil de réussite officiel est déterminé par le comité GARP.</p>
          ${onLaunchExam ? `<button type="button" id="sim-launch-exam" class="fp-btn fp-btn-sm fp-btn-primary">Lancer un Mock FRM®</button>` : ""}
        </div>
      </div>
    ` : `
      <div class="fp-card fp-card-accent fp-col-5 fp-stack">
        <div class="fp-row-between">
          <h2 class="fp-h3">Score projeté CFA® Level I</h2>
          <span class="fp-badge ${!proj.hasData ? "fp-badge-muted" : (proj.pass ? "fp-badge-success" : "fp-badge-warning")}">
            ${!proj.hasData ? "En attente de QCM" : (proj.pass ? "Au-dessus du repère ~70 %" : `${proj.evalMods}/${modules.length} topics`)}
          </span>
        </div>
        <div class="fp-grid fp-grid-2" style="gap:10px">
          <div style="padding:12px;border-radius:10px;background:var(--bg);border:1px solid var(--border)">
            <div class="fp-xs fp-muted">Projection pondérée (/180)</div>
            <div class="fp-serif tabular-nums" style="font-size:26px;font-weight:700;margin-top:4px;color:${proj.pct === null ? "var(--muted)" : (proj.pass ? "var(--success)" : "var(--warning)")}">${proj.score180 !== null ? Math.round(proj.score180) : "—"} <span class="fp-xs fp-muted">/ 180</span></div>
            <div class="fp-xs fp-muted tabular-nums">${proj.pct !== null ? `${Math.round(proj.pct)} % (repère MPS ≈ 70 %)` : "Aucun topic évalué"}</div>
          </div>
          <div style="padding:12px;border-radius:10px;background:var(--bg);border:1px solid var(--border)">
            <div class="fp-xs fp-muted">Équilibre Sessions 1 &amp; 2</div>
            <div class="fp-sm tabular-nums" style="margin-top:6px;font-weight:700">S1 : ${proj.s1Pct !== null ? `${proj.s1Pct} %` : "—"}</div>
            <div class="fp-sm tabular-nums" style="margin-top:2px;font-weight:700">S2 : ${proj.s2Pct !== null ? `${proj.s2Pct} %` : "—"}</div>
          </div>
        </div>
        <div class="fp-row-between fp-wrap" style="gap:8px">
          <p class="fp-xs fp-muted">Repère indicatif (~70 %) : le MPS officiel est fixé par CFA Institute à chaque session.</p>
          ${onLaunchExam ? `<button type="button" id="sim-launch-exam" class="fp-btn fp-btn-sm fp-btn-primary">Lancer un Mock</button>` : ""}
        </div>
      </div>
    `;

    const mockLoggerHtml = `
      <div class="fp-card fp-col-7 fp-stack">
        <h2 class="fp-h3">${mode === "amf" ? "Suivi des Examens blancs (J8 & J15)" : mode === "frm" ? "Journal des Mock Exams FRM® (Part I · 100 Q & Part II · 80 Q)" : "Journal des Mock Exams (Session 1 · 90 Q + Session 2 · 90 Q)"}</h2>
        <div class="fp-grid fp-grid-2" style="gap:10px">
          ${mockFields.map(slot => {
            const eb = state.mockExams[slot.key] || { a: "", c: "" };
            const statusHtml = slot.evalBadge(eb);
            return `
              <div class="fp-stack-sm" style="padding:12px;border-radius:10px;background:var(--bg);border:1px solid var(--border)">
                <div class="fp-row-between">
                  <span class="fp-xs" style="font-weight:700">${esc(slot.label)}</span>
                  ${statusHtml}
                </div>
                <div class="fp-grid fp-grid-2" style="gap:8px">
                  <label class="fp-xs fp-muted">
                    ${esc(slot.fieldALabel)}
                    <input type="number" min="0" max="${slot.fieldAMax}" class="sim-mock-inp fp-input fp-input-full tabular-nums" style="margin-top:4px;font-weight:700" data-eb="${esc(slot.key)}" data-field="a" value="${esc(eb.a)}" placeholder="${esc(slot.fieldAPlaceholder)}" />
                  </label>
                  <label class="fp-xs fp-muted">
                    ${esc(slot.fieldCLabel)}
                    <input type="number" min="0" max="${slot.fieldCMax}" class="sim-mock-inp fp-input fp-input-full tabular-nums" style="margin-top:4px;font-weight:700" data-eb="${esc(slot.key)}" data-field="c" value="${esc(eb.c)}" placeholder="${esc(slot.fieldCPlaceholder)}" />
                  </label>
                </div>
              </div>
            `;
          }).join("")}
        </div>
      </div>
    `;

    containerEl.innerHTML = `
      <div class="fp-page-head">
        <div>
          <h1 class="fp-h1">Diagnostic &amp; simulateur</h1>
          <p class="fp-sub">${esc(subtitle)}</p>
        </div>
        <div class="fp-row fp-wrap" style="gap:6px">
          <button type="button" id="sim-export" class="fp-btn fp-btn-sm">Exporter JSON</button>
          <label class="fp-btn fp-btn-sm" style="cursor:pointer">
            Importer JSON
            <input id="sim-import" type="file" accept="application/json" class="hidden" />
          </label>
          <button type="button" id="sim-reset" class="fp-btn fp-btn-sm fp-btn-danger">Réinitialiser</button>
        </div>
      </div>

      <div class="fp-grid fp-grid-12">
        ${projCardHtml}
        ${mockLoggerHtml}
      </div>

      <div class="fp-card fp-stack">
        <div class="fp-row-between fp-wrap">
          <div>
            <h2 class="fp-h3">Répartition officielle &amp; suivi par ${mode === "amf" ? "module" : mode === "frm" ? "domaine" : "topic"}</h2>
            <p class="fp-xs fp-muted" style="margin-top:2px">Le score QCM se met à jour automatiquement ; laisse « Taux manuel » vide pour utiliser tes scores du site.</p>
          </div>
          <button type="button" id="sim-clear-manual" class="fp-btn fp-btn-sm">Effacer taux manuels</button>
        </div>

        <div class="fp-table-wrap">
          <table class="fp-table" style="min-width:660px">
            <thead>
              <tr>
                <th>${mode === "amf" ? "Module AMF" : mode === "frm" ? "Domaine FRM® (2026)" : "Topic CFA® Level I (2027)"}</th>
                <th>Poids examen</th>
                <th>Score QCM site</th>
                <th>Taux manuel %</th>
                <th>Avancement</th>
                <th style="text-align:right">Action</th>
              </tr>
            </thead>
            <tbody>
              ${modules.map((mod, k) => {
                const eff = getModuleRate(k);
                const autoStat = state.qcmByMod[k];
                const autoPct = autoStat && autoStat.total > 0 ? Math.round((autoStat.ok / autoStat.total) * 100) : null;
                const manVal = state.manualRates[k] !== null && state.manualRates[k] !== "" ? state.manualRates[k] : "";
                const threshold = mode === "amf" ? 80 : 70;
                const weightLabel = mode === "amf"
                  ? `${mod.weights.catA + mod.weights.catC} Q${mod.weights.catA ? ` (${mod.weights.catA} A)` : ""}`
                  : mode === "frm"
                    ? `${mod.weightLabel}`
                    : `S${mod.session} · ${mod.weightLabel}`;
                const fcList = mod.flashcards || [];
                const fcDone = fcList.filter(c => state.fcRating[c.id] === 3).length;
                const mapsList = mod.maps || [];
                const mapsDone = mapsList.filter((_, j) => state.mapMastered[`${k}-${j}`]).length;
                const progLabel = mode === "amf"
                  ? `${mapsDone}/${mapsList.length} cartes`
                  : `${fcDone}/${fcList.length} FC`;
                return `
                  <tr>
                    <td>
                      <button type="button" class="sim-open-mod" data-m="${k}" style="background:none;border:none;padding:0;text-align:left;font-weight:600;color:var(--fg)">
                        ${esc(mod.shortCode || `M${mod.number}`)} · ${esc(mod.name)}
                      </button>
                    </td>
                    <td class="fp-xs fp-muted tabular-nums" style="white-space:nowrap">${esc(weightLabel)}</td>
                    <td class="fp-xs tabular-nums">
                      ${autoPct !== null
                        ? `<strong style="color:${autoPct >= threshold ? "var(--success)" : "var(--error)"}">${autoPct} %</strong> <span class="fp-muted">(${autoStat.ok}/${autoStat.total})</span>`
                        : `<span class="fp-muted">—</span>`}
                    </td>
                    <td>
                      <input type="number" min="0" max="100" step="1" placeholder="Auto"
                             class="sim-rate-inp fp-input tabular-nums" style="width:74px;text-align:right;font-weight:700;padding:5px 8px;color:${eff.rate === null ? "var(--muted)" : (eff.rate >= threshold ? "var(--success)" : "var(--error)")}"
                             data-k="${k}" value="${esc(manVal)}" />
                    </td>
                    <td class="fp-xs fp-muted tabular-nums">${esc(progLabel)}</td>
                    <td style="text-align:right">
                      <button type="button" class="sim-quiz-mod fp-btn fp-btn-sm fp-btn-subtle" data-m="${k}">QCM</button>
                    </td>
                  </tr>
                `;
              }).join("")}
            </tbody>
          </table>
        </div>
      </div>

      ${appendixHtml || ""}
    `;

    const examBtn = $("#sim-launch-exam", containerEl);
    if (examBtn && onLaunchExam) examBtn.addEventListener("click", () => onLaunchExam());

    $("#sim-export", containerEl).addEventListener("click", () => store.exportJson(exportFilename));
    $("#sim-import", containerEl).addEventListener("change", e => {
      store.importJson(e.target.files[0], () => {
        if (onProgressChange) onProgressChange();
        render(containerEl);
      });
    });
    $("#sim-reset", containerEl).addEventListener("click", () => {
      if (!confirm("Réinitialiser toute ta progression sur cette plateforme ?")) return;
      store.reset();
      if (onProgressChange) onProgressChange();
      render(containerEl);
      showToast("Progression réinitialisée.");
    });

    $("#sim-clear-manual", containerEl).addEventListener("click", () => {
      state.manualRates = Array(modules.length).fill(null);
      store.save();
      render(containerEl);
      showToast("Taux manuels effacés.");
    });

    $$(".sim-mock-inp", containerEl).forEach(inp => {
      inp.addEventListener("input", e => {
        const eb = e.target.dataset.eb;
        const field = e.target.dataset.field;
        if (!state.mockExams[eb]) state.mockExams[eb] = { a: "", c: "" };
        state.mockExams[eb][field] = e.target.value;
        store.save();
      });
      inp.addEventListener("change", () => render(containerEl));
    });

    $$(".sim-rate-inp", containerEl).forEach(inp => inp.addEventListener("change", e => {
      const k = Number(e.target.dataset.k);
      const raw = e.target.value.trim();
      state.manualRates[k] = raw === "" ? null : Math.max(0, Math.min(100, Number(raw) || 0));
      store.save();
      render(containerEl);
    }));

    $$(".sim-open-mod", containerEl).forEach(b => b.addEventListener("click", () => {
      if (onOpenModule) onOpenModule(Number(b.dataset.m));
    }));
    $$(".sim-quiz-mod", containerEl).forEach(b => b.addEventListener("click", () => {
      if (onLaunchModuleQuiz) onLaunchModuleQuiz(Number(b.dataset.m));
    }));
  }

  return { render, computeProjection, getModuleRate };
}
