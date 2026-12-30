// Sign-in and a view of what background.js is doing (see its header for `items`).
const API_URL = "https://itadakimasu.vercel.app/api";
const $ = (id) => document.getElementById(id);
const send = (message) => chrome.runtime.sendMessage(message).catch(() => {});

let olderUrls = [];

function row(url, title, actions) {
  const li = document.createElement("li");
  const link = document.createElement("a");
  link.href = url;
  link.target = "_blank";
  link.textContent = title || url;
  link.title = title || url;
  li.append(link);
  for (const [label, type] of actions) {
    const button = document.createElement("button");
    button.textContent = label;
    button.setAttribute("aria-label", `${label} ${title || url}`);
    button.addEventListener("click", () => {
      li.querySelectorAll("button").forEach((b) => (b.disabled = true));
      send({ type, urls: [url] });
    });
    li.append(button);
  }
  return li;
}

function showList(id, entries, actions) {
  $(id).hidden = entries.length === 0;
  $(id)
    .querySelector("ul")
    .replaceChildren(...entries.map(([url, item]) => row(url, item.title, actions)));
}

async function render() {
  const { token, items } = await chrome.storage.local.get(["token", "items"]);
  $("login").hidden = Boolean(token);
  $("status").hidden = !token;
  if (!token) return;

  const newestFirst = Object.entries(items ?? {}).sort(([, a], [, b]) => b.dateAdded - a.dateAdded);
  const having = (...statuses) => newestFirst.filter(([, i]) => statuses.includes(i.status));
  const pending = having("pending");
  const saved = having("done", "partial").length;

  $("summary").textContent = !items
    ? "Looking for bookmarks in a folder named MIAM…"
    : pending.length > 0
      ? `Importing ${pending.length} ${pending.length === 1 ? "recipe" : "recipes"}…`
      : `${saved} in your library. New ones are added automatically.`;

  const older = having("older");
  olderUrls = older.map(([url]) => url);
  showList("problems", having("partial", "failed"), [
    ["Retry", "import"],
    ["Ignore", "ignore"],
  ]);
  showList("older", older, [
    ["Import", "import"],
    ["Ignore", "ignore"],
  ]);
}

$("importAll").addEventListener("click", () => send({ type: "import", urls: olderUrls }));
$("signOut").addEventListener("click", async () => {
  await chrome.storage.local.remove("token");
  send({ type: "sync" });
});

$("loginForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  $("loginButton").disabled = true;
  $("loginError").textContent = "";
  try {
    const response = await fetch(`${API_URL}/auth/login`, {
      method: "POST",
      credentials: "omit", // don't touch the web app's own session
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: $("email").value, password: $("password").value }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.token) throw new Error(data.error || "Couldn’t sign in. Try again.");
    await chrome.storage.local.set({ token: data.token });
    $("loginForm").reset();
    send({ type: "sync" });
  } catch (error) {
    $("loginError").textContent = error.message;
  } finally {
    $("loginButton").disabled = false;
  }
});

chrome.storage.onChanged.addListener(render);
render();
send({ type: "sync" });
