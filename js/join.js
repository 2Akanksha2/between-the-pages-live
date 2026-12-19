// Keep pending copy in place until a public invitation or form is configured.
function showLink(id, value, label, accepts) {
  if (typeof value !== "string" || !URL.canParse(value)) return;
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password || !accepts(url)) return;

  const link = document.createElement("a");
  link.className = "button";
  link.href = url.href;
  link.textContent = label;
  document.getElementById(id).replaceChildren(link);
}

async function loadCommunityLinks() {
  try {
    const response = await fetch("data/site.json");
    if (!response.ok) throw new Error("Site settings unavailable");
    const { links } = await response.json();
    showLink("telegram-link", links.telegram, "Join on Telegram", url =>
      ["t.me", "telegram.me"].includes(url.hostname) && url.pathname.length > 1);
    showLink("feedback-link", links.googleForms, "Give feedback on Google Forms", url =>
      (url.hostname === "forms.gle" && url.pathname.length > 1) ||
      (url.hostname === "docs.google.com" && /^\/forms\/(?:u\/\d+\/)?d\/(?:e\/)?[\w-]+\/viewform\/?$/.test(url.pathname)));
  } catch {
    document.getElementById("telegram-link").textContent = "We couldn’t load the invitation. Please try again later.";
    document.getElementById("feedback-link").textContent = "We couldn’t load the feedback form. Please try again later.";
  }
}

// Browsers restrict JSON requests when opening HTML directly from disk.
if (location.protocol !== "file:") loadCommunityLinks();
