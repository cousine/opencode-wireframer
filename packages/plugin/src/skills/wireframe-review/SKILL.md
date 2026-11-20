---
name: wireframe-review
description: Use when a request or plan involves visual or UI changes. Capture the existing screen, propose the change as a wireframe revision, and have the user review it before implementing.
---

# Wireframe review

Use the `wireframe` tools whenever a task changes how a screen looks or is
structured: new UI, layout changes, new components, copy/label changes, states
or empty screens. Skip them for pure backend, data or logic changes.

## Workflow

1. **Check existing artifacts, then capture the existing UI** when needed.
   Call `wireframe_status` first to list the artifacts that already exist. If
   one already models the screen, reuse it instead of creating a duplicate. Only
   call `wireframe_capture` when the artifact does not exist yet or the code
   changed since its last baseline; read the relevant components and capture
   the screen as it is now.
2. **Propose the change** by calling `wireframe_revise` with the updated
   document. The revision is created on top of the baseline, so the diff shows
   exactly what will change.
3. **Open the review board**: call `wireframe_workspace` and give the user the
   URL. Do not implement before the revision is approved.
4. **Wait for review.** The user annotates the board; call `wireframe_review`
   to read the notes, address them with another `wireframe_revise`, and let the
   user approve the current revision. If you need to point something out or ask
   a question, call `wireframe_feedback` instead of a revision; its blue notes
   are for the reviewer and do not count as review annotations.
5. **Implement only after approval**: call `wireframe_implement`; it returns the
   approved document path and, for a baseline-based proposal, the change set to
   implement. Do not apply unreviewed visual changes.
6. **Mark the built revision**: after the change is implemented and verified,
   call `wireframe_complete` with the artifact and revision. This records the
   revision as `current-ui`, so the board does not drift from the running app.

## Capture rules

- Always check `wireframe_status` before `wireframe_capture`. Reuse the
  artifact that already models the screen; do not create a second artifact or
  a redundant baseline for an unchanged screen.
- Model only what you can see in the code. Do not invent sections.
- Scope the document to the screen(s) being changed, not the whole app.
- Use the same screen ids and stable element ids across revisions, so diffs and
  annotations stay attached. Only add or remove ids when the structure changes.
- Put uncertainty in the screen `notes` and mention it in your reply; the human
  confirms the capture on the board.
- Keep the design grayscale. Wireframes communicate structure, not final colour.

## Component mapping

| Code | Primitive |
|---|---|
| page title / `h1`–`h3` | `header` (`level`) |
| paragraph / helper text | `text` (`muted` for secondary) |
| `Button` | `button` (`variant`) |
| `Input` / search field | `input` |
| `Select` / dropdown | `select` (`searchable: true` when it filters options) |
| `Checkbox` | `checkbox` |
| `Table` / data grid | `table` (`columns`, `rows`) |
| `Card` / panel | `card` (`title`, children) |
| sidebar / nav links | `navigation` |
| avatar | `avatar` |
| separator | `divider` |
| icon-only control | `icon` |
| hover help | `tooltip` |
| image / illustration | `image` |
| dialog / tabs / unmodelled group | `container` with a `label` describing it |
| layout (`flex`, grid, stack) | `column` / `row` with `gap`, `padding`, `align` |

Use `responsive.fullWidthBelow` for elements that stretch on narrow viewports
and `responsive.hideBelow` for elements hidden on mobile.

## Document shape

```json
{
  "schemaVersion": 1,
  "id": "settings-api-keys",
  "title": "API Key Management",
  "screens": [
    {
      "id": "api-keys",
      "title": "API Keys",
      "viewport": { "width": 1280, "height": 900, "device": "desktop" },
      "layout": {
        "type": "column",
        "padding": 32,
        "gap": 20,
        "children": [
          { "id": "page-header", "type": "header", "title": "API Keys", "level": 1 },
          { "id": "create-key", "type": "button", "label": "Create API Key" }
        ]
      }
    }
  ]
}
```

Ids must be unique across the document and stable between revisions. Use the
reference fixture (`packages/shared/src/fixtures.ts`) as a complete example.

## Agent feedback

Use `wireframe_feedback` to talk to the reviewer on the board:

- `add` attaches a pin or area note to semantic element ids. It needs a
  rendered board; call `wireframe_workspace` first if the board is pending.
- `list` shows the agent-authored notes and their status.
- `resolve` closes one when it has been answered.

Feedback is stored with `source: "agent"`, rendered blue, and excluded from
reviewer counts, the revision prompt, approval and implementation. Use it for
questions and clarifications; put requested changes in a normal revision.

## Build status

- `current` is the newest revision. `current-ui` is the revision the running app
  actually implements; they can differ while a new proposal waits to be built.
- Call `wireframe_complete` only after the approved revision has been applied
  and verified. Never mark a revision just because it was approved or because
  the build was requested.
- If the UI changes outside the wireframe loop, capture the new screen as a new
  baseline before proposing further changes.
- The reviewer's Build action is disabled while your session is `working`,
  and once the revision is already `current-ui`. Finish the current run (or
  mark the revision complete) before expecting a build to start; do not ask for
  a rebuild when the UI already implements that revision.

## Approval rules

- Only proposal revisions can be approved; a baseline is a capture for
  comparison.
- Approval is per revision. A new revision invalidates the previous approval.
- `wireframe_implement` refuses revisions with open annotations or without
  approval. Resolve notes or revise instead of bypassing the gate.
