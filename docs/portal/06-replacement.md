---
title: Replacement and restoration
group: Guides
slug: replacement
---
Use a reversible request when a reply needs to refer back to the same person. The mapping belongs to that request.

## Prepare the prompt

Use `request = hami.replace(text)` for realistic aliases. For opaque references use `hami.prepare(text)`. Inspect `request.text` before passing it to an assistant. Keep the original message and mapping in your application.

## Restore a reply

Pass the assistant’s reply to `request.restore(reply)` on the same request. A shortened name or altered email may remain unchanged. Verify who is being asked to do what, even if every alias was restored.

Follow the complete [Python example](/hami/python/#restore-a-reply) or [JavaScript example](/hami/javascript/#restore-a-reply). Python’s context manager closes the request on exit. In JavaScript, call `request.close()` in a `finally` block.

Hami generates aliases automatically. See [Advanced configuration](/hami/configuration/#alias-lifetime) for repeatable tests.
