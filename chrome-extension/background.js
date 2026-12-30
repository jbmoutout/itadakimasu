/**
 * Imports every new bookmark in the MIAM folder.
 *
 * Bookmark events only schedule a sync; the sync compares the folder with
 * `items` (what we've already dealt with), so nothing is lost if Chrome was
 * closed, offline, or the bookmark came from a phone.
 *
 * chrome.storage.local:
 *   token  the session JWT
 *   userId, startedAt  whose items these are, and when auto-import began for them
 *   items  { [url]: { title, dateAdded, status, attempts } }, status being:
 *            older    in MIAM before auto-import started; imported on request
 *            pending  to import
 *            done     in the library
 *            partial  in the library without ingredients (page unreadable)
 *            failed   gave up after MAX_ATTEMPTS
 *            ignored  dismissed in the popup
 *   page:<url>  the page as captured from its tab, until it's imported
 */
const API_URL = "https://itadakimasu.vercel.app/api";
const FOLDER = "miam";
const SYNC_DELAY_MINUTES = 0.5; // time to pick the folder in Chrome's bookmark bubble
const SYNC_EVERY_MINUTES = 30;
const MAX_ATTEMPTS = 5;
const TAB_TIMEOUT_MS = 5000;
const MAX_PAGE_CHARS = 1_500_000; // Vercel refuses request bodies over 4.5 MB

// --- Triggers ---------------------------------------------------------------

chrome.runtime.onInstalled.addListener(start);
chrome.runtime.onStartup.addListener(start);

function start() {
  chrome.alarms.create("periodic", { periodInMinutes: SYNC_EVERY_MINUTES });
  sync();
}

chrome.bookmarks.onCreated.addListener(onBookmark);
chrome.bookmarks.onMoved.addListener(onBookmark);

async function onBookmark(id) {
  chrome.alarms.create("sync", { delayInMinutes: SYNC_DELAY_MINUTES });
  // Read the page now, while it's most likely still open.
  const [bookmark] = await chrome.bookmarks.get(id).catch(() => []);
  if (!bookmark?.url || !(await folderBookmarks()).has(bookmark.url)) return;
  const html = await pageFromTab(bookmark.url);
  if (html) await chrome.storage.local.set({ [`page:${bookmark.url}`]: html });
}

chrome.alarms.onAlarm.addListener(() => sync());

// From the popup: { type: "sync" } | { type: "import" | "ignore", urls }
chrome.runtime.onMessage.addListener((message) => {
  if (message.type === "sync") sync();
  if (message.type === "import") mark(message.urls, "pending").then(sync);
  if (message.type === "ignore") mark(message.urls, "ignored");
});

// --- Sync -------------------------------------------------------------------

let running = null;
let again = false;

/** One sync at a time; a request during a sync runs one more after it. */
function sync() {
  if (running) {
    again = true;
    return running;
  }
  running = runSync()
    .catch((error) => console.warn("Sync stopped, will retry:", error))
    .finally(async () => {
      running = null;
      await updateBadge();
      if (again) {
        again = false;
        sync();
      }
    });
  return running;
}

async function runSync() {
  const { token } = await chrome.storage.local.get("token");
  if (!token) return;
  await useAccount(token);
  await addNewBookmarks(token);
  await dropUnneededPages();

  const failedNow = new Set(); // retried by the next alarm, not in this loop
  for (;;) {
    // Re-read each time: the popup may have added or ignored some meanwhile.
    const { items = {} } = await chrome.storage.local.get("items");
    const next = Object.entries(items).find(
      ([url, item]) => item.status === "pending" && !failedNow.has(url),
    );
    if (!next) return;
    const [url, item] = next;
    try {
      const status = await importBookmark(token, url, item.title);
      await updateItem(url, { status, attempts: 0 });
    } catch (error) {
      if (!(error instanceof ServerError)) throw error; // offline or signed out
      const attempts = (item.attempts ?? 0) + 1;
      await updateItem(url, { attempts, status: attempts >= MAX_ATTEMPTS ? "failed" : "pending" });
      failedNow.add(url);
    }
  }
}

/** `items` is what one account has: start over when another one signs in. */
async function useAccount(token) {
  const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
  const { userId } = JSON.parse(atob(payload));
  const stored = await chrome.storage.local.get(["userId", "startedAt"]);
  if (stored.userId === userId && stored.startedAt) return;
  if (stored.userId !== undefined && stored.userId !== userId) {
    await chrome.storage.local.remove("items");
  }
  await chrome.storage.local.set({ userId, startedAt: Date.now() });
}

/** Every bookmark in MIAM (and its subfolders), by URL. */
async function folderBookmarks() {
  const found = new Map();
  const collect = (node) => {
    if (/^https?:/.test(node.url ?? "")) {
      const dateAdded = Math.max(node.dateAdded ?? 0, found.get(node.url)?.dateAdded ?? 0);
      found.set(node.url, { title: node.title, dateAdded });
    }
    node.children?.forEach(collect);
  };
  for (const node of await chrome.bookmarks.search({ query: FOLDER })) {
    if (node.url || node.title.trim().toLowerCase() !== FOLDER) continue;
    (await chrome.bookmarks.getSubTree(node.id)).forEach(collect);
  }
  return found;
}

async function addNewBookmarks(token) {
  const bookmarks = await folderBookmarks();
  const { items: stored, startedAt } = await chrome.storage.local.get(["items", "startedAt"]);
  // No folder yet, or Chrome hasn't synced it: don't take that for the first run.
  if (!stored && bookmarks.size === 0) return;

  // First run: what's already in MIAM isn't imported unasked, since some of
  // it may have been deleted from the library on purpose.
  let missingAtStart = new Set();
  if (!stored) {
    const { missing } = await api(token, "/import-recipe/missing", {
      urls: Array.from(bookmarks.keys()),
    });
    missingAtStart = new Set(missing);
  }

  await changeItems((items) => {
    for (const [url, { title, dateAdded }] of bookmarks) {
      // Bookmarked again later: the user wants it (back).
      if (items[url] && dateAdded <= items[url].dateAdded) continue;
      const status =
        stored || dateAdded > startedAt ? "pending" : missingAtStart.has(url) ? "older" : "done";
      items[url] = { title, dateAdded, status, attempts: 0 };
    }
  });
}

/**
 * Captured pages are only useful until their bookmark is imported. One with
 * no item yet was bookmarked during this sync: the next one needs it.
 */
async function dropUnneededPages() {
  const { items = {}, ...rest } = await chrome.storage.local.get(null);
  const unneeded = Object.keys(rest).filter((key) => {
    const item = key.startsWith("page:") && items[key.slice(5)];
    return item && item.status !== "pending";
  });
  await chrome.storage.local.remove(unneeded);
}

async function importBookmark(token, url, title) {
  const stored = (await chrome.storage.local.get(`page:${url}`))[`page:${url}`];
  const html = (await pageFromTab(url)) ?? stored;
  const pages = new Map(html ? [[withoutHash(url), html]] : []);

  // The server may ask for the page, then for the article behind a print view.
  for (let round = 0, final = false; ; round++) {
    const result = await api(token, "/import-recipe", {
      url,
      title,
      pages: Array.from(pages, ([url, html]) => ({ url, html })),
      final,
    });
    if (result.status !== "needs-pages") {
      return result.status === "saved-without-ingredients" ? "partial" : "done";
    }
    if (final) throw new ServerError("Asked for pages after the final request");
    const read = await Promise.all(result.urls.map(readPage));
    // Replaces a copy the server couldn't use, such as a captured bot check.
    for (const page of read.filter(Boolean)) pages.set(withoutHash(page.url), page.html);
    final = round > 0 || !read.some(Boolean);
  }
}

// --- Reading pages ----------------------------------------------------------

const withoutHash = (url) => url.replace(/#.*$/, "");

/** Drop what the server never reads, to keep the request small. */
function slim(html) {
  const slimmed = html
    .replace(/<script\b(?![^>]*ld\+json)[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[\s\S]*?<\/style>/gi, "")
    .replace(/<svg\b[\s\S]*?<\/svg>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "");
  return slimmed.length <= MAX_PAGE_CHARS ? slimmed : null;
}

async function pageFromTab(url) {
  const tabs = await chrome.tabs.query({});
  const tab = tabs.find((t) => t.url && withoutHash(t.url) === withoutHash(url));
  if (!tab) return null;
  try {
    const injected = await Promise.race([
      chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => document.documentElement.outerHTML,
      }),
      // A tab Chrome has frozen may never answer.
      new Promise((resolve) => setTimeout(resolve, TAB_TIMEOUT_MS, null)),
    ]);
    const html = injected?.[0]?.result;
    return html ? slim(html) : null;
  } catch {
    return null; // tab closed, or a page extensions can't read
  }
}

/** The page from its tab if it's open, otherwise loaded by Chrome in the background. */
async function readPage(url) {
  let html = await pageFromTab(url);
  if (!html) {
    try {
      const response = await fetch(url, {
        credentials: "include",
        signal: AbortSignal.timeout(20_000),
      });
      html = response.ok ? slim(await response.text()) : null;
    } catch {
      html = null;
    }
  }
  return html ? { url, html } : null;
}

// --- API and state ----------------------------------------------------------

class ServerError extends Error {}

async function api(token, path, body) {
  const response = await fetch(`${API_URL}${path}`, {
    method: "POST",
    // The server prefers the web app's session cookie, which may be another account.
    credentials: "omit",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  if (response.status === 401) {
    await chrome.storage.local.remove("token");
    throw new Error("Signed out");
  }
  if (!response.ok) throw new ServerError(`${path} answered ${response.status}`);
  return response.json();
}

let writes = Promise.resolve();

/** Read-modify-write of `items`, one at a time so updates don't overwrite each other. */
function changeItems(change) {
  const write = writes.then(async () => {
    const { items = {} } = await chrome.storage.local.get("items");
    change(items);
    await chrome.storage.local.set({ items });
  });
  writes = write.catch(() => {});
  return write;
}

function updateItem(url, fields) {
  return changeItems((items) => {
    items[url] = { ...items[url], ...fields };
  });
}

async function mark(urls, status) {
  await changeItems((items) => {
    for (const url of urls) if (items[url]) items[url] = { ...items[url], status, attempts: 0 };
  });
  await updateBadge();
}

/** "!" when signed out, otherwise how many new imports need a look. */
async function updateBadge() {
  const { token, items = {} } = await chrome.storage.local.get(["token", "items"]);
  const problems = Object.values(items).filter((i) => /^(partial|failed)$/.test(i.status)).length;
  await chrome.action.setBadgeBackgroundColor({ color: "#b45309" });
  await chrome.action.setBadgeText({ text: !token ? "!" : problems ? String(problems) : "" });
}
