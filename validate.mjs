import { readFileSync } from 'node:fs';
import { validateCapture } from './shared/validate.mjs';

export { validateCapture } from './shared/validate.mjs';

const HELP = `Validate canonical schema-1.3 capture files
Usage: node validate.mjs capture.ndjson [more-captures.ndjson ...]
       node validate.mjs --help

Run from the repository root with Node 24.13.x after npm ci. Inputs are local
UTF-8 NDJSON files; each file is checked separately for schema, relationships,
timing, retry, body-byte and outcome contradictions. This validates captures,
not sequence documents, diff JSON or pairing configuration.

Exit codes: 0 no detected contradictions (inspect warnings for missing data),
            1 invalid capture or unreadable file, 2 missing input.
Summaries/warnings go to stdout; validation and I/O errors go to stderr.
Validation does not establish capture completeness or remove secrets.
Guide: docs/integration/REFERENCE.md; comparison CLI: sequence-diff/README.md
`;

if (import.meta.main) {
  const paths = process.argv.slice(2);
  if (paths.length === 1 && paths[0] === '--help') {
    process.stdout.write(HELP);
  } else if (!paths.length) {
    process.stderr.write(HELP);
    process.exitCode = 2;
  } else for (const path of paths) {
    try {
      const result = validateCapture(new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(path)));
      process.stdout.write(`${path}: ${result.valid ? 'VALID' : 'INVALID'} ${JSON.stringify(result.summary)}\n`);
      for (const message of result.warnings) process.stdout.write(`  warning: ${message}\n`);
      for (const message of result.errors) process.stderr.write(`  error: ${message}\n`);
      if (!result.valid) process.exitCode = 1;
    } catch (e) {
      process.stderr.write(`${path}: ${e.message}\n`);
      process.exitCode = 1;
    }
  }
}
