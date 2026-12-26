import {
  DEFAULT_PROFILE, LIMITS, SequenceDiffError, diffSequences, formatDiffText,
  sequencesFromCapture, validateDiff, validateSequence, type SequenceDiff,
} from '../../sequence-diff/index.mjs';

function oneSession(input: string) {
  const documents = sequencesFromCapture(input);
  const [document] = documents;
  if (!document || documents.length !== 1) throw new SequenceDiffError('Select one session');
  if (document.events.length > LIMITS.events) throw new SequenceDiffError('Too many events');
  return document;
}

export function compare(primary: string, secondary: string, saved?: unknown) {
  const a = oneSession(primary), b = oneSession(secondary);
  const warnings: string[] = [...validateSequence(a).warnings, ...validateSequence(b).warnings];
  const profile = saved !== undefined && validateDiff(saved) ? saved.profile : { ...DEFAULT_PROFILE, ignore_headers: ['x-request-id'] };
  const diff: SequenceDiff = diffSequences(a, b, profile);
  const matched: string[] = [];
  for (const pair of diff.pairs) {
    if (pair.presence === 'both') matched.push(pair.primary.label + ' → ' + pair.secondary.label);
  }
  return { warnings, matched, text: formatDiffText(diff) };
}

// @ts-expect-error One-sided pairs have no secondary label.
type MissingLabel = Extract<SequenceDiff['pairs'][number], { presence: 'primary_only' }>['secondary']['label'];
// @ts-expect-error Boolean switches do not accept text.
const invalidOptions: Parameters<typeof diffSequences>[2] = { compare_timing: 'true' };
