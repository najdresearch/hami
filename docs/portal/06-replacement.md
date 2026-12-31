---
title: Replacement and restoration
group: Guides
slug: replacement
---
Use a reversible request when a reply needs to refer back to the same person. The mapping belongs to that request.

## Prepare the prompt

The default mode uses opaque references. Choose `spoof` for realistic aliases. Inspect `request.text` before passing it to an assistant. Keep the original message and mapping in your application.

## Restore a reply

Pass the assistant’s reply to `request.restore(reply)` on the same request. A shortened name or altered email may remain unchanged. Verify who is being asked to do what, even if every alias was restored.

Follow the complete [Python example](/hami/python/#restore-a-reply) or [JavaScript example](/hami/javascript/#restore-a-reply). Python’s context manager closes the request on exit. In JavaScript, call `request.close()` in a `finally` block.

## Configuration

The quickstart fixes each alias pool to one fictional value for reproducible output. Real workloads need enough distinct aliases for all the people and addresses in a request. Use separate SDK instances across tenants. If preparation fails, stop and ask for review.

See [alias lifetime](/hami/reference/#alias-lifetime) for the difference between request mappings and instance mappings.
