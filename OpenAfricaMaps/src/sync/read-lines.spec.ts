import { mkdtemp, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import { gzipSync } from 'zlib';
import { readFeatures } from './pbf/features';
import { readLines } from './read-lines';

describe('readLines and readFeatures', () => {
  let dir: string;
  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'oam-lines-'));
  });
  afterAll(() => rm(dir, { recursive: true, force: true }));

  async function file(name: string, content: string | Buffer) {
    const path = join(dir, name);
    await writeFile(path, content);
    return path;
  }
  async function all<T>(source: AsyncGenerator<T>): Promise<T[]> {
    const items: T[] = [];
    for await (const item of source) items.push(item);
    return items;
  }

  it('reads a plain or gzipped file, with or without a final newline', async () => {
    const plain = await file('a.txt', 'Ségou\nKayes\n');
    const gzipped = await file('b.txt.gz', gzipSync('Ségou\nKayes'));
    expect(await all(readLines(plain))).toEqual(['Ségou', 'Kayes']);
    expect(await all(readLines(gzipped))).toEqual(['Ségou', 'Kayes']);
  });

  it('fails on a truncated or missing file rather than returning half of it', async () => {
    const whole = gzipSync('a line\n'.repeat(5000));
    const cut = await file('c.gz', whole.subarray(0, whole.length - 20));
    await expect(all(readLines(cut))).rejects.toThrow();
    await expect(all(readLines(join(dir, 'none.gz')))).rejects.toThrow();
  });

  it('reads features written as a sequence or as a collection', async () => {
    const feature = (id: string) =>
      JSON.stringify({ type: 'Feature', id, geometry: null, properties: {} });
    const sequence = await file(
      'd.geojsonseq',
      `\u001e${feature('n1')}\n\u001e${feature('n2')}\n`,
    );
    const collection = await file(
      'e.geojson.gz',
      gzipSync(
        `{"type":"FeatureCollection","features":[\n${feature('n1')},\n${feature('n2')}\n]}\n`,
      ),
    );
    for (const path of [sequence, collection]) {
      const ids = (await all(readFeatures(path))).map((f) => f.id);
      expect(ids).toEqual(['n1', 'n2']);
    }
  });
});
