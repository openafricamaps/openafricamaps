import { createReadStream } from 'fs';
import { createGunzip } from 'zlib';

/**
 * Lines of a text file, gunzipped when its name ends in `.gz`, at constant
 * memory. A missing, truncated or corrupt file throws: a caller must never
 * mistake half a file for a complete one.
 */
export async function* readLines(path: string): AsyncGenerator<string> {
  const file = createReadStream(path);
  const stream = path.toLowerCase().endsWith('.gz')
    ? file.pipe(createGunzip())
    : file;
  if (stream !== file) file.on('error', (error) => stream.destroy(error));

  let rest = '';
  try {
    for await (const chunk of stream.setEncoding('utf8')) {
      const lines = (rest + (chunk as string)).split('\n');
      rest = lines.pop() ?? '';
      for (const line of lines) yield line;
    }
    if (rest) yield rest;
  } finally {
    file.destroy();
  }
}
