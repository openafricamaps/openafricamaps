import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const distRoot = fileURLToPath(new URL('../dist', import.meta.url));
const cjsDir = join(distRoot, 'cjs');
const esmDir = join(distRoot, 'esm');

writeFileSync(
  join(cjsDir, 'package.json'),
  `${JSON.stringify({ type: 'commonjs' }, null, 2)}\n`,
);
writeFileSync(
  join(esmDir, 'package.json'),
  `${JSON.stringify({ type: 'module' }, null, 2)}\n`,
);

function rewriteRelativeSpecifiers(dir) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      rewriteRelativeSpecifiers(full);
      continue;
    }
    if (!entry.endsWith('.js')) continue;
    const raw = readFileSync(full, 'utf8');
    const updated = raw.replace(
      /(from\s+['"])(\.\.?\/[^'"]+?)(['"])/g,
      (_match, prefix, spec, suffix) => {
        if (/\.(?:m?js|cjs|json)$/.test(spec)) {
          return `${prefix}${spec}${suffix}`;
        }
        return `${prefix}${spec}.js${suffix}`;
      },
    );
    if (updated !== raw) {
      writeFileSync(full, updated, 'utf8');
    }
  }
}

rewriteRelativeSpecifiers(esmDir);
