/* ============================================================
   finance-prep · cfa/app.js
   Plateforme CFA® Level I (programme 2027) branchée sur shared/
   ============================================================ */

import { CFA_CONFIG } from "./config.js";
import { initTheme } from "../shared/js/theme.js";
import { createStore } from "../shared/js/storage.js";
import { mountAppShell } from "../shared/js/app-shell.js";
import { createMindMapEngine } from "../shared/js/mindmap-engine.js";
import { createFlashcardEngine } from "../shared/js/flashcard-engine.js";
import { createQuizEngine } from "../shared/js/quiz-engine.js";
import { createSimulatorEngine } from "../shared/js/simulator-engine.js";
import { createFormulaEngine } from "../shared/js/formula-engine.js";
import { createCalcEngine } from "../shared/js/calc-engine.js";
import {
  $, $$, esc, shuffle, highlightFigures, buildSearchIndexFromModules, loadModuleJsonFiles, showToast
} from "../shared/js/utils.js";

initTheme("cfa");

const store = createStore(
  CFA_CONFIG.storageKey,
  () => ({
    mapMastered: {},
    fcRating: {},
    qcmSeen: {},
    qcmMissed: {},
    qcmByMod: {},
    calcDone: {},
    manualRates: Array(10).fill(null),
    mockExams: { m1: { a: "", c: "" }, m2: { a: "", c: "" } },
    quizHistory: [],
    notes: {}
  })
);

let modules = [];
let allFlashcards = [];
let allQcm = [];
let activeTopicIdx = 0;
let activeTopicTab = "";

async function bootstrap() {
  const rootEl = document.getElementById("app");
  rootEl.innerHTML = `<div style="padding:48px;text-align:center" class="fp-sm fp-muted">Chargement des 10 topics CFA® Level I (2027)…</div>`;

  try {
    const [loadedMods, loadedQcmLists] = await Promise.all([
      loadModuleJsonFiles(CFA_CONFIG.dataBasePath, CFA_CONFIG.moduleFiles),
      loadModuleJsonFiles(`${CFA_CONFIG.dataBasePath}/qcm`, CFA_CONFIG.moduleFiles)
    ]);
    modules = loadedMods;
    allFlashcards = [];
    allQcm = [];
    modules.forEach((mod, mIdx) => {
      mod.shortCode = `T${mod.number}`;
      (mod.flashcards || []).forEach(fc => allFlashcards.push({
        ...fc,
        m: mIdx,
        modName: `${mod.shortCode} · ${mod.name}`,
        session: mod.session,
        badge: `Session ${mod.session}`
      }));
      const rawList = loadedQcmLists[mIdx] || [];
      mod.qcmCount = rawList.length;
      rawList.forEach(r => allQcm.push({
        id: r[0],
        topicSub: r[1] || mod.name,
        diff: r[2] || "M",
        num: !!r[3],
        q: r[4],
        o: r[5],
        a: r[6],
        e: r[7] || "",
        hint: r[8] || "",
        m: mIdx,
        i: 0,
        session: mod.session
      }));
    });
  } catch (err) {
    rootEl.innerHTML = `
      <div style="max-width:560px;margin:48px auto;padding:24px" class="fp-card fp-stack-sm">
        <h1 class="fp-h2">Chargement des topics CFA® impossible</h1>
        <p class="fp-sm fp-muted">${esc(err.message)}</p>
        <p class="fp-xs fp-muted">Ouvre le site via GitHub Pages ou un serveur HTTP local (<code>python3 -m http.server</code>).</p>
      </div>
    `;
    return;
  }

  const totalFormulas = modules.reduce((acc, m) => acc + (m.formulas || []).length, 0);
  const totalCalcs = modules.reduce((acc, m) => acc + (m.calculations || []).length, 0);
  const totalSyntheses = modules.reduce((acc, m) => acc + (m.syntheses || []).length, 0);

  let shell;
  let mindMapEngine;
  let flashcardEngine;
  let quizEngine;
  let simEngine;
  let formulaEngine;
  let calcEngine;

  function updateChrome() {
    const state = store.get();
    const fcDone = allFlashcards.filter(c => state.fcRating[c.id] === 3).length;
    const qSeen = allQcm.filter(q => state.qcmSeen[q.id]).length;
    const calcDone = Object.values(state.calcDone).filter(Boolean).length;
    const denom = allFlashcards.length + allQcm.length + totalCalcs;
    const pct = denom ? Math.round(((fcDone + qSeen + calcDone) / denom) * 100) : 0;
    shell.updateProgress(pct, `${pct} %`, `${fcDone}/${allFlashcards.length} FC · ${qSeen}/${allQcm.length} QCM`);
    const bTopics = $("#badge-topics");
    if (bTopics) bTopics.textContent = `${modules.length}`;
    const bFc = $("#badge-fc");
    if (bFc) bFc.textContent = `${allFlashcards.length}`;
    const bQz = $("#badge-qz");
    if (bQz) bQz.textContent = `${allQcm.length}`;
    const bFm = $("#badge-fm");
    if (bFm) bFm.textContent = `${totalFormulas}`;
  }

  // View 1: Overview & Study Roadmap (Session 1 + Session 2)
  function renderOverview(containerEl) {
    const state = store.get();
    const s1 = modules.filter(m => m.session === 1);
    const s2 = modules.filter(m => m.session === 2);

    const renderTopicCard = mod => {
      const mIdx = mod.index;
      const stat = state.qcmByMod[mIdx];
      const pct = stat && stat.total > 0 ? Math.round((stat.ok / stat.total) * 100) : null;
      const fcDone = (mod.flashcards || []).filter(c => state.fcRating[c.id] === 3).length;
      const tabsText = (mod.tabs || []).map(t => CFA_CONFIG.tabLabels[t] || t).join(" · ");
      const qCnt = mod.qcmCount || 0;
      return `
        <article class="fp-card fp-card-sm cfa-topic-card" style="display:flex;flex-direction:column;justify-content:space-between;gap:12px">
          <div class="fp-stack-sm">
            <div class="fp-row-between">
              <span class="fp-badge fp-badge-primary">${esc(mod.shortCode)} · ${esc(mod.weightLabel)}</span>
              ${pct !== null
                ? `<span class="fp-badge tabular-nums ${pct >= 70 ? "fp-badge-success" : "fp-badge-warning"}">${pct} % QCM</span>`
                : `<span class="fp-xs fp-muted tabular-nums">${qCnt.toLocaleString("fr-FR")} QCM</span>`}
            </div>
            <div>
              <h3 class="fp-h3">${esc(mod.name)}</h3>
              <p class="fp-xs fp-muted" style="margin-top:3px">${esc(mod.summary)}</p>
            </div>
            <div class="fp-xs fp-muted" style="line-height:1.45"><strong>Onglets :</strong> ${esc(tabsText)}</div>
          </div>
          <div class="fp-row-between fp-xs" style="padding-top:10px;border-top:1px solid var(--border)">
            <span class="fp-muted tabular-nums">${fcDone}/${(mod.flashcards || []).length} FC · ${(mod.formulas || []).length} formules</span>
            <button type="button" class="ov-open-topic fp-btn fp-btn-sm fp-btn-subtle" data-m="${mIdx}">Étudier →</button>
          </div>
        </article>
      `;
    };

    containerEl.innerHTML = `
      <div class="fp-page-head">
        <div>
          <div class="fp-kicker">Programme officiel 2027 · 180 QCM · 2 sessions × 135 min</div>
          <h1 class="fp-h1" style="margin-top:3px">CFA® Level I — Parcours de révision</h1>
          <p class="fp-sub">10 topics adaptés à chaque matière (synthèses FR, calculs pas à pas, comparatif IFRS/US GAAP, études de cas d'éthique, cartes mentales, flashcards et formules KaTeX).</p>
        </div>
        <div class="fp-row fp-wrap" style="gap:8px">
          <button type="button" id="ov-mock-btn" class="fp-btn fp-btn-primary fp-btn-sm">Mini-Mock pondéré (30 Q)</button>
          <button type="button" id="ov-formulas-btn" class="fp-btn fp-btn-sm">Formules (PDF)</button>
        </div>
      </div>

      <div class="fp-grid fp-grid-4">
        <div class="fp-card fp-card-sm">
          <div class="fp-xs fp-muted">Format officiel</div>
          <div class="fp-h2 tabular-nums" style="margin-top:4px">180 QCM</div>
          <div class="fp-xs fp-muted">3 choix · 90 s / question</div>
        </div>
        <div class="fp-card fp-card-sm">
          <div class="fp-xs fp-muted">Banque originale</div>
          <div class="fp-h2 tabular-nums" style="margin-top:4px">${allQcm.length} QCM</div>
          <div class="fp-xs fp-muted">${allFlashcards.length} flashcards · ${totalCalcs} calculs</div>
        </div>
        <div class="fp-card fp-card-sm">
          <div class="fp-xs fp-muted">Fiches Formules</div>
          <div class="fp-h2 tabular-nums" style="margin-top:4px">${totalFormulas}</div>
          <div class="fp-xs fp-muted">Rendu KaTeX &amp; récap PDF</div>
        </div>
        <div class="fp-card fp-card-sm">
          <div class="fp-xs fp-muted">Synthèses FR</div>
          <div class="fp-h2 tabular-nums" style="margin-top:4px">${totalSyntheses} fiches</div>
          <div class="fp-xs fp-muted">Cours structurés + exemples</div>
        </div>
      </div>

      <section class="fp-stack">
        <div class="fp-row-between fp-wrap">
          <h2 class="fp-h2">Session 1 · 90 questions (135 min)</h2>
          <span class="fp-xs fp-muted">Ethics · Quant · Economics · FSA · Corporate Finance</span>
        </div>
        <div class="fp-grid fp-grid-3">${s1.map(renderTopicCard).join("")}</div>
      </section>

      <section class="fp-stack">
        <div class="fp-row-between fp-wrap">
          <h2 class="fp-h2">Session 2 · 90 questions (135 min)</h2>
          <span class="fp-xs fp-muted">Equities · Fixed Income · Derivatives · Alternatives · Portfolio Construction</span>
        </div>
        <div class="fp-grid fp-grid-3">${s2.map(renderTopicCard).join("")}</div>
      </section>
    `;

    $("#ov-mock-btn", containerEl).addEventListener("click", () => shell.setView("quiz", { autoMode: "mock30" }));
    $("#ov-formulas-btn", containerEl).addEventListener("click", () => shell.setView("formulas"));
    $$(".ov-open-topic", containerEl).forEach(b => b.addEventListener("click", () => {
      shell.setView("topics", { m: Number(b.dataset.m) });
    }));
  }

  // View 2: Adaptive Topic Workspace (tabs change per topic!)
  function renderTopicWorkspace(containerEl, opts = {}) {
    if (typeof opts.m === "number") activeTopicIdx = opts.m;
    const mod = modules[activeTopicIdx] || modules[0];
    const allowedTabs = mod.tabs || ["flashcards", "qcm"];
    if (opts.tab && allowedTabs.includes(opts.tab)) {
      activeTopicTab = opts.tab;
    } else if (!allowedTabs.includes(activeTopicTab)) {
      activeTopicTab = allowedTabs[0];
    }

    containerEl.innerHTML = `
      <div class="fp-page-head">
        <div>
          <div class="fp-row fp-wrap" style="gap:8px;margin-bottom:4px">
            <span class="fp-badge fp-badge-primary">Session ${mod.session}</span>
            <span class="fp-badge fp-badge-accent">Poids 2027 : ${esc(mod.weightLabel)}</span>
          </div>
          <h1 class="fp-h1">${esc(mod.shortCode)} · ${esc(mod.name)}</h1>
          <p class="fp-sub">${esc(mod.summary)}</p>
        </div>
        <select id="cfa-topic-sel" class="fp-select">
          ${modules.map((m, idx) => `<option value="${idx}" ${idx === activeTopicIdx ? "selected" : ""}>${esc(m.shortCode)} · ${esc(m.name)} (${esc(m.weightLabel)})</option>`).join("")}
        </select>
      </div>

      ${mod.los && mod.los.length ? `
        <details class="fp-card fp-card-sm">
          <summary style="cursor:pointer;font-size:13px;font-weight:700;user-select:none">Objectifs pédagogiques clés reformulés (${mod.los.length})</summary>
          <ul style="margin:10px 0 0;padding-left:18px" class="fp-xs fp-muted fp-stack-sm">
            ${mod.los.map(l => `<li>${esc(l)}</li>`).join("")}
          </ul>
        </details>
      ` : ""}

      <div class="fp-tabs" role="tablist" aria-label="Onglets du topic">
        ${allowedTabs.map(t => `
          <button type="button" role="tab" aria-selected="${t === activeTopicTab ? "true" : "false"}"
                  class="cfa-tab-btn fp-tab ${t === activeTopicTab ? "is-active" : ""}" data-tab="${esc(t)}">
            ${esc(CFA_CONFIG.tabLabels[t] || t)}
          </button>
        `).join("")}
      </div>

      <div id="cfa-tab-panel" class="fp-stack"></div>
    `;

    $("#cfa-topic-sel", containerEl).addEventListener("change", e => {
      renderTopicWorkspace(containerEl, { m: Number(e.target.value) });
    });
    $$(".cfa-tab-btn", containerEl).forEach(b => b.addEventListener("click", () => {
      renderTopicWorkspace(containerEl, { m: activeTopicIdx, tab: b.dataset.tab });
    }));

    const panel = $("#cfa-tab-panel", containerEl);
    if (activeTopicTab === "synthesis") {
      const list = mod.syntheses || [];
      panel.innerHTML = `
        <div class="fp-row-between fp-wrap" style="gap:8px">
          <span class="fp-xs fp-muted"><strong>${list.length}</strong> fiches de synthèse en français · clique sur un chapitre pour développer les points clés et exemples.</span>
        </div>
        <div class="fp-stack-sm">
          ${list.map((ch, idx) => `
            <details class="fp-card fp-card-sm" ${idx < 2 ? "open" : ""}>
              <summary style="cursor:pointer;font-size:14.5px;font-weight:700;user-select:none;color:var(--fg)">
                <span class="fp-mono fp-xs" style="color:var(--primary);margin-right:8px">${String(idx + 1).padStart(2, "0")}</span>${esc(ch.title)}
              </summary>
              <div class="fp-stack-sm" style="margin-top:12px">
                ${ch.summary ? `<p class="fp-sm" style="line-height:1.6;font-weight:500">${highlightFigures(ch.summary)}</p>` : ""}
                ${ch.points && ch.points.length ? `
                  <ul style="margin:0;padding-left:18px" class="fp-xs fp-muted fp-stack-sm">
                    ${ch.points.map(pt => `<li style="line-height:1.55">${highlightFigures(pt)}</li>`).join("")}
                  </ul>
                ` : ""}
                ${ch.example ? `<div class="fm-example">${highlightFigures(ch.example)}</div>` : ""}
              </div>
            </details>
          `).join("")}
        </div>
      `;
    } else if (activeTopicTab === "map") {
      mindMapEngine.render(panel, { m: activeTopicIdx, i: opts.i || 0, highlightId: opts.highlightId || null, embedded: true });
    } else if (activeTopicTab === "cases") {
      calcEngine.renderCases(panel, mod);
    } else if (activeTopicTab === "comparison") {
      calcEngine.renderComparison(panel, mod);
    } else if (activeTopicTab === "calc") {
      calcEngine.renderCalculations(panel, mod);
    } else if (activeTopicTab === "formulas") {
      formulaEngine.renderModuleTab(panel, activeTopicIdx);
    } else if (activeTopicTab === "flashcards") {
      flashcardEngine.render(panel, { deck: "mod", modIdx: activeTopicIdx, embedded: true });
    } else if (activeTopicTab === "qcm") {
      const qCnt = mod.qcmCount || 0;
      panel.innerHTML = `
        <div class="fp-card fp-row-between fp-wrap" style="gap:14px">
          <div class="fp-stack-sm">
            <h2 class="fp-h3">QCM · ${esc(mod.name)}</h2>
            <p class="fp-xs fp-muted">${qCnt.toLocaleString("fr-FR")} questions à 3 choix (Easy / Medium / Hard) avec indices (H) et explications détaillées.</p>
          </div>
          <div class="fp-row fp-wrap" style="gap:8px">
            <button type="button" id="topic-start-qcm20" class="fp-btn fp-btn-primary">Série 20 QCM →</button>
            <button type="button" id="topic-start-qcm50" class="fp-btn">Série 50 QCM</button>
          </div>
        </div>
      `;
      $("#topic-start-qcm20", panel).addEventListener("click", () => {
        shell.setView("quiz", { autoMode: "mod", modIdx: activeTopicIdx, limit: 20 });
      });
      $("#topic-start-qcm50", panel).addEventListener("click", () => {
        shell.setView("quiz", { autoMode: "mod", modIdx: activeTopicIdx, limit: 50 });
      });
    }
  }

  // Instantiate shared engines
  mindMapEngine = createMindMapEngine({
    modules,
    store,
    onProgressChange: updateChrome,
    onLaunchQuiz: mIdx => shell.setView("quiz", { autoMode: "mod", modIdx: mIdx, limit: "all" })
  });

  calcEngine = createCalcEngine({
    store,
    onProgressChange: updateChrome
  });

  flashcardEngine = createFlashcardEngine({
    modules,
    cards: allFlashcards,
    store,
    defaultDeck: "all",
    decks: [
      { id: "review", label: "À revoir", filter: (cs, { state }) => cs.filter(c => state.fcRating[c.id] === 1) },
      { id: "s1", label: "Session 1", filter: cs => cs.filter(c => c.session === 1) },
      { id: "s2", label: "Session 2", filter: cs => cs.filter(c => c.session === 2) },
      { id: "ethics", label: "Ethics (T1)", filter: cs => cs.filter(c => c.m === 0) },
      { id: "nums", label: "Chiffres & formules", filter: cs => cs.filter(c => c.hasNum) },
      { id: "mod", label: "Par topic", filter: (cs, { modIdx }) => cs.filter(c => c.m === modIdx) },
      { id: "all", label: "Toutes", filter: cs => cs }
    ],
    onProgressChange: updateChrome,
    onOpenContext: card => shell.setView("topics", { m: card.m })
  });

  quizEngine = createQuizEngine({
    modules,
    qcmBank: allQcm,
    store,
    heroExam: {
      badge: "Format officiel 2027 · 9 220 QCM",
      meta: "180 QCM · 2 sessions × 135 min · 3 choix · Easy / Medium / Hard",
      title: "Examen blanc officiel CFA® Level I (180 QCM)",
      descHtml: "Tire exactement la répartition officielle 2027 sur les 10 topics (<strong>Session 1</strong> : 90 Q · 135 min · <strong>Session 2</strong> : 90 Q · 135 min) avec chronomètre 90 s/question, indices (H) et bilan par topic.",
      buttons: [
        { mode: "mock180", label: "Examen complet (180 Q · 4 h 30)", primary: true },
        { mode: "mockS1", label: "Session 1 (90 Q · 135 min)" },
        { mode: "mockS2", label: "Session 2 (90 Q · 135 min)" },
        { mode: "mock30", label: "Mini-Mock (30 Q · 45 min)" }
      ]
    },
    cardsConfig: ({ qcmBank }) => {
      const cS1 = qcmBank.filter(x => x.session === 1).length;
      const cS2 = qcmBank.filter(x => x.session === 2).length;
      const cEth = qcmBank.filter(x => x.m === 0).length;
      const cNum = qcmBank.filter(x => x.num).length;
      return [
        {
          badge: "Session 1 · 5 topics", badgeClass: "fp-badge-primary", countText: `${cS1.toLocaleString("fr-FR")} QCM`,
          title: "Sprint Session 1", desc: "Ethics, Quantitative Methods, Economics, Financial Statement Analysis et Corporate Finance.",
          buttons: [{ mode: "s1", label: "Lancer Session 1 (15 Q)", primary: true, flex: true }]
        },
        {
          badge: "Session 2 · 5 topics", badgeClass: "fp-badge-accent", countText: `${cS2.toLocaleString("fr-FR")} QCM`,
          title: "Sprint Session 2", desc: "Equities, Fixed Income, Derivatives & Risk Management, Alternative Investments et Portfolio Construction.",
          buttons: [{ mode: "s2", label: "Lancer Session 2 (15 Q)", primary: true, flex: true }]
        },
        {
          badge: "Standards I–VII", badgeClass: "fp-badge-success", countText: `${cEth.toLocaleString("fr-FR")} QCM`,
          title: "Sprint Ethics", desc: "Scénarios sur le Code of Ethics et les 7 Standards (poids 10–15 %).",
          buttons: [{ mode: "ethics", label: "Lancer Ethics (20 Q)", flex: true }]
        },
        {
          badge: "Quantitatif", badgeClass: "fp-badge-warning", countText: `${cNum.toLocaleString("fr-FR")} QCM`,
          title: "Calculs & formules", desc: "Questions chiffrées : TVM, NPV/IRR, Duration, WACC, CAPM, Put-Call Parity, ratios FSA.",
          buttons: [{ mode: "nums", label: "Lancer Calculs (15 Q)", flex: true }]
        },
        {
          badge: "Chronométré S1/S2", badgeClass: "fp-badge-muted", countText: "1,5 min / Q",
          title: "Demi-session chronométrée", desc: "Travaillez le rythme réel d'examen (90 secondes par question) sur Session 1 ou Session 2.",
          buttons: [
            { mode: "s1Timed", label: "S1 chrono (20 Q)", flex: true },
            { mode: "s2Timed", label: "S2 chrono (20 Q)", flex: true }
          ]
        }
      ];
    },
    buildPool: (mode, { allIdx, qcmBank, prioritizeIndices }) => {
      const drawWeighted = (topicList, totalTarget) => {
        const wSum = topicList.reduce((acc, m) => acc + m.weightMid, 0);
        const picked = [];
        topicList.forEach(mod => {
          const want = Math.max(1, Math.round((mod.weightMid / wSum) * totalTarget));
          const pool = prioritizeIndices(allIdx.filter(i => qcmBank[i].m === mod.index));
          picked.push(...pool.slice(0, want));
        });
        // Adjust to exact totalTarget
        if (picked.length > totalTarget) return shuffle(picked).slice(0, totalTarget);
        if (picked.length < totalTarget) {
          const used = new Set(picked);
          const extra = prioritizeIndices(allIdx.filter(i => !used.has(i) && topicList.some(m => m.index === qcmBank[i].m)));
          picked.push(...extra.slice(0, totalTarget - picked.length));
        }
        return shuffle(picked);
      };

      if (mode === "mock180") {
        const s1 = drawWeighted(modules.filter(m => m.session === 1), 90);
        const s2 = drawWeighted(modules.filter(m => m.session === 2), 90);
        return { indices: [...s1, ...s2], label: "Examen blanc officiel CFA® (180 Q · 4 h 30)", timerMinutes: 270 };
      }
      if (mode === "mockS1") {
        return { indices: drawWeighted(modules.filter(m => m.session === 1), 90), label: "Examen blanc Session 1 (90 Q · 135 min)", timerMinutes: 135 };
      }
      if (mode === "mockS2") {
        return { indices: drawWeighted(modules.filter(m => m.session === 2), 90), label: "Examen blanc Session 2 (90 Q · 135 min)", timerMinutes: 135 };
      }
      if (mode === "mock30") {
        return { indices: drawWeighted(modules, 30), label: "Mini-Mock CFA® pondéré (30 Q · 45 min)", timerMinutes: 45 };
      }
      if (mode === "s1") return { indices: prioritizeIndices(allIdx.filter(i => qcmBank[i].session === 1)).slice(0, 15), label: "Sprint Session 1 (15 Q)", timerMinutes: null };
      if (mode === "s2") return { indices: prioritizeIndices(allIdx.filter(i => qcmBank[i].session === 2)).slice(0, 15), label: "Sprint Session 2 (15 Q)", timerMinutes: null };
      if (mode === "s1Timed") {
        const p = prioritizeIndices(allIdx.filter(i => qcmBank[i].session === 1)).slice(0, 20);
        return { indices: p, label: `Session 1 chronométrée (${p.length} Q)`, timerMinutes: Math.round(p.length * 1.5) };
      }
      if (mode === "s2Timed") {
        const p = prioritizeIndices(allIdx.filter(i => qcmBank[i].session === 2)).slice(0, 20);
        return { indices: p, label: `Session 2 chronométrée (${p.length} Q)`, timerMinutes: Math.round(p.length * 1.5) };
      }
      if (mode === "ethics") return { indices: prioritizeIndices(allIdx.filter(i => qcmBank[i].m === 0)).slice(0, 20), label: "Sprint Ethics (20 Q)", timerMinutes: null };
      if (mode === "nums") return { indices: prioritizeIndices(allIdx.filter(i => qcmBank[i].num)).slice(0, 15), label: "Calculs & formules CFA® (15 Q)", timerMinutes: null };
      return { indices: [], label: "Quiz CFA®", timerMinutes: null };
    },
    evaluateResult: ({ answers, pct }) => {
      const a1 = answers.filter(a => a.q.session === 1);
      const a2 = answers.filter(a => a.q.session === 2);
      const ok1 = a1.filter(a => a.ok).length;
      const ok2 = a2.filter(a => a.ok).length;
      const p1 = a1.length ? Math.round((ok1 / a1.length) * 100) : null;
      const p2 = a2.length ? Math.round((ok2 / a2.length) * 100) : null;
      const pass = pct >= 70;
      const badges = [];
      if (a1.length) badges.push({ ok: p1 >= 70, text: `Session 1 : ${ok1}/${a1.length} (${p1} %)` });
      if (a2.length) badges.push({ ok: p2 >= 70, text: `Session 2 : ${ok2}/${a2.length} (${p2} %)` });
      return {
        pass,
        headline: pass
          ? "Au-dessus du repère indicatif de 70 % ! Continue à consolider les topics sous 70 %."
          : "En dessous du repère indicatif de 70 % : tes erreurs sont enregistrées dans « Erreurs à retravailler ».",
        badges
      };
    },
    mockSaveSlots: [
      {
        label: "Enregistrer en Mock Exam n°1 (extrapolé /90)",
        matchesMode: m => m === "mock30" || m === "mockFull",
        onSave: ({ answers, state }) => {
          const a1 = answers.filter(a => a.q.session === 1);
          const a2 = answers.filter(a => a.q.session === 2);
          const s1 = a1.length ? Math.round((a1.filter(a => a.ok).length / a1.length) * 90) : 0;
          const s2 = a2.length ? Math.round((a2.filter(a => a.ok).length / a2.length) * 90) : 0;
          state.mockExams.m1 = { a: String(s1), c: String(s2) };
          showToast(`Mock n°1 enregistré (S1 : ${s1}/90 · S2 : ${s2}/90)`);
        }
      },
      {
        label: "Enregistrer en Mock Exam n°2 (extrapolé /90)",
        matchesMode: m => m === "mock30" || m === "mockFull",
        onSave: ({ answers, state }) => {
          const a1 = answers.filter(a => a.q.session === 1);
          const a2 = answers.filter(a => a.q.session === 2);
          const s1 = a1.length ? Math.round((a1.filter(a => a.ok).length / a1.length) * 90) : 0;
          const s2 = a2.length ? Math.round((a2.filter(a => a.ok).length / a2.length) * 90) : 0;
          state.mockExams.m2 = { a: String(s1), c: String(s2) };
          showToast(`Mock n°2 enregistré (S1 : ${s1}/90 · S2 : ${s2}/90)`);
        }
      }
    ],
    onOpenContext: q => shell.setView("topics", { m: q.m }),
    onProgressChange: updateChrome
  });

  formulaEngine = createFormulaEngine({
    modules,
    platformTitle: "CFA® Level I",
    onLaunchLinkedQuiz: (ids, label) => shell.setView("quiz", { autoMode: "ids", ids, label })
  });

  const evalCfaMock = eb => {
    if (!eb || eb.a === "" || eb.c === "") return `<span class="fp-badge fp-badge-muted">Non renseigné</span>`;
    const tot = Number(eb.a) + Number(eb.c);
    const pct = Math.round((tot / 180) * 100);
    return `<span class="fp-badge tabular-nums ${pct >= 70 ? "fp-badge-success" : "fp-badge-warning"}">${tot}/180 (${pct} %)</span>`;
  };

  simEngine = createSimulatorEngine({
    mode: "cfa",
    modules,
    store,
    exportFilename: "finance-prep-cfa-l1-sauvegarde.json",
    subtitle: "Pondérations officielles 2027 (Quant 11–14 %, Ethics 10–15 %). Projection automatique depuis tes QCM ou tes taux manuels.",
    mockFields: [
      { key: "m1", label: "Mock Exam n°1 (180 Q)", fieldALabel: "Session 1 (/90)", fieldAMax: 90, fieldAPlaceholder: "≥ 63", fieldCLabel: "Session 2 (/90)", fieldCMax: 90, fieldCPlaceholder: "≥ 63", evalBadge: evalCfaMock },
      { key: "m2", label: "Mock Exam n°2 (180 Q)", fieldALabel: "Session 1 (/90)", fieldAMax: 90, fieldAPlaceholder: "≥ 63", fieldCLabel: "Session 2 (/90)", fieldCMax: 90, fieldCPlaceholder: "≥ 63", evalBadge: evalCfaMock }
    ],
    onLaunchExam: () => shell.setView("quiz", { autoMode: "mock30" }),
    onLaunchModuleQuiz: mIdx => shell.setView("quiz", { autoMode: "mod", modIdx: mIdx, limit: "all" }),
    onOpenModule: mIdx => shell.setView("topics", { m: mIdx }),
    onProgressChange: updateChrome
  });

  shell = mountAppShell({
    rootEl,
    brand: {
      ...CFA_CONFIG.brand,
      emblemHtml: `<svg viewBox="0 0 36 36" width="24" height="24" fill="none" aria-hidden="true"><polygon points="18,2 32,10 32,26 18,34 4,26 4,10" stroke="currentColor" stroke-width="2" fill="none"/><text x="18" y="21.5" text-anchor="middle" font-size="9.5" font-weight="700" fill="currentColor" font-family="monospace">L1</text></svg>`
    },
    navItems: [
      { id: "overview", label: "Vue d'ensemble", shortLabel: "Accueil" },
      { id: "topics", label: "Topics (10)", shortLabel: "Topics", badgeId: "badge-topics" },
      { id: "flashcards", label: "Flashcards", shortLabel: "Flashcards", badgeId: "badge-fc" },
      { id: "quiz", label: "Quiz & Mocks", shortLabel: "Quiz", badgeId: "badge-qz" },
      { id: "formulas", label: "Formules (PDF)", shortLabel: "Formules", badgeId: "badge-fm" },
      { id: "stats", label: "Simulateur", shortLabel: "Simulateur" }
    ],
    views: ["overview", "topics", "flashcards", "quiz", "formulas", "stats"],
    shareConfig: {
      title: "CFA® Level I · finance-prep",
      text: "Plateforme gratuite de révision CFA® Level I (programme 2027) : 10 topics, 108 synthèses FR, formules KaTeX imprimables, flashcards et 9 220 QCM.",
      url: CFA_CONFIG.canonicalUrl
    },
    searchSuggestions: CFA_CONFIG.searchSuggestions,
    disclaimerHtml: "CFA® et Chartered Financial Analyst® sont des marques déposées appartenant à CFA Institute. Cette plateforme est un projet pédagogique indépendant : elle n'est ni affiliée, ni sponsorisée, ni approuvée par CFA Institute ni par GARP.",
    onViewChange: (viewId, opts) => {
      if (viewId === "overview") renderOverview($("#view-overview"));
      else if (viewId === "topics") renderTopicWorkspace($("#view-topics"), opts);
      else if (viewId === "flashcards") flashcardEngine.render($("#view-flashcards"), opts);
      else if (viewId === "quiz") quizEngine.render($("#view-quiz"), opts);
      else if (viewId === "formulas") formulaEngine.renderGlobalSheet($("#view-formulas"), opts);
      else if (viewId === "stats") simEngine.render($("#view-stats"));
    },
    onSearchSelect: hit => {
      if (hit.kind === "formula") shell.setView("formulas", { formulaId: hit.formulaId });
      else if (hit.kind === "calc") shell.setView("topics", { m: hit.m, tab: "calc" });
      else shell.setView("topics", { m: hit.m, tab: "map", i: hit.i, highlightId: hit.nodeId });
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
