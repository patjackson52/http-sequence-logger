/** Public ESM API. The event and interchange schemas remain authoritative. */
export interface SessionIdentity {
  namespace: string;
  id: string;
}

export interface CaptureEvent {
  schema_version: '1.3';
  event_type: 'session.started' | 'session.ended' | 'operation.started' | 'operation.ended'
    | 'http.request.started' | 'http.response.headers' | 'http.body.captured' | 'http.ended'
    | 'http.trailers' | 'http.metrics' | 'capture.gap' | 'log.message';
  event_id: string;
  session_namespace: string;
  session_id: string;
  recording_id: string;
  sequence: number;
  timestamp: string;
  monotonic_ns: string;
  context?: {
    trace_id: string;
    span_id: string;
    parent_span_id: string | null;
    parent_scope: 'none' | 'local' | 'remote';
  };
  data: Record<string, unknown>;
  extensions?: Record<string, unknown>;
}

export interface SequenceDocument {
  format: 'http-sequence';
  schema_version: '1.0';
  session: SessionIdentity;
  events: readonly CaptureEvent[];
}

export interface SequenceValidation {
  valid: true;
  errors: string[];
  warnings: string[];
  events: CaptureEvent[];
  summary: {
    sessions: number;
    recordings: number;
    events: number;
    duplicate_events: number;
    requests: number;
    handler_calls: number;
    unfinished_handler_calls: number;
    unknown_handler_outcomes: number;
    failed_requests: number;
    cancelled_requests: number;
    unknown_outcomes: number;
    unfinished_requests: number;
    origins: string[];
  };
}

export interface NodeMatch {
  primary: string;
  secondary: string;
}

export interface ComparisonProfile {
  ignore_paths: readonly string[];
  ignore_headers: readonly string[];
  compare_timing: boolean;
  json_fields: boolean;
  matches: readonly NodeMatch[];
  recording_matches: readonly NodeMatch[];
}

export interface DiffSource {
  recording_id: string;
  node_id: string;
  kind: 'recording' | 'operation' | 'handler' | 'http';
  label: string;
  position: number;
  parent_node_id: string | null;
  event_ids: string[];
  event_pointers: string[];
}

export interface FieldChange {
  path: string;
  dimension: 'structure' | 'content' | 'outcome' | 'timing' | 'metadata' | 'capture';
  primary: { present: boolean; value: unknown };
  secondary: { present: boolean; value: unknown };
}

export type DiffPair = {
  id: string;
  parent_pair_id: string | null;
  matching: {
    basis: 'source_identity' | 'signature' | 'explicit' | 'unmatched' | 'ambiguous' | 'unpaired_parent';
    confidence: 'exact' | 'explicit' | 'none';
    candidate_node_ids: string[];
  };
  equivalence: 'equal' | 'different' | 'unknown';
  changes: FieldChange[];
  uncertainties: { path: string; reason: string }[];
  ignored_paths: string[];
} & (
  | { presence: 'both'; primary: DiffSource; secondary: DiffSource }
  | { presence: 'primary_only'; primary: DiffSource; secondary: null }
  | { presence: 'secondary_only'; primary: null; secondary: DiffSource }
  | { presence: 'unresolved'; equivalence: 'unknown'; primary: DiffSource; secondary: null }
  | { presence: 'unresolved'; equivalence: 'unknown'; primary: null; secondary: DiffSource }
);

export type OrderRelation = 'before' | 'after' | 'overlap' | 'unknown';

export interface SequenceDiff {
  format: 'http-sequence-diff';
  schema_version: '1.0';
  engine: { name: '@http-sequence-logger/sequence-diff'; version: '0.1.0'; algorithm: 'conservative-tree-v1' };
  inputs: Record<'primary' | 'secondary', { session: SessionIdentity; event_count: number; recording_count: number }>;
  profile: ComparisonProfile;
  scope: { included: string[]; excluded: string[] };
  result: 'equal' | 'different' | 'inconclusive';
  summary: {
    matched: number;
    primary_only: number;
    secondary_only: number;
    unresolved: number;
    changed_pairs: number;
    equal_pairs: number;
    uncertain_pairs: number;
    order_changes: number;
    field_changes: number;
  };
  pairs: DiffPair[];
  order_changes: {
    parent_pair_id: string;
    first_pair_id: string;
    second_pair_id: string;
    primary_relation: OrderRelation;
    secondary_relation: OrderRelation;
    interpretation: 'reordered' | 'concurrency_changed' | 'observed_order_only';
  }[];
  diagnostics: { side: 'primary' | 'secondary'; severity: 'warning'; message: string }[];
}

export class SequenceDiffError extends Error {
  constructor(message: string, details?: string[]);
  details: string[];
}

export const LIMITS: Readonly<Record<'events' | 'nodes' | 'orderComparisons' | 'candidateReferences' | 'changes', number>>;
export const DEFAULT_PROFILE: Readonly<ComparisonProfile>;

/** Parses NDJSON or validates an event array, yielding one document per session. */
export function sequencesFromCapture(input: string | readonly unknown[]): SequenceDocument[];
/** Throws SequenceDiffError on invalid schema or contradictory events. */
export function validateSequence(document: unknown): SequenceValidation;
export function diffSequences(primary: SequenceDocument, secondary: SequenceDocument, options?: Partial<ComparisonProfile>): SequenceDiff;
/** Returns true on success and throws SequenceDiffError on invalid diff JSON. */
export function validateDiff(value: unknown): value is SequenceDiff;
export function formatDiffText(diff: SequenceDiff): string;
