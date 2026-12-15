/* ============================================================
   finance-prep · amf/app.js
   Plateforme épurée Certification AMF :
   Cartes mentales · Quiz QCM (+ Compartiment Banque Excel par module)
   Formules KaTeX · Simulateur double seuil (27/33 A · 70/87 C)
   ============================================================ */

import { AMF_CONFIG } from "./config.js";
import { initTheme } from "../shared/js/theme.js";
import { createStore } from "../shared/js/storage.js";
import { mountAppShell } from "../shared/js/app-shell.js";
import { createMindMapEngine } from "../shared/js/mindmap-engine.js";
import { createQuizEngine } from "../shared/js/quiz-engine.js";
import { createSimulatorEngine } from "../shared/js/simulator-engine.js";
import { createFormulaEngine } from "../shared/js/formula-engine.js";
import {
  $, $$, esc, norm, shuffle, highlightFigures,
  buildSearchIndexFromModules, loadModuleJsonFiles, showToast
} from "../shared/js/utils.js";

initTheme("amf");

const store = createStore(
  AMF_CONFIG.storageKey,
  () => ({
    mapMastered: {},
    qcmSeen: {},
    qcmMissed: {},
    qcmByMod: {},
    manualRates: Array(12).fill(null),
    mockExams: { eb1: { a: "", c: "" }, eb2: { a: "", c: "" } },
    quizHistory: [],
    notes: {}
  }),
  AMF_CONFIG.legacyStorageKey
);

let modules = [];
let allQcm = [];
let excelBank = []; // Dedicated Excel bank items (m, id, q, o, a)

function buildSumatraAppendixHtml() {
  return `
    <details class="fp-card fp-card-sm">
      <summary style="cursor:pointer;font-size:13.5px;font-weight:700;user-select:none">Table de correspondance Sumatra (optionnel)</summary>
      <div class="fp-table-wrap" style="margin-top:10px">
        <table class="fp-table" style="min-width:440px">
          <thead>
            <tr>
              <th>Module AMF</th>
              <th>Catégorie Sumatra</th>
            </tr>
          </thead>
          <tbody>
            ${modules.map(m => `
              <tr>
                <td>M${m.number} · ${esc(m.name)}</td>
                <td style="font-weight:600">${m.sumatra ? esc(m.sumatra) : `<span class="fp-muted" style="font-weight:400">—</span>`}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    </details>
  `;
}

async function bootstrap() {
  const rootEl = document.getElementById("app");
  rootEl.innerHTML = `<div style="padding:48px;text-align:center" class="fp-sm fp-muted">Chargement des 12 modules AMF…</div>`;

  try {
    const [loadedMods, rawExcel] = await Promise.all([
      loadModuleJsonFiles(AMF_CONFIG.dataBasePath, AMF_CONFIG.moduleFiles),
      fetch(`${AMF_CONFIG.dataBasePath}/excel-bank.json`).then(r => (r.ok ? r.json() : []))
    ]);
    modules = loadedMods;

    allQcm = [];
    modules.forEach((mod, mIdx) => {
      mod.shortCode = `M${mod.number}`;
      (mod.qcm || []).forEach(q => allQcm.push({ ...q, m: mIdx, source: "curated" }));
    });

    excelBank = [];
    if (Array.isArray(rawExcel)) {
      rawExcel.forEach((row, idx) => {
        const mIdx = row[0];
        const mod = modules[mIdx];
        const cat = mod && mod.weights && mod.weights.catA > 0 && mod.weights.catC === 0 ? "A" : "C";
        const item = {
          id: `amf-xls-${idx + 1}`,
          m: mIdx,
          i: 0,
          cat,
          num: /\d/.test(row[1]),
          q: row[1],
          o: row[2],
          a: row[3],
          e: "",
          source: "excel",
          topicSub: mod ? `Banque Excel · ${mod.shortCode}` : "Banque Excel"
        };
        excelBank.push(item);
        allQcm.push(item);
      });
    }
  } catch (err) {
    rootEl.innerHTML = `
      <div style="max-width:560px;margin:48px auto;padding:24px" class="fp-card fp-stack-sm">
        <h1 class="fp-h2">Chargement des données impossible</h1>
        <p class="fp-sm fp-muted">${esc(err.message)}</p>
        <p class="fp-xs fp-muted">Ouvre le site via GitHub Pages ou un serveur HTTP local (<code>python3 -m http.server</code>).</p>
      </div>
    `;
    return;
  }

  const totalMaps = modules.reduce((acc, m) => acc + (m.maps || []).length, 0);
  const totalFormulas = modules.reduce((acc, m) => acc + (m.formulas || []).length, 0);
  const curatedQcmCount = allQcm.filter(q => q.source === "curated").length;

  let shell;
  let mindMapEngine;
  let quizEngine;
  let simEngine;
  let formulaEngine;

  // Local UI state for the Excel compartment inside Quiz QCM
  const xlsUi = {
    modIdx: 0,
    showList: false,
    search: "",
    limitShow: 60
  };

  function updateChrome() {
    const state = store.get();
    const masteredMaps = Object.values(state.mapMastered).filter(Boolean).length;
    const qSeen = allQcm.filter(q => state.qcmSeen[q.id]).length;
    const pct = totalMaps ? Math.round((masteredMaps / totalMaps) * 100) : 0;
    shell.updateProgress(pct, `${pct} %`, `${masteredMaps}/${totalMaps} cartes · ${qSeen} QCM vus`);
    const bMaps = $("#badge-maps");
    if (bMaps) bMaps.textContent = `${masteredMaps}/${totalMaps}`;
    const bQz = $("#badge-qz");
    if (bQz) bQz.textContent = `${allQcm.length.toLocaleString("fr-FR")}`;
    const bFm = $("#badge-fm");
    if (bFm) bFm.textContent = `${totalFormulas}`;
  }

  function renderExcelCompartment(slotEl, { start }) {
    if (!excelBank.length) return;
    const mod = modules[xlsUi.modIdx] || modules[0];
    const modItems = excelBank.filter(x => x.m === xlsUi.modIdx);
    const q = norm(xlsUi.search).trim();
    const filtered = q
      ? modItems.filter(x => norm(x.q).includes(q) || norm(x.o[x.a]).includes(q))
      : modItems;
    const shown = filtered.slice(0, xlsUi.limitShow);

    slotEl.innerHTML = `
      <section class="fp-card fp-card-accent fp-stack" aria-label="Banque Excel AMF complète">
        <div class="fp-row-between fp-wrap" style="gap:10px">
          <div class="fp-stack-sm">
            <div class="fp-row fp-wrap" style="gap:8px">
              <span class="fp-badge fp-badge-primary">Banque Excel AMF complète</span>
              <span class="fp-xs fp-muted tabular-nums">${excelBank.length.toLocaleString("fr-FR")} questions · 12 modules · 100 % corrigées</span>
            </div>
            <h2 class="fp-h2">Questions &amp; Réponses Excel par module</h2>
          </div>
          <button type="button" id="xls-start-all" class="fp-btn fp-btn-sm">Quiz aléatoire Excel (30 Q)</button>
        </div>

        <div class="fp-row fp-wrap" style="gap:6px">
          ${modules.map((m, idx) => {
            const cnt = excelBank.filter(x => x.m === idx).length;
            const active = idx === xlsUi.modIdx;
            return `<button type="button" class="xls-mod-pill fp-btn fp-btn-sm ${active ? "fp-btn-primary" : ""}" data-m="${idx}">M${m.number} <span class="tabular-nums" style="opacity:.8">(${cnt})</span></button>`;
          }).join("")}
        </div>

        <div class="fp-card fp-card-sm fp-stack-sm" style="background:var(--bg)">
          <div class="fp-row-between fp-wrap" style="gap:10px">
            <div>
              <div class="fp-xs fp-muted">Module sélectionné</div>
              <div class="fp-h3" style="margin-top:2px">M${mod.number} · ${esc(mod.name)} <span class="fp-xs fp-muted tabular-nums">(${modItems.length} questions Excel)</span></div>
            </div>
            <div class="fp-row fp-wrap" style="gap:6px">
              <button type="button" id="xls-quiz-20" class="fp-btn fp-btn-sm fp-btn-primary">Quiz 20 Q</button>
              <button type="button" id="xls-quiz-50" class="fp-btn fp-btn-sm">Quiz 50 Q</button>
              <button type="button" id="xls-quiz-all" class="fp-btn fp-btn-sm">Tout (${modItems.length})</button>
              <button type="button" id="xls-toggle-list" class="fp-btn fp-btn-sm">${xlsUi.showList ? "Masquer les Q/R" : "Voir Questions & Réponses"}</button>
            </div>
          </div>

          ${xlsUi.showList ? `
            <div class="fp-stack-sm" style="padding-top:10px;border-top:1px solid var(--border)">
              <div class="fp-row fp-wrap" style="gap:8px">
                <input id="xls-search-inp" type="search" class="fp-input" style="flex:1;min-width:220px" placeholder="Filtrer une question ou réponse dans M${mod.number}…" value="${esc(xlsUi.search)}" />
                <span class="fp-xs fp-muted tabular-nums">${filtered.length} résultat${filtered.length > 1 ? "s" : ""}</span>
              </div>
              <div class="fp-stack-sm" style="max-height:460px;overflow-y:auto;padding-right:4px">
                ${shown.map((item, i) => `
                  <div style="padding:10px 12px;border-radius:8px;background:var(--card);border:1px solid var(--border)" class="fp-stack-sm">
                    <div class="fp-xs" style="font-weight:600;line-height:1.45"><span class="fp-mono fp-muted" style="margin-right:6px">#${i + 1}</span>${esc(item.q)}</div>
                    <div class="fp-xs" style="color:var(--success);font-weight:600;line-height:1.45">✓ ${highlightFigures(item.o[item.a])}</div>
                  </div>
                `).join("")}
                ${filtered.length > shown.length ? `
                  <button type="button" id="xls-more-btn" class="fp-btn fp-btn-sm fp-btn-block">Afficher plus (${filtered.length - shown.length} restantes)</button>
                ` : ""}
              </div>
            </div>
          ` : ""}
        </div>
      </section>
    `;

    $$(".xls-mod-pill", slotEl).forEach(b => b.addEventListener("click", () => {
      xlsUi.modIdx = Number(b.dataset.m);
      xlsUi.search = "";
      xlsUi.limitShow = 60;
      renderExcelCompartment(slotEl, { start });
    }));
    $("#xls-start-all", slotEl).addEventListener("click", () => start("excelMix", { limit: 30 }));
    $("#xls-quiz-20", slotEl).addEventListener("click", () => start("excelMod", { modIdx: xlsUi.modIdx, limit: 20 }));
    $("#xls-quiz-50", slotEl).addEventListener("click", () => start("excelMod", { modIdx: xlsUi.modIdx, limit: 50 }));
    $("#xls-quiz-all", slotEl).addEventListener("click", () => start("excelMod", { modIdx: xlsUi.modIdx, limit: "all" }));
    $("#xls-toggle-list", slotEl).addEventListener("click", () => {
      xlsUi.showList = !xlsUi.showList;
      renderExcelCompartment(slotEl, { start });
    });
    const sInp = $("#xls-search-inp", slotEl);
    if (sInp) {
      sInp.addEventListener("input", e => {
        xlsUi.search = e.target.value;
        xlsUi.limitShow = 60;
        renderExcelCompartment(slotEl, { start });
        const ref = $("#xls-search-inp", slotEl);
        if (ref) { ref.focus(); ref.setSelectionRange(ref.value.length, ref.value.length); }
      });
    }
    const moreBtn = $("#xls-more-btn", slotEl);
    if (moreBtn) {
      moreBtn.addEventListener("click", () => {
        xlsUi.limitShow += 80;
        renderExcelCompartment(slotEl, { start });
      });
    }
  }

  mindMapEngine = createMindMapEngine({
    modules,
    store,
    onProgressChange: updateChrome,
    onLaunchQuiz: mIdx => shell.setView("quiz", { autoMode: "mod", modIdx: mIdx, limit: 20 })
  });

  quizEngine = createQuizEngine({
    modules,
    qcmBank: allQcm,
    store,
    heroExam: {
      badge: "Examen officiel",
      meta: "120 QCM · 2 h 00 · ≥ 27/33 A & ≥ 70/87 C",
      title: "Examen blanc officiel AMF (120 QCM)",
      descHtml: "Pondération officielle sur les 12 modules (<strong>33 Cat. A</strong> + <strong>87 Cat. C</strong>) avec chronomètre 2 h et verdict double seuil.",
      buttons: [
        { mode: "exam120", label: "Examen blanc (120 Q · 2 h)", primary: true },
        { mode: "mock20", label: "Mini-Mock (20 Q · 20 min)" }
      ]
    },
    cardsConfig: ({ qcmBank }) => {
      const cA = qcmBank.filter(x => x.source === "curated" && x.cat === "A").length;
      const cC = qcmBank.filter(x => x.source === "curated" && x.cat === "C").length;
      const cN = qcmBank.filter(x => x.num).length;
      return [
        {
          badge: "Prioritaire · Seuil 27/33", badgeClass: "fp-badge-primary", countText: `${cA} QCM`,
          title: "Sprint Catégorie A", desc: "Déontologie, LCB-FT, abus de marché et relation client.",
          buttons: [{ mode: "catA", label: "20 QCM Cat. A", primary: true, flex: true }]
        },
        {
          badge: "87 Q à l'examen", badgeClass: "fp-badge-success", countText: `${cC} QCM`,
          title: "Sprint Catégorie C", desc: "Cadre institutionnel, instruments, OPCVM, marchés, compta.",
          buttons: [{ mode: "catC", label: "20 QCM Cat. C", primary: true, flex: true }]
        },
        {
          badge: "Seuils & délais", badgeClass: "fp-badge-warning", countText: `${cN} QCM`,
          title: "Chiffres & délais", desc: "Délais légaux, plafonds FGDR, seuils franchissements et ratios.",
          buttons: [{ mode: "nums", label: "15 QCM chiffres", flex: true }]
        }
      ];
    },
    extraLauncherSection: renderExcelCompartment,
    buildPool: (mode, { allIdx, qcmBank, prioritizeIndices, opts }) => {
      const curatedIdx = allIdx.filter(i => qcmBank[i].source === "curated");
      const excelIdx = allIdx.filter(i => qcmBank[i].source === "excel");

      if (mode === "excelMix") {
        const lim = Number(opts.limit) || 30;
        return { indices: shuffle(prioritizeIndices(excelIdx)).slice(0, lim), label: `Banque Excel AMF (${lim} Q)`, timerMinutes: null };
      }
      if (mode === "excelMod") {
        const mIdx = typeof opts.modIdx === "number" ? opts.modIdx : 0;
        const mod = modules[mIdx];
        const pool = prioritizeIndices(excelIdx.filter(i => qcmBank[i].m === mIdx));
        const lim = opts.limit === "all" ? pool.length : Math.min(Number(opts.limit) || 20, pool.length);
        return {
          indices: pool.slice(0, lim),
          label: `Excel · M${mod.number} ${mod.name} (${lim} Q)`,
          timerMinutes: null
        };
      }
      if (mode === "exam120") {
        const pickedA = [];
        const pickedC = [];
        modules.forEach((mod, mIdx) => {
          const wA = mod.weights.catA;
          const wC = mod.weights.catC;
          if (wA > 0) {
            const poolA = prioritizeIndices(curatedIdx.filter(i => qcmBank[i].m === mIdx && qcmBank[i].cat === "A"));
            const takeA = poolA.slice(0, wA);
            pickedA.push(...takeA);
            if (takeA.length < wA) {
              const extra = prioritizeIndices(curatedIdx.filter(i => qcmBank[i].m === mIdx && !takeA.includes(i)));
              pickedA.push(...extra.slice(0, wA - takeA.length));
            }
          }
          if (wC > 0) {
            const usedSet = new Set(pickedA);
            const poolC = prioritizeIndices(curatedIdx.filter(i => qcmBank[i].m === mIdx && qcmBank[i].cat === "C" && !usedSet.has(i)));
            const takeC = poolC.slice(0, wC);
            pickedC.push(...takeC);
            if (takeC.length < wC) {
              const extra = prioritizeIndices(curatedIdx.filter(i => qcmBank[i].m === mIdx && !usedSet.has(i) && !takeC.includes(i)));
              pickedC.push(...extra.slice(0, wC - takeC.length));
            }
          }
        });
        return { indices: shuffle([...pickedA, ...pickedC]), label: "Examen blanc officiel (120 QCM · 2 h)", timerMinutes: 120 };
      }
      if (mode === "mock20") {
        const pA = prioritizeIndices(curatedIdx.filter(i => qcmBank[i].cat === "A")).slice(0, 6);
        const pC = prioritizeIndices(curatedIdx.filter(i => qcmBank[i].cat === "C")).slice(0, 14);
        return { indices: shuffle([...pA, ...pC]), label: "Mini-Mock AMF (20 QCM · 20 min)", timerMinutes: 20 };
      }
      if (mode === "catA") return { indices: prioritizeIndices(curatedIdx.filter(i => qcmBank[i].cat === "A")).slice(0, 20), label: "Sprint Catégorie A (20 QCM)", timerMinutes: null };
      if (mode === "catC") return { indices: prioritizeIndices(curatedIdx.filter(i => qcmBank[i].cat === "C")).slice(0, 20), label: "Sprint Catégorie C (20 QCM)", timerMinutes: null };
      if (mode === "nums") return { indices: prioritizeIndices(allIdx.filter(i => qcmBank[i].num)).slice(0, 15), label: "Chiffres & délais (15 QCM)", timerMinutes: null };
      return { indices: [], label: "Quiz AMF", timerMinutes: null };
    },
    evaluateResult: ({ mode, answers, pct }) => {
      const is120 = mode === "exam120";
      const ansA = answers.filter(a => a.q.cat === "A");
      const ansC = answers.filter(a => a.q.cat === "C");
      const okA = ansA.filter(a => a.ok).length;
      const okC = ansC.filter(a => a.ok).length;
      const pctA = ansA.length ? Math.round((okA / ansA.length) * 100) : null;
      const pctC = ansC.length ? Math.round((okC / ansC.length) * 100) : null;
      const passA = is120 ? okA >= 27 : (pctA === null || pctA >= 80);
      const passC = is120 ? okC >= 70 : (pctC === null || pctC >= 80);
      const pass = is120 ? (passA && passC) : pct >= 80;
      const badges = (is120 || (ansA.length && ansC.length)) ? [
        { ok: passA, text: `Cat. A : ${okA}/${ansA.length} (${pctA} %)${is120 ? " · seuil 27" : ""}` },
        { ok: passC, text: `Cat. C : ${okC}/${ansC.length} (${pctC} %)${is120 ? " · seuil 70" : ""}` }
      ] : [];
      return {
        pass,
        headline: is120
          ? (pass ? "CERTIFICATION VALIDÉE ! Double seuil atteint (≥ 27/33 A et ≥ 70/87 C)." : "Ajourné : il faut simultanément ≥ 27/33 en Cat. A et ≥ 70/87 en Cat. C.")
          : (pass ? "Seuil AMF (80 %) validé !" : "Sous le seuil de 80 % : tes erreurs sont enregistrées."),
        badges
      };
    },
    mockSaveSlots: [
      {
        label: "Enregistrer en Examen blanc n°1",
        matchesMode: m => m === "exam120",
        onSave: ({ answers, state }) => {
          const okA = answers.filter(a => a.q.cat === "A" && a.ok).length;
          const okC = answers.filter(a => a.q.cat === "C" && a.ok).length;
          state.mockExams.eb1 = { a: String(okA), c: String(okC) };
          showToast(`Score enregistré (${okA}/33 A · ${okC}/87 C)`);
        }
      },
      {
        label: "Enregistrer en Examen blanc n°2",
        matchesMode: m => m === "exam120",
        onSave: ({ answers, state }) => {
          const okA = answers.filter(a => a.q.cat === "A" && a.ok).length;
          const okC = answers.filter(a => a.q.cat === "C" && a.ok).length;
          state.mockExams.eb2 = { a: String(okA), c: String(okC) };
          showToast(`Score enregistré (${okA}/33 A · ${okC}/87 C)`);
        }
      }
    ],
    onOpenContext: q => shell.setView("maps", { m: q.m, i: q.i || 0, recall: false }),
    onProgressChange: updateChrome
  });

  formulaEngine = createFormulaEngine({
    modules,
    platformTitle: "Certification AMF",
    onLaunchLinkedQuiz: (ids, label) => shell.setView("quiz", { autoMode: "ids", ids, label })
  });

  const evalAmfMock = eb => {
    if (!eb || eb.a === "" || eb.c === "") return `<span class="fp-badge fp-badge-muted">Non renseigné</span>`;
    const a = Number(eb.a), c = Number(eb.c);
    const ok = a >= 27 && c >= 70;
    return `<span class="fp-badge tabular-nums ${ok ? "fp-badge-success" : "fp-badge-error"}">${ok ? "REÇU" : "AJOURNÉ"} (${Math.round((a + c) / 120 * 100)} %)</span>`;
  };

  simEngine = createSimulatorEngine({
    mode: "amf",
    modules,
    store,
    exportFilename: "finance-prep-amf-sauvegarde.json",
    subtitle: "Double seuil officiel (≥ 27/33 Cat. A et ≥ 70/87 Cat. C). Le module 6 concentre 16 questions Cat. A.",
    mockFields: [
      { key: "eb1", label: "Examen blanc n°1", fieldALabel: "Cat. A (/33)", fieldAMax: 33, fieldAPlaceholder: "≥ 27", fieldCLabel: "Cat. C (/87)", fieldCMax: 87, fieldCPlaceholder: "≥ 70", evalBadge: evalAmfMock },
      { key: "eb2", label: "Examen blanc n°2", fieldALabel: "Cat. A (/33)", fieldAMax: 33, fieldAPlaceholder: "≥ 27", fieldCLabel: "Cat. C (/87)", fieldCMax: 87, fieldCPlaceholder: "≥ 70", evalBadge: evalAmfMock }
    ],
    appendixHtml: buildSumatraAppendixHtml(),
    onLaunchExam: () => shell.setView("quiz", { autoMode: "exam120" }),
    onLaunchModuleQuiz: mIdx => shell.setView("quiz", { autoMode: "mod", modIdx: mIdx, limit: 20 }),
    onOpenModule: mIdx => shell.setView("maps", { m: mIdx, i: 0 }),
    onProgressChange: updateChrome
  });

  shell = mountAppShell({
    rootEl,
    brand: AMF_CONFIG.brand,
    navItems: [
      { id: "maps", label: "Cartes mentales", shortLabel: "Cartes", badgeId: "badge-maps" },
      { id: "quiz", label: "Quiz QCM", shortLabel: "Quiz QCM", badgeId: "badge-qz" },
      { id: "formulas", label: "Formules", shortLabel: "Formules", badgeId: "badge-fm" },
      { id: "stats", label: "Simulateur", shortLabel: "Simulateur" }
    ],
    views: ["maps", "quiz", "formulas", "stats"],
    shareConfig: {
      title: "AMF Prep · finance-prep",
      text: `Plateforme gratuite AMF : 38 cartes mentales, ${curatedQcmCount} QCM vérifiés + banque Excel complète (${excelBank.length} QCM) et examen blanc 120 QCM.`,
      url: AMF_CONFIG.canonicalUrl
    },
    searchSuggestions: AMF_CONFIG.searchSuggestions,
    disclaimerHtml: "Outil pédagogique indépendant. finance-prep n'est ni affilié, ni sponsorisé, ni approuvé par l'AMF, par CFA Institute ou par GARP.",
    onViewChange: (viewId, opts) => {
      if (viewId === "maps") mindMapEngine.render($("#view-maps"), opts);
      else if (viewId === "quiz") quizEngine.render($("#view-quiz"), opts);
      else if (viewId === "formulas") formulaEngine.renderGlobalSheet($("#view-formulas"), opts);
      else if (viewId === "stats") simEngine.render($("#view-stats"));
    },
    onSearchSelect: hit => {
      if (hit.kind === "formula") shell.setView("formulas", { formulaId: hit.formulaId });
      else shell.setView("maps", { m: hit.m, i: hit.i, highlightId: hit.nodeId, recall: false });
    },
    onGlobalKeydown: (e, activeView) => {
      if (activeView === "quiz") quizEngine.handleKeydown(e);
    }
  });

  shell.setSearchIndex(buildSearchIndexFromModules(modules));
  updateChrome();
  shell.setView("maps");
}

bootstrap();
