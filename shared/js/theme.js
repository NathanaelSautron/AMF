/* ============================================================
   finance-prep · shared/js/theme.js
   Gestion du thème clair/sombre persisté pour toutes les plateformes
   ============================================================ */

const THEME_KEY = "finance_prep_theme";

export function getTheme() {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

export function applyTheme(mode, persist = true) {
  const next = mode === "dark" ? "dark" : "light";
  document.documentElement.dataset.theme = next;
  if (persist) {
    try { localStorage.setItem(THEME_KEY, next); } catch (_) {}
  }
  updateThemeButtons(next);
  window.dispatchEvent(new CustomEvent("fp:themechange", { detail: { theme: next } }));
}

export function toggleTheme() {
  applyTheme(getTheme() === "dark" ? "light" : "dark", true);
}

export function updateThemeButtons(mode = getTheme()) {
  const label = mode === "dark" ? "Mode clair" : "Mode sombre";
  const icon = mode === "dark" ? "☀" : "☾";
  document.querySelectorAll("[data-theme-toggle]").forEach(btn => {
    const compact = btn.dataset.themeToggle === "compact";
    btn.textContent = compact ? icon : `${icon} ${label}`;
    btn.setAttribute("aria-label", label);
    btn.setAttribute("title", label);
  });
}

export function initTheme(platformId) {
  if (platformId) {
    document.documentElement.dataset.platform = platformId;
  }
  let saved = null;
  try {
    saved = localStorage.getItem(THEME_KEY) || localStorage.getItem("amf_prep_theme");
  } catch (_) {}
  const preferDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  const initial = saved === "dark" || saved === "light" ? saved : (preferDark ? "dark" : "light");
  applyTheme(initial, false);

  document.addEventListener("click", e => {
    const btn = e.target.closest("[data-theme-toggle]");
    if (btn) toggleTheme();
  });
}
