import type { ComponentType, Ref } from 'react';

/** Stable fields on the reconstructed model. Always obtain these objects from importFiles. */
export interface Observation {
  id: string;
  spanId?: string;
  recordingId: string;
  ancestorIds: string[];
  kind: 'http' | 'operation' | 'handler' | 'log';
  classification: 'success' | 'failed' | 'incomplete' | 'cancelled';
  durationMs: number | null;
  outcome: string;
}
export interface Exchange extends Observation {
  kind: 'http';
  origin: string | null;
  path: string;
  request: { method: string; url: string } | null;
  status: number | null;
}
export interface Session {
  id: string;
  namespace: string;
  name: string | null;
  sessionId: string;
  exchanges: Exchange[];
  operations: Observation[];
  events: unknown[];
  recordings: { id: string; incomplete: boolean }[];
  origins: string[];
}
export interface Capture {
  valid: boolean;
  sessions: Session[];
  diagnostics: { severity: string; message: string }[];
  events: unknown[];
}
export interface Filters {
  search?: string;
  kind?: 'all' | 'http' | 'local';
  origins?: readonly string[];
  recordingId?: string | null;
  owner?: 'all' | 'integrator' | 'sdk' | 'system' | 'unknown';
  outcome?: 'any' | Observation['classification'];
}
export const IMPORT_LIMITS: Readonly<{ maxFileBytes: number; maxTotalBytes: number; maxEvents: number }>;
export function importFiles(
  files: readonly { name: string; text: string }[],
  limits?: Partial<typeof IMPORT_LIMITS>,
): Capture;
export function filterSessionItems(
  session: Session,
  filters?: Filters,
): {
  exchanges: Exchange[];
  operations: Observation[];
  handlers: Observation[];
  visibleIds: Set<string>;
  directIds: Set<string>;
  hidden: Set<string>;
  filtersActive: boolean;
};
export interface SequenceHandle {
  exportSVG(): { svg: string; filename: string };
}
export function downloadSVG(svg: string, filename: string): void;
interface SelectionProps {
  session: Session;
  onSelect: (id: string, options?: { open?: boolean }) => void;
}
interface ObservationViewProps extends SelectionProps {
  filters?: Filters;
  selectedId?: string | null;
  collapsed?: ReadonlySet<string>;
}
export const Sequence: ComponentType<
  ObservationViewProps & {
    expandedOwners?: ReadonlySet<string>;
    exportRef?: Ref<SequenceHandle>;
    onToggleCollapse: (id: string) => void;
    onToggleOwner: (owner: string) => void;
    onClose?: () => void;
    onToggleHttpOnly?: () => void;
  }
>;
export const ObservationList: ComponentType<
  ObservationViewProps & {
    projection?: ReturnType<typeof filterSessionItems>;
  }
>;
export const Inspector: ComponentType<
  SelectionProps & {
    item: Observation;
    collapsed: boolean;
    onToggleCollapse: (id: string) => void;
    onClose: () => void;
    hasPrior?: boolean;
    onPrior?: () => void;
  }
>;
export const HttpRequests: ComponentType<{
  session: Session;
  selectedSourceId: string | null;
  onSelectedSourceChange: (id: string | null) => void;
}>;
export const Comparison: ComponentType<{
  capture: Capture;
  primarySession: Session;
  allowFileImport?: boolean;
  collector?: null;
  onExit: () => void;
}>;
