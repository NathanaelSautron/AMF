/* ============================================================
   finance-prep · amf/config.js
   Configuration de la plateforme Certification AMF (12 modules)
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
    subtitle: "Certification AMF · 15 jours",
    shortCode: "AMF",
    emblemHtml: `<svg viewBox="0 0 36 36" width="22" height="22" fill="none" aria-hidden="true"><path d="M18 3L6 8v9c0 7.6 5.1 14.3 12 16 6.9-1.7 12-8.4 12-16V8L18 3z" stroke="currentColor" stroke-width="2" fill="none"/><path d="M13 21l5-10 5 10M14.8 18h6.4" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    progressLabel: "Plan 15 jours"
  },
  timerSteps: [
    { label: "1. Rappel J-1 / J-3", minutes: 10 },
    { label: "2. Cartes du jour", minutes: 30 },
    { label: "3. Flashcards ciblées", minutes: 20 },
    { label: "4. QCM type examen", minutes: 20 }
  ],
  searchSuggestions: ["FGDR", "14 jours", "TRACFIN", "MiCA", "Meilleure exécution", "PFU", "Médiateur", "PER"],
  days: [
    [0, "Cadre institutionnel, les autorités", ["1.0", "1.1"], "Déontologie", "Le module des 14 questions C : retiens qui agrée et supervise qui."],
    [1, "Cadre institutionnel, acteurs et économie", ["1.2", "1.3"], "Déontologie", "Services d'investissement, CIF, ORIAS, BCE et indicateurs macro."],
    [2, "Déontologie et conformité", ["2.0", "2.1", "2.2"], "Blanchiment", "RCCI/RCSI, murailles de Chine, délais de réclamation (10 j / 2 mois) et médiateur."],
    [3, "LCB-FT et abus de marché", ["3.0", "3.1", "3.2", "4.0"], "Démarchage, puis Cadre institutionnel", "5 questions A clés : peines blanchiment, TRACFIN, seuils, listes d'initiés."],
    [4, "Commercialisation et démarchage", ["5.0", "5.1", "5.2"], "Relations client", "Délais de rétractation (14 j / 30 j / 48 h), carte de démarcheur (3 ans), DIC."],
    [5, "Relations clients, catégories et adéquation", ["6.0", "6.1"], "Instruments financiers", "Le cœur des questions A (16 Q sur M6) : catégories MIF, adéquation et ESG."],
    [6, "Relations clients, information et exécution", ["6.2", "6.3", "6.4"], "Instruments financiers", "Meilleure exécution, performances passées (5 ans / 12 mois), FGDR 100 000 / 70 000 €."],
    [7, "Examen blanc n°1", [], "Examens blancs, 120 QCM", "Simulation en conditions réelles, puis correction par module et révision des cartes A concernées."],
    [8, "Instruments financiers, risques, actions, obligations", ["7.0", "7.1", "7.2"], "Gestion collective", "Risques, PER, sensibilité, coupon couru et TCN : revois les formules clés."],
    [9, "Dérivés, épargne, crypto, puis acteurs de la gestion", ["7.3", "7.4", "8.0"], "Gestion collective, puis Organisation des marchés", "Futures/options, PEAC, MiCA (PSAN → PSCA), missions du dépositaire."],
    [10, "Gestion collective, OPC et types de fonds", ["8.1", "8.2"], "Organisation des marchés", "FCP/SICAV, VL, gates, maître-nourricier (85 %), FCPR/FCPI, styles de gestion."],
    [11, "Jour léger : finance durable", ["8.3", "8.4"], "Organisation des marchés, 30 questions", "Séance plus courte : labels ISR / Greenfin, stratégies ISR, SFDR et CSRD."],
    [12, "Marchés et post-marché", ["9.0", "9.1", "9.2", "10.0"], "Back-office, puis Emissions et OST", "Lieux d'exécution (MR/SMN/OTF), carnet d'ordres, CCP, Euroclear, J+2."],
    [13, "Émissions, OST et bases comptables", ["11.0", "11.1", "12.0", "12.1", "12.2"], "Bases comptables financières", "Seuils (30 %, 25 %, 4 jours de bourse), bilan/SIG, PFU, PEA, IFI, TTF."],
    [14, "Examen blanc n°2 et dernière révision", [], "Examens blancs, 120 QCM", "Le matin l'examen blanc, l'après-midi les erreurs et une dernière passe sur les cartes Cat. A (modules 2 à 6 et 9)."]
  ]
};
