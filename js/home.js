// A file preview or missing script cannot determine whether the collections are empty.
if (location.protocol !== "file:") {
  loadNotices();
  loadReading();
}

async function records(name) {
  const response = await fetch(`data/${name}.json?v=v1.2.0-preview`);
  if (!response.ok) throw new Error(`Could not load ${name}`);
  const rows = await response.json();
  if (!Array.isArray(rows)) throw new TypeError("Expected a collection");
  return rows;
}

function textElement(tag, value, className = "") {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = value;
  return node;
}

async function loadNotices() {
  const notices = document.querySelector("#notices");
  try {
    const latest = (await records("announcements"))
      .filter(item => item?.title && item.body && (item.publishedOn || item.status === "proposed") &&
        ["confirmed", "proposed"].includes(item.status))
      .sort((a, b) => (b.publishedOn ?? "").localeCompare(a.publishedOn ?? ""))
      .slice(0, 3);

    if (!latest.length) {
      const message = textElement("p", "");
      message.append(textElement("em", "No announcements yet."), " Look here for book selections and gathering updates.");
      notices.replaceChildren(message);
      return;
    }
    notices.replaceChildren(...latest.map(item => {
      const article = document.createElement("article");
      article.append(
        textElement("p", [item.status, item.publishedOn].filter(Boolean).join(" · "), "label"),
        textElement("h3", item.title),
        textElement("p", item.body)
      );
      return article;
    }));
  } catch {
    notices.textContent = "Announcements are temporarily unavailable. Please try again later.";
  }
}

async function loadReading() {
  const shelf = document.querySelector("#shelf");
  const archives = document.querySelector("#archives");
  try {
    const [books, chapters] = await Promise.all([records("books"), records("chapters")]);
    const catalogue = new Map(books.filter(book => book?.id && book.title && book.author)
      .map(book => [book.id, book]));
    const opening = chapters.find(c => c?.month === "2027-01" &&
      ["upcoming", "current", "completed"].includes(c.status));
    if (opening?.bookId) {
      const book = catalogue.get(opening.bookId);
      document.querySelector("#opening-selection").textContent = book
        ? `January selection · ${book.title} — ${book.author}`
        : "The January selection could not be verified.";
    }
    const selected = new Set(chapters.filter(c => c && ["current", "completed", "upcoming"].includes(c.status))
      .map(c => c.bookId));
    const featured = [...catalogue.values()]
      .filter(book => selected.has(book.id) || book.recommended === true)
      .slice(0, 3);
    if (featured.length) {
      shelf.replaceChildren(...featured.map(book => {
        const kind = selected.has(book.id) ? "Monthly selection" :
          book.curatedBy === "founder" ? "Founder’s recommendation" : "Recommendation";
        const entry = textElement("p", kind, "caption");
        return entryWithTitle(entry, book);
      }));
    } else {
      shelf.textContent = "Our shelves are waiting for their first titles. Monthly selections and recommendations will appear here.";
    }

    const completed = chapters
      .filter(c => c?.status === "completed" && c.month && catalogue.has(c.bookId))
      .sort((a, b) => b.month.localeCompare(a.month))
      .slice(0, 3);
    if (completed.length) {
      archives.replaceChildren(...completed.map(c =>
        entryWithTitle(textElement("p", c.month, "caption"), catalogue.get(c.bookId))));
      archives.hidden = false;
    }
  } catch {
    document.querySelector("#opening-selection").textContent = "The January selection is temporarily unavailable.";
    shelf.textContent = "Reading records are temporarily unavailable. Please try again later.";
  }
}

function entryWithTitle(label, book) {
  const entry = document.createElement("div");
  entry.append(label, textElement("p", `${book.title} — ${book.author}`));
  return entry;
}
