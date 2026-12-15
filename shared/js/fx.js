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
      <svg viewBox="0 0 36 36" width="32" height="32" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M15.2 14.5V4.8C15.2 3.3 16.4 2.1 17.9 2.1C19.4 2.1 20.6 3.3 20.6 4.8V14.5" fill="var(--cursor-fill, #ffffff)" stroke="var(--cursor-stroke, #14171a)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M10.4 16.2V12.4C10.4 11.1 11.4 10.1 12.7 10.1C14 10.1 15 11.1 15 12.4V15.8" fill="var(--cursor-fill, #ffffff)" stroke="var(--cursor-stroke, #14171a)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M20.8 15.8V12.4C20.8 11.1 21.8 10.1 23.1 10.1C24.4 10.1 25.4 11.1 25.4 12.4V16.4" fill="var(--cursor-fill, #ffffff)" stroke="var(--cursor-stroke, #14171a)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M25.4 15.8V14.1C25.4 12.9 26.3 12 27.5 12C28.7 12 29.6 12.9 29.6 14.1V21.5C29.6 27.3 25.2 32 19.2 32H16.6C12.3 32 9.1 29.3 7.6 25.3L5.4 19.6C4.9 18.3 5.5 16.9 6.8 16.4C8 15.9 9.3 16.5 9.9 17.6L10.4 18.6" fill="var(--cursor-fill, #ffffff)" stroke="var(--cursor-stroke, #14171a)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M10.4 14.8C10.4 14.8 13.2 15.2 15.2 14.8M20.6 14.8C22.4 15.2 25.4 15.2 25.4 15.2" stroke="var(--cursor-stroke, #14171a)" stroke-width="1.6" stroke-linecap="round"/>
        <path d="M15.2 14.5H20.6V23.5C20.6 26.5 15.2 26.5 15.2 23.5V14.5Z" fill="var(--cursor-fill, #ffffff)"/>
        <path d="M15.2 4.8C15.2 3.3 16.4 2.1 17.9 2.1C19.4 2.1 20.6 3.3 20.6 4.8V15.5M15.2 4.8V15.5" stroke="var(--cursor-stroke, #14171a)" stroke-width="2" stroke-linecap="round"/>
        <path d="M16.7 5.2H19.1" stroke="var(--primary)" stroke-width="1.8" stroke-linecap="round"/>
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
