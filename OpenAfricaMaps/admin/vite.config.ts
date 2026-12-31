import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/** The API of this computer, for `pnpm dev`. */
const API = process.env.OAM_URL ?? 'http://localhost:3005';

export default defineConfig({
  // The API serves these pages at this address (src/bootstrap/admin-ui.ts).
  base: '/admin/',
  plugins: [keyframeryStyles(), react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: { port: 5195, proxy: { '^/(v1|health|legal)': API } },
  // The security policy of the API refuses `data:` fonts and inline files.
  build: { assetsInlineLimit: 0, chunkSizeWarningLimit: 1100 },
});

/**
 * Keyframery puts its keyframes in `<style>` elements, which the security
 * policy of the API refuses. They move to the style sheet instead, and the
 * files of `components/keyframery` stay as they were installed.
 */
function keyframeryStyles(): Plugin {
  const STYLE = /<style href="[^"]+" precedence="default">\s*\{([\s\S]*?)\}\s*<\/style>/g;
  const SUFFIX = '.keyframes.css';
  const isPart = (id: string) => /components\/keyframery\/.*\.tsx$/.test(id);

  /** The text itself, or the constant of the file that holds it. */
  const textOf = (expression: string, code: string): string => {
    const name = /^\w+$/.exec(expression.trim())?.[0];
    const source = name ? new RegExp(`^const ${name} =([\\s\\S]*?)\\n(?=\\S)`, 'm').exec(code)?.[1] : expression;
    const text: unknown = source && runInNewContext(`(${source.trim().replace(/;$/, '')})`);
    if (typeof text !== 'string') throw new Error(`Keyframery style not understood: ${expression}`);
    return text;
  };

  return {
    name: 'keyframery-styles',
    enforce: 'pre',
    resolveId: (id) => (id.endsWith(SUFFIX) ? id : undefined),
    async load(id) {
      if (!id.endsWith(SUFFIX)) return undefined;
      const code = await readFile(id.slice(0, -SUFFIX.length), 'utf8');
      return [...code.matchAll(STYLE)].map((match) => textOf(match[1], code)).join('\n');
    },
    transform(code, id) {
      if (!isPart(id) || !code.includes('<style ')) return undefined;
      const rest = code.replace(STYLE, '<></>');
      if (rest.includes('<style ')) throw new Error(`Keyframery style left in ${id}`);
      return { code: `${rest}\nimport ${JSON.stringify(id + SUFFIX)}\n`, map: null };
    },
  };
}
