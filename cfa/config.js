/* ============================================================
   finance-prep · cfa/config.js
   Configuration officielle CFA® Level I — Programme 2027
   10 topics · 2 sessions × 135 min · 180 QCM à 3 choix
   ============================================================ */

export const CFA_CONFIG = {
  id: "cfa",
  storageKey: "fp_cfa_v1",
  canonicalUrl: "https://nathanaelsautron.github.io/finance-prep/cfa/",
  dataBasePath: "./data",
  moduleFiles: [
    "t01-ethics.json",
    "t02-quant.json",
    "t03-econ.json",
    "t04-fsa.json",
    "t05-corpfin.json",
    "t06-equities.json",
    "t07-fi.json",
    "t08-deriv.json",
    "t09-alts.json",
    "t10-portfolio.json"
  ],
  brand: {
    title: "CFA® Level I",
    subtitle: "Programme 2027 · 10 topics",
    shortCode: "CFA",
    progressLabel: "Avancement global"
  },
  tabLabels: {
    synthesis: "Synthèse FR",
    map: "Carte mentale",
    cases: "Études de cas",
    comparison: "IFRS vs US GAAP",
    calc: "Calculs pas à pas",
    formulas: "Formules",
    flashcards: "Flashcards",
    qcm: "QCM du topic"
  },
  searchSuggestions: ["Duration", "NPV", "WACC", "CAPM", "IFRS", "Mosaic Theory", "Put-Call Parity", "Sharpe", "IPS", "Bayes"]
};
