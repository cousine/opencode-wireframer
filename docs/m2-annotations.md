# Milestone 2 — Review annotations and the OpenCode plugin

Verification record for the annotation domain, its board rendering and
persistence, and the OpenCode V2 plugin shell that turns notes into a revision
prompt.

## Goal

Close the loop between the reviewer and the agent:

```
semantic wireframe → annotations on the board → revision prompt → agent
```

Annotations must be first-class, revision-scoped data. They cannot live only as
canvas objects: the agent needs their text and targets without parsing a board.

## What shipped

| Package | Responsibility |
|---|---|
| `@wireframer/annotation-engine` | Annotation model, lifecycle, validation, deterministic prompt formatting |
| `@wireframer/board-adapter` | Annotation overlay rendering, `customData` identity, extraction and replacement |
| `@wireframer/core` | `annotations.json` per revision, validated and atomically written |
| `@wireframer/web-app` | Annotation panel, revision-prompt preview, resolve/reopen, resolve-to-board sync |
| `@wireframer/plugin` | OpenCode V2 plugin with `wireframe_status` and `wireframe_review` tools |

## Annotation model

An annotation is a review note on one revision:

```ts
interface Annotation {
  id: string;                 // ann-001, stable and independent of board ids
  kind: "pin" | "area";
  revisionId: string;
  target: {
    screenId: string;
    wireframeElementId?: string; // optional semantic element
  };
  rect: { x; y; width; height }; // board coordinates for the marker or area
  body: string;
  author?: string;
  createdAt: string;
  updatedAt?: string;
  status: "open" | "resolved";
  resolvedAt?: string;
}
```

`AnnotationDocument` binds annotations to one artifact and revision. The schema
enforces:

- ids match `ann-NNN` and are unique within the document;
- every annotation's `revisionId` matches the document;
- bodies are non-empty after trimming and at most 2000 characters;
- screen and element ids use the same safe pattern as the semantic document;
- resolved notes carry `resolvedAt`, open notes do not.

Lifecycle helpers (`addAnnotation`, `resolveAnnotation`, `reopenAnnotation`,
`updateAnnotationBody`) return new validated documents and reject unknown ids.
`nextAnnotationId` continues the sequence without reusing ids.

## Board overlay

`renderAnnotations()` produces Excalidraw objects; `replaceBoardAnnotations()`
swaps the annotation layer while leaving wireframe objects untouched.

| Part | Board objects |
|---|---|
| pin | numbered ellipse, number text, white comment bubble, wrapped body text |
| area | dashed rectangle, numbered ellipse, number text, bubble, wrapped body |
| resolved | muted marker and body colours |

Every object carries `customData.wireframerAnnotation` with the annotation id,
revision, screen, status and the full annotation. This is what makes the board
self-describing: `extractAnnotations()` recovers notes from a board without the
sidecar file, and deduplicates objects that share an annotation.

Design choices:

- **Colour only for annotations.** Wireframes stay grayscale; review notes use a
  single amber accent, muted when resolved.
- **Readable bubbles.** Long notes are wrapped on word boundaries and placed on
  a white bubble so they stay legible over wireframe content without changing
  the wireframe itself.
- **Centered badge numbers.** Excalidraw ignores `textAlign` for standalone
  text, so the number keeps its natural width and previously sat at the left
  edge of the marker. `renderAnnotations()` now centers each number from its
  measured text box inside the badge after element creation.
- **Annotations are not wireframe objects.** They never appear in the semantic
  id mapping and never borrow semantic ids.
- **Review locking protects the wireframe only.** Locking sets `locked` on
  wireframe objects; annotation objects stay unlocked so reviewers can
  reposition their own notes.

## Revision prompt

`formatAnnotationsForPrompt()` is the contract with the agent. It:

- starts with `## Wireframe review — <artifactId> @ <revisionId>`;
- groups open notes by screen in document order, then by annotation id;
- names the targeted element and its primitive from the semantic document;
- includes pin coordinates and area dimensions;
- reports how many resolved notes were omitted;
- preserves multi-line bodies with indentation;
- produces identical output for the same annotation set, regardless of array
  order.

Example:

```md
## Wireframe review — settings-api-keys @ rev-001

1 annotation to address.
1 resolved annotation omitted.

### Screen "API Keys" (`api-keys`)

1. `ann-001` · pin · at (132, 296) · on element `create-key` (button)
   The button should say "Add key" instead of "Create API Key".
```

## Persistence

Each revision now stores four files:

```
revisions/rev-001/
  document.json
  board.json
  mapping.json
  annotations.json
```

`ArtifactStore.saveAnnotations()` validates that the annotation document belongs
to the requested artifact and revision, then writes it atomically. Annotations
are the one mutable part of a revision: reviewers add and resolve notes while
the revision is under review. The document, board and mapping remain immutable,
and a new revision always starts with an empty annotation set.

## OpenCode plugin

Verified against the installed OpenCode `2.3.0` and `@opencode/plugin` `2.3.2`
types, not from memory:

- Plugins are defined with `Plugin.define({ id, setup })` from
  `@opencode/plugin`.
- Tools are registered through `ctx.tool.transform(editor => editor.add(...))`
  and grouped with `editor.namespace(...)`.
- Promise tool executors return `{ content, metadata }` and receive an
  `AbortSignal` in their context.

The plugin registers the `wireframe` namespace with two tools:

| Tool | Behaviour |
|---|---|
| `wireframe_status` | Lists artifacts with current revision, open/resolved annotation counts and approval state |
| `wireframe_review` | Returns the revision prompt for an artifact revision, with counts and approval metadata |

The store root is `ctx.location.directory/.opencode/wireframes`. Tool handlers
are pure functions over `ArtifactStore`, so they are unit tested without an
OpenCode server.

### Why the server does not render boards

Excalidraw measures text through a canvas and expects a DOM. Rendering boards
inside the OpenCode server would require jsdom and canvas shims in every
session. The boundary is deliberate:

- the server owns semantic documents, annotations, revisions and prompts;
- the browser workspace owns Excalidraw rendering and visual edits;
- both sides meet through the artifact layout.

Load the plugin from a workspace with:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["./packages/plugin"]
}
```

## Verification results

| Check | Result |
|---|---|
| `bun run typecheck:all` | pass |
| `bun run test` | 81 tests across 17 files |
| `bun run build` | pass |
| `bun run test:browser` | 1 Playwright test passes |
| Browser flow | fixture → annotations panel → open prompt → resolve → prompt shrinks → save → lock → restore |
| Live plugin check | `opencode.json` loaded the plugin; `wireframe_status` and `wireframe_review` returned the seeded annotations in this repository |
| Visual check | numbered pin with comment bubble on the desktop action row; dashed area over the mobile table |

Screenshots were inspection-only and are not committed.

## Deliberate limitations

- The workspace seeds two demo annotations; notes created in the browser are not
  yet written to `ArtifactStore` (that wiring arrives with the revision flow).
- Annotations can be moved in Excalidraw, but the workspace does not yet read
  the moved position back into the annotation document. Resolution state lives
  in the workspace until persistence is wired.
- The plugin exposes read tools only; generate, revise and approve tools are
  Milestone 3.
- Selecting an annotation on the canvas does not yet focus it in the panel.

## Next milestone

Milestone 3 — generate, revise and approve end to end: plugin tools that create
documents and revisions, workspace persistence through the store, revision
diffs, explicit approval per revision, and approval invalidation when a new
revision is created.
