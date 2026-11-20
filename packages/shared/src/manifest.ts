import { z } from "zod";

export const REVISION_ID_PATTERN = /^rev-\d{3,}$/;

export function isRevisionId(value: string): boolean {
  return REVISION_ID_PATTERN.test(value);
}

export interface RevisionEntry {
  id: string;
  createdAt: string;
  /** Path relative to the artifact directory. */
  semanticFile: string;
  /** Path relative to the artifact directory. */
  boardFile: string;
  /** Path relative to the artifact directory. */
  mappingFile: string;
  /** Path relative to the artifact directory. Reviews are stored per revision. */
  annotationsFile: string;
}

export interface ApprovalRecord {
  revisionId: string;
  approvedAt: string;
  approvedBy?: string;
}

export interface ArtifactManifest {
  schemaVersion: 1;
  artifactId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  currentRevision: string;
  revisions: RevisionEntry[];
  approvals: ApprovalRecord[];
}

export const RevisionEntrySchema: z.ZodType<RevisionEntry> = z.object({
  id: z.string().regex(REVISION_ID_PATTERN),
  createdAt: z.string(),
  semanticFile: z.string(),
  boardFile: z.string(),
  mappingFile: z.string(),
  annotationsFile: z.string(),
});

export const ApprovalRecordSchema: z.ZodType<ApprovalRecord> = z.object({
  revisionId: z.string().regex(REVISION_ID_PATTERN),
  approvedAt: z.string(),
  approvedBy: z.string().optional(),
});

export const ArtifactManifestSchema: z.ZodType<ArtifactManifest> = z.object({
  schemaVersion: z.literal(1),
  artifactId: z.string().min(1).max(120),
  title: z.string().min(1).max(200),
  createdAt: z.string(),
  updatedAt: z.string(),
  currentRevision: z.string().regex(REVISION_ID_PATTERN),
  revisions: z.array(RevisionEntrySchema).min(1),
  approvals: z.array(ApprovalRecordSchema),
});

export function parseArtifactManifest(input: unknown): ArtifactManifest {
  return ArtifactManifestSchema.parse(input);
}
