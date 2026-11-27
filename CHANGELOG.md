# Changelog

Notable changes, newest first. This project follows
[Semantic Versioning](https://semver.org).

## 0.1.0

First public release.

- OpenCode plugin with a review loop: capture, propose, annotate, approve,
  implement, complete.
- Editable Excalidraw workspace hosted by the plugin, with a semantic mapping
  tree and grayscale board.
- Pins, areas and multi-select notes with threaded replies, inline edit,
  resolve and delete.
- Semantic revisions diffed by stable element id, with baselines captured from
  the existing UI.
- Review submission to the creating agent session, or saved for the next
  `wireframe_review` when the session is gone.
- Approval gating: unapproved or unrendered revisions cannot be implemented.
- Live reload of the workspace when the agent publishes a revision.
- Auto-invoked `wireframe-review` skill and `/wireframe` command.
- Loopback-only workspace server with Host, origin and content-type guards.
- Published package ships its built workspace, so no separate build is needed
  after install.
