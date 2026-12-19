const filters = document.querySelector("#catalogue");
const query = document.querySelector("#query");
const genre = document.querySelector("#genre");
const availability = document.querySelector("#availability");
const order = document.querySelector("#sort");
const result = document.querySelector("#result");
const clearFilters = document.querySelector("#clear");
const volumes = document.querySelector("#volumes");
const dialog = document.querySelector("#details");
const info = document.querySelector("#book-info");
const collator = new Intl.Collator("en", { sensitivity: "base" });

let catalogue = [];
let opener;

function node(tag, text, className = "") {
  const item = document.createElement(tag);
  item.textContent = text;
  item.className = className;
  return item;
}

function normalize(value) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").replace(/[’']/g, "").toLowerCase().trim();
}

async function collection(name) {
  const response = await fetch(`data/${name}.json?v=v1.2.1-preview`);
  if (!response.ok) throw new Error(name);
  const rows = await response.json();
  if (!Array.isArray(rows)) throw new TypeError(name);
  return rows;
}

// A book has one catalogue entry, regardless of the number of matching chapters.
function indexBooks(books, chapters) {
  const read = new Set(chapters.filter(c => c.status === "completed").map(c => c.bookId));
  const byId = new Map();
  for (const book of books) {
    if (!book.id || !book.title || !book.author) throw new Error("Incomplete record");
    const categories = new Map();
    if (read.has(book.id)) categories.set("monthly", "Monthly read");
    if (book.nominationStatus === "proposed") categories.set("nominated", "Proposed nomination");
    if (book.recommended === true) {
      categories.set("recommended", book.curatedBy === "founder" ? "Founder’s recommendation" : "Recommendation");
    }
    const resources = (book.resources ?? []).filter(resource => {
      if (!resource.label || !URL.canParse(resource.url)) return false;
      const url = new URL(resource.url);
      return url.protocol === "https:" && !url.username && !url.password;
    });
    // The data validator ties each free EPUB to its Standard Ebooks edition.
    const options = new Set(resources.map(resource => resource.label));
    byId.set(book.id, {
      ...book, categories, resources, options,
      genres: book.genres ?? [],
      search: normalize(book.title + " " + book.author)
    });
  }
  return [...byId.values()];
}

function placeholder(book) {
  const leaf = node("span", "", "jacket");
  leaf.setAttribute("role", "img");
  leaf.setAttribute("aria-label", "Club-designed typographic jacket");
  leaf.append(
    node("span", "✦", "ornament"),
    node("span", book.title, "cover-title"),
    node("span", book.author, "cover-author")
  );
  return leaf;
}

// Only display cover assets from this site's images directory.
function cover(book, inDialog = false) {
  if (!book.cover) return placeholder(book);
  const url = new URL(book.cover, document.baseURI);
  if (!url.href.startsWith(new URL("assets/images/", document.baseURI).href)) {
    return placeholder(book);
  }
  const image = new Image();
  image.alt = inDialog ? "Standard Ebooks cover for " + book.title : "";
  image.width = 484;
  image.height = 726;
  image.decoding = "async";
  image.loading = inDialog ? "eager" : "lazy";
  image.addEventListener("error", () => {
    image.replaceWith(placeholder(book));
  }, { once: true });
  image.src = url.href;
  return image;
}

function resourceList(resources) {
  const list = document.createElement("ul");
  for (const resource of resources) {
    const link = node("a", resource.label, list.children.length ? "button button--outline" : "button");
    link.referrerPolicy = "no-referrer";
    link.href = resource.url;
    const row = document.createElement("li");
    row.append(link);
    list.append(row);
  }
  return list;
}

function showBook(book, button) {
  opener = button;
  document.querySelector("#book-title").textContent = book.title;
  info.replaceChildren(node("p", book.author));
  document.querySelector("#book-cover").replaceChildren(cover(book, true));
  const links = resourceList(book.resources);
  if (links.children.length) {
    info.append(node("h3", "Reading options"), links);
    if (book.options.has("Read Online")) {
      const provider = book.resources.some(r => r.url.startsWith("https://www.gutenberg.org/"))
        ? "Project Gutenberg · Choose Read online on the book page."
        : "Standard Ebooks.";
      info.append(node("p", provider + " Check local copyright rules outside the US.", "caption"));
    }
    if (book.options.has("Borrow Book")) {
      info.append(node("p", "Borrow through Libby with a participating library card. Availability varies. Find a Copy searches WorldCat.", "caption"));
    }
  }
  if (book.description) info.append(node("p", book.description));
  const metadata = [...book.categories.values(), ...book.genres];
  if (book.approxPages) metadata.push(`About ${book.approxPages} pages`);
  if (book.collection) metadata.push("Reading collection · " + book.collection);
  if (metadata.length) info.append(node("p", metadata.join(" · "), "caption"));
  dialog.showModal();
  dialog.scrollTop = 0;
}

// Keep keyboard focus inside the modal even when Close is the only control.
dialog.addEventListener("keydown", event => {
  if (event.key !== "Tab" || event.ctrlKey || event.altKey || event.metaKey) return;
  const controls = dialog.querySelectorAll("button, a[href]");
  const first = controls[0];
  const last = controls[controls.length - 1];
  if (document.activeElement === (event.shiftKey ? first : last)) {
    event.preventDefault();
    const next = event.shiftKey ? last : first;
    next.focus();
    // At high zoom the user may have scrolled the focused Close button out of view.
    next.scrollIntoView({ block: "nearest" });
  }
});

dialog.addEventListener("close", () => {
  if (opener?.isConnected) opener.focus();
  else query.focus();
});

function volume(book) {
  const item = document.createElement("li");
  const button = node("button", "", "volume");
  button.type = "button";
  button.setAttribute("aria-haspopup", "dialog");
  button.append(cover(book), node("span", book.title, "book-name"), node("span", book.author));
  if (book.categories.size) {
    button.append(node("span", [...book.categories.values()].join(" · "), "caption"));
  }
  const actions = node("span", "", "book-actions");
  actions.append(node("span", "View Book & Reading Options", "book-prompt"));
  if (book.options.has("Download EPUB")) actions.append(node("span", "Free EPUB", "epub-mark"));
  button.append(actions);
  button.addEventListener("click", () => showBook(book, button));
  item.append(button);
  return item;
}

function refresh() {
  const phrase = normalize(query.value);
  const category = filters.elements.category.value;
  const matches = catalogue.filter(book =>
    book.search.includes(phrase) &&
    (!availability.value || book.options.has(availability.value)) &&
    (category === "all" || book.categories.has(category)) &&
    (!genre.value || book.genres.includes(genre.value) || genre.value === "collection:" + book.collection)
  );
  const field = order.value;
  matches.sort((a, b) => collator.compare(a[field], b[field]) || collator.compare(a.title, b.title));
  volumes.replaceChildren(...matches.map(volume));
  const total = matches.length;
  let message = `${total} ${total === 1 ? "book" : "books"}`;
  if (!total) {
    const messages = {
      monthly: "No completed monthly reads yet.",
      nominated: "No proposed nominations yet.",
      recommended: "No recommendations yet."
    };
    const emptyCategory = !catalogue.some(book => book.categories.has(category));
    message += " · " + (emptyCategory && messages[category] ||
      "No matches. Try a different search or clear the filters.");
  }
  if (result.textContent !== message) result.textContent = message;
}

filters.addEventListener("input", refresh);
filters.addEventListener("submit", event => event.preventDefault());
clearFilters.addEventListener("click", () => {
  filters.reset();
  refresh();
  query.focus();
});

async function loadShelf() {
  if (location.protocol === "file:") {
    result.textContent = "Open this page through a local web server to load the bookshelf.";
    return;
  }
  try {
    filters.classList.add("loading");
    result.textContent = "Loading books…";
    const [books, chapters] = await Promise.all([collection("books"), collection("chapters")]);
    catalogue = indexBooks(books, chapters);
    if (!catalogue.length) {
      result.textContent = "The bookshelf is empty. Titles will appear here when available.";
      return;
    }
    const genres = new Set(catalogue.flatMap(book => book.genres));
    for (const name of [...genres].sort(collator.compare)) genre.add(new Option(name, name));
    const collections = new Set(catalogue.map(book => book.collection).filter(Boolean));
    if (collections.size) {
      const group = document.createElement("optgroup");
      group.label = "Founder’s collections";
      for (const name of [...collections].sort(collator.compare)) {
        group.append(new Option(name, "collection:" + name));
      }
      genre.append(group);
    }
    filters.hidden = clearFilters.hidden = false;
    refresh();
  } catch {
    result.textContent = "The bookshelf couldn’t load. Please refresh the page to try again.";
  } finally {
    filters.classList.remove("loading");
  }
}

loadShelf();
