// Keep the text brand available if a logo fails before or after this deferred script runs.
for (const logo of document.querySelectorAll(".masthead img, .frontispiece img")) {
  function hideMissingLogo() {
    logo.remove();
  }
  logo.addEventListener("error", hideMissingLogo, { once: true });
  if (logo.complete && !logo.naturalWidth) hideMissingLogo();
}

// Without JavaScript the navigation remains visible at every width.
const toggle = document.querySelector(".menu-toggle");
const nav = document.querySelector("#primary-nav");

if (toggle && nav) {
  const desktop = window.matchMedia("(min-width: 68rem)");

  function setMenu(open) {
    toggle.setAttribute("aria-expanded", String(open));
    nav.hidden = !desktop.matches && !open;
  }

  function syncLayout() {
    const focused = document.activeElement;
    toggle.hidden = desktop.matches;
    setMenu(false);

    // Keep focus on a visible control when crossing the breakpoint.
    if (desktop.matches && focused === toggle) {
      nav.querySelector('[aria-current="page"]').focus();
    } else if (!desktop.matches && nav.contains(focused)) {
      toggle.focus();
    }
  }

  toggle.addEventListener("click", () => setMenu(nav.hidden));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !desktop.matches && !nav.hidden) {
      setMenu(false);
      toggle.focus();
    }
  });
  desktop.addEventListener("change", syncLayout);
  syncLayout();
}
