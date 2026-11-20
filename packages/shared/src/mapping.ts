import { z } from "zod";

/**
 * Mapping between semantic wireframe ids and the Excalidraw objects that
 * implement them for one revision.
 *
 * The mapping is derived from element `customData` and is always regenerated
 * from a board, never hand-edited. It exists so downstream tooling (reviews,
 * annotations, revision diffs) can resolve objects without understanding
 * Excalidraw internals.
 */
export interface SemanticObjectMappingEntry {
  semanticId: string;
  screenId: string;
  primitive: string;
  /** Excalidraw object ids that render the semantic element. */
  objectIds: string[];
}

export interface SemanticObjectMappingScreen {
  screenId: string;
  frameObjectId: string;
}

export interface SemanticObjectMapping {
  schemaVersion: 1;
  artifactId: string;
  revisionId: string;
  generatedAt: string;
  screens: SemanticObjectMappingScreen[];
  entries: SemanticObjectMappingEntry[];
}

export const SemanticObjectMappingEntrySchema: z.ZodType<SemanticObjectMappingEntry> =
  z.object({
    semanticId: z.string().min(1),
    screenId: z.string().min(1),
    primitive: z.string().min(1),
    objectIds: z.array(z.string().min(1)).min(1),
  });

export const SemanticObjectMappingSchema: z.ZodType<SemanticObjectMapping> =
  z.object({
    schemaVersion: z.literal(1),
    artifactId: z.string().min(1),
    revisionId: z.string().min(1),
    generatedAt: z.string().min(1),
    screens: z.array(
      z.object({
        screenId: z.string().min(1),
        frameObjectId: z.string().min(1),
      }),
    ),
    entries: z.array(SemanticObjectMappingEntrySchema),
  });

export function parseSemanticObjectMapping(input: unknown): SemanticObjectMapping {
  return SemanticObjectMappingSchema.parse(input);
}

export function serializeSemanticObjectMapping(
  mapping: SemanticObjectMapping,
): string {
  return JSON.stringify(SemanticObjectMappingSchema.parse(mapping), null, 2);
}
