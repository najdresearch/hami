(() => {
  const ports = new Set(),
    sessions = [];
  const highlight = "hami-protected";
  // Gemini also serves a layout with the reply and its toolbar as siblings.
  // Keep the prompt bubble and toolbar text outside the restored selection.
  const geminiBody =
    location.hostname === "gemini.google.com"
      ? ', section > :has(+ [data-testid="chat-response-action-bar"])'
      : "";
  const replySelector =
    '[data-message-author-role="assistant"], [data-message-role="assistant"], model-response, .font-claude-response, [role="log"] [role="article"], [data-hami-reply]' +
    geminiBody;
  let expires,
    engine,
    loading = false,
    last,
    path = location.pathname,
    timer,
    toast,
    hide,
    sequence = 0;
  function notice(text) {
    if (!toast?.isConnected) {
      toast = document.createElement("div");
      toast.style.cssText =
        "position:fixed;right:18px;bottom:18px;z-index:2147483647;pointer-events:none";
      const root = toast.attachShadow({ mode: "closed" });
      const label = document.createElement("div");
      label.setAttribute("role", "status");
      label.style.cssText =
        "all:initial;display:block;background:#123b32;color:#fff;font:500 14px/1.4 system-ui;box-shadow:0 6px 32px #0003;padding:12px 18px;border-radius:14px";
      root.append(label);
      document.documentElement.append(toast);
      toast.setLabel = (value) => (label.textContent = "Hami · " + value);
    }
    clearTimeout(hide);
    toast.setLabel(text);
    hide = setTimeout(() => toast.remove(), 3200);
  }
  function publish() {
    for (const port of ports)
      port.postMessage(
        last
          ? {
              blocked: last.blocked,
              count: last.count,
              draft: last.draft,
              reply: last.reply,
            }
          : {},
      );
  }
  function clear() {
    clearTimeout(expires);
    sequence++;
    loading = false;
    engine = undefined;
    for (const s of sessions) s.close();
    sessions.length = 0;
    last = null;
    CSS.highlights?.delete(highlight);
    publish();
  }
  const sites = new Map([
    ["chatgpt.com", ["/", /^\/(?:c|uc)\/[\w-]+$/]],
    ["claude.ai", ["/new", /^\/chat\/[\w-]+$/]],
    ["gemini.google.com", ["/app", /^\/app\/[\w-]+$/]],
  ]);
  const site = sites.get(location.hostname);
  function navigate() {
    if (location.pathname === path) return;
    // A first send can assign an ID without replacing the document.
    if (!site || path !== site[0] || !site[1].test(location.pathname)) clear();
    path = location.pathname;
  }
  chrome.runtime.onConnect.addListener((port) => {
    if (
      port.name !== "private-view" ||
      port.sender?.id !== chrome.runtime.id ||
      port.sender?.url !== chrome.runtime.getURL("panel.html")
    )
      return;
    ports.add(port);
    port.onDisconnect.addListener(() => ports.delete(port));
    port.onMessage.addListener((m) => {
      if (m.clear) clear();
    });
    navigate();
    publish();
  });
  addEventListener("pagehide", clear);
  addEventListener("popstate", navigate);
  window.navigation?.addEventListener("currententrychange", navigate);

  function refreshExpiry() {
    clearTimeout(expires);
    expires = setTimeout(clear, 30 * 60 * 1000);
  }
  function matches(text) {
    const hits = [];
    for (const s of sessions)
      for (const r of s.aliasRanges(text)) hits.push({ ...r, s });
    hits.sort((a, b) => a.start - b.start || b.end - a.end);
    const unique = [];
    for (const h of hits)
      if (!unique.length || unique.at(-1).end <= h.start) unique.push(h);
    return unique;
  }
  function parts(text, hits, restore = true) {
    const result = [];
    let cursor = 0;
    for (const { start, end, s } of hits) {
      const key = text.slice(start, end);
      result.push(text.slice(cursor, start), {
        value: restore ? s.restore(key) : key,
      });
      cursor = end;
    }
    result.push(text.slice(cursor));
    return result;
  }
  function editor(event) {
    for (const el of event.composedPath()) {
      if (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) {
        if (
          el instanceof HTMLInputElement &&
          !["text", "search", "email", "url", "tel"].includes(el.type)
        )
          return;
        if (!el.readOnly && !el.disabled) return el;
        return;
      }
      if (el instanceof HTMLElement && el.isContentEditable) {
        let root = el;
        while (root.parentElement?.isContentEditable) root = root.parentElement;
        return root;
      }
    }
  }
  function bookmark(el) {
    if (!el.isContentEditable)
      return [el.value, el.selectionStart, el.selectionEnd];
    const sel = getSelection();
    if (
      !sel.rangeCount ||
      !el.contains(sel.anchorNode) ||
      !el.contains(sel.focusNode)
    )
      return null;
    return [
      el.innerHTML,
      sel.anchorNode,
      sel.anchorOffset,
      sel.focusNode,
      sel.focusOffset,
    ];
  }
  function insert(el, text) {
    if (!el.isContentEditable && el.maxLength >= 0) {
      const replaced =
        el.selectionStart === null ? 0 : el.selectionEnd - el.selectionStart;
      if (el.value.length - replaced + text.length > el.maxLength)
        throw Error();
    }
    // Native editing keeps undo and framework input events on the protected text.
    if (!document.execCommand("insertText", false, text)) throw Error();
  }
  const stop = (e) => {
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  window.addEventListener(
    "paste",
    async (e) => {
      const el = editor(e);
      if (!el || !e.isTrusted) return;
      navigate();
      const value = e.clipboardData?.getData("text/plain");
      if (!value) return;
      stop(e);
      if (loading) return;
      if (value.length > 16000 || sessions.length >= 64)
        return notice("Paste blocked · Clear Hami or use a smaller selection");
      const marker = bookmark(el),
        ticket = ++sequence;
      loading = true;
      notice("Checking on this device…");
      let session;
      try {
        const [{ create }, spans] = await Promise.all([
          import(chrome.runtime.getURL("session.js")),
          chrome.runtime.sendMessage({ type: "detect", text: value }),
        ]);
        if (ticket !== sequence) return;
        if (spans?.blocked) {
          last = { blocked: true };
          publish();
          return notice("Paste blocked · Possible credential detected");
        }
        if (!Array.isArray(spans)) throw Error();
        engine ??= create();
        session = engine(value, spans);
        const wire = session.text;
        if (!wire && value) throw Error();
        const ranges = session.aliasRanges(wire);
        if (spans.some((m) => wire.includes(m.text))) throw Error();
        navigate();
        const current = bookmark(el);
        if (
          ticket !== sequence ||
          !el.isConnected ||
          !el.matches(":focus") ||
          !marker ||
          !current ||
          marker.some((x, i) => x !== current[i])
        )
          throw Error();
        insert(el, wire);
        if (ranges.length) sessions.push(session);
        else session.close();
        session = null;
        refreshExpiry();
        last = { draft: parts(wire, ranges, false), count: ranges.length };
        publish();
        schedule();
        notice(
          ranges.length
            ? ranges.length + " details spoofed · Review before sending"
            : "No matches · Check for missed details",
        );
      } catch {
        notice("Could not protect paste · Try again");
      } finally {
        session?.close();
        if (ticket === sequence) loading = false;
      }
    },
    true,
  );
  window.addEventListener(
    "keydown",
    (e) => {
      if (loading && e.key === "Enter") stop(e);
    },
    true,
  );
  window.addEventListener(
    "submit",
    (e) => {
      if (loading) stop(e);
    },
    true,
  );
  window.addEventListener(
    "click",
    (e) => {
      if (
        loading &&
        e
          .composedPath()
          .some(
            (el) =>
              el instanceof Element &&
              el.matches('button,[role="button"],input[type="submit"]'),
          )
      )
        stop(e);
    },
    true,
  );
  function restoredCopy(text) {
    const hits = matches(text);
    if (!hits.length) return;
    return parts(text, hits)
      .map((p) => (typeof p === "string" ? p : p.value))
      .join("");
  }
  // A site's writeText() bypasses the browser copy event. Handle only
  // trusted reply-button clicks with one unambiguous nearby answer.
  function replyBody(root) {
    if (root.matches('[data-message-role="assistant"]'))
      return root.querySelector("[data-assistant-markdown-root]") || root;
    if (root.matches("model-response"))
      return (
        root.querySelector("message-content, .model-response-text") || root
      );
    if (
      root.matches('[data-message-author-role="assistant"]') &&
      root.querySelectorAll(".markdown").length === 1
    )
      return root.querySelector(".markdown");
    return root;
  }
  function nativeCopy(e) {
    if (!e.isTrusted || !site || !sessions.length || loading) return;
    navigate();
    const button = e.target.closest?.('button,[role="button"]');
    if (
      !button ||
      button.closest(
        'pre,code,[data-message-author-role="user"],[data-message-role="user"],user-query',
      )
    )
      return;
    const label = (
      button.getAttribute("aria-label") ||
      button.title ||
      button.innerText ||
      ""
    ).trim();
    if (
      !button.matches(
        '[data-testid="copy-turn-action-button"],[data-testid="action-bar-copy"],[data-testid="response-copy-button"],[data-test-id="copy-button"]',
      ) &&
      !/^(copy( response| message| answer)?|نسخ( الرد| الرسالة| الإجابة)?)$/i.test(
        label,
      )
    )
      return;
    for (
      let parent = button.parentElement;
      parent && !parent.matches("body,main,html");
      parent = parent.parentElement
    ) {
      const replies = parent.matches(replySelector)
        ? [parent]
        : parent.querySelectorAll(replySelector);
      if (!replies.length) continue;
      if (replies.length !== 1) return;
      const root = replies[0];
      const body = replyBody(root);
      if (body.contains(button)) return;
      const value = restoredCopy(body.innerText);
      if (!value) return;
      stop(e);
      navigator.clipboard.writeText(value).then(
        () => notice("Original values copied"),
        () => notice("Copy failed · Select the reply and copy manually"),
      );
      return;
    }
  }
  window.addEventListener("click", nativeCopy, true);
  window.addEventListener(
    "copy",
    (e) => {
      navigate();
      if (!e.isTrusted || !sessions.length || !e.clipboardData) return;
      const el = editor(e);
      const text =
        el && !el.isContentEditable && el.selectionStart !== null
          ? el.value.slice(el.selectionStart, el.selectionEnd)
          : getSelection()?.toString();
      if (!text) return;
      const value = restoredCopy(text);
      if (!value) return;
      stop(e);
      e.clipboardData.setData("text/plain", value);
      notice("Original values copied");
    },
    true,
  );
  function scan() {
    timer = null;
    navigate();
    if (!sessions.length || !document.body) return;
    const ranges = [];
    let latest;
    const replies = [...document.querySelectorAll(replySelector)];
    const roots = replies.length
      ? replies.slice(-20)
      : [
          ...document.querySelectorAll(
            'article,main p,pre,[role="log"],[aria-live="polite"]',
          ),
        ].slice(-32);
    for (const root of [
      ...roots,
      ...[
        ...document.querySelectorAll(
          '[contenteditable="true"],[data-message-author-role="user"],[data-message-role="user"]',
        ),
      ].slice(-24),
    ]) {
      const body = replyBody(root);
      const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
      const nodes = [];
      let text = "";
      for (let n; (n = walker.nextNode()) && text.length < 64000; ) {
        if (!n.length || n.parentElement?.closest("style,script,noscript"))
          continue;
        const block = n.parentElement?.closest("p,li,pre,div,tr,h1,h2,h3");
        if (nodes.length && block !== nodes.at(-1).block) text += "\n";
        nodes.push({ n, at: text.length, block });
        text += n.data.slice(0, 64000 - text.length);
      }
      const hits = matches(text);
      if (hits.length && roots.includes(root) && !root.isContentEditable) {
        // Keep line breaks, bidi runs and hidden controls consistent with copy.
        const rendered = body.innerText;
        if (rendered && rendered.length <= 64000) {
          const visible = matches(rendered);
          if (visible.length) latest = parts(rendered, visible);
        }
      }
      let index = 0;
      for (const h of hits) {
        while (nodes[index + 1]?.at <= h.start) index++;
        const range = new Range();
        range.setStart(nodes[index].n, h.start - nodes[index].at);
        while (nodes[index + 1]?.at < h.end) index++;
        range.setEnd(nodes[index].n, h.end - nodes[index].at);
        ranges.push(range);
      }
    }
    if (typeof Highlight !== "undefined")
      CSS.highlights.set(highlight, new Highlight(...ranges));
    if (last) {
      const reply = latest ? JSON.stringify(latest) : "";
      if (last.signature !== reply) {
        last.reply = latest;
        last.signature = reply;
        publish();
      }
    }
  }
  function schedule() {
    if (sessions.length && !timer) timer = setTimeout(scan, 65);
  }
  new MutationObserver(schedule).observe(document, {
    childList: true,
    characterData: true,
    subtree: true,
  });
})();
