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
let curriculumQcm = [];
let annexesById = {};
let activeTopicIdx = 0;
let activeTopicTab = "";

async function bootstrap() {
  const rootEl = document.getElementById("app");
  rootEl.innerHTML = `<div style="padding:48px;text-align:center" class="fp-sm fp-muted">Chargement des 10 topics CFA® Level I (2027)…</div>`;

  try {
    const [loadedMods, loadedQcmLists, rawCurQcm, rawAnnexes] = await Promise.all([
      loadModuleJsonFiles(CFA_CONFIG.dataBasePath, CFA_CONFIG.moduleFiles),
      loadModuleJsonFiles(`${CFA_CONFIG.dataBasePath}/qcm`, CFA_CONFIG.moduleFiles),
      fetch(`${CFA_CONFIG.dataBasePath}/curriculum-qcm.json`).then(r => (r.ok ? r.json() : [])),
      fetch(`${CFA_CONFIG.dataBasePath}/curriculum-annexes.json`).then(r => (r.ok ? r.json() : {}))
    ]);
    modules = loadedMods;
    annexesById = rawAnnexes && typeof rawAnnexes === "object" ? rawAnnexes : {};
    allFlashcards = [];
    allQcm = [];
    curriculumQcm = [];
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
      mod.c27Count = 0;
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
        session: mod.session,
        source: "base"
      }));
    });

    if (Array.isArray(rawCurQcm)) {
      rawCurQcm.forEach(r => {
        const mIdx = r[1];
        const mod = modules[mIdx];
        if (!mod) return;
        const annIds = Array.isArray(r[7]) ? r[7] : [];
        const hasVis = annIds.some(aid => annexesById[aid] && annexesById[aid].images && annexesById[aid].images.length > 0);
        const ansArr = Array.isArray(r[5]) ? r[5] : [];
        const item = {
          id: r[0],
          topicSub: r[2] || mod.name,
          diff: null,
          num: /\d/.test(r[3]),
          q: r[3],
          o: r[4],
          a: ansArr.length ? ansArr[0] : -1,
          answers: ansArr,
          answerStatus: r[6] || "unique",
          annexeIds: annIds,
          hasVisuals: hasVis,
          e: "",
          hint: "",
          m: mIdx,
          i: 0,
          session: mod.session,
          source: "c27"
        };
        curriculumQcm.push(item);
        allQcm.push(item);
        mod.qcmCount++;
        mod.c27Count++;
      });
    }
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
  const c27Ui = { modIdx: 1 }; // Default T2 Quant (rich exhibits)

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

  // View 1: Clean unified 10-topic Overview (no Session 1/2 headers, title-only cards)
  function renderOverview(containerEl) {
    const state = store.get();

    const renderTopicCard = mod => {
      const mIdx = mod.index;
      const stat = state.qcmByMod[mIdx];
      const pct = stat && stat.total > 0 ? Math.round((stat.ok / stat.total) * 100) : null;
      const fcDone = (mod.flashcards || []).filter(c => state.fcRating[c.id] === 3).length;
      const qCnt = mod.qcmCount || 0;
      return `
        <article class="fp-card fp-card-sm cfa-topic-card" style="display:flex;flex-direction:column;justify-content:space-between;gap:14px">
          <div class="fp-stack-sm">
            <div class="fp-row-between">
              <span class="fp-badge fp-badge-primary">${esc(mod.shortCode)} · ${esc(mod.weightLabel)}</span>
              ${pct !== null
                ? `<span class="fp-badge tabular-nums ${pct >= 70 ? "fp-badge-success" : "fp-badge-warning"}">${pct} % QCM</span>`
                : `<span class="fp-xs fp-muted tabular-nums">${qCnt.toLocaleString("fr-FR")} QCM</span>`}
            </div>
            <h3 class="fp-h3" style="margin-top:2px">${esc(mod.name)}</h3>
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
          <div class="fp-kicker">Programme 2027 · 10 topics · 180 QCM</div>
          <h1 class="fp-h1" style="margin-top:3px">CFA® Level I</h1>
        </div>
        <div class="fp-row fp-wrap" style="gap:8px">
          <button type="button" id="ov-mock-btn" class="fp-btn fp-btn-primary fp-btn-sm">Mini-Mock (30 Q)</button>
          <button type="button" id="ov-formulas-btn" class="fp-btn fp-btn-sm">Formules (PDF)</button>
        </div>
      </div>

      <div class="fp-grid fp-grid-4">
        <div class="fp-card fp-card-sm">
          <div class="fp-xs fp-muted">Examen</div>
          <div class="fp-h2 tabular-nums" style="margin-top:4px">180 QCM</div>
        </div>
        <div class="fp-card fp-card-sm">
          <div class="fp-xs fp-muted">Banque QCM</div>
          <div class="fp-h2 tabular-nums" style="margin-top:4px">${allQcm.length.toLocaleString("fr-FR")}</div>
        </div>
        <div class="fp-card fp-card-sm">
          <div class="fp-xs fp-muted">Formules KaTeX</div>
          <div class="fp-h2 tabular-nums" style="margin-top:4px">${totalFormulas}</div>
        </div>
        <div class="fp-card fp-card-sm">
          <div class="fp-xs fp-muted">Synthèses FR</div>
          <div class="fp-h2 tabular-nums" style="margin-top:4px">${totalSyntheses}</div>
        </div>
      </div>

      <section class="fp-grid fp-grid-3" aria-label="Les 10 topics CFA Level I">
        ${modules.map(renderTopicCard).join("")}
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
            <span class="fp-badge fp-badge-accent">Poids 2027 : ${esc(mod.weightLabel)}</span>
          </div>
          <h1 class="fp-h1">${esc(mod.shortCode)} · ${esc(mod.name)}</h1>
        </div>
        <select id="cfa-topic-sel" class="fp-select">
          ${modules.map((m, idx) => `<option value="${idx}" ${idx === activeTopicIdx ? "selected" : ""}>${esc(m.shortCode)} · ${esc(m.name)} (${esc(m.weightLabel)})</option>`).join("")}
        </select>
      </div>

      ${mod.los && mod.los.length ? `
        <details class="fp-card fp-card-sm">
          <summary style="cursor:pointer;font-size:13px;font-weight:700;user-select:none">Objectifs pédagogiques clés (${mod.los.length})</summary>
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
          <span class="fp-xs fp-muted"><strong>${list.length}</strong> fiches Synthèse FR</span>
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
      const c27Cnt = mod.c27Count || 0;
      panel.innerHTML = `
        <div class="fp-card fp-row-between fp-wrap" style="gap:14px">
          <div class="fp-stack-sm">
            <h2 class="fp-h3">QCM · ${esc(mod.name)}</h2>
            <p class="fp-xs fp-muted">${qCnt.toLocaleString("fr-FR")} questions (dont ${c27Cnt} QCM 2027 avec visuels &amp; cas)</p>
          </div>
          <div class="fp-row fp-wrap" style="gap:8px">
            <button type="button" id="topic-start-qcm20" class="fp-btn fp-btn-primary">Série 20 QCM →</button>
            <button type="button" id="topic-start-qcm50" class="fp-btn">Série 50 QCM</button>
            ${c27Cnt > 0 ? `<button type="button" id="topic-start-c27" class="fp-btn">Banque 2027 (${c27Cnt})</button>` : ""}
          </div>
        </div>
      `;
      $("#topic-start-qcm20", panel).addEventListener("click", () => {
        shell.setView("quiz", { autoMode: "mod", modIdx: activeTopicIdx, limit: 20 });
      });
      $("#topic-start-qcm50", panel).addEventListener("click", () => {
        shell.setView("quiz", { autoMode: "mod", modIdx: activeTopicIdx, limit: 50 });
      });
      const c27Btn = $("#topic-start-c27", panel);
      if (c27Btn) {
        c27Btn.addEventListener("click", () => {
          shell.setView("quiz", { autoMode: "c27Mod", modIdx: activeTopicIdx, limit: 20 });
        });
      }
    }
  }

  function renderCurriculumCompartment(slotEl, { start }) {
    if (!curriculumQcm.length) return;
    const mod = modules[c27Ui.modIdx] || modules[0];
    const modItems = curriculumQcm.filter(x => x.m === c27Ui.modIdx);
    const modVisCnt = modItems.filter(x => x.hasVisuals).length;
    const totalVisCnt = curriculumQcm.filter(x => x.hasVisuals).length;

    slotEl.innerHTML = `
      <section class="fp-card fp-card-accent fp-stack" aria-label="Banque CFA 2027 avec visuels et cas">
        <div class="fp-row-between fp-wrap" style="gap:10px">
          <div class="fp-stack-sm">
            <div class="fp-row fp-wrap" style="gap:8px">
              <span class="fp-badge fp-badge-primary">Banque CFA® 2027</span>
              <span class="fp-xs fp-muted tabular-nums">${curriculumQcm.length.toLocaleString("fr-FR")} QCM · 341 annexes · 380 visuels HD</span>
            </div>
            <h2 class="fp-h2">QCM 2027 avec études de cas &amp; tableaux</h2>
          </div>
          <div class="fp-row fp-wrap" style="gap:6px">
            <button type="button" id="c27-start-mix" class="fp-btn fp-btn-sm fp-btn-primary">Aléatoire (30 Q)</button>
            <button type="button" id="c27-start-vis" class="fp-btn fp-btn-sm">Cas &amp; Visuels (${totalVisCnt})</button>
          </div>
        </div>

        <div class="fp-row fp-wrap" style="gap:6px">
          ${modules.map((m, idx) => {
            const cnt = m.c27Count || 0;
            const active = idx === c27Ui.modIdx;
            return `<button type="button" class="c27-mod-pill fp-btn fp-btn-sm ${active ? "fp-btn-primary" : ""}" data-m="${idx}">${esc(m.shortCode)} <span class="tabular-nums" style="opacity:.8">(${cnt})</span></button>`;
          }).join("")}
        </div>

        <div class="fp-card fp-card-sm fp-row-between fp-wrap" style="background:var(--bg);gap:10px">
          <div>
            <div class="fp-xs fp-muted">Topic sélectionné</div>
            <div class="fp-h3" style="margin-top:2px">${esc(mod.shortCode)} · ${esc(mod.name)} <span class="fp-xs fp-muted tabular-nums">(${modItems.length} QCM · ${modVisCnt} avec visuels)</span></div>
          </div>
          <div class="fp-row fp-wrap" style="gap:6px">
            <button type="button" id="c27-quiz-20" class="fp-btn fp-btn-sm fp-btn-primary">Quiz 20 Q</button>
            <button type="button" id="c27-quiz-50" class="fp-btn fp-btn-sm">Quiz 50 Q</button>
            ${modVisCnt > 0 ? `<button type="button" id="c27-quiz-vis" class="fp-btn fp-btn-sm">Visuels (${modVisCnt})</button>` : ""}
            <button type="button" id="c27-quiz-all" class="fp-btn fp-btn-sm">Tout (${modItems.length})</button>
          </div>
        </div>
      </section>
    `;

    $$(".c27-mod-pill", slotEl).forEach(b => b.addEventListener("click", () => {
      c27Ui.modIdx = Number(b.dataset.m);
      renderCurriculumCompartment(slotEl, { start });
    }));
    $("#c27-start-mix", slotEl).addEventListener("click", () => start("c27Mix", { limit: 30 }));
    $("#c27-start-vis", slotEl).addEventListener("click", () => start("c27Vis", { limit: 20 }));
    $("#c27-quiz-20", slotEl).addEventListener("click", () => start("c27Mod", { modIdx: c27Ui.modIdx, limit: 20 }));
    $("#c27-quiz-50", slotEl).addEventListener("click", () => start("c27Mod", { modIdx: c27Ui.modIdx, limit: 50 }));
    $("#c27-quiz-all", slotEl).addEventListener("click", () => start("c27Mod", { modIdx: c27Ui.modIdx, limit: "all" }));
    const visBtn = $("#c27-quiz-vis", slotEl);
    if (visBtn) visBtn.addEventListener("click", () => start("c27ModVis", { modIdx: c27Ui.modIdx, limit: 20 }));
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
    resolveAnnexes: item => (item.annexeIds || []).map(aid => annexesById[aid]).filter(Boolean),
    extraLauncherSection: renderCurriculumCompartment,
    heroExam: {
      badge: `Examen blanc 2027 · ${allQcm.length.toLocaleString("fr-FR")} QCM`,
      meta: "180 QCM · 4 h 30 · 90 s / Q",
      title: "Examen blanc officiel CFA® Level I",
      descHtml: "Répartition pondérée officielle sur les 10 topics (complet 180 Q, demi-épreuve S1/S2 ou Mini-Mock 30 Q).",
      buttons: [
        { mode: "mock180", label: "Complet (180 Q · 4 h 30)", primary: true },
        { mode: "mock30", label: "Mini-Mock (30 Q · 45 min)" },
        { mode: "mockS1", label: "Session 1 (90 Q)" },
        { mode: "mockS2", label: "Session 2 (90 Q)" }
      ]
    },
    cardsConfig: ({ qcmBank }) => {
      const cS1 = qcmBank.filter(x => x.session === 1).length;
      const cS2 = qcmBank.filter(x => x.session === 2).length;
      const cEth = qcmBank.filter(x => x.m === 0).length;
      const cNum = qcmBank.filter(x => x.num).length;
      return [
        {
          badge: "Libre · 10 topics", badgeClass: "fp-badge-primary", countText: `${qcmBank.length.toLocaleString("fr-FR")} QCM`,
          title: "Sprint Mixte (20 Q)", desc: "Tirage équilibré sur les 10 topics — idéal pour un entraînement rapide sans chrono.",
          buttons: [{ mode: "mix20", label: "Lancer 20 QCM", primary: true, flex: true }]
        },
        {
          badge: "T1 à T5", badgeClass: "fp-badge-accent", countText: `${cS1.toLocaleString("fr-FR")} QCM`,
          title: "Fondamentaux & Analyse", desc: "Ethics, Quant, Economics, FSA et Corporate Finance (équivalent Session 1).",
          buttons: [
            { mode: "s1", label: "15 Q libre", flex: true },
            { mode: "s1Timed", label: "20 Q chrono", flex: true }
          ]
        },
        {
          badge: "T6 à T10", badgeClass: "fp-badge-accent", countText: `${cS2.toLocaleString("fr-FR")} QCM`,
          title: "Actifs & Portefeuille", desc: "Equities, Fixed Income, Derivatives, Alternatives et Portfolio (équivalent Session 2).",
          buttons: [
            { mode: "s2", label: "15 Q libre", flex: true },
            { mode: "s2Timed", label: "20 Q chrono", flex: true }
          ]
        },
        {
          badge: "Standards I–VII", badgeClass: "fp-badge-success", countText: `${cEth.toLocaleString("fr-FR")} QCM`,
          title: "Sprint Ethics", desc: "Code of Ethics et 7 Standards (10–15 %).",
          buttons: [{ mode: "ethics", label: "Lancer Ethics (20 Q)", flex: true }]
        },
        {
          badge: "Quantitatif", badgeClass: "fp-badge-warning", countText: `${cNum.toLocaleString("fr-FR")} QCM`,
          title: "Calculs & formules", desc: "Questions chiffrées : TVM, NPV/IRR, Duration, WACC, CAPM, Put-Call Parity.",
          buttons: [{ mode: "nums", label: "Lancer Calculs (15 Q)", flex: true }]
        }
      ];
    },
    buildPool: (mode, { allIdx, qcmBank, prioritizeIndices, opts }) => {
      const fullIdx = qcmBank.map((_, idx) => idx);
      const c27All = fullIdx.filter(i => qcmBank[i].source === "c27");

      if (mode === "c27Mix") {
        const lim = Number(opts.limit) || 30;
        return { indices: shuffle(prioritizeIndices(c27All)).slice(0, lim), label: `Banque CFA® 2027 (${lim} Q)`, timerMinutes: null };
      }
      if (mode === "c27Vis") {
        const lim = Number(opts.limit) || 20;
        const visPool = prioritizeIndices(c27All.filter(i => qcmBank[i].hasVisuals));
        return { indices: visPool.slice(0, lim), label: `CFA® 2027 · Cas & Visuels (${Math.min(lim, visPool.length)} Q)`, timerMinutes: null };
      }
      if (mode === "c27Mod" || mode === "c27ModVis") {
        const mIdx = typeof opts.modIdx === "number" ? opts.modIdx : 0;
        const mod = modules[mIdx];
        const raw = c27All.filter(i => qcmBank[i].m === mIdx && (mode === "c27Mod" || qcmBank[i].hasVisuals));
        const pool = prioritizeIndices(raw);
        const lim = opts.limit === "all" ? pool.length : Math.min(Number(opts.limit) || 20, pool.length);
        return {
          indices: pool.slice(0, lim),
          label: `2027 · ${mod.shortCode} ${mode === "c27ModVis" ? "(Visuels) " : ""}(${lim} Q)`,
          timerMinutes: null
        };
      }

      const drawWeighted = (topicList, totalTarget) => {
        const wSum = topicList.reduce((acc, m) => acc + m.weightMid, 0);
        const picked = [];
        topicList.forEach(mod => {
          const want = Math.max(1, Math.round((mod.weightMid / wSum) * totalTarget));
          const pool = prioritizeIndices(allIdx.filter(i => qcmBank[i].m === mod.index && qcmBank[i].answerStatus !== "non_fournie"));
          picked.push(...pool.slice(0, want));
        });
        if (picked.length > totalTarget) return shuffle(picked).slice(0, totalTarget);
        if (picked.length < totalTarget) {
          const used = new Set(picked);
          const extra = prioritizeIndices(allIdx.filter(i => !used.has(i) && qcmBank[i].answerStatus !== "non_fournie" && topicList.some(m => m.index === qcmBank[i].m)));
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
      if (mode === "mix20") {
        return { indices: drawWeighted(modules, 20), label: "Sprint Mixte 10 topics (20 Q)", timerMinutes: null };
      }
      if (mode === "s1") return { indices: prioritizeIndices(allIdx.filter(i => qcmBank[i].session === 1)).slice(0, 15), label: "Fondamentaux & Analyse (15 Q)", timerMinutes: null };
      if (mode === "s2") return { indices: prioritizeIndices(allIdx.filter(i => qcmBank[i].session === 2)).slice(0, 15), label: "Actifs & Portefeuille (15 Q)", timerMinutes: null };
      if (mode === "s1Timed") {
        const p = prioritizeIndices(allIdx.filter(i => qcmBank[i].session === 1)).slice(0, 20);
        return { indices: p, label: `Fondamentaux chrono (${p.length} Q)`, timerMinutes: Math.round(p.length * 1.5) };
      }
      if (mode === "s2Timed") {
        const p = prioritizeIndices(allIdx.filter(i => qcmBank[i].session === 2)).slice(0, 20);
        return { indices: p, label: `Actifs & Portefeuille chrono (${p.length} Q)`, timerMinutes: Math.round(p.length * 1.5) };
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
        matchesMode: m => m === "mock30" || m === "mock180",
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
        matchesMode: m => m === "mock30" || m === "mock180",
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
      text: "Plateforme gratuite de révision CFA® Level I (programme 2027) : 10 topics, 108 synthèses FR, formules KaTeX imprimables, flashcards et 11 353 QCM.",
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
