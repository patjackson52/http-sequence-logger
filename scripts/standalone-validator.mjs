import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import standaloneCode from 'ajv/dist/standalone/index.js';

// Generate ESM in Node. The browser requires no dynamic code generation.
export function standaloneValidator(schema) {
  const ajv = new Ajv2020({
    allErrors: true,
    strict: true,
    strictTypes: false,
    strictRequired: false,
    code: { source: true, esm: true },
  });
  addFormats(ajv);
  const imports = new Map();
  const code = standaloneCode(ajv, ajv.compile(schema))
    .replace(/require\("([^"]+)"\)/g, (_, specifier) => {
      if (!imports.has(specifier)) imports.set(specifier, `runtime${imports.size}`);
      return imports.get(specifier);
    })
    // Node returns the CommonJS module, while Rollup can unwrap its default.
    .replace(/\b(runtime\d+)\.default\b/g, '($1.default ?? $1)');
  const header = [...imports]
    .map(([specifier, name]) => `import ${name} from ${JSON.stringify(`${specifier}.js`)};`)
    .join('\n');
  return `${header}\n${code}\n`;
}
