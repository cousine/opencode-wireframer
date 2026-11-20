import { convertToExcalidrawElements } from "@excalidraw/excalidraw";
import type { OrderedExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import { propagateLabelSemanticRefs, withSemanticRef } from "./semantic-ref";
import type { PocSceneOptions, SemanticRef } from "./types";

const WIREFRAME_FONT = 2; // Excalidraw "normal"/Helvetica family (FONT_FAMILY.Nunito is 1, Helvetica is 2)

/**
 * Builds the Milestone 0 proof-of-concept scene: a frame containing a header,
 * a button, a card, two grouped shapes and an arrow.
 *
 * Every object carries a `SemanticRef` in `customData`, which is the mechanic
 * the real wireframe adapter will rely on.
 */
export function buildPocScene(
  options: PocSceneOptions = {},
): OrderedExcalidrawElement[] {
  const artifactId = options.artifactId ?? "poc-artifact";
  const screenId = options.screenId ?? "poc-screen";
  const revisionId = options.revisionId ?? "rev-001";

  const ref = (id: string, primitive: string): SemanticRef => ({
    wireframeElementId: id,
    screenId,
    revisionId,
    role: "wireframe",
    primitive,
  });

  const frameId = "frame-poc-screen";
  const headerId = "poc-header";
  const buttonId = "poc-button";
  const cardId = "poc-card";
  const groupAId = "poc-group-action-a";
  const groupBId = "poc-group-action-b";
  const arrowId = "poc-arrow";

  const elements = convertToExcalidrawElements([
    {
      type: "frame",
      id: frameId,
      name: "PoC screen",
      x: 60,
      y: 60,
      width: 760,
      height: 520,
      children: [headerId, buttonId, cardId, groupAId, groupBId, arrowId],
      strokeColor: "#9ca3af",
      backgroundColor: "transparent",
      customData: withSemanticRef(ref(frameId, "frame")),
    },
    {
      type: "text",
      id: headerId,
      x: 100,
      y: 100,
      width: 320,
      height: 40,
      text: "API Keys",
      fontSize: 28,
      fontFamily: WIREFRAME_FONT,
      strokeColor: "#111827",
      customData: withSemanticRef(ref(headerId, "header")),
    },
    {
      type: "rectangle",
      id: buttonId,
      x: 100,
      y: 170,
      width: 180,
      height: 44,
      backgroundColor: "#e5e7eb",
      strokeColor: "#6b7280",
      roundness: { type: 3 },
      label: {
        text: "Create API Key",
        fontSize: 16,
        fontFamily: WIREFRAME_FONT,
        textAlign: "center",
        verticalAlign: "middle",
      },
      customData: withSemanticRef(ref(buttonId, "button")),
    },
    {
      type: "rectangle",
      id: cardId,
      x: 100,
      y: 250,
      width: 680,
      height: 200,
      backgroundColor: "#f9fafb",
      strokeColor: "#9ca3af",
      roundness: { type: 3 },
      label: {
        text: "Table placeholder",
        fontSize: 16,
        fontFamily: WIREFRAME_FONT,
        textAlign: "center",
        verticalAlign: "middle",
      },
      customData: withSemanticRef(ref(cardId, "table")),
    },
    {
      type: "rectangle",
      id: groupAId,
      x: 100,
      y: 470,
      width: 120,
      height: 40,
      backgroundColor: "#ffffff",
      strokeColor: "#6b7280",
      groupIds: ["poc-group-actions"],
      label: {
        text: "Edit",
        fontSize: 14,
        fontFamily: WIREFRAME_FONT,
        textAlign: "center",
        verticalAlign: "middle",
      },
      customData: withSemanticRef(ref(groupAId, "button")),
    },
    {
      type: "rectangle",
      id: groupBId,
      x: 240,
      y: 470,
      width: 120,
      height: 40,
      backgroundColor: "#ffffff",
      strokeColor: "#6b7280",
      groupIds: ["poc-group-actions"],
      label: {
        text: "Revoke",
        fontSize: 14,
        fontFamily: WIREFRAME_FONT,
        textAlign: "center",
        verticalAlign: "middle",
      },
      customData: withSemanticRef(ref(groupBId, "button")),
    },
    {
      type: "arrow",
      id: arrowId,
      x: 400,
      y: 192,
      width: 380,
      height: 0,
      strokeColor: "#111827",
      customData: withSemanticRef({
        wireframeElementId: arrowId,
        screenId,
        revisionId,
        role: "annotation",
        primitive: "arrow",
      }),
    },
  ]);

  return propagateLabelSemanticRefs(elements);
}
