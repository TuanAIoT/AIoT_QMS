import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const TEXT_EXTENSIONS = new Set(['.css', '.html', '.json', '.md', '.svg', '.ts', '.tsx']);
const MOJIBAKE_PATTERNS = [
  '\u00c3',
  '\u00c2',
  '\u00e1\u00ba',
  '\u00e1\u00bb',
  '\u00f0\u0178',
  '\u00e2\u20ac',
  '\ufffd',
];

function walkFiles(root: string): string[] {
  return readdirSync(root, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = join(root, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'dist' || entry.name === 'node_modules') {
        return [];
      }
      return walkFiles(fullPath);
    }
    return [fullPath];
  });
}

describe('source encoding', () => {
  it('does not contain common mojibake markers in text source files', () => {
    const appRoot = join(process.cwd());
    const files = walkFiles(appRoot).filter((file) => {
      const extension = file.slice(file.lastIndexOf('.')).toLowerCase();
      return TEXT_EXTENSIONS.has(extension);
    });

    const offenders = files.flatMap((file) => {
      const content = readFileSync(file, 'utf8');
      return MOJIBAKE_PATTERNS.some((pattern) => content.includes(pattern)) ? [file] : [];
    });

    expect(offenders).toEqual([]);
  });
});
