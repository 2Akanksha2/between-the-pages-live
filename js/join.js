// Only approved public club destinations belong in site.json. Null means pending.
function contactHref(key, value) {
  if (typeof value !== "string" || !value || /[\s\\]/.test(value)) return null;
  if (key === "email") {
    return /^[\w.+-]+@(?:[a-z\d-]+\.)+[a-z]{2,}$/i.test(value) && !value.includes("..")
      ? "mailto:" + value : null;
  }
  if (!URL.canParse(value)) return null;
  const url = new URL(value);
  const { hostname, pathname } = url;
  if (url.protocol !== "https:" || url.username || url.password || url.port || url.hash) return null;
  if (key === "telegram" && ["t.me", "telegram.me"].includes(hostname) &&
      /^\/(?:(?:\+|joinchat\/)[\w-]*[a-zA-Z_-][\w-]*|[a-zA-Z]\w{4,31})\/?$/.test(pathname)) {
    return url.origin + pathname;
  }
  if (key === "instagram" && ["instagram.com", "www.instagram.com"].includes(hostname) &&
      /^\/[\w.]{1,30}\/?$/.test(pathname) && !/^\/(?:p|reel|stories|explore|accounts|direct)\/?$/i.test(pathname)) {
    return url.origin + pathname;
  }
  if (key === "googleForms" && (
    (hostname === "forms.gle" && /^\/[\w-]+\/?$/.test(pathname)) ||
    (hostname === "docs.google.com" && /^\/forms\/(?:u\/\d+\/)?d\/(?:e\/)?[\w-]+\/viewform\/?$/.test(pathname))
  )) return url.origin + pathname;
  return null;
}

const channels = [
  ["telegram", "Join on Telegram", "M2 11 22 3l-4 18-7-6-4 3v-5L2 11Zm5 2L18 7l-7 8"],
  ["email", "Email the club", "M2 5h20v14H2z M2 6l10 8L22 6"],
  ["instagram", "Instagram", "M8 3h8q5 0 5 5v8q0 5-5 5H8q-5 0-5-5V8q0-5 5-5Z M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M17 7h.2"],
  ["googleForms", "Share feedback", "M5 2h10l4 4v16H5z M14 2v5h5 M9 11h6 M9 15h6 M9 19h3"]
];

function contactLink(key, label, drawing, href) {
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.referrerPolicy = "no-referrer";
  if (key === "telegram") anchor.className = "button";
  const ns = "http://www.w3.org/2000/svg";
  const icon = document.createElementNS(ns, "svg");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", drawing);
  icon.append(path);
  anchor.append(icon, label);
  return anchor;
}

async function loadCommunityLinks() {
  const invitation = document.getElementById("invitation");
  try {
    const response = await fetch("data/site.json?v=v1.2.1-preview");
    if (!response.ok) throw new Error("Site settings unavailable");
    const { links } = await response.json();
    const actions = [];
    for (const [key, label, drawing] of channels) {
      const href = contactHref(key, links[key]);
      if (!href) continue;
      const action = contactLink(key, label, drawing, href);
      actions.push(action);
      if (key === "telegram" && invitation) invitation.replaceChildren(action.cloneNode(true));
    }
    if (actions.length) {
      for (const group of document.querySelectorAll("[data-contacts]")) {
        group.replaceChildren(...actions.map(action => action.cloneNode(true)));
      }
    }
  } catch {
    const status = document.querySelector("#contact [data-contacts]");
    if (status) status.textContent = "Contact details could not be loaded. Please try again later.";
    if (invitation) invitation.textContent = "The Telegram invitation could not be loaded.";
  }
}

// The offline validator uses the same rules as the browser.
if (typeof module !== "undefined") module.exports = contactHref;
else if (location.protocol !== "file:") loadCommunityLinks();
