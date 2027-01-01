import { withDetector } from "./engine.js";

chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
// Run HarfBuzz in the extension origin, independently of the site's WASM policy.
// The worker only detects spans. Alias state stays in the originating document.
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (
    sender.id !== chrome.runtime.id ||
    !sender.tab ||
    message?.type !== "detect" ||
    typeof message.text !== "string" ||
    message.text.length > 16000
  )
    return;
  withDetector((engine) => engine.inspect(message.text))
    .then(respond, () => respond(null));
  return true;
});
