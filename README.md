# finance-prep

Plateforme web gratuite, open-source et sans compte pour réviser les certifications financières :
- **Certification AMF** — 12 modules, 38 cartes mentales interactives (SVG + Active Recall), **Banque Excel complète (1 830 QCM & réponses par module)** + 1 336 QCM vérifiés, examen blanc officiel 120 QCM (2 h), 8 fiches formules KaTeX et simulateur double seuil (`≥ 27/33` A & `≥ 70/87` C).
- **CFA® Level I** *(programme officiel 2027)* — 10 topics en grille épurée avec onglets adaptés par matière (**108 fiches Synthèse FR**, cartes mentales, études de cas d'éthique, comparatif IFRS vs US GAAP, 21 exercices de calcul pas à pas), 72 flashcards, **11 353 QCM** (9 220 Easy/Medium/Hard + **2 133 QCM 2027 avec 341 annexes et 380 visuels HD**, support choix multiples & auto-évaluation) + Examen blanc 180 QCM (4 h 30), 32 fiches formules KaTeX imprimables en PDF et simulateur pondéré `/180`.
- **FRM® Part I & II** *(programme 2026 GARP)* — 9 domaines (4 Part I + 5 Part II), **48 fiches formules KaTeX 2026** imprimables en PDF, 18 synthèses FR, 45 flashcards, 45 QCM à 4 choix et simulateur pondéré Part I (`/100`) & Part II (`/80`).
- **Expérience interactive unifiée** — Curseur pixel-art personnalisé, effet score façon casino (rouleaux mécaniques + étincelles) en fin de QCM, effets légers au clic (désactivables via `✦`), QCM universel (pilules `1–4`, rayure `X`, doute `⚐`, 1-clic/2-clics) et mode clair/sombre synchronisé.

Site publié sur GitHub Pages : `https://nathanaelsautron.github.io/finance-prep/`

---

## Architecture du projet

Le code applicatif (`shared/`) est totalement séparé des données pédagogiques (un fichier `.json` léger et éditable par module ou topic) et des identités visuelles (`shared/css/theme-*.css`).

```text
finance-prep/
├── index.html                  # Hub d'accueil épuré : AMF, CFA® Level I, FRM® Part I & II
├── README.md                   # Documentation du projet
├── TODO-review.md              # Points de programme / formules / QCM à relire
├── shared/
│   ├── css/
│   │   ├── base.css            # Layout responsive, composants, KaTeX, curseur pixel-art, score casino & FX, @media print
│   │   ├── theme-hub.css       # Identité éditoriale du Hub d'accueil
│   │   ├── theme-amf.css       # Identité AMF (Bleu cobalt institutionnel, pilules arrondies)
│   │   ├── theme-cfa.css       # Identité CFA® (Institutional Forest & Gold, géométrie nette)
│   │   └── theme-frm.css       # Identité FRM® (Risk Desk Crimson & Slate, Space Grotesk)
│   └── js/
│       ├── app-shell.js        # Sidebar, nav mobile, recherche globale (/ ou Ctrl+K), footer, toggle FX
│       ├── calc-engine.js      # Exercices de calcul pas à pas, cas d'éthique, tableaux comparatifs
│       ├── flashcard-engine.js # Moteur flashcards (indices H, flip Espace, notation 1/2/3)
│       ├── formula-engine.js   # Rendu KaTeX, variables, exemples, QCM associés, récap PDF
│       ├── fx.js               # Curseur pixel-art personnalisé, ondes de clic, étincelles de réussite, halo cartes
│       ├── mindmap-engine.js   # Cartes mentales SVG (pan/zoom, pliage, Active Recall, arbre mobile)
│       ├── quiz-engine.js      # Moteur QCM universel + score casino animé + compartiments personnalisés
│       ├── simulator-engine.js # Simulateurs pondérés (AMF 33A/87C, CFA® 180 Q, FRM® P1/P2) + JSON
│       ├── storage.js          # localStorage isolé par certification (fp_amf_v2, fp_cfa_v1, fp_frm_v1)
│       ├── theme.js            # Mode clair/sombre synchronisé entre plateformes
│       └── utils.js            # Utilitaires communs, sanitization, chargement JSON
├── amf/
│   ├── index.html, config.js, app.js
│   └── data/
│       ├── m01.json … m12.json # 12 modules AMF (cartes mentales, QCM vérifiés, formules)
│       └── excel-bank.json     # Banque Excel complète (1 830 QCM & réponses par module)
├── cfa/
│   ├── index.html, config.js, app.js
│   └── data/
│       ├── t01-ethics.json … t10-portfolio.json  # 10 topics CFA® (dont 108 Synthèses FR)
│       ├── qcm/t01-ethics.json … t10-portfolio.json  # 9 220 QCM CFA®
│       ├── curriculum-qcm.json       # 2 133 QCM CFA® 2027 (unique, multiple, auto-éval)
│       ├── curriculum-annexes.json   # 341 annexes & contextes reliés
│       └── media/v001.webp … v380.webp  # 380 visuels HD (tableaux, graphiques, schémas)
└── frm/
    ├── index.html, config.js, app.js
    └── data/
        └── p1_frm.json … p2_im.json  # 9 domaines FRM® Part I & II (48 formules 2026)
```

---

## Lancer le site en local

Les données étant chargées via `fetch()` depuis des fichiers `.json`, ouvrez le dépôt via un serveur HTTP local (et non en double-cliquant sur `index.html` en `file://`) :

```bash
python3 -m http.server 8000
```

Puis ouvrez :
- Accueil : `http://localhost:8000/`
- AMF : `http://localhost:8000/amf/`
- CFA® Level I : `http://localhost:8000/cfa/`
- FRM® Part I : `http://localhost:8000/frm/`

---

## Comment enrichir ou ajouter un module

Chaque module/topic est un fichier JSON autonome dans `amf/data/` ou `cfa/data/`. Pour ajouter du contenu dans un module existant :

```json
{
  "id": "t07-fi",
  "index": 6,
  "number": 7,
  "name": "Fixed Income",
  "session": 2,
  "weightLabel": "11–14 %",
  "weightMid": 12.5,
  "tabs": ["calc", "formulas", "flashcards", "qcm"],
  "summary": "Résumé court du topic...",
  "los": ["Objectif pédagogique reformulé en mots originaux..."],
  "maps": [],
  "calculations": [
    {
      "id": "cfa-t07-calc4",
      "category": "Risque de taux",
      "title": "Titre de l'exercice",
      "prompt": "Énoncé...",
      "inputs": [{ "label": "Variable", "value": "Valeur" }],
      "steps": [{ "title": "Étape 1", "detail": "Explication...", "latex": "a + b = c" }],
      "answer": "Résultat final",
      "trap": "Piège classique d'examen"
    }
  ],
  "formulas": [
    {
      "id": "cfa-fm-exemple",
      "name": "Nom de la formule",
      "tag": "Thème",
      "summary": "Utilité en une phrase",
      "latex": "E(R) = R_f + \\beta (E(R_m) - R_f)",
      "vars": [{ "sym": "\\beta", "desc": "Sensibilité systématique" }],
      "example": { "given": "Données...", "calcLatex": "3\\% + 1{,}2(5\\%) = 9\\%", "result": "9,0 %" },
      "qcmIds": ["cfa-t07-q1"]
    }
  ],
  "flashcards": [
    {
      "id": "cfa-t07-fc9",
      "question": "Question au recto ?",
      "expectation": "Format de réponse attendu",
      "clues": ["Indice de réflexion"],
      "bullets": [{ "text": "Point clé de réponse", "depth": 0 }],
      "hasNum": false
    }
  ],
  "qcm": [
    {
      "id": "cfa-t07-q11",
      "num": true,
      "q": "Question type examen (formulation originale) ?",
      "o": ["Option A", "Option B", "Option C"],
      "a": 1,
      "e": "Explication pédagogique de la bonne réponse."
    }
  ]
}
```

Pour ajouter un **nouveau module** :
1. Créez le fichier `.json` dans `<plateforme>/data/`.
2. Ajoutez son nom dans `moduleFiles` dans `<plateforme>/config.js`.
3. Ajustez la taille initiale de `manualRates` dans `<plateforme>/app.js`.

---

## Comment ajouter une nouvelle plateforme (ex. activer FRM® Part I)

1. Personnalisez les variables CSS (palette clair/sombre, polices, rayons) dans `shared/css/theme-frm.css` sous `html[data-platform="frm"]`.
2. Créez `frm/config.js` (liste des 4 fichiers JSON dans `frm/data/`, poids officiels, onglets par domaine) et `frm/app.js` en réutilisant les moteurs de `shared/js/` (`mountAppShell`, `createQuizEngine`, `createFlashcardEngine`, `createFormulaEngine`, `createCalcEngine`, `createSimulatorEngine`).
3. Branchez `frm/index.html` sur `../shared/css/base.css`, `../shared/css/theme-frm.css` et `./app.js` avec `data-platform="frm"`.
4. Mettez à jour la carte FRM® dans `index.html` (badge « Disponible » + lecture de `localStorage.getItem("fp_frm_v1")`).

---

## Déploiement GitHub Pages & renommage du dépôt

1. Sur GitHub (`https://github.com/NathanaelSautron/AMF/settings`), renommez le dépôt **`AMF`** en **`finance-prep`** *(ou exécutez `gh repo rename finance-prep` depuis un terminal authentifié)*.
2. Poussez et fusionnez la branche `refonte-finance-prep` dans `main` :
   ```bash
   git push -u origin refonte-finance-prep
   ```
3. Activez GitHub Pages sur la branche `main` (dossier `/ (root)`). Le site sera accessible à `https://nathanaelsautron.github.io/finance-prep/`.
4. **Attention** : GitHub Pages ne redirige pas automatiquement l'ancienne URL `/AMF/` vers `/finance-prep/`. Si d'anciens liens circulent déjà, créez un dépôt minimal nommé `AMF` contenant un `index.html` avec `<meta http-equiv="refresh" content="0; url=https://nathanaelsautron.github.io/finance-prep/amf/">`.

---

## Mentions légales & indépendance

- Tout le contenu pédagogique CFA® (objectifs reformulés, flashcards, QCM, cas d'éthique, calculs pas à pas et fiches formules) est rédigé en formulations originales sans copie du curriculum officiel ni de prestataires tiers.
- **CFA®** et **Chartered Financial Analyst®** sont des marques déposées de **CFA Institute**. **FRM®** est une marque déposée de la **Global Association of Risk Professionals (GARP)**.
- **finance-prep** est un projet pédagogique indépendant : il n'est ni affilié, ni sponsorisé, ni approuvé par l'AMF, par CFA Institute ou par GARP.
- Consultez [`TODO-review.md`](./TODO-review.md) pour la liste des points de programme et formules à relire.
