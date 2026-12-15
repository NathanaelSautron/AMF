/* ============================================================
   finance-prep · shared/js/utils.js
   Utilitaires partagés entre AMF, CFA® et FRM®
   ============================================================ */

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export const esc = s => String(s ?? "")
  .replace(/&/g, "&amp;")
  .replace(/</g, "&lt;")
  .replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;");

export const norm = s => String(s ?? "")
  .toLowerCase()
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "");

export function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function fmtClock(sec) {
  const clamped = Math.max(0, Math.floor(sec));
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  const s = clamped % 60;
  if (h > 0) {
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export const NUM_HIGHLIGHT_RE = /(\b\d+(?:[\s\u00a0]\d{3})*(?:[,.]\d+)?\s*(?:%|€|\$|£|M€|Md€|bps|pb|ans?|mois|jours?(?:\s+ouvrables?|\s+ouvrés?|\s+calendaires?|\s+de\s+bourse)?|heures?|h\b|semaines?|parts?)|J\+\d)/gi;

export function highlightFigures(text) {
  return esc(text).replace(NUM_HIGHLIGHT_RE, m => `<span class="fc-figure-pill">${m}</span>`);
}

let toastTimer = null;
export function showToast(msg) {
  let el = document.getElementById("fp-toast");
  if (!el) {
    el = document.createElement("div");
    el.id = "fp-toast";
    el.className = "fp-toast";
    el.setAttribute("role", "status");
    el.setAttribute("aria-live", "polite");
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add("is-open");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("is-open"), 2600);
}

export function copyOrShare({ title, text, url }) {
  const targetUrl = /^https?:\/\//i.test(window.location.href) && !/localhost|127\.0\.0\.1/.test(window.location.href)
    ? window.location.href
    : url;
  if (navigator.share) {
    navigator.share({ title, text, url: targetUrl }).catch(() => {});
    return;
  }
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(targetUrl)
      .then(() => showToast("Lien copié dans le presse-papiers !"))
      .catch(() => showToast("Lien : " + targetUrl));
  } else {
    showToast("Lien : " + targetUrl);
  }
}

export function todayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDaysISO(baseIso, offsetDays) {
  const [y, m, d] = (baseIso || todayISO()).split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + offsetDays);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export function formatDateFr(iso) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return dt.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

export function buildSearchIndexFromModules(modules) {
  const index = [];
  modules.forEach((mod, mIdx) => {
    const hasCatA = !!(mod.weights && mod.weights.catA > 0);
    // Index mind map nodes
    (mod.maps || []).forEach((mp, iIdx) => {
      function walk(node, path, nodeId, depth) {
        const label = node[0];
        const nextPath = depth === 0 ? [label] : [...path, label];
        index.push({
          kind: "map",
          m: mIdx,
          i: iIdx,
          modName: mod.name,
          mapTitle: mp.t,
          nodeId,
          text: label,
          normText: norm(label),
          path: nextPath.slice(0, -1),
          badge: hasCatA ? "Cat. A" : (mod.session ? `S${mod.session}` : "")
        });
        if (node[1]) {
          node[1].forEach((ch, idx) => walk(ch, nextPath, `${nodeId}-${idx}`, depth + 1));
        }
      }
      if (mp.r) walk(mp.r, [], `${mIdx}-${iIdx}`, 0);
    });
    // Index formulas
    (mod.formulas || []).forEach((fm, fIdx) => {
      index.push({
        kind: "formula",
        m: mIdx,
        i: fIdx,
        formulaId: fm.id,
        modName: mod.name,
        mapTitle: fm.name,
        text: fm.name,
        normText: norm(`${fm.name} ${fm.summary || ""} ${(fm.vars || []).map(v => v.desc).join(" ")}`),
        path: [mod.name, "Formules"],
        badge: "Formule"
      });
    });
    // Index calc exercises
    (mod.calculations || []).forEach((ex, cIdx) => {
      index.push({
        kind: "calc",
        m: mIdx,
        i: cIdx,
        modName: mod.name,
        mapTitle: ex.title,
        text: ex.title,
        normText: norm(`${ex.title} ${ex.prompt || ""}`),
        path: [mod.name, "Calculs"],
        badge: "Calcul"
      });
    });
  });
  return index;
}

export async function loadModuleJsonFiles(basePath, fileNames) {
  const results = await Promise.all(
    fileNames.map(async fn => {
      const res = await fetch(`${basePath}/${fn}`);
      if (!res.ok) throw new Error(`Échec chargement ${basePath}/${fn} (HTTP ${res.status})`);
      return res.json();
    })
  );
  return results;
}
