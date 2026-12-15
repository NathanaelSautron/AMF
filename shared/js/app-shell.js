/* ============================================================
   finance-prep · shared/js/app-shell.js
   Coquille applicative commune (sidebar, nav mobile, recherche, footer)
   ============================================================ */

import { $, $$, esc, norm, copyOrShare } from "./utils.js";
import { updateThemeButtons } from "./theme.js";
import { initFx } from "./fx.js";

export function mountAppShell({
  rootEl,
  brand,
  navItems,
  views,
  shareConfig,
  searchSuggestions = [],
  disclaimerHtml = "",
  onViewChange,
  onSearchSelect,
  onGlobalKeydown
}) {
  const navHtmlDesktop = navItems.map(item => `
    <button type="button" class="fp-nav-btn" data-view="${esc(item.id)}">
      <span class="fp-nav-btn-left">${item.icon || ""}<span>${esc(item.label)}</span></span>
      ${item.badgeId ? `<span id="${esc(item.badgeId)}" class="fp-badge fp-badge-muted tabular-nums">${esc(item.badgeInit || "")}</span>` : ""}
    </button>
  `).join("");

  const navHtmlMobile = navItems.map(item => `
    <button type="button" class="fp-mobile-tab" data-view="${esc(item.id)}">${esc(item.shortLabel || item.label)}</button>
  `).join("");

  rootEl.innerHTML = `
    <div class="fp-shell">
      <aside class="fp-sidebar" aria-label="Navigation principale">
        <div>
          <div class="fp-brand-head">
            <a href="../" class="fp-hub-back">← Toutes les certifications</a>
            <div class="fp-brand-row">
              <div class="fp-emblem" aria-hidden="true">${brand.emblemHtml || esc(brand.shortCode)}</div>
              <div>
                <div class="fp-brand-title">${esc(brand.title)}</div>
                <div class="fp-brand-sub">${esc(brand.subtitle)}</div>
              </div>
            </div>
          </div>
          <nav class="fp-nav">${navHtmlDesktop}</nav>
        </div>

        <div class="fp-sidebar-foot">
          <div class="fp-progress-card">
            <div class="fp-row-between fp-xs">
              <span class="fp-muted">${esc(brand.progressLabel || "Progression")}</span>
              <span id="shell-progress-text" class="tabular-nums" style="font-weight:700">0 %</span>
            </div>
            <div class="fp-progress-bar">
              <div id="shell-progress-fill" class="fp-progress-fill" style="width:0%"></div>
            </div>
            <div id="shell-progress-sub" class="fp-xs fp-muted" style="margin-top:6px"></div>
          </div>

          <div class="fp-row" style="gap:6px">
            <button type="button" id="shell-search-desktop" class="fp-btn fp-btn-sm" style="flex:1" title="Rechercher (/ ou Ctrl+K)">Rechercher</button>
            <button type="button" id="shell-share-desktop" class="fp-btn fp-btn-sm" title="Partager">Partager</button>
          </div>
          <div class="fp-row" style="gap:6px">
            <button type="button" data-theme-toggle="full" class="fp-btn fp-btn-sm" style="flex:1">☾ Mode sombre</button>
            <button type="button" data-fx-toggle="compact" class="fp-btn fp-btn-sm" title="Activer/désactiver curseur & effets">✦</button>
          </div>
        </div>
      </aside>

      <div class="fp-main-col">
        <header class="fp-mobile-header">
          <div class="fp-mobile-top">
            <div class="fp-row" style="gap:6px;min-width:0">
              <a href="../" class="fp-btn fp-btn-sm" style="padding:6px 7px" title="Accueil finance-prep" aria-label="Accueil finance-prep">←</a>
              <div class="fp-emblem" style="width:28px;height:28px;font-size:11px" aria-hidden="true">${brand.emblemHtml || esc(brand.shortCode)}</div>
              <div style="min-width:0">
                <div class="fp-brand-title" style="font-size:14px;white-space:nowrap">${esc(brand.title)}</div>
              </div>
            </div>
            <div class="fp-row" style="gap:4px;flex-shrink:0">
              <button type="button" id="shell-search-mobile" class="fp-btn fp-btn-sm" style="padding:6px 8px" aria-label="Rechercher">Rech.</button>
              <button type="button" id="shell-share-mobile" class="fp-btn fp-btn-sm" style="padding:6px 8px" aria-label="Partager">Lien</button>
              <button type="button" data-fx-toggle="compact" class="fp-btn fp-btn-sm" style="padding:6px 8px" aria-label="Effets visuels">✦</button>
              <button type="button" data-theme-toggle="compact" class="fp-btn fp-btn-sm" style="padding:6px 8px;color:var(--fg)" aria-label="Changer de thème">☾</button>
            </div>
          </div>
          <nav class="fp-mobile-tabs no-scrollbar" aria-label="Navigation mobile">${navHtmlMobile}</nav>
        </header>

        <main class="fp-content" id="fp-main">
          ${views.map(v => `<section id="view-${esc(v)}" class="fp-view hidden"></section>`).join("")}
        </main>

        <footer class="fp-footer">
          <div class="fp-footer-row">
            <span><strong>finance-prep</strong> · Plateforme gratuite et open-source de révision financière (<a href="../">Accueil</a>)</span>
            <span>Données enregistrées localement dans votre navigateur · Aucun compte requis</span>
          </div>
          <div>${disclaimerHtml || "Outil pédagogique indépendant. Cette plateforme n'est ni affiliée, ni sponsorisée, ni approuvée par l'AMF, par CFA Institute ou par GARP."}</div>
        </footer>
      </div>
    </div>

    <div id="fp-search-modal" class="fp-modal-backdrop hidden" role="dialog" aria-modal="true" aria-label="Recherche globale">
      <div class="fp-modal">
        <div class="fp-row" style="padding:12px 14px;border-bottom:1px solid var(--border)">
          <input id="fp-search-input" type="search" class="fp-input fp-input-full" placeholder="Rechercher une notion, formule, norme, seuil…" autocomplete="off" />
          <span id="fp-search-count" class="fp-xs fp-muted tabular-nums" style="white-space:nowrap"></span>
          <button type="button" id="fp-search-close" class="fp-btn fp-btn-sm">Fermer</button>
        </div>
        <div id="fp-search-results" class="fp-modal-list"></div>
      </div>
    </div>
  `;

  updateThemeButtons();
  initFx();

  let activeView = navItems[0].id;
  let searchIndex = [];

  function setSearchIndex(idx) {
    searchIndex = idx || [];
  }

  function setView(viewId, opts = {}) {
    activeView = viewId;
    views.forEach(v => {
      const el = $(`#view-${v}`);
      if (el) el.classList.toggle("hidden", v !== viewId);
    });
    $$(".fp-nav-btn").forEach(b => b.classList.toggle("is-active", b.dataset.view === viewId));
    $$(".fp-mobile-tab").forEach(b => b.classList.toggle("is-active", b.dataset.view === viewId));
    if (onViewChange) onViewChange(viewId, opts);
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function updateProgress(pct, labelText, subText) {
    const t = $("#shell-progress-text");
    const f = $("#shell-progress-fill");
    const s = $("#shell-progress-sub");
    if (t) t.textContent = labelText ?? `${pct} %`;
    if (f) f.style.width = `${Math.max(0, Math.min(100, pct))}%`;
    if (s && subText !== undefined) s.textContent = subText;
  }

  function openSearch() {
    $("#fp-search-modal").classList.remove("hidden");
    const inp = $("#fp-search-input");
    inp.value = "";
    renderSearch("");
    setTimeout(() => inp.focus(), 20);
  }

  function closeSearch() {
    $("#fp-search-modal").classList.add("hidden");
  }

  function renderSearch(query) {
    const q = norm(query).trim();
    const box = $("#fp-search-results");
    if (!q) {
      $("#fp-search-count").textContent = "Suggestions";
      box.innerHTML = `
        <div style="padding:16px" class="fp-stack-sm">
          <div class="fp-xs fp-muted">Recherches rapides :</div>
          <div class="fp-row fp-wrap" style="gap:6px">
            ${searchSuggestions.map(term => `<button type="button" class="fp-btn fp-btn-sm fp-sugg-btn">${esc(term)}</button>`).join("")}
          </div>
        </div>
      `;
      $$(".fp-sugg-btn", box).forEach(b => b.addEventListener("click", () => {
        $("#fp-search-input").value = b.textContent;
        renderSearch(b.textContent);
      }));
      return;
    }

    const terms = q.split(/\s+/).filter(Boolean);
    const hits = searchIndex.filter(item => {
      const hay = `${item.normText} ${norm(item.mapTitle)} ${norm((item.path || []).join(" "))}`;
      return terms.every(t => hay.includes(t));
    }).slice(0, 45);

    $("#fp-search-count").textContent = `${hits.length}${hits.length === 45 ? "+" : ""} résultat${hits.length > 1 ? "s" : ""}`;
    if (!hits.length) {
      box.innerHTML = `<div style="padding:24px;text-align:center" class="fp-sm fp-muted">Aucune notion trouvée pour « ${esc(query)} ».</div>`;
      return;
    }

    box.innerHTML = hits.map((h, idx) => `
      <button type="button" class="fp-search-hit" data-hit="${idx}">
        <div style="min-width:0">
          <div style="font-size:13.5px;font-weight:600;color:var(--fg)">${esc(h.text)}</div>
          <div class="fp-xs fp-muted" style="margin-top:2px">${esc(h.modName)} · ${esc((h.path || []).join(" › ") || h.mapTitle)}</div>
        </div>
        ${h.badge ? `<span class="fp-badge fp-badge-primary">${esc(h.badge)}</span>` : ""}
      </button>
    `).join("");

    $$(".fp-search-hit", box).forEach(b => b.addEventListener("click", () => {
      const hit = hits[Number(b.dataset.hit)];
      closeSearch();
      if (onSearchSelect) onSearchSelect(hit);
    }));
  }

  $$(".fp-nav-btn, .fp-mobile-tab").forEach(b => {
    b.addEventListener("click", () => setView(b.dataset.view));
  });

  $("#shell-search-desktop").addEventListener("click", openSearch);
  $("#shell-search-mobile").addEventListener("click", openSearch);
  $("#fp-search-close").addEventListener("click", closeSearch);
  $("#fp-search-modal").addEventListener("click", e => {
    if (e.target.id === "fp-search-modal") closeSearch();
  });
  $("#fp-search-input").addEventListener("input", e => renderSearch(e.target.value));

  const doShare = () => copyOrShare(shareConfig);
  $("#shell-share-desktop").addEventListener("click", doShare);
  $("#shell-share-mobile").addEventListener("click", doShare);

  document.addEventListener("keydown", e => {
    const tag = document.activeElement ? document.activeElement.tagName : "";
    const inInput = ["INPUT", "TEXTAREA", "SELECT"].includes(tag);
    if ((e.key === "/" || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k")) && !inInput) {
      e.preventDefault();
      openSearch();
      return;
    }
    if (e.key === "Escape") {
      closeSearch();
      return;
    }
    if (!inInput && $("#fp-search-modal").classList.contains("hidden") && onGlobalKeydown) {
      onGlobalKeydown(e, activeView);
    }
  });

  return {
    setView,
    getActiveView: () => activeView,
    setSearchIndex,
    updateProgress,
    openSearch,
    closeSearch
  };
}
