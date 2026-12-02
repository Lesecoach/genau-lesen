// Kleine Helfer für die Oberfläche.
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v === null || v === undefined) continue;
    if (k === "class") el.className = v;
    else if (k === "html") el.innerHTML = v; // nur für eigene, feste Inhalte (Symbole)
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (v === true) el.setAttribute(k, "");
    else el.setAttribute(k, v);
  }
  children.flat().forEach((c) => {
    if (c === null || c === undefined || c === false) return;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  });
  return el;
}

const S = (d, extra = "") => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${d}</svg>`;
export const ICON = {
  mic: S('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'),
  stop: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2.5"/></svg>',
  speaker: S('<path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>'),
  next: S('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  check: S('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  again: S('<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4h4"/>'),
  home: S('<path d="M4 11l8-7 8 7"/><path d="M6 10v10h12V10"/>'),
  lock: S('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  bubble: S('<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1.1-4.6A8 8 0 1 1 21 12z"/><path d="M9 11h.01M12 11h.01M15 11h.01" stroke-width="3"/>'),
  close: S('<path d="M6 6l12 12M18 6L6 18"/>'),
  up: S('<path d="M12 19V5M6 11l6-6 6 6"/>'),
  down: S('<path d="M12 5v14M6 13l6 6 6-6"/>'),
  trash: S('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'),
  plus: S('<path d="M12 5v14M5 12h14"/>'),
  back: S('<path d="M19 12H5M11 6l-6 6 6 6"/>'),
  file: S('<path d="M14 3H6v18h12V7z"/><path d="M14 3v4h4"/>'),
  play: S('<path d="M7 5l12 7-12 7z"/>'),
  // Schritte
  sGreet: S('<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5a4 4 0 0 0 7 0"/><path d="M9 9.5h.01M15 9.5h.01" stroke-width="3"/>'),
  sRead: S('<path d="M3 5.5C5.5 4 9 4 12 6c3-2 6.5-2 9-.5V19c-2.5-1.5-6-1.5-9 .5-3-2-6.5-2-9-.5z"/><path d="M12 6v13.5"/>'),
  sLook: S('<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>'),
  sPractice: S('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1" fill="currentColor"/>'),
  sDone: S('<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>'),
};

export function iconBtn(icon, label, onclick, cls = "") {
  return h("button", { class: "btn " + cls, onclick, "aria-label": label }, h("span", { class: "ic", html: icon }), h("span", { class: "lbl" }, label));
}
