// Ajoute des composants Keyframery depuis leur registre shadcn, en gardant
// leur arborescence. `shadcn add` range côte à côte `primitives/button.tsx` et
// `button.tsx`, et le second écrase le premier.
//
//   node scripts/add-keyframery.mjs button dialog
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const registry = 'https://keyframery.com/r';
const done = new Set(['utils']);

async function add(name) {
  if (done.has(name)) return;
  done.add(name);
  const answer = await fetch(`${registry}/${name}.json`);
  if (!answer.ok) throw new Error(`${name} : réponse ${answer.status}`);
  const item = await answer.json();
  await Promise.all(
    item.files.map(async (file) => {
      const target = join('src', file.path.replace(/^registry\//, ''));
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, file.content);
      console.log(target);
    }),
  );
  if (item.dependencies?.length) console.log(`  dépend de : ${item.dependencies.join(', ')}`);
  for (const other of item.registryDependencies ?? []) {
    await add(other.replace(/^@keyframery\//, ''));
  }
}

const names = process.argv.slice(2);
if (names.length === 0) {
  console.error('Usage : node scripts/add-keyframery.mjs <composant> [...]');
  process.exit(1);
}
for (const name of names) await add(name);
