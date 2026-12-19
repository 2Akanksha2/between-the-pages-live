// The HTML provides an offline preview. On a server, JSON is authoritative.
const issue = "2027-01";

function element(tag, text, className = "") {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = className;
  return node;
}

async function readData(name) {
  const response = await fetch(`data/${name}.json`);
  if (!response.ok) throw new Error(name);
  const data = await response.json();
  if (name !== "site" && !Array.isArray(data)) throw new TypeError(name);
  return data;
}

async function render(id, source, format, empty, error) {
  const target = document.getElementById(id);
  // Announce short messages separately from long lists of books and covers.
  const status = document.getElementById(id + "-status") || target;
  target.setAttribute("aria-busy", "true");
  target.replaceChildren();
  status.textContent = "Loading…";
  try {
    const nodes = format(await source);
    status.textContent = nodes.length ? "" : empty;
    if (nodes.length) target.replaceChildren(...nodes);
  } catch {
    status.textContent = error;
  } finally {
    target.removeAttribute("aria-busy");
  }
}

function bookEntry(book) {
  if (!book.title || !book.author) throw new Error("Incomplete book");
  const entry = document.createElement("article");
  const pages = book.approxPages ? ` · About ${book.approxPages} pages` : "";
  entry.append(element("h3", book.title), element("p", book.author + pages));
  return entry;
}

function selection([books, chapters]) {
  // A confirmed chapter links to its book by ID. Nomination order is irrelevant.
  const chapter = chapters.find(c => c.month === issue &&
    ["upcoming", "current", "completed"].includes(c.status));
  if (!chapter || (chapter.status === "upcoming" && chapter.bookId === null)) return [];
  const book = books.find(b => b.id === chapter.bookId);
  if (!book) throw new Error("Missing selection record");
  return [element("p", "Confirmed selection", "label"), bookEntry(book)];
}

function themes([rows, chapters, books]) {
  const template = document.querySelector("#volume-template");
  const numerals = "I II III IV V VI VII VIII IX X XI XII".split(" ");
  const seasons = ["winter", "spring", "summer", "autumn"];
  const monthName = new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" });
  return rows.filter(row => /^2027-(0[1-9]|1[0-2])$/.test(row.month) && row.theme)
    .sort((a, b) => a.month.localeCompare(b.month))
    .map(row => {
      const month = Number(row.month.slice(-2));
      const leaf = template.content.firstElementChild.cloneNode(true);
      leaf.dataset.month = month;
      leaf.querySelector(".month").textContent = monthName.format(new Date(row.month + "-01T00:00:00Z"));
      leaf.querySelector(".numeral").textContent = numerals[month - 1];
      leaf.querySelector("h3").textContent = row.title;
      leaf.querySelector(".genre").textContent = row.theme;
      // Reuse visible labels so the focus announcement follows the actual edition.
      for (const [selector, suffix] of [[".month", "month"], ["h3", "title"], [".genre", "genre"], [".caption", "status"]]) {
        leaf.querySelector(selector).id = row.id + "-" + suffix;
      }
      leaf.setAttribute("aria-labelledby", row.id + "-month " + row.id + "-title");
      leaf.setAttribute("aria-describedby", row.id + "-genre " + row.id + "-status");
      leaf.querySelector("use").setAttribute("href", "#" + seasons[Math.floor(month % 12 / 3)]);
      const cycle = row.chapterId && chapters.find(c => c.id === row.chapterId && c.month === row.month &&
        ["upcoming", "current", "completed"].includes(c.status));
      const status = row.status === "confirmed" ? "Confirmed theme" : "Provisional theme";
      let cycleLabel = "Selection unavailable";
      if (cycle?.status === "upcoming" && cycle.bookId === null) cycleLabel = "Upcoming · Book pending";
      else if (cycle && books.some(book => book.id === cycle.bookId)) cycleLabel = "Confirmed cycle";
      leaf.querySelector(".caption").textContent = cycle ? status + " · " + cycleLabel : status;
      return leaf;
    });
}

function votingLink(site) {
  const value = site.links?.telegram;
  if (!value) return [];
  const url = new URL(value);
  if (url.protocol !== "https:" || !["t.me", "telegram.me"].includes(url.hostname) ||
      url.username || url.password || url.pathname.length < 2) return [];
  const link = element("a", "Open Telegram", "button");
  link.href = url.href;
  return [link];
}

if (location.protocol === "file:") {
  // Use the existing chronological HTML preview when local JSON fetches are blocked.
  const shelf = document.querySelector("#themes");
  const preview = Array.from(shelf.children, (entry, index) => ({
    id: "preview-" + index,
    month: "2027-" + String(index + 1).padStart(2, "0"),
    title: entry.querySelector("h3").textContent,
    theme: entry.querySelector("h3 + p").textContent
  }));
  shelf.replaceChildren(...themes([preview, []]));
} else {
  const books = readData("books");
  render("shortlist", books, rows => rows.filter(book =>
    book.nominationMonth === issue && book.nominationStatus === "proposed").map(bookEntry),
    "No nominations yet.", "The shortlist is temporarily unavailable.");
  const chapters = readData("chapters");
  render("selection", Promise.all([books, chapters]), selection,
    "The first book has not yet been selected.", "The selection could not be verified. Please try again later.");
  render("themes", Promise.all([readData("calendar"), chapters, books.catch(() => [])]), themes,
    "The calendar is pending.", "The calendar is temporarily unavailable.");
  render("invitation", readData("site"), votingLink,
    "The Telegram invitation is pending.", "The Telegram invitation could not be loaded.");
}
