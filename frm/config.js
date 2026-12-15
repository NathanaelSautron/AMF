/* ============================================================
   finance-prep · frm/config.js
   Configuration FRM® Part I & Part II — Programme 2026 (GARP)
   Part I : 4 domaines · 100 QCM · 4 h · 4 choix
   Part II : 5 domaines · 80 QCM · 4 h · 4 choix
   ============================================================ */

export const FRM_CONFIG = {
  id: "frm",
  storageKey: "fp_frm_v1",
  canonicalUrl: "https://nathanaelsautron.github.io/finance-prep/frm/",
  dataBasePath: "./data",
  moduleFiles: [
    "p1_frm.json",
    "p1_qta.json",
    "p1_fmp.json",
    "p1_vrm.json",
    "p2_mr.json",
    "p2_cr.json",
    "p2_or.json",
    "p2_lr.json",
    "p2_im.json"
  ],
  brand: {
    title: "FRM® Part I & II",
    subtitle: "Formula Sheet 2026 · 9 domaines",
    shortCode: "FRM",
    progressLabel: "Avancement FRM®"
  },
  tabLabels: {
    synthesis: "Synthèse FR",
    formulas: "Formules 2026",
    flashcards: "Flashcards",
    qcm: "QCM du domaine"
  },
  searchSuggestions: ["VaR", "Expected Shortfall", "GARCH", "EWMA", "Black-Scholes", "Kupiec", "Merton", "CVA", "RAROC", "LCR", "NSFR", "LVaR"]
};
