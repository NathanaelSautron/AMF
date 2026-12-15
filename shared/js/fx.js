/* ============================================================
   finance-prep · shared/js/fx.js
   Curseur original "Quant Reticle" + Effets spéciaux légers :
   - Anneau orbital magnétique adapté à chaque plateforme (AMF / CFA® / FRM® / Hub)
   - Ripple doux au clic sur boutons & options
   - Micro-étincelles discrètes sur bonnes réponses / cartes maîtrisées
   - Halo subtil au survol des cartes
   - Désactivé auto sur tactile / prefers-reduced-motion + toggle persistant
   ============================================================ */

const FX_KEY = "finance_prep_fx";

let fxEnabled = true;
let initialized = false;
let reticleEl = null;
let dotEl = null;
let rafId = null;

const mouse = { x: -200, y: -200, rx: -200, ry: -200, visible: false, hover: false, down: false };

function prefersReducedMotion() {
  return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function isFinePointer() {
  return window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
}

export function isFxEnabled() {
  return fxEnabled;
}

export function setFxEnabled(next, persist = true) {
  fxEnabled = !!next;
  if (persist) {
    try { localStorage.setItem(FX_KEY, fxEnabled ? "1" : "0"); } catch (_) {}
  }
  document.documentElement.classList.toggle("fp-fx-off", !fxEnabled);
  document.documentElement.classList.toggle("fp-cursor-on", fxEnabled && isFinePointer() && !prefersReducedMotion());
  updateFxButtons();
}

export function toggleFx() {
  setFxEnabled(!fxEnabled, true);
}

export function updateFxButtons() {
  document.querySelectorAll("[data-fx-toggle]").forEach(btn => {
    const compact = btn.dataset.fxToggle === "compact";
    btn.textContent = compact ? (fxEnabled ? "✦" : "✧") : (fxEnabled ? "✦ Effets : ON" : "✧ Effets : OFF");
    btn.setAttribute("aria-pressed", fxEnabled ? "true" : "false");
    btn.setAttribute("title", fxEnabled ? "Désactiver curseur & effets" : "Activer curseur & effets");
  });
}

export function triggerSpark(x, y, variant = "primary", count = 10) {
  if (!fxEnabled || prefersReducedMotion()) return;
  const cx = typeof x === "number" ? x : (mouse.visible ? mouse.x : window.innerWidth / 2);
  const cy = typeof y === "number" ? y : (mouse.visible ? mouse.y : window.innerHeight / 2);
  const cs = getComputedStyle(document.documentElement);
  const c1 = cs.getPropertyValue(variant === "success" ? "--success" : "--primary").trim() || "#1d2bd8";
  const c2 = cs.getPropertyValue("--accent-2").trim() || c1;

  for (let i = 0; i < count; i++) {
    const p = document.createElement("span");
    p.className = "fp-spark";
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
    const dist = 22 + Math.random() * 28;
    const tx = Math.cos(angle) * dist;
    const ty = Math.sin(angle) * dist - 8;
    p.style.left = `${cx}px`;
    p.style.top = `${cy}px`;
    p.style.background = i % 2 === 0 ? c1 : c2;
    p.style.setProperty("--sx", `${tx.toFixed(1)}px`);
    p.style.setProperty("--sy", `${ty.toFixed(1)}px`);
    document.body.appendChild(p);
    setTimeout(() => p.remove(), 560);
  }
}

function spawnRipple(target, clientX, clientY) {
  if (!fxEnabled || prefersReducedMotion()) return;
  const rect = target.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const rip = document.createElement("span");
  rip.className = "fp-ripple";
  const size = Math.max(rect.width, rect.height) * 1.15;
  rip.style.width = `${size}px`;
  rip.style.height = `${size}px`;
  rip.style.left = `${clientX - rect.left - size / 2}px`;
  rip.style.top = `${clientY - rect.top - size / 2}px`;
  target.classList.add("fp-ripple-host");
  target.appendChild(rip);
  setTimeout(() => rip.remove(), 520);
}

function startCursorLoop() {
  if (rafId) cancelAnimationFrame(rafId);
  const step = () => {
    if (reticleEl && dotEl) {
      mouse.rx += (mouse.x - mouse.rx) * 0.2;
      mouse.ry += (mouse.y - mouse.ry) * 0.2;
      dotEl.style.transform = `translate3d(${mouse.x}px, ${mouse.y}px, 0)`;
      reticleEl.style.transform = `translate3d(${mouse.rx}px, ${mouse.ry}px, 0)`;
    }
    rafId = requestAnimationFrame(step);
  };
  rafId = requestAnimationFrame(step);
}

export function initFx() {
  if (initialized) {
    updateFxButtons();
    return;
  }
  initialized = true;

  let saved = null;
  try { saved = localStorage.getItem(FX_KEY); } catch (_) {}
  fxEnabled = saved === null ? !prefersReducedMotion() : saved === "1";

  // Create custom cursor elements for fine pointers (desktop)
  if (isFinePointer()) {
    reticleEl = document.createElement("div");
    reticleEl.id = "fp-cursor-reticle";
    reticleEl.className = "fp-cursor-reticle";
    reticleEl.setAttribute("aria-hidden", "true");

    dotEl = document.createElement("div");
    dotEl.id = "fp-cursor-dot";
    dotEl.className = "fp-cursor-dot fp-cursor-hand";
    dotEl.setAttribute("aria-hidden", "true");
    dotEl.innerHTML = `
      <svg viewBox="0 0 17 22" width="26" height="33" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">
        <path fill="#ffffff" d="M8 1h2v1h-2zM8 2h2v1h-2zM8 3h2v1h-2zM8 4h2v1h-2zM8 5h2v1h-2zM8 6h2v1h-2zM5 7h2v1h-2zM8 7h2v1h-2zM11 7h2v1h-2zM5 8h2v1h-2zM8 8h2v1h-2zM11 8h2v1h-2zM14 8h1v1h-1zM5 9h2v1h-2zM8 9h2v1h-2zM11 9h2v1h-2zM14 9h2v1h-2zM1 10h2v1h-2zM5 10h8v1h-8zM14 10h2v1h-2zM1 11h3v1h-3zM5 11h11v1h-11zM2 12h2v1h-2zM5 12h11v1h-11zM3 13h13v1h-13zM3 14h13v1h-13zM4 15h12v1h-12zM4 16h11v1h-11zM5 17h10v1h-10zM5 18h10v1h-10zM6 19h8v1h-8zM6 20h8v1h-8z"/>
        <path fill="#111111" d="M8 0h2v1h-2zM7 1h1v1h-1zM10 1h1v1h-1zM7 2h1v1h-1zM10 2h1v1h-1zM7 3h1v1h-1zM10 3h1v1h-1zM7 4h1v1h-1zM10 4h1v1h-1zM7 5h1v1h-1zM10 5h1v1h-1zM5 6h3v1h-3zM10 6h3v1h-3zM4 7h1v1h-1zM7 7h1v1h-1zM10 7h1v1h-1zM13 7h2v1h-2zM4 8h1v1h-1zM7 8h1v1h-1zM10 8h1v1h-1zM13 8h1v1h-1zM15 8h1v1h-1zM1 9h2v1h-2zM4 9h1v1h-1zM7 9h1v1h-1zM10 9h1v1h-1zM13 9h1v1h-1zM16 9h1v1h-1zM0 10h1v1h-1zM3 10h2v1h-2zM13 10h1v1h-1zM16 10h1v1h-1zM0 11h1v1h-1zM4 11h1v1h-1zM16 11h1v1h-1zM1 12h1v1h-1zM4 12h1v1h-1zM16 12h1v1h-1zM2 13h1v1h-1zM16 13h1v1h-1zM2 14h1v1h-1zM16 14h1v1h-1zM3 15h1v1h-1zM16 15h1v1h-1zM3 16h1v1h-1zM15 16h1v1h-1zM4 17h1v1h-1zM15 17h1v1h-1zM4 18h1v1h-1zM15 18h1v1h-1zM5 19h1v1h-1zM14 19h1v1h-1zM5 20h1v1h-1zM14 20h1v1h-1zM5 21h10v1h-10z"/>
      </svg>
    `;

    document.body.appendChild(reticleEl);
    document.body.appendChild(dotEl);

    const interactiveSel = "a, button, input, select, textarea, label, summary, [role='button'], [role='tab'], .mm-node";

    window.addEventListener("pointermove", e => {
      if (e.pointerType !== "mouse") return;
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      if (!mouse.visible) {
        mouse.rx = e.clientX;
        mouse.ry = e.clientY;
        mouse.visible = true;
        reticleEl.classList.add("is-visible");
        dotEl.classList.add("is-visible");
      }
      const isInteractive = !!(e.target && e.target.closest && e.target.closest(interactiveSel));
      if (isInteractive !== mouse.hover) {
        mouse.hover = isInteractive;
        reticleEl.classList.toggle("is-hover", isInteractive);
        dotEl.classList.toggle("is-hover", isInteractive);
      }

      // Subtle card spotlight tracking
      if (fxEnabled && e.target && e.target.closest) {
        const card = e.target.closest(".fp-card, .hub-cert-card, .fc-card");
        if (card) {
          const r = card.getBoundingClientRect();
          card.style.setProperty("--mx", `${(e.clientX - r.left).toFixed(0)}px`);
          card.style.setProperty("--my", `${(e.clientY - r.top).toFixed(0)}px`);
        }
      }
    }, { passive: true });

    window.addEventListener("pointerdown", e => {
      if (e.pointerType !== "mouse") return;
      mouse.down = true;
      reticleEl.classList.add("is-down");
      dotEl.classList.add("is-down");
    }, { passive: true });

    window.addEventListener("pointerup", () => {
      mouse.down = false;
      reticleEl.classList.remove("is-down");
      dotEl.classList.remove("is-down");
    }, { passive: true });

    document.addEventListener("mouseleave", () => {
      mouse.visible = false;
      reticleEl.classList.remove("is-visible");
      dotEl.classList.remove("is-visible");
    });

    startCursorLoop();
  }

  // Global lightweight click ripple + FX toggle button handler
  document.addEventListener("click", e => {
    const fxBtn = e.target.closest("[data-fx-toggle]");
    if (fxBtn) {
      toggleFx();
      return;
    }
    const rippleTarget = e.target.closest(".fp-btn, .qz-option, .fp-nav-btn, .fp-tab, .fp-mobile-tab");
    if (rippleTarget && e.clientX && e.clientY) {
      spawnRipple(rippleTarget, e.clientX, e.clientY);
    }
  });

  // Listen to celebration events from quiz and flashcards
  window.addEventListener("fp:celebrate", e => {
    const d = e.detail || {};
    triggerSpark(d.x, d.y, d.variant || "success", d.count || 10);
  });

  setFxEnabled(fxEnabled, false);
}
