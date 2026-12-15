/* ============================================================
   finance-prep · amf/app.js
   Point d'entrée de la plateforme AMF (branchée sur shared/)
   ============================================================ */

import { AMF_CONFIG } from "./config.js";
import { initTheme } from "../shared/js/theme.js";
import { createStore } from "../shared/js/storage.js";
import { mountAppShell } from "../shared/js/app-shell.js";
import { createMindMapEngine } from "../shared/js/mindmap-engine.js";
import { createFlashcardEngine } from "../shared/js/flashcard-engine.js";
import { createQuizEngine } from "../shared/js/quiz-engine.js";
import { createSimulatorEngine } from "../shared/js/simulator-engine.js";
import { createFormulaEngine } from "../shared/js/formula-engine.js";
import {
  $, $$, esc, shuffle, fmtClock, todayISO, addDaysISO, formatDateFr,
  buildSearchIndexFromModules, loadModuleJsonFiles, showToast
} from "../shared/js/utils.js";

initTheme("amf");

const store = createStore(
  AMF_CONFIG.storageKey,
  () => ({
    startDate: todayISO(),
    welcomeDismissed: false,
    doneDays: {},
    mapMastered: {},
    fcRating: {},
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
let allFlashcards = [];
let allQcm = [];
let selectedDayIdx = 0;

// Timer state for Today view
const timer = {
  stepIdx: 0,
  total: AMF_CONFIG.timerSteps[0].minutes * 60,
  remaining: AMF_CONFIG.timerSteps[0].minutes * 60,
  running: false,
  interval: null
};

function computeTodayIdx() {
  const start = store.get().startDate || todayISO();
  const [y, m, d] = start.split("-").map(Number);
  const startDt = new Date(y, (m || 1) - 1, d || 1);
  const now = new Date();
  const todayDt = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diff = Math.round((todayDt - startDt) / 86400000);
  return Math.max(0, Math.min(AMF_CONFIG.days.length - 1, diff));
}

function dayDateStr(dayIdx) {
  return addDaysISO(store.get().startDate || todayISO(), dayIdx);
}

function getRecallMaps(dayIdx) {
  const seen = new Set();
  const out = [];
  for (const offset of [1, 3]) {
    const prev = dayIdx - offset;
    if (prev >= 0 && AMF_CONFIG.days[prev][2].length) {
      for (const ref of AMF_CONFIG.days[prev][2]) {
        if (!seen.has(ref)) {
          seen.add(ref);
          out.push({ ref, fromDay: prev + 1 });
        }
      }
    }
  }
  return out;
}

function dayWeightSummary(d) {
  const modSet = new Set(d[2].map(ref => Number(ref.split(".")[0]) - 1));
  let a = 0, c = 0;
  modSet.forEach(mIdx => {
    a += modules[mIdx].weights.catA;
    c += modules[mIdx].weights.catC;
  });
  return { a, c };
}

function buildSumatraAppendixHtml() {
  return `
    <details class="fp-card fp-card-sm">
      <summary style="cursor:pointer;font-size:13.5px;font-weight:700;user-select:none">Annexe optionnelle · Tu t'entraînes aussi sur Sumatra ? (Table de correspondance)</summary>
      <p class="fp-xs fp-muted" style="margin-top:8px">Sur Sumatra, les intitulés de catégories ne correspondent pas toujours au numéro de module AMF :</p>
      <div class="fp-table-wrap" style="margin-top:10px">
        <table class="fp-table" style="min-width:440px">
          <thead>
            <tr>
              <th>Module du programme AMF</th>
              <th>Catégorie correspondante dans Sumatra</th>
            </tr>
          </thead>
          <tbody>
            ${modules.map(m => `
              <tr>
                <td>M${m.number} · ${esc(m.name)}</td>
                <td style="font-weight:600">${m.sumatra ? esc(m.sumatra) : `<span class="fp-muted" style="font-weight:400">Pas de catégorie dédiée</span>`}</td>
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
    modules = await loadModuleJsonFiles(AMF_CONFIG.dataBasePath, AMF_CONFIG.moduleFiles);
  } catch (err) {
    rootEl.innerHTML = `
      <div style="max-width:560px;margin:48px auto;padding:24px" class="fp-card fp-stack-sm">
        <h1 class="fp-h2">Chargement des données JSON impossible</h1>
        <p class="fp-sm fp-muted">${esc(err.message)}</p>
        <p class="fp-xs fp-muted">Assure-toi d'ouvrir le site via GitHub Pages ou un serveur local (ex. <code>python3 -m http.server</code>).</p>
      </div>
    `;
    return;
  }

  // Flatten flashcards & QCM while keeping exact module indices
  allFlashcards = [];
  allQcm = [];
  modules.forEach((mod, mIdx) => {
    mod.shortCode = `M${mod.number}`;
    (mod.flashcards || []).forEach(fc => allFlashcards.push({ ...fc, m: mIdx }));
    (mod.qcm || []).forEach(q => allQcm.push({ ...q, m: mIdx }));
  });

  selectedDayIdx = computeTodayIdx();

  // Compute totals for badges
  const totalMaps = modules.reduce((acc, m) => acc + (m.maps || []).length, 0);
  const totalFormulas = modules.reduce((acc, m) => acc + (m.formulas || []).length, 0);

  let shell;
  let mindMapEngine;
  let flashcardEngine;
  let quizEngine;
  let simEngine;
  let formulaEngine;

  function updateChrome() {
    const state = store.get();
    const doneCount = Object.values(state.doneDays).filter(Boolean).length;
    const pct = Math.round((doneCount / AMF_CONFIG.days.length) * 100);
    const masteredMaps = Object.values(state.mapMastered).filter(Boolean).length;
    const masteredFc = allFlashcards.filter(c => state.fcRating[c.id] === 3).length;
    shell.updateProgress(pct, `${doneCount}/15 j`, `${masteredMaps}/${totalMaps} cartes · ${masteredFc}/${allFlashcards.length} FC`);
    const bMaps = $("#badge-maps");
    if (bMaps) bMaps.textContent = `${masteredMaps}/${totalMaps}`;
    const bFc = $("#badge-fc");
    if (bFc) bFc.textContent = `${allFlashcards.length}`;
    const bQz = $("#badge-qz");
    if (bQz) bQz.textContent = `${allQcm.length}`;
    const bFm = $("#badge-fm");
    if (bFm) bFm.textContent = `${totalFormulas}`;
  }

  function renderToday(containerEl) {
    const state = store.get();
    const d = AMF_CONFIG.days[selectedDayIdx];
    const isMock = d[2].length === 0;
    const isDone = !!state.doneDays[selectedDayIdx];
    const recall = getRecallMaps(selectedDayIdx);
    const wSum = dayWeightSummary(d);

    const welcomeHtml = !state.welcomeDismissed ? `
      <div class="fp-card fp-card-tinted fp-row-between fp-wrap" style="gap:14px">
        <div class="fp-stack-sm" style="max-width:640px">
          <div class="fp-kicker">Bienvenue sur AMF Prep · 15 jours</div>
          <p class="fp-sm">38 cartes mentales interactives, ${allFlashcards.length} flashcards guidées (Cat. A &amp; Cat. C) et ${allQcm.length} QCM type examen (dont Examen blanc officiel 120 QCM). Choisis ta date de début <strong>J1</strong> : tout est enregistré uniquement dans ton navigateur.</p>
        </div>
        <div class="fp-row fp-wrap" style="gap:8px">
          <label class="fp-row fp-xs" style="padding:6px 10px;border-radius:9px;background:var(--card);border:1px solid var(--border)">
            <span class="fp-muted" style="white-space:nowrap">Début J1 :</span>
            <input type="date" id="amf-start-date" value="${esc(state.startDate)}" style="border:none;background:transparent;font-weight:700;font-size:12.5px" />
          </label>
          <button type="button" id="amf-welcome-ok" class="fp-btn fp-btn-primary fp-btn-sm">C'est parti</button>
        </div>
      </div>
    ` : "";

    const mapsBlockHtml = isMock ? `
      <div class="fp-card fp-row-between fp-wrap" style="gap:14px">
        <div class="fp-stack-sm">
          <div class="fp-kicker">Journée Examen Blanc</div>
          <p class="fp-sm">${esc(d[4])}</p>
        </div>
        <div class="fp-row fp-wrap" style="gap:8px">
          <button type="button" id="amf-today-exam120" class="fp-btn fp-btn-primary fp-btn-sm">Examen blanc 120 QCM (2 h)</button>
          <button type="button" id="amf-today-mock20" class="fp-btn fp-btn-sm">Mini-examen 20 QCM</button>
          <button type="button" id="amf-today-log" class="fp-btn fp-btn-sm">Saisir mon score</button>
        </div>
      </div>
    ` : `
      <div class="fp-grid fp-grid-2">
        ${d[2].map(ref => {
          const [mNum, iIdx] = ref.split(".").map(Number);
          const mIdx = mNum - 1;
          const mod = modules[mIdx];
          const mp = mod.maps[iIdx];
          const key = `${mIdx}-${iIdx}`;
          const mastered = !!state.mapMastered[key];
          return `
            <div class="fp-card fp-card-sm" style="display:flex;flex-direction:column;justify-content:space-between;gap:12px">
              <div>
                <div class="fp-row-between">
                  <span class="fp-xs fp-muted">M${mNum} · ${esc(mod.name)}</span>
                  <span class="fp-badge ${mod.weights.catA > 0 ? "fp-badge-primary" : "fp-badge-muted"}">${mod.weights.catA > 0 ? "Cat. A" : "Cat. C"}</span>
                </div>
                <div class="fp-h3" style="margin-top:6px">${esc(mp.t)}</div>
              </div>
              <div class="fp-row-between fp-wrap" style="padding-top:10px;border-top:1px solid var(--border)">
                <label class="fp-row fp-xs fp-muted" style="cursor:pointer;gap:6px">
                  <input type="checkbox" class="today-map-cb" data-key="${key}" ${mastered ? "checked" : ""} />
                  <span>Maîtrisée</span>
                </label>
                <div class="fp-row" style="gap:6px">
                  <button type="button" class="today-open-map fp-btn fp-btn-sm" data-m="${mIdx}" data-i="${iIdx}" data-recall="0">Ouvrir</button>
                  <button type="button" class="today-open-map fp-btn fp-btn-sm fp-btn-subtle" data-m="${mIdx}" data-i="${iIdx}" data-recall="1">Recall</button>
                </div>
              </div>
            </div>
          `;
        }).join("")}
      </div>
    `;

    containerEl.innerHTML = `
      ${welcomeHtml}

      <div class="fp-page-head">
        <div>
          <div class="fp-kicker">Jour ${selectedDayIdx + 1} / 15 · ${esc(formatDateFr(dayDateStr(selectedDayIdx)))}</div>
          <h1 class="fp-h1" style="margin-top:3px">${esc(d[1])}</h1>
          <p class="fp-sub">${esc(d[4])}</p>
        </div>
        <div class="fp-row fp-wrap" style="gap:6px">
          <button type="button" id="amf-day-prev" class="fp-btn fp-btn-sm" ${selectedDayIdx === 0 ? "disabled" : ""}>← J${Math.max(1, selectedDayIdx)}</button>
          <button type="button" id="amf-day-done" class="fp-btn fp-btn-sm ${isDone ? "fp-btn-primary" : ""}">${isDone ? "✓ Séance terminée" : "Marquer terminée"}</button>
          <button type="button" id="amf-day-next" class="fp-btn fp-btn-sm" ${selectedDayIdx === 14 ? "disabled" : ""}>J${Math.min(15, selectedDayIdx + 2)} →</button>
        </div>
      </div>

      <div class="fp-grid fp-grid-12">
        <div class="fp-col-8 fp-stack">
          <div class="fp-row-between fp-wrap">
            <h2 class="fp-h3">Cartes du jour ${!isMock ? `(${d[2].length})` : ""}</h2>
            ${!isMock ? `<span class="fp-xs fp-muted tabular-nums">Poids examen : ${wSum.a ? `${wSum.a} Q Cat. A` : ""}${wSum.a && wSum.c ? " + " : ""}${wSum.c ? `${wSum.c} Q Cat. C` : ""}</span>` : ""}
          </div>
          ${mapsBlockHtml}

          <div class="fp-card fp-card-sm fp-row-between fp-wrap">
            <div>
              <div class="fp-xs" style="font-weight:700">S'entraîner sur cette séance</div>
              <div class="fp-xs fp-muted">Flashcards ciblées et QCM directement calés sur J${selectedDayIdx + 1}.</div>
            </div>
            <div class="fp-row fp-wrap" style="gap:6px">
              <button type="button" id="amf-today-fc" class="fp-btn fp-btn-sm">Flashcards J${selectedDayIdx + 1}</button>
              <button type="button" id="amf-today-qz" class="fp-btn fp-btn-sm fp-btn-primary">Quiz J${selectedDayIdx + 1}</button>
            </div>
          </div>

          ${recall.length ? `
            <div class="fp-card fp-card-sm fp-stack-sm">
              <div class="fp-xs" style="font-weight:700">Rappel espacé recommandé (J-1 / J-3)</div>
              <div class="fp-row fp-wrap" style="gap:6px">
                ${recall.map(r => {
                  const [mNum, iIdx] = r.ref.split(".").map(Number);
                  const mp = modules[mNum - 1].maps[iIdx];
                  return `<button type="button" class="today-open-map fp-btn fp-btn-sm" data-m="${mNum - 1}" data-i="${iIdx}" data-recall="1">J${r.fromDay} · ${esc(mp.t)}</button>`;
                }).join("")}
              </div>
            </div>
          ` : ""}
        </div>

        <div class="fp-col-4 fp-stack">
          <div class="fp-card fp-stack-sm">
            <div class="fp-kicker">Chrono de séance</div>
            <div id="amf-timer-clock" class="fp-serif tabular-nums" style="font-size:34px;font-weight:700">${fmtClock(timer.remaining)}</div>
            <div class="fp-row fp-wrap" style="gap:6px">
              <button type="button" id="amf-timer-toggle" class="fp-btn fp-btn-sm fp-btn-primary" style="flex:1">${timer.running ? "Pause" : "Démarrer"}</button>
              <button type="button" id="amf-timer-reset" class="fp-btn fp-btn-sm">Reset</button>
            </div>
            <div class="fp-stack-sm" style="margin-top:4px">
              ${AMF_CONFIG.timerSteps.map((st, idx) => `
                <button type="button" class="amf-step-btn fp-row-between fp-btn fp-btn-sm ${idx === timer.stepIdx ? "fp-btn-subtle" : ""}" data-si="${idx}">
                  <span>${esc(st.label)}</span>
                  <span class="tabular-nums">${st.minutes} min</span>
                </button>
              `).join("")}
            </div>
          </div>

          <div class="fp-card fp-stack-sm">
            <label for="amf-day-notes" class="fp-xs" style="font-weight:700">Notes personnelles · J${selectedDayIdx + 1}</label>
            <textarea id="amf-day-notes" rows="4" class="fp-textarea fp-textarea-full" placeholder="Points clés à retenir, délais pièges…">${esc(state.notes[selectedDayIdx] || "")}</textarea>
          </div>
        </div>
      </div>
    `;

    const sdInp = $("#amf-start-date", containerEl);
    if (sdInp) {
      sdInp.addEventListener("change", e => {
        state.startDate = e.target.value || todayISO();
        store.save();
        selectedDayIdx = computeTodayIdx();
        renderToday(containerEl);
      });
    }
    const wOk = $("#amf-welcome-ok", containerEl);
    if (wOk) {
      wOk.addEventListener("click", () => {
        state.welcomeDismissed = true;
        store.save();
        renderToday(containerEl);
      });
    }

    $("#amf-day-prev", containerEl).addEventListener("click", () => { if (selectedDayIdx > 0) { selectedDayIdx--; renderToday(containerEl); } });
    $("#amf-day-next", containerEl).addEventListener("click", () => { if (selectedDayIdx < 14) { selectedDayIdx++; renderToday(containerEl); } });
    $("#amf-day-done", containerEl).addEventListener("click", () => {
      state.doneDays[selectedDayIdx] = !state.doneDays[selectedDayIdx];
      store.save();
      updateChrome();
      renderToday(containerEl);
    });

    $$(".today-map-cb", containerEl).forEach(cb => cb.addEventListener("change", e => {
      if (e.target.checked) state.mapMastered[e.target.dataset.key] = true;
      else delete state.mapMastered[e.target.dataset.key];
      store.save();
      updateChrome();
    }));
    $$(".today-open-map", containerEl).forEach(b => b.addEventListener("click", () => {
      shell.setView("maps", { m: Number(b.dataset.m), i: Number(b.dataset.i), recall: b.dataset.recall === "1" });
    }));

    if ($("#amf-today-exam120", containerEl)) {
      $("#amf-today-exam120", containerEl).addEventListener("click", () => shell.setView("quiz", { autoMode: "exam120" }));
      $("#amf-today-mock20", containerEl).addEventListener("click", () => shell.setView("quiz", { autoMode: "mock20" }));
      $("#amf-today-log", containerEl).addEventListener("click", () => shell.setView("stats"));
    }

    $("#amf-today-fc", containerEl).addEventListener("click", () => shell.setView("flashcards", { deck: isMock ? "catA" : "day" }));
    $("#amf-today-qz", containerEl).addEventListener("click", () => shell.setView("quiz", { autoMode: isMock ? "catA" : "day", dayIdx: selectedDayIdx }));

    $("#amf-timer-toggle", containerEl).addEventListener("click", () => {
      timer.running = !timer.running;
      if (timer.running) {
        timer.interval = setInterval(() => {
          if (timer.remaining > 0) timer.remaining--;
          else { clearInterval(timer.interval); timer.running = false; showToast("Étape terminée !"); }
          const el = $("#amf-timer-clock");
          if (el) el.textContent = fmtClock(timer.remaining);
        }, 1000);
      } else {
        clearInterval(timer.interval);
      }
      renderToday(containerEl);
    });
    $("#amf-timer-reset", containerEl).addEventListener("click", () => {
      clearInterval(timer.interval);
      timer.running = false;
      timer.remaining = timer.total;
      renderToday(containerEl);
    });
    $$(".amf-step-btn", containerEl).forEach(b => b.addEventListener("click", () => {
      clearInterval(timer.interval);
      timer.running = false;
      timer.stepIdx = Number(b.dataset.si);
      timer.total = AMF_CONFIG.timerSteps[timer.stepIdx].minutes * 60;
      timer.remaining = timer.total;
      renderToday(containerEl);
    }));
    $("#amf-day-notes", containerEl).addEventListener("input", e => {
      state.notes[selectedDayIdx] = e.target.value;
      store.save();
    });
  }

  function renderPlan(containerEl) {
    const state = store.get();
    const doneCount = Object.values(state.doneDays).filter(Boolean).length;
    containerEl.innerHTML = `
      <div class="fp-page-head">
        <div>
          <h1 class="fp-h1">Plan de révision en 15 jours</h1>
          <p class="fp-sub">${doneCount}/15 séances terminées · Change ta date de début J1 à tout moment pour recaler automatiquement le calendrier.</p>
        </div>
        <label class="fp-row fp-xs" style="padding:7px 12px;border-radius:9px;background:var(--card);border:1px solid var(--border)">
          <span class="fp-muted">Début J1 :</span>
          <input type="date" id="plan-start-date" value="${esc(state.startDate)}" style="border:none;background:transparent;font-weight:700" />
        </label>
      </div>

      <div class="fp-grid fp-grid-3">
        ${AMF_CONFIG.days.map((d, idx) => {
          const done = !!state.doneDays[idx];
          const isMock = d[2].length === 0;
          return `
            <article class="fp-card fp-card-sm ${done ? "surf-success" : ""}" style="display:flex;flex-direction:column;justify-content:space-between;gap:10px">
              <div class="fp-stack-sm">
                <div class="fp-row-between">
                  <span class="fp-badge ${isMock ? "fp-badge-accent" : "fp-badge-primary"}">J${idx + 1} · ${esc(formatDateFr(dayDateStr(idx)))}</span>
                  <input type="checkbox" class="plan-done-cb" data-idx="${idx}" ${done ? "checked" : ""} aria-label="Jour ${idx + 1} terminé" />
                </div>
                <h2 class="fp-h3">${esc(d[1])}</h2>
                <p class="fp-xs fp-muted">${esc(d[4])}</p>
              </div>
              <div class="fp-row-between fp-xs" style="padding-top:8px;border-top:1px solid var(--border)">
                <span class="fp-muted">${isMock ? "Examen blanc 120 Q" : `${d[2].length} carte${d[2].length > 1 ? "s" : ""}`}</span>
                <button type="button" class="plan-open-day fp-btn fp-btn-sm fp-btn-subtle" data-idx="${idx}">Ouvrir J${idx + 1} →</button>
              </div>
            </article>
          `;
        }).join("")}
      </div>
    `;

    $("#plan-start-date", containerEl).addEventListener("change", e => {
      state.startDate = e.target.value || todayISO();
      store.save();
      renderPlan(containerEl);
    });
    $$(".plan-done-cb", containerEl).forEach(cb => cb.addEventListener("change", e => {
      state.doneDays[Number(e.target.dataset.idx)] = e.target.checked;
      store.save();
      updateChrome();
      renderPlan(containerEl);
    }));
    $$(".plan-open-day", containerEl).forEach(b => b.addEventListener("click", () => {
      selectedDayIdx = Number(b.dataset.idx);
      shell.setView("today");
    }));
  }

  // Instantiate shared engines
  mindMapEngine = createMindMapEngine({
    modules,
    store,
    onProgressChange: updateChrome,
    onLaunchQuiz: mIdx => shell.setView("quiz", { autoMode: "mod", modIdx: mIdx, limit: 20 })
  });

  flashcardEngine = createFlashcardEngine({
    modules,
    cards: allFlashcards,
    store,
    defaultDeck: "review",
    decks: [
      { id: "review", label: "À revoir", filter: (cs, { state }) => cs.filter(c => state.fcRating[c.id] === 1) },
      { id: "day", label: "Séance du jour", filter: cs => {
        const refs = new Set(AMF_CONFIG.days[selectedDayIdx][2]);
        return refs.size ? cs.filter(c => refs.has(`${c.m + 1}.${c.i}`)) : cs.filter(c => c.catA);
      }},
      { id: "catA", label: "Catégorie A", filter: cs => cs.filter(c => c.catA) },
      { id: "catC", label: "Catégorie C", filter: cs => cs.filter(c => c.catC) },
      { id: "catCOnly", label: "Cat. C dédiée", filter: cs => cs.filter(c => c.catCOnly) },
      { id: "nums", label: "Chiffres & délais", filter: cs => cs.filter(c => c.hasNum || c.hasDeadline) },
      { id: "mod", label: "Par module", filter: (cs, { modIdx }) => cs.filter(c => c.m === modIdx) },
      { id: "all", label: "Toutes", filter: cs => cs }
    ],
    onProgressChange: updateChrome,
    onOpenContext: card => shell.setView("maps", { m: card.m, i: card.i, highlightId: card.nodeId, recall: false })
  });

  quizEngine = createQuizEngine({
    modules,
    qcmBank: allQcm,
    store,
    heroExam: {
      badge: "Conditions réelles",
      meta: "33 Cat. A + 87 Cat. C = 120 QCM · 2 h 00",
      title: "Examen blanc officiel AMF (120 QCM)",
      descHtml: "Tire exactement le nombre officiel de questions par module avec double seuil éliminatoire <strong>≥ 27/33 en A</strong> et <strong>≥ 70/87 en C</strong> et bilan détaillé par module.",
      buttons: [{ mode: "exam120", label: "Lancer l'Examen blanc (120 QCM)", primary: true }]
    },
    cardsConfig: ({ qcmBank }) => {
      const countA = qcmBank.filter(x => x.cat === "A").length;
      const countC = qcmBank.filter(x => x.cat === "C").length;
      const countCOnly = qcmBank.filter(x => x.cat === "C" && modules[x.m].weights.catA === 0).length;
      const countNums = qcmBank.filter(x => x.num).length;
      const dayRefs = new Set(AMF_CONFIG.days[selectedDayIdx][2]);
      const dayCount = dayRefs.size ? qcmBank.filter(x => dayRefs.has(`${x.m + 1}.${x.i}`)).length : countA;
      return [
        {
          badge: "Catégorie A · 33 Q", badgeClass: "fp-badge-primary", countText: `${countA} QCM`,
          title: "Sprint Catégorie A", desc: "15 questions sur les modules 2 à 6 et 9 (seuil éliminatoire 27/33 = 80 %).",
          buttons: [{ mode: "catA", label: "Lancer Cat. A (15 QCM)", primary: true, flex: true }]
        },
        {
          badge: "Catégorie C · 87 Q", badgeClass: "fp-badge-success", countText: `${countC} QCM`,
          title: "Sprint Catégorie C", desc: "15 questions sur les modules Cat. C (seuil 70/87) : autorités, instruments, OPC, marchés, fiscalité.",
          buttons: [
            { mode: "catC", label: "Toute Cat. C (15)", primary: true, flex: true },
            { mode: "catCOnly", label: `Cat. C pure (${countCOnly})` }
          ]
        },
        {
          badge: "Pièges classiques", badgeClass: "fp-badge-warning", countText: `${countNums} QCM`,
          title: "Chiffres, seuils & délais", desc: "15 questions ciblées sur les montants (€), plafonds, pourcentages et délais légaux AMF.",
          buttons: [{ mode: "nums", label: "Lancer (15 QCM)", flex: true }]
        },
        {
          badge: "Séance active", badgeClass: "fp-badge-muted", countText: `${Math.min(15, dayCount)} / ${dayCount} QCM`,
          title: `Quiz du jour (J${selectedDayIdx + 1})`, desc: `Questions des cartes programmées pour J${selectedDayIdx + 1} : ${AMF_CONFIG.days[selectedDayIdx][1]}.`,
          buttons: [{ mode: "day", label: `Lancer J${selectedDayIdx + 1}`, flex: true }]
        },
        {
          badge: "Chronométré", badgeClass: "fp-badge-muted", countText: "6 A + 14 C",
          title: "Mini-examen (20 min)", desc: "20 questions en proportion officielle (30 % A / 70 % C) avec double contrôle 80 %.",
          buttons: [{ mode: "mock20", label: "Lancer (20 QCM · 20 min)", flex: true }]
        }
      ];
    },
    buildPool: (mode, { allIdx, qcmBank, prioritizeIndices, opts }) => {
      if (mode === "exam120") {
        const picked = [];
        modules.forEach((mod, mIdx) => {
          if (mod.weights.catA > 0) {
            picked.push(...prioritizeIndices(allIdx.filter(i => qcmBank[i].m === mIdx && qcmBank[i].cat === "A")).slice(0, mod.weights.catA));
          }
          if (mod.weights.catC > 0) {
            picked.push(...prioritizeIndices(allIdx.filter(i => qcmBank[i].m === mIdx && qcmBank[i].cat === "C")).slice(0, mod.weights.catC));
          }
        });
        return { indices: shuffle(picked), label: "Examen blanc officiel (120 QCM · 2 h)", timerMinutes: 120 };
      }
      if (mode === "day") {
        const dIdx = typeof opts.dayIdx === "number" ? opts.dayIdx : selectedDayIdx;
        const refs = new Set(AMF_CONFIG.days[dIdx][2]);
        let pool = allIdx.filter(i => refs.has(`${qcmBank[i].m + 1}.${qcmBank[i].i}`));
        if (!pool.length) pool = allIdx.filter(i => qcmBank[i].cat === "A");
        return { indices: prioritizeIndices(pool).slice(0, Math.min(15, pool.length)), label: `Quiz J${dIdx + 1}`, timerMinutes: null };
      }
      if (mode === "catA") return { indices: prioritizeIndices(allIdx.filter(i => qcmBank[i].cat === "A")).slice(0, 15), label: "Sprint Catégorie A", timerMinutes: null };
      if (mode === "catC") return { indices: prioritizeIndices(allIdx.filter(i => qcmBank[i].cat === "C")).slice(0, 15), label: "Sprint Catégorie C", timerMinutes: null };
      if (mode === "catCOnly") return { indices: prioritizeIndices(allIdx.filter(i => qcmBank[i].cat === "C" && modules[qcmBank[i].m].weights.catA === 0)).slice(0, 15), label: "Sprint Cat. C dédiée", timerMinutes: null };
      if (mode === "nums") return { indices: prioritizeIndices(allIdx.filter(i => qcmBank[i].num)).slice(0, 15), label: "Chiffres, seuils & délais", timerMinutes: null };
      if (mode === "mock20") {
        const pA = prioritizeIndices(allIdx.filter(i => qcmBank[i].cat === "A")).slice(0, 6);
        const pC = prioritizeIndices(allIdx.filter(i => qcmBank[i].cat === "C")).slice(0, 14);
        return { indices: shuffle([...pA, ...pC]), label: "Mini-examen chronométré (20 min)", timerMinutes: 20 };
      }
      return { indices: [], label: "Quiz AMF", timerMinutes: null };
    },
    evaluateResult: ({ mode, answers, pct }) => {
      const ansA = answers.filter(a => a.q.cat === "A");
      const ansC = answers.filter(a => a.q.cat === "C");
      const okA = ansA.filter(a => a.ok).length;
      const okC = ansC.filter(a => a.ok).length;
      const pctA = ansA.length ? Math.round((okA / ansA.length) * 100) : 100;
      const pctC = ansC.length ? Math.round((okC / ansC.length) * 100) : 100;
      const is120 = mode === "exam120";
      const passA = is120 ? okA >= 27 : pctA >= 80;
      const passC = is120 ? okC >= 70 : pctC >= 80;
      const pass = ansA.length && ansC.length ? (passA && passC) : pct >= 80;
      const badges = ansA.length && ansC.length ? [
        { ok: passA, text: `Cat. A : ${okA}/${ansA.length} (${pctA} %)${is120 ? " · seuil 27" : ""}` },
        { ok: passC, text: `Cat. C : ${okC}/${ansC.length} (${pctC} %)${is120 ? " · seuil 70" : ""}` }
      ] : [];
      return {
        pass,
        headline: is120
          ? (pass ? "CERTIFICATION VALIDÉE ! Double seuil officiel atteint (≥ 27/33 en A et ≥ 70/87 en C)." : "Ajourné sur cet examen blanc : il faut simultanément ≥ 27/33 en Cat. A et ≥ 70/87 en Cat. C.")
          : (pass ? "Seuil AMF (80 %) validé sur cette série !" : "En dessous du seuil de 80 % : tes erreurs sont enregistrées dans « Erreurs à retravailler »."),
        badges
      };
    },
    mockSaveSlots: [
      {
        label: "Enregistrer en Examen blanc n°1 (J8)",
        matchesMode: m => m === "exam120",
        onSave: ({ answers, state }) => {
          const okA = answers.filter(a => a.q.cat === "A" && a.ok).length;
          const okC = answers.filter(a => a.q.cat === "C" && a.ok).length;
          state.mockExams.eb1 = { a: String(okA), c: String(okC) };
          showToast(`Score enregistré dans Examen blanc n°1 (${okA}/33 A · ${okC}/87 C)`);
        }
      },
      {
        label: "Enregistrer en Examen blanc n°2 (J15)",
        matchesMode: m => m === "exam120",
        onSave: ({ answers, state }) => {
          const okA = answers.filter(a => a.q.cat === "A" && a.ok).length;
          const okC = answers.filter(a => a.q.cat === "C" && a.ok).length;
          state.mockExams.eb2 = { a: String(okA), c: String(okC) };
          showToast(`Score enregistré dans Examen blanc n°2 (${okA}/33 A · ${okC}/87 C)`);
        }
      }
    ],
    onOpenContext: q => shell.setView("maps", { m: q.m, i: q.i, recall: false }),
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
    subtitle: "Le module 6 concentre 16 des 33 questions Cat. A. Tes scores se calculent automatiquement depuis tes QCM ou tes taux manuels.",
    mockFields: [
      { key: "eb1", label: `Examen blanc n°1 · J8`, fieldALabel: "Cat. A (/33)", fieldAMax: 33, fieldAPlaceholder: "≥ 27", fieldCLabel: "Cat. C (/87)", fieldCMax: 87, fieldCPlaceholder: "≥ 70", evalBadge: evalAmfMock },
      { key: "eb2", label: `Examen blanc n°2 · J15`, fieldALabel: "Cat. A (/33)", fieldAMax: 33, fieldAPlaceholder: "≥ 27", fieldCLabel: "Cat. C (/87)", fieldCMax: 87, fieldCPlaceholder: "≥ 70", evalBadge: evalAmfMock }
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
      { id: "today", label: "Séance du jour", shortLabel: "Séance" },
      { id: "plan", label: "Plan 15 jours", shortLabel: "Plan 15 j" },
      { id: "maps", label: "Cartes mentales", shortLabel: "Cartes", badgeId: "badge-maps" },
      { id: "flashcards", label: "Flashcards", shortLabel: "Flashcards", badgeId: "badge-fc" },
      { id: "quiz", label: "Quiz QCM", shortLabel: "Quiz QCM", badgeId: "badge-qz" },
      { id: "formulas", label: "Formules", shortLabel: "Formules", badgeId: "badge-fm" },
      { id: "stats", label: "Diagnostic & Simulateur", shortLabel: "Simulateur" }
    ],
    views: ["today", "plan", "maps", "flashcards", "quiz", "formulas", "stats"],
    shareConfig: {
      title: "AMF Prep · finance-prep",
      text: `Plateforme gratuite de révision AMF : plan 15 jours, 38 cartes mentales, ${allFlashcards.length} flashcards et ${allQcm.length} QCM (examen blanc 120 QCM).`,
      url: AMF_CONFIG.canonicalUrl
    },
    searchSuggestions: AMF_CONFIG.searchSuggestions,
    disclaimerHtml: "Outil pédagogique indépendant. finance-prep n'est ni affilié, ni sponsorisé, ni approuvé par l'AMF, par CFA Institute ou par GARP.",
    onViewChange: (viewId, opts) => {
      if (viewId === "today") renderToday($("#view-today"));
      else if (viewId === "plan") renderPlan($("#view-plan"));
      else if (viewId === "maps") mindMapEngine.render($("#view-maps"), opts);
      else if (viewId === "flashcards") flashcardEngine.render($("#view-flashcards"), opts);
      else if (viewId === "quiz") quizEngine.render($("#view-quiz"), opts);
      else if (viewId === "formulas") formulaEngine.renderGlobalSheet($("#view-formulas"), opts);
      else if (viewId === "stats") simEngine.render($("#view-stats"));
    },
    onSearchSelect: hit => {
      if (hit.kind === "formula") shell.setView("formulas", { formulaId: hit.formulaId });
      else shell.setView("maps", { m: hit.m, i: hit.i, highlightId: hit.nodeId, recall: false });
    },
    onGlobalKeydown: (e, activeView) => {
      if (activeView === "flashcards") flashcardEngine.handleKeydown(e);
      else if (activeView === "quiz") quizEngine.handleKeydown(e);
    }
  });

  shell.setSearchIndex(buildSearchIndexFromModules(modules));
  updateChrome();
  shell.setView("today");
}

bootstrap();
