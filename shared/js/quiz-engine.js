/* ============================================================
   finance-prep · shared/js/quiz-engine.js
   Moteur QCM universel et intuitif (AMF · CFA® · FRM®) :
   - Pastilles numérotées 1–4 + icônes ✓/✗
   - Élimination de distracteurs (bouton ✕ ou clic droit)
   - Mode Direct (1 clic) ou Confirmation (2 clics anti-erreur)
   - Marqueur « Doute ⚑ » pour revoir au bilan même si juste
   - Navigation clavier complète (1–4, ↑/↓, X écarter, Entrée suivant)
   ============================================================ */

import { $, $$, esc, shuffle, fmtClock, highlightFigures, showToast } from "./utils.js";

const CONFIRM_PREF_KEY = "finance_prep_quiz_confirm";

export function createQuizEngine({
  modules,
  qcmBank,
  store,
  heroExam,
  cardsConfig,
  buildPool,
  evaluateResult,
  mockSaveSlots = [],
  extraLauncherSection = null,
  onOpenContext,
  onProgressChange
}) {
  let savedConfirm = false;
  try { savedConfirm = localStorage.getItem(CONFIRM_PREF_KEY) === "1"; } catch (_) {}

  const ui = {
    active: false,
    mode: "",
    modeLabel: "",
    modIdx: 0,
    modLimit: 20,
    diffFilter: "all", // "all" | "E" | "M" | "H"
    questions: [],
    idx: 0,
    selected: null,
    focusedIdx: null,
    showHint: false,
    struck: new Set(),
    flagged: new Set(),
    confirmMode: savedConfirm,
    score: 0,
    answers: [],
    timerSec: null,
    timerInt: null,
    containerEl: null,
    lastOpts: {}
  };

  function resetQuestionLocalState() {
    ui.selected = null;
    ui.focusedIdx = null;
    ui.showHint = false;
    ui.struck = new Set();
  }

  function prioritizeIndices(indices) {
    const state = store.get();
    const missed = shuffle(indices.filter(idx => (state.qcmMissed[qcmBank[idx].id] || 0) > 0));
    const unseen = shuffle(indices.filter(idx => !state.qcmSeen[qcmBank[idx].id] && !(state.qcmMissed[qcmBank[idx].id] > 0)));
    const rest = shuffle(indices.filter(idx => state.qcmSeen[qcmBank[idx].id] && !(state.qcmMissed[qcmBank[idx].id] > 0)));
    return [...missed, ...unseen, ...rest];
  }

  function toRuntime(item) {
    const indexedOpts = item.o.map((txt, idx) => ({ txt, isCorrect: idx === item.a }));
    const mixed = shuffle(indexedOpts);
    const answerIdx = mixed.findIndex(x => x.isCorrect);
    const mod = modules[item.m];
    const mp = mod && mod.maps && mod.maps[item.i] ? mod.maps[item.i] : null;
    return {
      ...item,
      context: `${mod.shortCode || `Module ${mod.number}`} · ${mod.name}`,
      mapTitle: mp ? mp.t : (item.topicSub || mod.name),
      stem: item.q,
      choices: mixed.map(x => x.txt),
      answerIdx,
      explanation: item.e || ""
    };
  }

  function submitChoice(ci) {
    if (!ui.active || ui.selected !== null || ui.idx >= ui.questions.length) return;
    const q = ui.questions[ui.idx];
    if (ci < 0 || ci >= q.choices.length) return;
    const state = store.get();
    ui.selected = ci;
    const ok = ci === q.answerIdx;
    state.qcmSeen[q.id] = true;
    if (!state.qcmByMod[q.m]) state.qcmByMod[q.m] = { ok: 0, total: 0 };
    state.qcmByMod[q.m].total++;
    if (ok) {
      ui.score++;
      state.qcmByMod[q.m].ok++;
      if (state.qcmMissed[q.id]) delete state.qcmMissed[q.id];
      window.dispatchEvent(new CustomEvent("fp:celebrate", { detail: { variant: "success", count: 8 } }));
    } else {
      state.qcmMissed[q.id] = (state.qcmMissed[q.id] || 0) + 1;
    }
    store.save();
    if (onProgressChange) onProgressChange();
    ui.answers.push({ q, chosen: ci, ok, flagged: ui.flagged.has(ui.idx) });
    if (ui.containerEl) render(ui.containerEl);
  }

  function goNextQuestion() {
    if (!ui.active || ui.selected === null) return;
    // Sync flag state onto the recorded answer
    const last = ui.answers[ui.answers.length - 1];
    if (last) last.flagged = ui.flagged.has(ui.idx);
    ui.idx++;
    resetQuestionLocalState();
    if (ui.idx >= ui.questions.length) finish();
    else if (ui.containerEl) render(ui.containerEl);
  }

  function toggleStrike(ci) {
    if (ui.selected !== null) return;
    if (ui.struck.has(ci)) ui.struck.delete(ci);
    else {
      ui.struck.add(ci);
      if (ui.focusedIdx === ci) ui.focusedIdx = null;
    }
    if (ui.containerEl) render(ui.containerEl);
  }

  function handleKeydown(e) {
    if (!ui.active || !ui.containerEl || ui.idx >= ui.questions.length) return;
    const q = ui.questions[ui.idx];
    const n = q.choices.length;
    const answered = ui.selected !== null;

    if (!answered) {
      // Numeric keys 1..4 (universal & intuitive)
      if (/^[1-9]$/.test(e.key)) {
        const idx = Number(e.key) - 1;
        if (idx < n) {
          e.preventDefault();
          if (ui.confirmMode) {
            ui.focusedIdx = idx;
            ui.struck.delete(idx);
            render(ui.containerEl);
          } else {
            submitChoice(idx);
          }
        }
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        ui.focusedIdx = ui.focusedIdx === null ? 0 : (ui.focusedIdx + 1) % n;
        render(ui.containerEl);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        ui.focusedIdx = ui.focusedIdx === null ? n - 1 : (ui.focusedIdx - 1 + n) % n;
        render(ui.containerEl);
        return;
      }
      if (e.key.toLowerCase() === "h" && q.hint) {
        e.preventDefault();
        ui.showHint = !ui.showHint;
        render(ui.containerEl);
        return;
      }
      if (e.key.toLowerCase() === "x" && ui.focusedIdx !== null) {
        e.preventDefault();
        toggleStrike(ui.focusedIdx);
        return;
      }
      if ((e.key === "Enter" || e.code === "Space") && ui.focusedIdx !== null) {
        e.preventDefault();
        submitChoice(ui.focusedIdx);
      }
    } else {
      if (e.key === "Enter" || e.code === "Space" || e.key === "ArrowRight") {
        e.preventDefault();
        goNextQuestion();
      }
    }
  }

  function start(mode, opts = {}) {
    ui.lastOpts = opts;
    if (typeof opts.modIdx === "number") ui.modIdx = opts.modIdx;
    if (opts.limit !== undefined) ui.modLimit = opts.limit;
    if (opts.diffFilter !== undefined) ui.diffFilter = opts.diffFilter;

    const allIdxRaw = qcmBank.map((_, idx) => idx);
    const allIdx = ui.diffFilter !== "all" && mode !== "ids" && mode !== "missed"
      ? allIdxRaw.filter(idx => qcmBank[idx].diff === ui.diffFilter)
      : allIdxRaw;
    let result;

    if (mode === "ids" && Array.isArray(opts.ids)) {
      const idSet = new Set(opts.ids);
      const picked = allIdxRaw.filter(idx => idSet.has(qcmBank[idx].id));
      result = {
        indices: prioritizeIndices(picked),
        label: opts.label || "QCM associés",
        timerMinutes: null
      };
    } else if (mode === "missed") {
      const state = store.get();
      const picked = allIdxRaw.filter(idx => (state.qcmMissed[qcmBank[idx].id] || 0) > 0);
      result = {
        indices: shuffle(picked).slice(0, 20),
        label: "Erreurs à retravailler",
        timerMinutes: null
      };
    } else if (mode === "mod") {
      const mIdx = typeof opts.modIdx === "number" ? opts.modIdx : ui.modIdx;
      const limit = opts.limit !== undefined ? opts.limit : ui.modLimit;
      const ordered = prioritizeIndices(allIdx.filter(idx => qcmBank[idx].m === mIdx));
      const indices = limit === "all" ? ordered : ordered.slice(0, Math.min(Number(limit) || 20, ordered.length));
      const mod = modules[mIdx];
      result = {
        indices,
        label: limit === "all"
          ? `${mod.shortCode || `Module ${mod.number}`} (complet · ${indices.length} QCM)`
          : `${mod.shortCode || `Module ${mod.number}`} (${indices.length} QCM)`,
        timerMinutes: null
      };
    } else {
      result = buildPool(mode, { allIdx, qcmBank, modules, prioritizeIndices, opts, state: store.get(), diffFilter: ui.diffFilter });
    }

    if (!result || !result.indices || !result.indices.length) {
      showToast("Aucune question disponible pour ce mode.");
      return;
    }

    if (ui.timerInt) clearInterval(ui.timerInt);
    ui.active = true;
    ui.mode = mode;
    ui.modeLabel = result.label;
    ui.questions = result.indices.map(idx => toRuntime(qcmBank[idx]));
    ui.idx = 0;
    ui.score = 0;
    ui.answers = [];
    ui.flagged = new Set();
    resetQuestionLocalState();
    ui.timerSec = result.timerMinutes ? result.timerMinutes * 60 : null;

    if (ui.timerSec !== null) {
      ui.timerInt = setInterval(() => {
        ui.timerSec--;
        const el = $("#qz-timer", ui.containerEl);
        if (el) el.textContent = fmtClock(Math.max(0, ui.timerSec));
        if (ui.timerSec <= 0) {
          clearInterval(ui.timerInt);
          ui.idx = ui.questions.length;
          finish();
        }
      }, 1000);
    }
    if (ui.containerEl) render(ui.containerEl);
  }

  function finish() {
    if (ui.timerInt) clearInterval(ui.timerInt);
    const total = ui.questions.length || 1;
    const pct = Math.round((ui.score / total) * 100);
    const state = store.get();
    state.quizHistory.unshift({
      date: new Date().toLocaleDateString("fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }),
      mode: ui.modeLabel,
      score: ui.score,
      total,
      pct
    });
    state.quizHistory = state.quizHistory.slice(0, 12);
    store.save();
    if (onProgressChange) onProgressChange();
    if (ui.containerEl) render(ui.containerEl);
  }

  function render(containerEl, opts = {}) {
    ui.containerEl = containerEl;
    if (opts && opts.autoMode) {
      start(opts.autoMode, opts);
      return;
    }

    const state = store.get();
    const totalBank = qcmBank.length;
    const seenCount = qcmBank.filter(q => state.qcmSeen[q.id]).length;
    const missedCount = qcmBank.filter(q => (state.qcmMissed[q.id] || 0) > 0).length;

    // 1. Launcher Screen
    if (!ui.active) {
      const cards = cardsConfig({ qcmBank, modules, state, opts });
      const hasDiff = qcmBank.some(q => q.diff);
      const diffCounts = hasDiff ? {
        E: qcmBank.filter(q => q.diff === "E").length,
        M: qcmBank.filter(q => q.diff === "M").length,
        H: qcmBank.filter(q => q.diff === "H").length
      } : null;

      containerEl.innerHTML = `
        <div class="fp-page-head">
          <div>
            <h1 class="fp-h1">Banque QCM · Type examen</h1>
            <p class="fp-sub">${totalBank.toLocaleString("fr-FR")} questions réparties sur ${modules.length} modules · <strong>${seenCount}/${totalBank.toLocaleString("fr-FR")}</strong> vues · priorité automatique aux erreurs et questions non vues.</p>
          </div>
          ${missedCount > 0 ? `<button type="button" class="qz-start-btn fp-btn fp-btn-danger" data-mode="missed">Retravailler mes erreurs (${missedCount})</button>` : ""}
        </div>

        ${hasDiff ? `
          <div class="fp-row fp-wrap" style="gap:6px;align-items:center">
            <span class="fp-xs fp-muted" style="font-weight:600;margin-right:4px">Difficulté :</span>
            ${[
              ["all", `Toutes (${totalBank.toLocaleString("fr-FR")})`],
              ["E", `Easy (${diffCounts.E.toLocaleString("fr-FR")})`],
              ["M", `Medium (${diffCounts.M.toLocaleString("fr-FR")})`],
              ["H", `Hard (${diffCounts.H.toLocaleString("fr-FR")})`]
            ].map(([val, lbl]) => `
              <button type="button" class="qz-diff-btn fp-btn fp-btn-sm ${ui.diffFilter === val ? "fp-btn-primary" : ""}" data-diff="${val}">${lbl}</button>
            `).join("")}
          </div>
        ` : ""}

        ${heroExam ? `
          <div class="fp-card fp-card-tinted fp-card-accent">
            <div class="fp-row-between fp-wrap" style="gap:16px">
              <div class="fp-stack-sm" style="max-width:680px">
                <div class="fp-row fp-wrap" style="gap:8px">
                  <span class="fp-badge fp-badge-primary">${esc(heroExam.badge)}</span>
                  <span class="fp-xs tabular-nums" style="font-weight:700;color:var(--primary)">${esc(heroExam.meta)}</span>
                </div>
                <h2 class="fp-h2">${esc(heroExam.title)}</h2>
                <p class="fp-sm fp-muted">${heroExam.descHtml}</p>
              </div>
              <div class="fp-row fp-wrap" style="gap:8px">
                ${heroExam.buttons.map(btn => `
                  <button type="button" class="qz-start-btn fp-btn ${btn.primary ? "fp-btn-primary" : ""}" data-mode="${esc(btn.mode)}">${esc(btn.label)}</button>
                `).join("")}
              </div>
            </div>
          </div>
        ` : ""}

        <div class="fp-grid fp-grid-3">
          ${cards.map(c => `
            <div class="fp-card" style="display:flex;flex-direction:column;justify-content:space-between;gap:14px">
              <div class="fp-stack-sm">
                <div class="fp-row-between">
                  <span class="fp-badge ${esc(c.badgeClass || "fp-badge-muted")}">${esc(c.badge)}</span>
                  <span class="fp-xs fp-muted tabular-nums">${esc(c.countText)}</span>
                </div>
                <h3 class="fp-h3">${esc(c.title)}</h3>
                <p class="fp-xs fp-muted" style="line-height:1.5">${esc(c.desc)}</p>
              </div>
              <div class="fp-row fp-wrap" style="gap:6px">
                ${c.buttons.map(btn => `
                  <button type="button" class="qz-start-btn fp-btn fp-btn-sm ${btn.primary ? "fp-btn-primary" : ""}" style="${btn.flex ? "flex:1" : ""}" data-mode="${esc(btn.mode)}">${esc(btn.label)}</button>
                `).join("")}
              </div>
            </div>
          `).join("")}

          <div class="fp-card" style="display:flex;flex-direction:column;justify-content:space-between;gap:14px">
            <div class="fp-stack-sm">
              <span class="fp-badge fp-badge-muted">Ciblé par module</span>
              <h3 class="fp-h3">Quiz par module</h3>
              <select id="qz-mod-sel" class="fp-select fp-select-full">
                ${modules.map((m, idx) => {
                  const cnt = qcmBank.filter(x => x.m === idx).length;
                  return `<option value="${idx}" ${idx === ui.modIdx ? "selected" : ""}>${esc(m.shortCode || `M${m.number}`)} — ${esc(m.name)} (${cnt} QCM)</option>`;
                }).join("")}
              </select>
            </div>
            <div class="fp-row" style="gap:6px">
              <button type="button" class="qz-start-btn fp-btn fp-btn-sm" style="flex:1" data-mode="mod" data-limit="20">Série 20 QCM</button>
              <button type="button" class="qz-start-btn fp-btn fp-btn-sm" data-mode="mod" data-limit="all">Tout</button>
            </div>
          </div>
        </div>

        <div id="qz-extra-slot"></div>

        ${state.quizHistory.length ? `
          <div class="fp-card fp-stack-sm">
            <h3 class="fp-h3">Dernières sessions QCM</h3>
            <div class="fp-grid fp-grid-3" style="gap:10px">
              ${state.quizHistory.slice(0, 6).map(h => `
                <div class="fp-row-between" style="padding:10px 12px;border-radius:9px;background:var(--bg);border:1px solid var(--border)">
                  <div style="min-width:0">
                    <div class="fp-xs" style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(h.mode)}</div>
                    <div class="fp-xs fp-muted">${esc(h.date)}</div>
                  </div>
                  <span class="fp-badge tabular-nums ${h.pct >= 75 ? "fp-badge-success" : "fp-badge-error"}">${h.score}/${h.total} (${h.pct}%)</span>
                </div>
              `).join("")}
            </div>
          </div>
        ` : ""}
      `;

      const modSel = $("#qz-mod-sel", containerEl);
      if (modSel) modSel.addEventListener("change", e => { ui.modIdx = Number(e.target.value); });
      $$(".qz-diff-btn", containerEl).forEach(b => b.addEventListener("click", () => {
        ui.diffFilter = b.dataset.diff;
        render(containerEl);
      }));
      $$(".qz-start-btn", containerEl).forEach(b => b.addEventListener("click", () => {
        const lim = b.dataset.limit === "all" ? "all" : (b.dataset.limit ? Number(b.dataset.limit) : undefined);
        start(b.dataset.mode, { modIdx: ui.modIdx, limit: lim });
      }));
      if (typeof extraLauncherSection === "function") {
        const slotEl = $("#qz-extra-slot", containerEl);
        if (slotEl) extraLauncherSection(slotEl, { start });
      }
      return;
    }

    // 2. Results Screen (with Casino Slot-Machine Score Reveal)
    if (ui.idx >= ui.questions.length) {
      const total = ui.questions.length || 1;
      const pct = Math.round((ui.score / total) * 100);
      const toReview = ui.answers.filter(a => !a.ok || a.flagged);
      const evaluation = evaluateResult
        ? evaluateResult({ mode: ui.mode, answers: ui.answers, score: ui.score, total, pct })
        : { pass: pct >= 70, headline: pct >= 70 ? "Objectif atteint !" : "À retravailler : tes erreurs sont enregistrées.", badges: [] };

      const modStats = [];
      modules.forEach((m, idx) => {
        const mAns = ui.answers.filter(a => a.q.m === idx);
        if (mAns.length) {
          const mOk = mAns.filter(a => a.ok).length;
          modStats.push({ m: idx, label: `${m.shortCode || `M${m.number}`} · ${m.name}`, ok: mOk, total: mAns.length, pct: Math.round((mOk / mAns.length) * 100) });
        }
      });

      const activeSlots = mockSaveSlots.filter(s => s.matchesMode(ui.mode));
      const pctDigits = String(pct).padStart(pct >= 100 ? 3 : 2, "0").split("").map(Number);
      const reduceMotion = document.documentElement.classList.contains("fp-fx-off")
        || (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

      const reelsHtml = pctDigits.map((targetDigit, rIdx) => {
        const spins = 2 + rIdx; // staggered spin lengths: 2, 3, 4 loops
        const seq = [];
        for (let s = 0; s < spins; s++) {
          for (let d = 0; d < 10; d++) seq.push(d);
        }
        seq.push(targetDigit);
        const finalIdx = seq.length - 1;
        return `
          <div class="qz-slot-reel" aria-hidden="true">
            <div class="qz-slot-strip" data-target-idx="${finalIdx}" data-reel="${rIdx}">
              ${seq.map(d => `<div class="qz-slot-digit">${d}</div>`).join("")}
            </div>
          </div>
        `;
      }).join("");

      containerEl.innerHTML = `
        <div style="max-width:780px;margin:0 auto;width:100%" class="fp-stack">
          <div id="qz-casino-card" class="fp-card qz-casino-card ${reduceMotion ? (evaluation.pass ? "is-jackpot" : "is-miss") : ""}" style="text-align:center">
            <div class="fp-kicker">${esc(ui.modeLabel)}</div>
            <div id="qz-slot-machine" class="qz-slot-machine" role="status" aria-label="Score : ${ui.score} sur ${total}, soit ${pct} pour cent">
              ${reelsHtml}
              <span class="qz-slot-unit">%</span>
            </div>
            <div id="qz-casino-sub" class="qz-casino-sub tabular-nums">${reduceMotion ? `${ui.score} / ${total}` : `0 / ${total}`}</div>
            <p class="fp-sm fp-muted">${esc(evaluation.headline)}</p>
            ${evaluation.badges && evaluation.badges.length ? `
              <div class="fp-row fp-wrap" style="justify-content:center;margin-top:12px;gap:8px">
                ${evaluation.badges.map(b => `<span class="fp-badge tabular-nums ${b.ok ? "fp-badge-success" : "fp-badge-error"}">${esc(b.text)}</span>`).join("")}
              </div>
            ` : ""}
            ${activeSlots.length ? `
              <div class="fp-row fp-wrap" style="justify-content:center;margin-top:14px;gap:8px">
                ${activeSlots.map((slot, si) => `<button type="button" class="qz-save-slot fp-btn fp-btn-sm" data-si="${si}">${esc(slot.label)}</button>`).join("")}
              </div>
            ` : ""}
            <div class="fp-row fp-wrap" style="justify-content:center;margin-top:16px;gap:8px">
              <button type="button" id="qz-retry" class="fp-btn fp-btn-primary">Nouvelle série</button>
              <button type="button" id="qz-back" class="fp-btn">Choisir un autre mode</button>
            </div>
          </div>

          ${modStats.length > 1 ? `
            <details class="fp-card fp-card-sm" ${total >= 60 ? "open" : ""}>
              <summary style="cursor:pointer;font-size:14px;font-weight:700;user-select:none">Détail par module (${modStats.length} modules évalués)</summary>
              <div class="fp-grid fp-grid-2" style="margin-top:12px;gap:8px">
                ${modStats.map(ms => `
                  <div class="fp-row-between" style="padding:9px 11px;border-radius:8px;background:var(--bg);border:1px solid var(--border)">
                    <span class="fp-xs" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(ms.label)}</span>
                    <span class="fp-badge tabular-nums ${ms.pct >= 75 ? "fp-badge-success" : "fp-badge-error"}">${ms.ok}/${ms.total} (${ms.pct}%)</span>
                  </div>
                `).join("")}
              </div>
            </details>
          ` : ""}

          ${toReview.length ? `
            <div class="fp-card fp-stack-sm">
              <h3 class="fp-h3">Erreurs &amp; questions marquées (${toReview.length})</h3>
              ${toReview.map((item, mi) => `
                <div class="fp-stack-sm" style="padding:12px 14px;border-radius:10px;background:var(--bg);border:1px solid var(--border)">
                  <div class="fp-row-between fp-xs fp-muted">
                    <span class="fp-row fp-wrap" style="gap:6px">
                      <span>${esc(item.q.context)} · ${esc(item.q.mapTitle)}</span>
                      ${item.flagged ? `<span class="fp-badge fp-badge-warning">⚑ Marquée</span>` : ""}
                      ${!item.ok ? `<span class="fp-badge fp-badge-error">Erreur</span>` : `<span class="fp-badge fp-badge-success">Juste</span>`}
                    </span>
                    ${onOpenContext ? `<button type="button" class="qz-jump-ctx fp-btn fp-btn-sm fp-btn-subtle" data-mi="${mi}">Revoir le cours →</button>` : ""}
                  </div>
                  <div class="fp-sm" style="font-weight:600">${esc(item.q.stem)}</div>
                  <div class="fp-xs" style="color:var(--success);font-weight:600">Bonne réponse : ${highlightFigures(item.q.choices[item.q.answerIdx])}</div>
                  ${item.q.explanation ? `<div class="fp-xs fp-muted" style="line-height:1.55">${highlightFigures(item.q.explanation)}</div>` : ""}
                </div>
              `).join("")}
            </div>
          ` : ""}
        </div>
      `;

      // Animate Casino reels + score counter
      const strips = $$(".qz-slot-strip", containerEl);
      const digitH = 58;
      if (reduceMotion) {
        strips.forEach(s => {
          s.style.transform = `translateY(-${Number(s.dataset.targetIdx) * digitH}px)`;
        });
      } else {
        const maxDur = 850 + (strips.length - 1) * 280;
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            strips.forEach((s, idx) => {
              const dur = 850 + idx * 280;
              s.style.transition = `transform ${dur}ms cubic-bezier(0.12, 0.92, 0.22, 1)`;
              s.style.transform = `translateY(-${Number(s.dataset.targetIdx) * digitH}px)`;
            });
          });
        });

        // Smooth fraction roll-up
        const subEl = $("#qz-casino-sub", containerEl);
        const t0 = performance.now();
        const tickScore = now => {
          const p = Math.min(1, (now - t0) / maxDur);
          const eased = 1 - Math.pow(1 - p, 3);
          const cur = Math.round(eased * ui.score);
          if (subEl) subEl.textContent = `${cur} / ${total}`;
          if (p < 1) requestAnimationFrame(tickScore);
        };
        requestAnimationFrame(tickScore);

        // Lock-in jackpot/miss reveal + celebratory sparks
        setTimeout(() => {
          const cardEl = $("#qz-casino-card", containerEl);
          const machEl = $("#qz-slot-machine", containerEl);
          if (!cardEl || !machEl) return;
          cardEl.classList.add(evaluation.pass ? "is-jackpot" : "is-miss");
          machEl.classList.add("is-pop");
          if (evaluation.pass) {
            const rect = machEl.getBoundingClientRect();
            const cy = rect.top + rect.height / 2;
            [0.2, 0.5, 0.8].forEach((ratio, bi) => {
              setTimeout(() => {
                window.dispatchEvent(new CustomEvent("fp:celebrate", {
                  detail: { x: rect.left + rect.width * ratio, y: cy, variant: "success", count: 12 }
                }));
              }, bi * 130);
            });
          }
        }, maxDur + 40);
      }

      $("#qz-retry", containerEl).addEventListener("click", () => start(ui.mode, ui.lastOpts));
      $("#qz-back", containerEl).addEventListener("click", () => { ui.active = false; render(containerEl); });
      $$(".qz-save-slot", containerEl).forEach(b => b.addEventListener("click", () => {
        const slot = activeSlots[Number(b.dataset.si)];
        slot.onSave({ answers: ui.answers, score: ui.score, total, state: store.get() });
        store.save();
        if (onProgressChange) onProgressChange();
      }));
      $$(".qz-jump-ctx", containerEl).forEach(b => b.addEventListener("click", () => {
        const item = toReview[Number(b.dataset.mi)];
        if (onOpenContext) onOpenContext(item.q);
      }));
      return;
    }

    // 3. Active Question Screen
    const q = ui.questions[ui.idx];
    const answered = ui.selected !== null;
    const failCount = state.qcmMissed[q.id] || 0;
    const isFlagged = ui.flagged.has(ui.idx);
    const pctBar = ((ui.idx + (answered ? 1 : 0)) / ui.questions.length) * 100;

    containerEl.innerHTML = `
      <div style="max-width:780px;margin:0 auto;width:100%" class="fp-stack">
        <div class="fp-row-between fp-wrap fp-xs" style="gap:8px">
          <div class="fp-row" style="gap:6px">
            <button type="button" id="qz-quit" class="fp-btn fp-btn-sm">← Quitter</button>
            <button type="button" id="qz-toggle-confirm" class="fp-btn fp-btn-sm ${ui.confirmMode ? "fp-btn-subtle" : ""}" title="Basculer entre validation en 1 clic et confirmation en 2 clics">
              ${ui.confirmMode ? "Validation : 2 clics" : "Validation : 1 clic"}
            </button>
          </div>
          <span style="font-weight:700">${esc(ui.modeLabel)} · Question ${ui.idx + 1} / ${ui.questions.length}</span>
          <div class="fp-row" style="gap:8px">
            ${ui.timerSec !== null ? `<span id="qz-timer" class="fp-badge fp-badge-muted fp-mono tabular-nums">${fmtClock(ui.timerSec)}</span>` : ""}
            <span class="tabular-nums" style="font-weight:700;color:var(--primary)">Score : ${ui.score}</span>
          </div>
        </div>

        <div class="fp-progress-bar" style="margin:0"><div class="fp-progress-fill" style="width:${pctBar}%"></div></div>

        <div class="fp-card fp-stack">
          <div class="fp-row-between fp-wrap" style="padding-bottom:12px;border-bottom:1px solid var(--border)">
            <span class="fp-xs fp-muted">${esc(q.context)} · <strong style="color:var(--fg)">${esc(q.mapTitle)}</strong></span>
            <div class="fp-row fp-wrap" style="gap:6px">
              ${q.cat === "A" ? `<span class="fp-badge fp-badge-primary">Catégorie A</span>` : ""}
              ${q.cat === "C" ? `<span class="fp-badge fp-badge-success">Catégorie C</span>` : ""}
              ${q.session ? `<span class="fp-badge fp-badge-accent">Session ${q.session}</span>` : ""}
              ${q.diff === "E" ? `<span class="fp-badge fp-badge-success">Easy</span>` : ""}
              ${q.diff === "M" ? `<span class="fp-badge fp-badge-warning">Medium</span>` : ""}
              ${q.diff === "H" ? `<span class="fp-badge fp-badge-error">Hard</span>` : ""}
              ${q.num ? `<span class="fp-badge fp-badge-warning">Calcul / chiffre</span>` : ""}
              ${failCount > 0 && !answered ? `<span class="fp-badge fp-badge-error">Ratée ${failCount}×</span>` : ""}
              ${q.hint && !answered ? `
                <button type="button" id="qz-hint-btn" class="fp-btn fp-btn-sm ${ui.showHint ? "fp-btn-subtle" : ""}" title="Afficher un indice (touche H)">
                  ${ui.showHint ? "Masquer indice" : "Indice (H)"}
                </button>
              ` : ""}
              <button type="button" id="qz-flag-btn" class="fp-btn fp-btn-sm ${isFlagged ? "fp-btn-subtle" : ""}" title="Marquer cette question pour la revoir au bilan">
                ${isFlagged ? "⚑ Marquée" : "⚐ Doute"}
              </button>
            </div>
          </div>

          <h2 class="fp-h3" style="font-size:17px;line-height:1.45;font-family:var(--font-sans)">${esc(q.stem)}</h2>

          ${!answered && ui.showHint && q.hint ? `
            <div class="fp-card fp-card-sm surf-warning" style="border-color:color-mix(in srgb, var(--warning) 35%, transparent)">
              <div class="fp-xs" style="font-weight:700;color:var(--warning);margin-bottom:3px">Indice</div>
              <div class="fp-xs" style="line-height:1.5">${esc(q.hint)}</div>
            </div>
          ` : ""}

          <div class="fp-stack-sm" role="radiogroup" aria-label="Propositions de réponse">
            ${q.choices.map((ch, ci) => {
              const isStruck = !answered && ui.struck.has(ci);
              const isFocused = !answered && ui.focusedIdx === ci;
              let cls = "";
              let badgeSymbol = String(ci + 1);
              if (answered) {
                if (ci === q.answerIdx) { cls = "is-correct"; badgeSymbol = "✓"; }
                else if (ci === ui.selected) { cls = "is-wrong"; badgeSymbol = "✗"; }
                else { cls = "is-dim"; }
              } else {
                if (isFocused) cls = "is-focused";
                if (isStruck) cls += " is-struck";
              }
              return `
                <div class="qz-option-row">
                  <button type="button" class="qz-option ${cls.trim()}" data-ci="${ci}" ${answered ? "disabled" : ""} aria-pressed="${isFocused ? "true" : "false"}">
                    <span class="qz-option-num" aria-hidden="true">${badgeSymbol}</span>
                    <span class="qz-option-text" style="line-height:1.5">${esc(ch)}</span>
                  </button>
                  ${!answered ? `
                    <button type="button" class="qz-strike-btn ${isStruck ? "is-active" : ""}" data-ci="${ci}" title="${isStruck ? "Rétablir cette proposition" : "Écarter cette proposition (clic droit)"}" aria-label="Écarter la proposition ${ci + 1}">✕</button>
                  ` : ""}
                </div>
              `;
            }).join("")}
          </div>

          ${!answered && ui.confirmMode ? `
            <div class="fp-row-between fp-wrap" style="padding-top:4px">
              <span class="fp-xs fp-muted">${ui.focusedIdx !== null ? `Proposition ${ui.focusedIdx + 1} sélectionnée` : "Sélectionne une proposition puis valide (ou double-clic)."}</span>
              <button type="button" id="qz-confirm-btn" class="fp-btn fp-btn-primary" ${ui.focusedIdx === null ? "disabled" : ""}>Valider mon choix (Entrée)</button>
            </div>
          ` : ""}

          ${answered ? `
            <div class="fp-card fp-card-sm ${ui.selected === q.answerIdx ? "surf-success" : "surf-error"} fp-stack-sm">
              <div class="fp-xs" style="font-weight:700;color:${ui.selected === q.answerIdx ? "var(--success)" : "var(--error)"}">
                ${ui.selected === q.answerIdx ? "✓ Bonne réponse !" : "✗ Réponse incorrecte"}
              </div>
              ${q.explanation
                ? `<div class="fp-xs" style="line-height:1.55">${highlightFigures(q.explanation)}</div>`
                : (ui.selected !== q.answerIdx
                    ? `<div class="fp-xs" style="line-height:1.55"><strong>Réponse attendue :</strong> ${highlightFigures(q.choices[q.answerIdx])}</div>`
                    : "")}
              <div class="fp-row-between fp-wrap" style="padding-top:6px">
                ${onOpenContext ? `<button type="button" id="qz-see-ctx" class="fp-btn fp-btn-sm fp-btn-subtle">Ouvrir « ${esc(q.mapTitle)} » →</button>` : "<span></span>"}
                <button type="button" id="qz-next" class="fp-btn fp-btn-primary">${ui.idx + 1 < ui.questions.length ? "Question suivante (Entrée) →" : "Voir le bilan (Entrée)"}</button>
              </div>
            </div>
          ` : `
            <div class="qz-kbd-bar">
              <span><kbd>1</kbd>–<kbd>${q.choices.length}</kbd> choisir</span>
              <span><kbd>↑</kbd><kbd>↓</kbd> naviguer</span>
              <span><kbd>X</kbd> ou clic droit : écarter</span>
              <span><kbd>Entrée</kbd> valider / suivant</span>
            </div>
          `}
        </div>
      </div>
    `;

    $("#qz-quit", containerEl).addEventListener("click", () => {
      if (ui.timerInt) clearInterval(ui.timerInt);
      ui.active = false;
      render(containerEl);
    });
    $("#qz-toggle-confirm", containerEl).addEventListener("click", () => {
      ui.confirmMode = !ui.confirmMode;
      try { localStorage.setItem(CONFIRM_PREF_KEY, ui.confirmMode ? "1" : "0"); } catch (_) {}
      showToast(ui.confirmMode ? "Mode Confirmation activé (2 clics anti-erreur)." : "Mode Direct activé (réponse en 1 clic).");
      render(containerEl);
    });
    const hintBtn = $("#qz-hint-btn", containerEl);
    if (hintBtn) {
      hintBtn.addEventListener("click", () => {
        ui.showHint = !ui.showHint;
        render(containerEl);
      });
    }
    $("#qz-flag-btn", containerEl).addEventListener("click", () => {
      if (ui.flagged.has(ui.idx)) ui.flagged.delete(ui.idx);
      else ui.flagged.add(ui.idx);
      if (answered && ui.answers.length) {
        ui.answers[ui.answers.length - 1].flagged = ui.flagged.has(ui.idx);
      }
      render(containerEl);
    });

    $$(".qz-option", containerEl).forEach(b => {
      b.addEventListener("click", () => {
        const ci = Number(b.dataset.ci);
        if (ui.confirmMode) {
          if (ui.focusedIdx === ci) {
            submitChoice(ci);
          } else {
            ui.focusedIdx = ci;
            ui.struck.delete(ci);
            render(containerEl);
          }
        } else {
          submitChoice(ci);
        }
      });
      b.addEventListener("contextmenu", e => {
        if (!answered) {
          e.preventDefault();
          toggleStrike(Number(b.dataset.ci));
        }
      });
    });

    $$(".qz-strike-btn", containerEl).forEach(b => b.addEventListener("click", () => {
      toggleStrike(Number(b.dataset.ci));
    }));

    const confBtn = $("#qz-confirm-btn", containerEl);
    if (confBtn) {
      confBtn.addEventListener("click", () => {
        if (ui.focusedIdx !== null) submitChoice(ui.focusedIdx);
      });
    }

    const nextBtn = $("#qz-next", containerEl);
    if (nextBtn) nextBtn.addEventListener("click", goNextQuestion);
    const ctxBtn = $("#qz-see-ctx", containerEl);
    if (ctxBtn && onOpenContext) ctxBtn.addEventListener("click", () => onOpenContext(q));
  }

  return { render, start, handleKeydown };
}
