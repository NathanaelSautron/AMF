/* ============================================================
   finance-prep · frm/app.js
   Plateforme FRM® Part I & Part II (2026) branchée sur shared/
   ============================================================ */

import { FRM_CONFIG } from "./config.js";
import { initTheme } from "../shared/js/theme.js";
import { createStore } from "../shared/js/storage.js";
import { mountAppShell } from "../shared/js/app-shell.js";
import { createFlashcardEngine } from "../shared/js/flashcard-engine.js";
import { createQuizEngine } from "../shared/js/quiz-engine.js";
import { createSimulatorEngine } from "../shared/js/simulator-engine.js";
import { createFormulaEngine } from "../shared/js/formula-engine.js";
import {
  $, $$, esc, shuffle, highlightFigures, buildSearchIndexFromModules, loadModuleJsonFiles, showToast
} from "../shared/js/utils.js";

initTheme("frm");

const store = createStore(
  FRM_CONFIG.storageKey,
  () => ({
    mapMastered: {},
    fcRating: {},
    qcmSeen: {},
    qcmMissed: {},
    qcmByMod: {},
    calcDone: {},
    manualRates: Array(9).fill(null),
    mockExams: { m1: { a: "", c: "" }, m2: { a: "", c: "" } },
    quizHistory: [],
    notes: {}
  })
);

let modules = [];
let allFlashcards = [];
let allQcm = [];
let activeModIdx = 0;
let activeModTab = "formulas";

async function bootstrap() {
  const rootEl = document.getElementById("app");
  rootEl.innerHTML = `<div style="padding:48px;text-align:center" class="fp-sm fp-muted">Chargement des 9 domaines FRM® Part I &amp; II (2026)…</div>`;

  try {
    modules = await loadModuleJsonFiles(FRM_CONFIG.dataBasePath, FRM_CONFIG.moduleFiles);
    allFlashcards = [];
    allQcm = [];

    modules.forEach((mod, mIdx) => {
      mod.index = mIdx;
      (mod.flashcards || []).forEach(fc => allFlashcards.push({
        ...fc,
        m: mIdx,
        modName: `${mod.shortCode} · ${mod.name}`,
        part: mod.part,
        badge: `Part ${mod.part === 1 ? "I" : "II"}`
      }));
      (mod.qcm || []).forEach(q => allQcm.push({
        ...q,
        m: mIdx,
        i: 0,
        part: mod.part,
        topicSub: q.topicSub || mod.name
      }));
    });
  } catch (err) {
    rootEl.innerHTML = `
      <div style="max-width:560px;margin:48px auto;padding:24px" class="fp-card fp-stack-sm">
        <h1 class="fp-h2">Chargement des domaines FRM® impossible</h1>
        <p class="fp-sm fp-muted">${esc(err.message)}</p>
        <p class="fp-xs fp-muted">Ouvre le site via GitHub Pages ou un serveur HTTP local (<code>python3 -m http.server</code>).</p>
      </div>
    `;
    return;
  }

  const totalFormulas = modules.reduce((acc, m) => acc + (m.formulas || []).length, 0);
  const totalSyntheses = modules.reduce((acc, m) => acc + (m.syntheses || []).length, 0);

  let shell;
  let flashcardEngine;
  let quizEngine;
  let simEngine;
  let formulaEngine;

  function updateChrome() {
    const state = store.get();
    const fcDone = allFlashcards.filter(c => state.fcRating[c.id] === 3).length;
    const qSeen = allQcm.filter(q => state.qcmSeen[q.id]).length;
    const denom = allFlashcards.length + allQcm.length;
    const pct = denom ? Math.round(((fcDone + qSeen) / denom) * 100) : 0;
    shell.updateProgress(pct, `${pct} %`, `${fcDone}/${allFlashcards.length} FC · ${qSeen}/${allQcm.length} QCM`);
    const bDom = $("#badge-dom");
    if (bDom) bDom.textContent = `${modules.length}`;
    const bFc = $("#badge-fc");
    if (bFc) bFc.textContent = `${allFlashcards.length}`;
    const bQz = $("#badge-qz");
    if (bQz) bQz.textContent = `${allQcm.length}`;
    const bFm = $("#badge-fm");
    if (bFm) bFm.textContent = `${totalFormulas}`;
  }

  function renderOverview(containerEl) {
    const state = store.get();
    const p1 = modules.filter(m => m.part === 1);
    const p2 = modules.filter(m => m.part === 2);

    const renderDomCard = mod => {
      const mIdx = mod.index;
      const stat = state.qcmByMod[mIdx];
      const pct = stat && stat.total > 0 ? Math.round((stat.ok / stat.total) * 100) : null;
      const fcDone = (mod.flashcards || []).filter(c => state.fcRating[c.id] === 3).length;
      return `
        <article class="fp-card fp-card-sm frm-domain-card" style="display:flex;flex-direction:column;justify-content:space-between;gap:12px">
          <div class="fp-stack-sm">
            <div class="fp-row-between">
              <span class="fp-badge fp-badge-primary">${esc(mod.shortCode)} · ${esc(mod.weightLabel)}</span>
              ${pct !== null
                ? `<span class="fp-badge tabular-nums ${pct >= 70 ? "fp-badge-success" : "fp-badge-warning"}">${pct} % QCM</span>`
                : `<span class="fp-xs fp-muted tabular-nums">${(mod.formulas || []).length} formules</span>`}
            </div>
            <div>
              <h3 class="fp-h3">${esc(mod.name)}</h3>
              <p class="fp-xs fp-muted" style="margin-top:3px">${esc(mod.summary)}</p>
            </div>
            <div class="fp-xs fp-muted"><strong>Sections 2026 :</strong> ${esc(mod.sectionsRef || "")}</div>
          </div>
          <div class="fp-row-between fp-xs" style="padding-top:10px;border-top:1px solid var(--border)">
            <span class="fp-muted tabular-nums">${fcDone}/${(mod.flashcards || []).length} FC · ${(mod.qcm || []).length} QCM</span>
            <button type="button" class="ov-open-dom fp-btn fp-btn-sm fp-btn-subtle" data-m="${mIdx}">Étudier →</button>
          </div>
        </article>
      `;
    };

    containerEl.innerHTML = `
      <div class="fp-page-head">
        <div>
          <div class="fp-kicker">Formula Sheet 2026 · Part I (100 Q · 4 h) &amp; Part II (80 Q · 4 h)</div>
          <h1 class="fp-h1" style="margin-top:3px">FRM® Part I &amp; II — Risk Management Desk</h1>
          <p class="fp-sub">48 fiches de formules KaTeX alignées sur les programmes 2026 Part I &amp; Part II, 18 synthèses FR, flashcards, QCM à 4 choix et simulateur pondéré.</p>
        </div>
        <div class="fp-row fp-wrap" style="gap:8px">
          <button type="button" id="ov-fm-btn" class="fp-btn fp-btn-primary fp-btn-sm">Formules 2026 (${totalFormulas} · PDF)</button>
          <button type="button" id="ov-qz-btn" class="fp-btn fp-btn-sm">Sprint QCM</button>
        </div>
      </div>

      <div class="fp-grid fp-grid-4">
        <div class="fp-card fp-card-sm">
          <div class="fp-xs fp-muted">Formules KaTeX 2026</div>
          <div class="fp-h2 tabular-nums" style="margin-top:4px">${totalFormulas} fiches</div>
          <div class="fp-xs fp-muted">24 Part I · 24 Part II · PDF</div>
        </div>
        <div class="fp-card fp-card-sm">
          <div class="fp-xs fp-muted">Banque d'entraînement</div>
          <div class="fp-h2 tabular-nums" style="margin-top:4px">${allQcm.length} QCM</div>
          <div class="fp-xs fp-muted">4 choix · ${allFlashcards.length} flashcards</div>
        </div>
        <div class="fp-card fp-card-sm">
          <div class="fp-xs fp-muted">Synthèses FR</div>
          <div class="fp-h2 tabular-nums" style="margin-top:4px">${totalSyntheses} fiches</div>
          <div class="fp-xs fp-muted">VaR/ES · GARCH · BSM · Kupiec · Merton</div>
        </div>
        <div class="fp-card fp-card-sm">
          <div class="fp-xs fp-muted">Format officiel GARP</div>
          <div class="fp-h2 tabular-nums" style="margin-top:4px">100 / 80 Q</div>
          <div class="fp-xs fp-muted">4 choix · 240 min par partie</div>
        </div>
      </div>

      <section class="fp-stack">
        <div class="fp-row-between fp-wrap">
          <h2 class="fp-h2">FRM® Part I · 4 domaines (100 QCM · 4 h)</h2>
          <span class="fp-xs fp-muted">FRM (20 %) · QTA (20 %) · FMP (30 %) · VRM (30 %)</span>
        </div>
        <div class="fp-grid fp-grid-2">${p1.map(renderDomCard).join("")}</div>
      </section>

      <section class="fp-stack">
        <div class="fp-row-between fp-wrap">
          <h2 class="fp-h2">FRM® Part II · 5 domaines (80 QCM · 4 h)</h2>
          <span class="fp-xs fp-muted">MR (20 %) · CR (20 %) · OR (20 %) · LR (15 %) · IM (15 %) · Current Issues (10 %)</span>
        </div>
        <div class="fp-grid fp-grid-3">${p2.map(renderDomCard).join("")}</div>
      </section>
    `;

    $("#ov-fm-btn", containerEl).addEventListener("click", () => shell.setView("formulas"));
    $("#ov-qz-btn", containerEl).addEventListener("click", () => shell.setView("quiz", { autoMode: "mix20" }));
    $$(".ov-open-dom", containerEl).forEach(b => b.addEventListener("click", () => {
      shell.setView("domains", { m: Number(b.dataset.m) });
    }));
  }

  function renderDomainWorkspace(containerEl, opts = {}) {
    if (typeof opts.m === "number") activeModIdx = opts.m;
    const mod = modules[activeModIdx] || modules[0];
    const allowedTabs = ["synthesis", "formulas", "flashcards", "qcm"];
    if (opts.tab && allowedTabs.includes(opts.tab)) activeModTab = opts.tab;
    else if (!allowedTabs.includes(activeModTab)) activeModTab = "formulas";

    containerEl.innerHTML = `
      <div class="fp-page-head">
        <div>
          <div class="fp-row fp-wrap" style="gap:8px;margin-bottom:4px">
            <span class="fp-badge fp-badge-primary">FRM® Part ${mod.part === 1 ? "I" : "II"}</span>
            <span class="fp-badge fp-badge-accent">Poids : ${esc(mod.weightLabel)}</span>
            ${mod.sectionsRef ? `<span class="fp-xs fp-muted">${esc(mod.sectionsRef)}</span>` : ""}
          </div>
          <h1 class="fp-h1">${esc(mod.shortCode)} · ${esc(mod.name)}</h1>
          <p class="fp-sub">${esc(mod.summary)}</p>
        </div>
        <select id="frm-dom-sel" class="fp-select">
          ${modules.map((m, idx) => `<option value="${idx}" ${idx === activeModIdx ? "selected" : ""}>Part ${m.part === 1 ? "I" : "II"} · ${esc(m.shortCode)} · ${esc(m.name)}</option>`).join("")}
        </select>
      </div>

      <div class="fp-tabs" role="tablist" aria-label="Onglets du domaine">
        ${allowedTabs.map(t => `
          <button type="button" role="tab" aria-selected="${t === activeModTab ? "true" : "false"}"
                  class="frm-tab-btn fp-tab ${t === activeModTab ? "is-active" : ""}" data-tab="${esc(t)}">
            ${esc(FRM_CONFIG.tabLabels[t] || t)}
          </button>
        `).join("")}
      </div>

      <div id="frm-tab-panel" class="fp-stack"></div>
    `;

    $("#frm-dom-sel", containerEl).addEventListener("change", e => {
      renderDomainWorkspace(containerEl, { m: Number(e.target.value) });
    });
    $$(".frm-tab-btn", containerEl).forEach(b => b.addEventListener("click", () => {
      renderDomainWorkspace(containerEl, { m: activeModIdx, tab: b.dataset.tab });
    }));

    const panel = $("#frm-tab-panel", containerEl);
    if (activeModTab === "synthesis") {
      const list = mod.syntheses || [];
      panel.innerHTML = `
        <div class="fp-stack-sm">
          ${list.map((ch, idx) => `
            <details class="fp-card fp-card-sm" open>
              <summary style="cursor:pointer;font-size:14.5px;font-weight:700;user-select:none">
                <span class="fp-mono fp-xs" style="color:var(--primary);margin-right:8px">${String(idx + 1).padStart(2, "0")}</span>${esc(ch.title)}
              </summary>
              <div class="fp-stack-sm" style="margin-top:10px">
                <p class="fp-sm" style="line-height:1.6">${highlightFigures(ch.summary)}</p>
                <ul style="margin:0;padding-left:18px" class="fp-xs fp-muted fp-stack-sm">
                  ${(ch.points || []).map(pt => `<li style="line-height:1.55">${highlightFigures(pt)}</li>`).join("")}
                </ul>
              </div>
            </details>
          `).join("")}
        </div>
      `;
    } else if (activeModTab === "formulas") {
      formulaEngine.renderModuleTab(panel, activeModIdx);
    } else if (activeModTab === "flashcards") {
      flashcardEngine.render(panel, { deck: "mod", modIdx: activeModIdx, embedded: true });
    } else if (activeModTab === "qcm") {
      panel.innerHTML = `
        <div class="fp-card fp-row-between fp-wrap" style="gap:14px">
          <div class="fp-stack-sm">
            <h2 class="fp-h3">QCM · ${esc(mod.shortCode)} (${mod.name})</h2>
            <p class="fp-xs fp-muted">${(mod.qcm || []).length} questions à 4 choix (format GARP) avec indices (H) et corrigés détaillés.</p>
          </div>
          <button type="button" id="dom-start-qcm" class="fp-btn fp-btn-primary">Lancer les QCM du domaine →</button>
        </div>
      `;
      $("#dom-start-qcm", panel).addEventListener("click", () => {
        shell.setView("quiz", { autoMode: "mod", modIdx: activeModIdx, limit: "all" });
      });
    }
  }

  flashcardEngine = createFlashcardEngine({
    modules,
    cards: allFlashcards,
    store,
    defaultDeck: "all",
    decks: [
      { id: "review", label: "À revoir", filter: (cs, { state }) => cs.filter(c => state.fcRating[c.id] === 1) },
      { id: "p1", label: "Part I", filter: cs => cs.filter(c => c.part === 1) },
      { id: "p2", label: "Part II", filter: cs => cs.filter(c => c.part === 2) },
      { id: "nums", label: "Formules & chiffres", filter: cs => cs.filter(c => c.hasNum) },
      { id: "mod", label: "Par domaine", filter: (cs, { modIdx }) => cs.filter(c => c.m === modIdx) },
      { id: "all", label: "Toutes", filter: cs => cs }
    ],
    onProgressChange: updateChrome,
    onOpenContext: card => shell.setView("domains", { m: card.m })
  });

  quizEngine = createQuizEngine({
    modules,
    qcmBank: allQcm,
    store,
    heroExam: {
      badge: "Format GARP 2026 · 4 choix",
      meta: "Part I (100 Q · 4 h) · Part II (80 Q · 4 h) · 2,4 min / Q",
      title: "Entraînement pondéré FRM® Part I & Part II",
      descHtml: "Questions quantitatives et qualitatives à <strong>4 options</strong> alignées sur la Formula Sheet 2026, avec élimination par rayure (<code>X</code>), indice progressif (<code>H</code>) et corrigé détaillé.",
      buttons: [
        { mode: "part1", label: "Mock Part I (20 Q · 48 min)", primary: true },
        { mode: "part2", label: "Mock Part II (25 Q · 60 min)" },
        { mode: "mix20", label: "Mix Part I & II (20 Q)" }
      ]
    },
    cardsConfig: ({ qcmBank }) => {
      const c1 = qcmBank.filter(x => x.part === 1).length;
      const c2 = qcmBank.filter(x => x.part === 2).length;
      const cNum = qcmBank.filter(x => x.num).length;
      return [
        {
          badge: "Part I · 4 domaines", badgeClass: "fp-badge-primary", countText: `${c1} QCM`,
          title: "Sprint FRM® Part I", desc: "Foundations (FRM), Quantitative Analysis (QTA), Financial Markets (FMP), Valuation & Risk Models (VRM).",
          buttons: [{ mode: "part1", label: "Lancer Part I", primary: true, flex: true }]
        },
        {
          badge: "Part II · 5 domaines", badgeClass: "fp-badge-accent", countText: `${c2} QCM`,
          title: "Sprint FRM® Part II", desc: "Market Risk (MR), Credit Risk (CR), Operational Risk (OR), Liquidity Risk (LR), Investment Management (IM).",
          buttons: [{ mode: "part2", label: "Lancer Part II", primary: true, flex: true }]
        },
        {
          badge: "Calculs & Formules", badgeClass: "fp-badge-warning", countText: `${cNum} QCM`,
          title: "Sprint Quantitatif", desc: "VaR, ES, GARCH, DV01, Black-Scholes, Merton, CVA, RAROC, LCR/NSFR et Component VaR.",
          buttons: [{ mode: "nums", label: "Lancer Calculs", flex: true }]
        }
      ];
    },
    buildPool: (mode, { allIdx, qcmBank, prioritizeIndices }) => {
      if (mode === "part1") {
        const p = prioritizeIndices(allIdx.filter(i => qcmBank[i].part === 1));
        return { indices: p, label: `Mock FRM® Part I (${p.length} Q)`, timerMinutes: Math.round(p.length * 2.4) };
      }
      if (mode === "part2") {
        const p = prioritizeIndices(allIdx.filter(i => qcmBank[i].part === 2));
        return { indices: p, label: `Mock FRM® Part II (${p.length} Q)`, timerMinutes: Math.round(p.length * 2.4) };
      }
      if (mode === "nums") {
        const p = prioritizeIndices(allIdx.filter(i => qcmBank[i].num));
        return { indices: p.slice(0, 20), label: "Sprint Quantitatif FRM®", timerMinutes: null };
      }
      const p = shuffle(prioritizeIndices(allIdx)).slice(0, 20);
      return { indices: p, label: "Mix FRM® Part I & II (20 Q)", timerMinutes: null };
    },
    evaluateResult: ({ answers, pct }) => {
      const a1 = answers.filter(a => a.q.part === 1);
      const a2 = answers.filter(a => a.q.part === 2);
      const ok1 = a1.filter(a => a.ok).length;
      const ok2 = a2.filter(a => a.ok).length;
      const pass = pct >= 70;
      const badges = [];
      if (a1.length) badges.push({ ok: (ok1 / a1.length) >= 0.7, text: `Part I : ${ok1}/${a1.length}` });
      if (a2.length) badges.push({ ok: (ok2 / a2.length) >= 0.7, text: `Part II : ${ok2}/${a2.length}` });
      return {
        pass,
        headline: pass
          ? "Excellent niveau (> 70 %) sur les notions FRM® testées !"
          : "Revois les fiches Formules 2026 et les synthèses FR sur tes erreurs.",
        badges
      };
    },
    mockSaveSlots: [
      {
        label: "Enregistrer en Mock FRM® n°1",
        matchesMode: m => m === "part1" || m === "part2" || m === "mix20",
        onSave: ({ answers, state }) => {
          const a1 = answers.filter(a => a.q.part === 1);
          const a2 = answers.filter(a => a.q.part === 2);
          if (a1.length) state.mockExams.m1.a = String(Math.round((a1.filter(a => a.ok).length / a1.length) * 100));
          if (a2.length) state.mockExams.m1.c = String(Math.round((a2.filter(a => a.ok).length / a2.length) * 80));
          showToast("Mock FRM® n°1 enregistré !");
        }
      }
    ],
    onOpenContext: q => shell.setView("domains", { m: q.m }),
    onProgressChange: updateChrome
  });

  formulaEngine = createFormulaEngine({
    modules,
    platformTitle: "FRM® Part I & II (2026)",
    onLaunchLinkedQuiz: (ids, label) => shell.setView("quiz", { autoMode: "ids", ids, label })
  });

  const evalFrmMock = eb => {
    if (!eb || (eb.a === "" && eb.c === "")) return `<span class="fp-badge fp-badge-muted">Non renseigné</span>`;
    const parts = [];
    if (eb.a !== "") parts.push(`P1 ${eb.a}/100`);
    if (eb.c !== "") parts.push(`P2 ${eb.c}/80`);
    return `<span class="fp-badge fp-badge-primary tabular-nums">${parts.join(" · ")}</span>`;
  };

  simEngine = createSimulatorEngine({
    mode: "frm",
    modules,
    store,
    exportFilename: "finance-prep-frm-2026-sauvegarde.json",
    subtitle: "Pondérations GARP 2026 : Part I (FRM 20 %, QTA 20 %, FMP 30 %, VRM 30 %) & Part II (MR 20 %, CR 20 %, OR 20 %, LR 15 %, IM 15 %).",
    mockFields: [
      { key: "m1", label: "Mock Exam n°1", fieldALabel: "Part I (/100)", fieldAMax: 100, fieldAPlaceholder: "≥ 70", fieldCLabel: "Part II (/80)", fieldCMax: 80, fieldCPlaceholder: "≥ 56", evalBadge: evalFrmMock },
      { key: "m2", label: "Mock Exam n°2", fieldALabel: "Part I (/100)", fieldAMax: 100, fieldAPlaceholder: "≥ 70", fieldCLabel: "Part II (/80)", fieldCMax: 80, fieldCPlaceholder: "≥ 56", evalBadge: evalFrmMock }
    ],
    onLaunchExam: () => shell.setView("quiz", { autoMode: "part1" }),
    onLaunchModuleQuiz: mIdx => shell.setView("quiz", { autoMode: "mod", modIdx: mIdx, limit: "all" }),
    onOpenModule: mIdx => shell.setView("domains", { m: mIdx }),
    onProgressChange: updateChrome
  });

  shell = mountAppShell({
    rootEl,
    brand: {
      ...FRM_CONFIG.brand,
      emblemHtml: `<svg viewBox="0 0 36 36" width="24" height="24" fill="none" aria-hidden="true"><polygon points="18,4 32,30 4,30" stroke="currentColor" stroke-width="2.2" fill="none"/><line x1="18" y1="13" x2="18" y2="21" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="18" cy="25.5" r="1.4" fill="currentColor"/></svg>`
    },
    navItems: [
      { id: "overview", label: "Vue d'ensemble", shortLabel: "Accueil" },
      { id: "domains", label: "Domaines (9)", shortLabel: "Domaines", badgeId: "badge-dom" },
      { id: "formulas", label: "Formules 2026", shortLabel: "Formules", badgeId: "badge-fm" },
      { id: "flashcards", label: "Flashcards", shortLabel: "Flashcards", badgeId: "badge-fc" },
      { id: "quiz", label: "Quiz & Mocks", shortLabel: "Quiz", badgeId: "badge-qz" },
      { id: "stats", label: "Simulateur", shortLabel: "Simulateur" }
    ],
    views: ["overview", "domains", "formulas", "flashcards", "quiz", "stats"],
    shareConfig: {
      title: "FRM® Part I & II (2026) · finance-prep",
      text: "Plateforme gratuite de révision FRM® Part I & II (2026) : 48 formules KaTeX, 18 synthèses FR, flashcards, QCM à 4 choix et simulateur pondéré.",
      url: FRM_CONFIG.canonicalUrl
    },
    searchSuggestions: FRM_CONFIG.searchSuggestions,
    disclaimerHtml: "FRM® et GARP® sont des marques déposées appartenant à la Global Association of Risk Professionals (GARP). Cette plateforme est un projet pédagogique indépendant : elle n'est ni affiliée, ni sponsorisée, ni approuvée par GARP, par CFA Institute ou par l'AMF.",
    onViewChange: (viewId, opts) => {
      if (viewId === "overview") renderOverview($("#view-overview"));
      else if (viewId === "domains") renderDomainWorkspace($("#view-domains"), opts);
      else if (viewId === "formulas") formulaEngine.renderGlobalSheet($("#view-formulas"), opts);
      else if (viewId === "flashcards") flashcardEngine.render($("#view-flashcards"), opts);
      else if (viewId === "quiz") quizEngine.render($("#view-quiz"), opts);
      else if (viewId === "stats") simEngine.render($("#view-stats"));
    },
    onSearchSelect: hit => {
      if (hit.kind === "formula") shell.setView("formulas", { formulaId: hit.formulaId });
      else shell.setView("domains", { m: hit.m, tab: "formulas" });
    },
    onGlobalKeydown: (e, activeView) => {
      if (activeView === "flashcards") flashcardEngine.handleKeydown(e);
      else if (activeView === "quiz") quizEngine.handleKeydown(e);
    }
  });

  shell.setSearchIndex(buildSearchIndexFromModules(modules));
  updateChrome();
  shell.setView("overview");
}

bootstrap();
