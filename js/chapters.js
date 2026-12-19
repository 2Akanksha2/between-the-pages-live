const journalStatus = document.querySelector("#journal-status");
const feature = document.querySelector("#featured");
const journey = document.querySelector("#journey");
const archive = document.querySelector("#archive");
const monthFormat = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const dayFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "UTC" });

function node(tag, text, className = "") {
  const item = document.createElement(tag);
  item.textContent = text;
  item.className = className;
  return item;
}

function monthName(chapter) {
  return monthFormat.format(new Date(chapter.month + "-01T00:00:00Z"));
}

function day(value) {
  return value ? dayFormat.format(new Date(value)) : "Pending";
}

function numberLabel(chapter) {
  return "Chapter " + String(chapter.number).padStart(2, "0");
}

function addPhotos(parent, meeting) {
  const folder = new URL("assets/images/", document.baseURI);
  for (const [index, path] of (meeting.images ?? []).entries()) {
    if (typeof path !== "string" || !path.startsWith("assets/images/")) continue;
    const url = new URL(path, document.baseURI);
    if (!url.href.startsWith(folder.href)) continue;
    const figure = document.createElement("figure");
    const image = new Image();
    image.loading = "lazy";
    image.alt = meeting.imageAlt?.[index] || "Gathering photograph " + (index + 1);
    image.addEventListener("error", () => figure.replaceWith(node("p", "Photograph unavailable.", "caption")));
    image.src = url.href;
    figure.append(image);
    parent.append(figure);
  }
}

function notes(chapter, catalogue) {
  const content = node("div", "", "stack");
  const book = catalogue.get(chapter.bookId);
  const period = chapter.startDate || chapter.endDate
    ? day(chapter.startDate) + " – " + day(chapter.endDate) : "Pending";
  content.append(
    node("p", chapter.status + " · " + monthName(chapter), "label"),
    node("h3", chapter.genre),
    node("p", book ? book.title + " — " + book.author : "Book selection pending"),
    node("p", "Reading period · " + period, "caption")
  );
  const plan = chapter.gathering;
  if (plan && chapter.status !== "completed") {
    const label = plan.status === "confirmed" ? "Confirmed gathering" : "Proposed gathering";
    const gathering = node("div", "", "meeting");
    gathering.append(
      node("p", label + " · " + day(plan.date)),
      node("p", "Time · " + (plan.time || "Pending"), "caption"),
      node("p", "Venue · " + (plan.venue || "Pending"), "caption")
    );
    content.append(gathering);
  }
  if (chapter.discussionTopics?.length) {
    const topics = document.createElement("ul");
    for (const topic of chapter.discussionTopics) topics.append(node("li", topic));
    content.append(node("h4", "Discussion topics"), topics);
  }
  const meetings = chapter.meetings ?? [];
  for (const meeting of meetings) {
    const entry = node("div", "", "meeting stack");
    entry.append(node("h4", "Meeting highlights · " + day(meeting.date)));
    if (meeting.time || meeting.venue) {
      entry.append(node("p", [meeting.time, meeting.venue].filter(Boolean).join(" · "), "caption"));
    }
    entry.append(node("p", meeting.highlights || "Meeting notes pending."));
    addPhotos(entry, meeting);
    content.append(entry);
  }
  if (chapter.status === "completed" && !meetings.length) {
    content.append(node("p", "Meeting notes and photographs are pending."));
  }
  if (chapter.feedbackUrl && URL.canParse(chapter.feedbackUrl)) {
    const url = new URL(chapter.feedbackUrl);
    if (url.protocol === "https:" && !url.username && !url.password) {
      const link = node("a", "Share feedback for " + numberLabel(chapter));
      link.href = url.href;
      content.append(link);
    }
  }
  return content;
}

function renderJournal(chapters, books) {
  const catalogue = new Map(books.map(book => [book.id, book]));
  for (const chapter of chapters) {
    if (chapter.status === "upcoming" && chapter.bookId === null) continue;
    if (!catalogue.has(chapter.bookId)) throw new Error("Unknown chapter book");
  }
  const timeline = [...chapters].sort((a, b) => a.month.localeCompare(b.month));
  const featured = timeline.find(c => c.status === "current") ||
    timeline.find(c => c.status === "upcoming");
  const completed = timeline.filter(c => c.status === "completed").reverse();

  if (featured) {
    feature.dataset.month = Number(featured.month.slice(-2));
    document.querySelector("#chapter-number").textContent = numberLabel(featured);
    document.querySelector("#chapter-title").textContent = featured.title;
    document.querySelector("#chapter-month").textContent = monthName(featured);
    const link = node("a", "Visit Current Read", "button button--outline");
    link.href = "current-read.html";
    document.querySelector("#chapter-notes").replaceChildren(notes(featured, catalogue), link);
    feature.hidden = false;
  }

  const list = node("ol", "", "journal-list");
  for (const chapter of timeline) {
    const entry = document.createElement("li");
    entry.dataset.month = Number(chapter.month.slice(-2));
    entry.append(node("p", monthName(chapter) + " · " + chapter.status, "label"));
    if (chapter.status === "completed") {
      const link = node("a", numberLabel(chapter) + " · " + chapter.title);
      link.href = "#summary-" + chapter.id;
      link.addEventListener("click", () => {
        document.getElementById("record-" + chapter.id).open = true;
      });
      entry.append(link);
    } else if (chapter === featured) {
      entry.append(node("h3", numberLabel(chapter) + " · " + chapter.title));
    } else {
      const other = document.createElement("details");
      other.append(node("summary", numberLabel(chapter) + " · " + chapter.title), notes(chapter, catalogue));
      entry.append(other);
    }
    list.append(entry);
  }
  journey.replaceChildren(list.children.length ? list : node("p", "The first chapter is pending."));

  for (const chapter of completed) {
    const record = document.createElement("details");
    record.id = "record-" + chapter.id;
    const summary = node("summary", numberLabel(chapter) + " · " + chapter.title);
    summary.id = "summary-" + chapter.id;
    record.append(summary, notes(chapter, catalogue));
    archive.append(record);
  }
  if (!completed.length) {
    archive.append(node("p", "After each reading cycle, its book, discussion highlights and approved photographs will be collected here."));
    document.querySelector("#archive-status").textContent = "No chapters have been completed yet.";
  }
}

async function loadJournal() {
  if (location.protocol === "file:") {
    journalStatus.textContent = "Open the site through a local web server to load the reading journal.";
    return;
  }
  try {
    journalStatus.classList.add("loading");
    journalStatus.textContent = "Loading the reading journal…";
    const [chapters, books] = await Promise.all(["chapters", "books"].map(async name => {
      const response = await fetch(`data/${name}.json?v=v1.2.1-preview`);
      if (!response.ok) throw new Error(name);
      return response.json();
    }));
    renderJournal(chapters, books);
    journalStatus.textContent = chapters.length ? "" : "No chapters are available yet.";
  } catch {
    feature.hidden = true;
    journalStatus.textContent = "The reading journal couldn’t load. Please refresh to try again.";
    journey.textContent = "Reading journey unavailable.";
    archive.textContent = "Archive unavailable.";
  } finally {
    journalStatus.classList.remove("loading");
  }
}

loadJournal();
