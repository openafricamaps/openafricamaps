// Replays the tests of the TypeScript navigation engine and records them for
// `test/navigation_parity_test.dart`. Run it after any change to that engine:
//   node packages/flutter/tool/record-navigation.mjs
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const spec = join(root, 'src/sdk/navigation-recording.spec.ts');
const folder = mkdtempSync(join(tmpdir(), 'oam-drives-'));
const raw = join(folder, 'drives.jsonl');
const source = readFileSync(join(root, 'src/sdk/navigation.spec.ts'), 'utf8');

/**
 * Drives with a very poor GPS signal, which the tests above do not need: they
 * make small differences between the two engines visible.
 */
const noisy = `
describe('Signal très bruité', () => {
  it.each([1, 2, 3, 4, 5, 6])('parcours %i', async (seed) => {
    let value = seed * 7919;
    const random = () => (value = (value * 16807) % 2147483647) / 2147483647;
    const rig = new Rig();
    await rig.start([PLANNED]);
    const line = lineOf(PLANNED);
    for (let meters = 0; meters < 3300; meters += (random() - 0.15) * 40) {
      const spread = (random() < 0.08 ? 1500 : seed * 25) / 111195;
      const [lat, lng] = along(line, Math.max(0, meters));
      rig.fix(
        [lat + (random() - 0.5) * spread, lng + (random() - 0.5) * spread],
        1 + Math.floor(random() * 3),
        random() < 0.5 ? random() * 360 : null,
        random() < 0.5 ? random() * 20 : null,
      );
      await settle();
      if (random() < 0.3) await rig.requests.at(-1)?.resolve(random() < 0.5 ? PLANNED : REROUTED);
    }
  });
});
`;

try {
  writeFileSync(
    spec,
    source.replace(
      '../../packages/sdk/src',
      '../../packages/flutter/tool/navigation-recorder',
    ) + noisy,
  );
  const jest = spawnSync(
    process.execPath,
    [join(root, 'node_modules/jest/bin/jest.js'), 'navigation-recording', '--silent'],
    { cwd: root, env: { ...process.env, OAM_DRIVES: raw }, stdio: 'inherit' },
  );
  if (jest.status !== 0) process.exit(jest.status ?? 1);

  // Many drives share the same routes: each one is written once.
  const routes = [];
  const keys = new Map();
  const share = (route) => {
    const key = JSON.stringify(route);
    if (!keys.has(key)) keys.set(key, routes.push(route) - 1);
    return keys.get(key);
  };
  const drives = readFileSync(raw, 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line))
    // A listener called the session back: only the Dart tests can do that.
    .filter(({ nested, drive }) => !nested && drive.log.length > 0)
    .map(({ name, drive }) => ({
      name,
      options: drive.options,
      log: drive.log.map((line) => ({
        ...line,
        ...(line.routes ? { routes: line.routes.map(share) } : {}),
      })),
    }));
  const file = join(root, 'packages/flutter/test/fixtures/navigation_drives.json');
  writeFileSync(file, `${JSON.stringify({ routes, drives })}\n`);
  console.log(`${drives.length} drives, ${routes.length} routes`);
} finally {
  rmSync(spec, { force: true });
  rmSync(folder, { recursive: true, force: true });
}
