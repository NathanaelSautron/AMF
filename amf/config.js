/* ============================================================
   finance-prep · amf/config.js
   Configuration épurée de la plateforme Certification AMF (12 modules)
   ============================================================ */

export const AMF_CONFIG = {
  id: "amf",
  storageKey: "fp_amf_v2",
  legacyStorageKey: "amf_prep_public_v1",
  canonicalUrl: "https://nathanaelsautron.github.io/finance-prep/amf/",
  dataBasePath: "./data",
  moduleFiles: [
    "m01.json", "m02.json", "m03.json", "m04.json", "m05.json", "m06.json",
    "m07.json", "m08.json", "m09.json", "m10.json", "m11.json", "m12.json"
  ],
  brand: {
    title: "AMF Prep",
    subtitle: "Certification AMF · 12 modules",
    shortCode: "AMF",
    emblemHtml: `<svg viewBox="0 0 36 36" width="22" height="22" fill="none" aria-hidden="true"><path d="M18 3L6 8v9c0 7.6 5.1 14.3 12 16 6.9-1.7 12-8.4 12-16V8L18 3z" stroke="currentColor" stroke-width="2" fill="none"/><path d="M13 21l5-10 5 10M14.8 18h6.4" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    progressLabel: "Avancement AMF"
  },
  searchSuggestions: ["FGDR", "14 jours", "TRACFIN", "MiCA", "Meilleure exécution", "PFU", "Médiateur", "PER"]
};
