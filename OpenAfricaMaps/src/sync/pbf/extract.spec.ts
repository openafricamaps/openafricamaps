import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fetchCheckingRedirects } from '../../common/utils/safe-fetch.util';
import { ensureExtract } from './extract';
import { downloadFile } from './resumable-download';

jest.mock('../../common/utils/safe-fetch.util');
jest.mock('./resumable-download');

describe('Extract of a country', () => {
  const before = process.env.OAM_DATA_DIR;
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'oam-extract-'));
    process.env.OAM_DATA_DIR = root;
    const file = join(root, 'extracts', 'sudan-latest.osm.pbf');
    mkdirSync(join(root, 'extracts'));
    writeFileSync(file, 'data');
    const lastModified = 'Thu, 31 Dec 2026 23:48:45 GMT';
    writeFileSync(`${file}.meta.json`, JSON.stringify({ lastModified }));
    jest
      .mocked(downloadFile)
      .mockReset()
      .mockImplementation(() => {
        writeFileSync(file, 'newer');
        return Promise.resolve(null);
      });
  });
  afterEach(() => {
    if (before === undefined) delete process.env.OAM_DATA_DIR;
    else process.env.OAM_DATA_DIR = before;
    rmSync(root, { recursive: true, force: true });
  });

  const publishedAt = (date: string) =>
    jest
      .mocked(fetchCheckingRedirects)
      .mockResolvedValue(
        new Response(null, { headers: { 'last-modified': date } }),
      );

  it('is not downloaded again from a server that dates it minutes later', async () => {
    publishedAt('Thu, 31 Dec 2026 23:50:48 GMT');
    const extract = await ensureExtract('africa/sudan');
    expect(extract.downloaded).toBe(false);
    expect(downloadFile).not.toHaveBeenCalled();
  });

  it('is downloaded again the next day', async () => {
    publishedAt('Fri, 01 Jan 2027 23:48:10 GMT');
    const extract = await ensureExtract('africa/sudan');
    expect(extract.downloaded).toBe(true);
  });
});
