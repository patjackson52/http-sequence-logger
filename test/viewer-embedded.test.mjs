import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

test('the file viewer inventory closes over its imports, workers and styles', () => {
  const src = new URL('../viewer/src/', import.meta.url);
  const inventory = JSON.parse(readFileSync(new URL('../embedded.json', src), 'utf8'));
  const used = new Set(['embedded.mjs', 'embedded.css', 'embedded.d.mts']);
  for (const file of used) {
    const code = readFileSync(new URL(file, src), 'utf8');
    if (/\.jsx?$/.test(file)) assert.doesNotMatch(code, /import ['"].*\.css['"]/);
    for (const [, name] of code.matchAll(/['"]\.\/([^'"]+\.(?:mjs|jsx|css))['"]/g)) used.add(name);
  }
  assert.deepEqual([...used].sort(), inventory);
});
