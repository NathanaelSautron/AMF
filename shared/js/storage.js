/* ============================================================
   finance-prep · shared/js/storage.js
   Persistance localStorage isolée par plateforme + Export/Import JSON
   ============================================================ */

import { showToast } from "./utils.js";

export function createStore(storageKey, defaultFactory, legacyKey = null) {
  function load() {
    const base = defaultFactory();
    try {
      let raw = localStorage.getItem(storageKey);
      if (!raw && legacyKey) {
        raw = localStorage.getItem(legacyKey);
      }
      if (!raw) return base;
      const parsed = JSON.parse(raw);
      return {
        ...base,
        ...parsed,
        doneDays: { ...(base.doneDays || {}), ...(parsed.doneDays || {}) },
        mapMastered: { ...(base.mapMastered || {}), ...(parsed.mapMastered || {}) },
        fcRating: { ...(base.fcRating || {}), ...(parsed.fcRating || {}) },
        qcmSeen: { ...(base.qcmSeen || {}), ...(parsed.qcmSeen || {}) },
        qcmMissed: { ...(base.qcmMissed || {}), ...(parsed.qcmMissed || {}) },
        qcmByMod: { ...(base.qcmByMod || {}), ...(parsed.qcmByMod || {}) },
        calcDone: { ...(base.calcDone || {}), ...(parsed.calcDone || {}) },
        notes: { ...(base.notes || {}), ...(parsed.notes || {}) },
        mockExams: { ...(base.mockExams || {}), ...(parsed.mockExams || {}) },
        manualRates: Array.isArray(parsed.manualRates) && parsed.manualRates.length === (base.manualRates || []).length
          ? parsed.manualRates
          : base.manualRates,
        quizHistory: Array.isArray(parsed.quizHistory) ? parsed.quizHistory : []
      };
    } catch (_) {
      return base;
    }
  }

  let state = load();

  function save() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
    } catch (_) {}
  }

  function reset() {
    state = defaultFactory();
    save();
    return state;
  }

  function exportJson(filename) {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast("Sauvegarde JSON exportée !");
  }

  function importJson(file, onDone) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || "{}"));
        const base = defaultFactory();
        state = { ...base, ...parsed };
        save();
        showToast("Progression importée !");
        if (onDone) onDone(state);
      } catch (_) {
        showToast("Fichier JSON invalide.");
      }
    };
    reader.readAsText(file);
  }

  return {
    get: () => state,
    save,
    reset,
    exportJson,
    importJson
  };
}
