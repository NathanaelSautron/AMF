/* ============================================================
   finance-prep · shared/js/flashcard-engine.js
   Moteur Flashcards générique (paquets filtrables, indices,
   notation 1/2/3, raccourcis clavier) — partagé AMF / CFA® / FRM®
   ============================================================ */

import { $, $$, esc, shuffle, highlightFigures } from "./utils.js";

export function createFlashcardEngine({
  modules,
  cards,
  store,
  decks,
  defaultDeck = "review",
  onProgressChange,
  onOpenContext
}) {
  const ui = {
    deck: defaultDeck,
    modIdx: 0,
    queue: [],
    pos: 0,
    flipped: false,
    showClue: false,
    containerEl: null,
    embedded: false
  };

  function getDeckDef(id) {
    return decks.find(d => d.id === id) || decks[0];
  }

  function buildQueue() {
    const state = store.get();
    const def = getDeckDef(ui.deck);
    let list = def.filter(cards, { state, modIdx: ui.modIdx, modules });
    if (!list.length && ui.deck === "review") {
      // Fallback to first non-empty deck
      const fallback = decks.find(d => d.id !== "review" && d.filter(cards, { state, modIdx: ui.modIdx, modules }).length > 0);
      if (fallback) list = fallback.filter(cards, { state, modIdx: ui.modIdx, modules });
    }
    const needReview = shuffle(list.filter(c => state.fcRating[c.id] === 1));
    const unseen = shuffle(list.filter(c => !state.fcRating[c.id]));
    const medium = shuffle(list.filter(c => state.fcRating[c.id] === 2));
    const mastered = shuffle(list.filter(c => state.fcRating[c.id] === 3));
    ui.queue = [...needReview, ...unseen, ...medium, ...mastered];
    ui.pos = 0;
    ui.flipped = false;
    ui.showClue = false;
  }

  function rate(rating) {
    if (!ui.queue.length) return;
    const card = ui.queue[ui.pos];
    const state = store.get();
    state.fcRating[card.id] = rating;
    store.save();
    if (onProgressChange) onProgressChange();
    if (rating === 3) {
      window.dispatchEvent(new CustomEvent("fp:celebrate", { detail: { variant: "success", count: 8 } }));
    }
    if (rating === 1) {
      ui.queue.splice(Math.min(ui.pos + 4, ui.queue.length), 0, card);
    }
    ui.pos = (ui.pos + 1) % ui.queue.length;
    ui.flipped = false;
    ui.showClue = false;
    render(ui.containerEl, { embedded: ui.embedded, _keepQueue: true });
  }

  function handleKeydown(e) {
    if (!ui.queue.length || !ui.containerEl) return;
    if (e.code === "Space") {
      e.preventDefault();
      ui.flipped = !ui.flipped;
      render(ui.containerEl, { embedded: ui.embedded, _keepQueue: true });
    } else if (!ui.flipped && e.key.toLowerCase() === "h") {
      e.preventDefault();
      ui.showClue = !ui.showClue;
      render(ui.containerEl, { embedded: ui.embedded, _keepQueue: true });
    } else if (ui.flipped && ["1", "2", "3"].includes(e.key)) {
      rate(Number(e.key));
    } else if (e.key === "ArrowRight") {
      ui.pos = (ui.pos + 1) % ui.queue.length;
      ui.flipped = false;
      ui.showClue = false;
      render(ui.containerEl, { embedded: ui.embedded, _keepQueue: true });
    } else if (e.key === "ArrowLeft") {
      ui.pos = (ui.pos - 1 + ui.queue.length) % ui.queue.length;
      ui.flipped = false;
      ui.showClue = false;
      render(ui.containerEl, { embedded: ui.embedded, _keepQueue: true });
    }
  }

  function render(containerEl, opts = {}) {
    ui.containerEl = containerEl;
    ui.embedded = !!opts.embedded;

    let needRebuild = !opts._keepQueue;
    if (opts.deck) {
      ui.deck = opts.deck;
      needRebuild = true;
    }
    if (typeof opts.modIdx === "number") {
      ui.modIdx = opts.modIdx;
      needRebuild = true;
    }
    if (needRebuild || !ui.queue.length) {
      buildQueue();
    }

    const state = store.get();
    const totalCards = cards.length;
    const masteredCount = cards.filter(c => state.fcRating[c.id] === 3).length;
    const reviewCount = cards.filter(c => state.fcRating[c.id] === 1).length;
    const card = ui.queue[ui.pos];

    containerEl.innerHTML = `
      ${!ui.embedded ? `
        <div class="fp-page-head">
          <div>
            <h1 class="fp-h1">Flashcards guidées</h1>
            <p class="fp-sub">${totalCards} cartes · <strong>${masteredCount}</strong> maîtrisées · <strong>${reviewCount}</strong> à revoir · Raccourcis : <kbd class="fp-mono">Espace</kbd> retourner, <kbd class="fp-mono">H</kbd> indice, <kbd class="fp-mono">1 / 2 / 3</kbd> noter.</p>
          </div>
          <button type="button" id="fc-reshuffle" class="fp-btn fp-btn-sm">Mélanger le paquet</button>
        </div>

        <details class="fp-card fp-card-sm">
          <summary style="cursor:pointer;font-size:13px;font-weight:600;user-select:none">Mode d'emploi rapide (rappel actif en 3 étapes)</summary>
          <div class="fp-grid fp-grid-3" style="margin-top:12px">
            <div class="fp-xs fp-muted"><strong>1. Lis le recto et formule ta réponse</strong><br/>Repère le contexte et le nombre de points attendus avant de retourner.</div>
            <div class="fp-xs fp-muted"><strong>2. Débloque un indice si besoin (touche H)</strong><br/>Les amorces t'aident à retrouver la règle ou le chiffre par réflexion.</div>
            <div class="fp-xs fp-muted"><strong>3. Auto-évalue (1 · 2 · 3)</strong><br/>Les cartes « À revoir » reviennent 4 cartes plus loin automatiquement.</div>
          </div>
        </details>

        <div class="fp-row fp-wrap" style="gap:6px">
          ${decks.map(d => {
            const cnt = d.filter(cards, { state, modIdx: ui.modIdx, modules }).length;
            return `<button type="button" class="fc-deck-btn fp-btn fp-btn-sm ${ui.deck === d.id ? "fp-btn-primary" : ""}" data-deck="${esc(d.id)}">${esc(d.label)} <span class="tabular-nums" style="opacity:0.78">(${cnt})</span></button>`;
          }).join("")}
          ${ui.deck === "mod" ? `
            <select id="fc-mod-sel" class="fp-select">
              ${modules.map((m, idx) => `<option value="${idx}" ${idx === ui.modIdx ? "selected" : ""}>${esc(m.shortCode || `M${m.number}`)} · ${esc(m.name)}</option>`).join("")}
            </select>
          ` : ""}
        </div>
      ` : `
        <div class="fp-row-between fp-wrap">
          <span class="fp-xs fp-muted">${ui.queue.length} flashcards dans ce module · <kbd class="fp-mono">Espace</kbd> retourner · <kbd class="fp-mono">H</kbd> indice · <kbd class="fp-mono">1/2/3</kbd> noter</span>
          <button type="button" id="fc-reshuffle" class="fp-btn fp-btn-sm">Mélanger</button>
        </div>
      `}

      ${!card ? `
        <div class="fp-card" style="text-align:center;padding:36px">
          <div class="fp-h3">Aucune carte dans ce filtre</div>
          <p class="fp-sub">Choisis un autre paquet pour continuer ta révision.</p>
        </div>
      ` : `
        <div style="max-width:740px;margin:0 auto;width:100%" class="fp-stack">
          <div class="fp-row-between fp-xs fp-muted">
            <span class="tabular-nums">Carte <strong>${ui.pos + 1}</strong> / ${ui.queue.length}</span>
            <div class="fp-row" style="gap:6px">
              <button type="button" id="fc-prev" class="fp-btn fp-btn-sm">← Précédente</button>
              <button type="button" id="fc-next" class="fp-btn fp-btn-sm">Suivante →</button>
            </div>
          </div>

          <div class="fc-card" id="fc-stage">
            <div class="fp-row-between fp-wrap" style="padding-bottom:12px;border-bottom:1px solid var(--border)">
              <span class="fp-xs fp-muted">${esc(card.modName || "")}${card.context ? ` · <strong style="color:var(--fg)">${esc(card.context)}</strong>` : ""}</span>
              <div class="fp-row fp-wrap" style="gap:6px">
                ${card.catA ? `<span class="fp-badge fp-badge-primary">Cat. A</span>` : ""}
                ${card.catC && !card.catA ? `<span class="fp-badge fp-badge-success">Cat. C</span>` : ""}
                ${card.badge ? `<span class="fp-badge fp-badge-accent">${esc(card.badge)}</span>` : ""}
                ${card.hasNum ? `<span class="fp-badge fp-badge-warning">Chiffres / seuils</span>` : ""}
                ${state.fcRating[card.id] === 3 ? `<span class="fp-badge fp-badge-success">Maîtrisée</span>` : ""}
                ${state.fcRating[card.id] === 1 ? `<span class="fp-badge fp-badge-error">À revoir</span>` : ""}
              </div>
            </div>

            ${!ui.flipped ? `
              <div class="fp-stack" style="padding:12px 0">
                <div class="fp-kicker">Recto · Question de rappel</div>
                <div class="fp-h2" style="line-height:1.35">${esc(card.question || card.prompt)}</div>
                ${card.expectation ? `<div class="fp-xs fp-muted">${esc(card.expectation)}</div>` : ""}
                ${ui.showClue && card.clues && card.clues.length ? `
                  <div class="fp-card fp-card-sm surf-warning" style="border-color:color-mix(in srgb, var(--warning) 35%, transparent)">
                    <div class="fp-xs" style="font-weight:700;color:var(--warning);margin-bottom:4px">Indice de réflexion</div>
                    <ul style="margin:0;padding-left:18px" class="fp-xs fp-stack-sm">
                      ${card.clues.map(cl => `<li>${esc(cl)}</li>`).join("")}
                    </ul>
                  </div>
                ` : ""}
              </div>
              <div class="fp-row-between fp-wrap" style="padding-top:12px;border-top:1px solid var(--border)">
                <div>
                  ${card.clues && card.clues.length ? `<button type="button" id="fc-clue-btn" class="fp-btn fp-btn-sm">${ui.showClue ? "Masquer l'indice" : "Afficher un indice (H)"}</button>` : ""}
                </div>
                <button type="button" id="fc-flip-btn" class="fp-btn fp-btn-primary">Retourner la carte (Espace)</button>
              </div>
            ` : `
              <div class="fp-stack" style="padding:8px 0">
                <div class="fp-kicker" style="color:var(--success)">Verso · Réponse attendue</div>
                <div class="fp-sm fp-muted">${esc(card.question || card.prompt)}</div>
                ${card.bullets && card.bullets.length ? `
                  <ul style="margin:0;padding-left:18px" class="fp-stack-sm fp-sm">
                    ${card.bullets.map(b => `<li style="${b.depth ? "margin-left:16px;color:var(--muted)" : "font-weight:500"}">${highlightFigures(b.text)}</li>`).join("")}
                  </ul>
                ` : `<div class="fp-sm" style="line-height:1.6">${highlightFigures(card.answer || "")}</div>`}
                ${card.tip ? `<div class="fp-xs fp-muted" style="padding-top:6px;border-top:1px dashed var(--border)"><strong>Point d'attention :</strong> ${highlightFigures(card.tip)}</div>` : ""}
              </div>

              <div class="fp-stack-sm" style="padding-top:12px;border-top:1px solid var(--border)">
                <div class="fp-row-between fp-wrap">
                  <span class="fp-xs fp-muted">Comment maîtrises-tu cette carte ?</span>
                  ${onOpenContext ? `<button type="button" id="fc-open-ctx" class="fp-btn fp-btn-sm fp-btn-subtle">Voir dans le module →</button>` : ""}
                </div>
                <div class="fp-grid fp-grid-3" style="gap:8px">
                  <button type="button" class="fc-rate-btn fp-btn fp-btn-danger" data-r="1">1 · À revoir</button>
                  <button type="button" class="fc-rate-btn fp-btn" data-r="2">2 · Moyen</button>
                  <button type="button" class="fc-rate-btn fp-btn fp-btn-primary" data-r="3">3 · Maîtrisé</button>
                </div>
              </div>
            `}
          </div>
        </div>
      `}
    `;

    const rerender = () => render(containerEl, { embedded: ui.embedded, _keepQueue: true });

    $$(".fc-deck-btn", containerEl).forEach(b => b.addEventListener("click", () => {
      render(containerEl, { deck: b.dataset.deck, embedded: ui.embedded });
    }));
    const modSel = $("#fc-mod-sel", containerEl);
    if (modSel) {
      modSel.addEventListener("change", e => {
        render(containerEl, { deck: "mod", modIdx: Number(e.target.value), embedded: ui.embedded });
      });
    }
    const shuf = $("#fc-reshuffle", containerEl);
    if (shuf) shuf.addEventListener("click", () => { buildQueue(); rerender(); });

    if (card) {
      $("#fc-prev", containerEl).addEventListener("click", () => {
        ui.pos = (ui.pos - 1 + ui.queue.length) % ui.queue.length;
        ui.flipped = false;
        ui.showClue = false;
        rerender();
      });
      $("#fc-next", containerEl).addEventListener("click", () => {
        ui.pos = (ui.pos + 1) % ui.queue.length;
        ui.flipped = false;
        ui.showClue = false;
        rerender();
      });
      const clueBtn = $("#fc-clue-btn", containerEl);
      if (clueBtn) clueBtn.addEventListener("click", () => { ui.showClue = !ui.showClue; rerender(); });
      const flipBtn = $("#fc-flip-btn", containerEl);
      if (flipBtn) flipBtn.addEventListener("click", () => { ui.flipped = true; rerender(); });
      $$(".fc-rate-btn", containerEl).forEach(b => b.addEventListener("click", () => rate(Number(b.dataset.r))));
      const ctxBtn = $("#fc-open-ctx", containerEl);
      if (ctxBtn && onOpenContext) ctxBtn.addEventListener("click", () => onOpenContext(card));
    }
  }

  return { render, handleKeydown };
}
