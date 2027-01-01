const $ = (id) => document.getElementById(id);
let port,
  epoch = 0;
function render({ blocked, draft, reply, count = 0 } = {}) {
  $("empty").hidden = !!draft;
  $("draft").hidden = !draft;
  $("result").hidden = !reply;
  $("state").textContent = blocked
    ? "Paste blocked · Possible credential"
    : draft && !count
      ? "No matches · Check for missed details"
      : draft
        ? count +
          (count === 1 ? " replacement" : " replacements") +
          " · On this page"
        : "Ready · On device";
  for (const [id, data] of [
    ["sent", draft],
    ["reply", reply],
  ]) {
    const node = $(id);
    node.replaceChildren();
    for (const part of data || []) {
      if (typeof part === "string") node.append(part);
      else {
        const m = document.createElement("mark");
        m.textContent = part.value;
        node.append(m);
      }
    }
  }
}
async function connect() {
  const id = ++epoch;
  port?.disconnect();
  render();
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (id !== epoch || !tab) return;
  port = chrome.tabs.connect(tab.id, { name: "private-view", frameId: 0 });
  port.onMessage.addListener((data) => {
    if (id === epoch) render(data);
  });
  port.onDisconnect.addListener(() => {
    void chrome.runtime.lastError;
    if (id === epoch) {
      render();
      $("state").textContent = "Open a supported web page";
    }
  });
}
chrome.tabs.onActivated.addListener(connect);
chrome.tabs.onUpdated.addListener((_, change, tab) => {
  if (change.status === "complete" && tab.active) connect();
});
$("clear").onclick = () => {
  port?.postMessage({ clear: true });
  render();
};
$("copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText($("reply").textContent);
    $("state").textContent = "Restored text copied";
  } catch {
    $("state").textContent = "Select the text to copy manually";
  }
};
connect();
