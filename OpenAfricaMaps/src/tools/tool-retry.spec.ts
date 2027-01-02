import { spawn } from 'child_process';
import { EventEmitter } from 'node:events';
import { setTimeout as wait } from 'timers/promises';
import { runTool } from './tool-runner';

jest.mock('child_process');
jest.mock('timers/promises');

describe('A tool that fails', () => {
  const before = { ...process.env };
  /** What each run writes on its error output; empty for a success. */
  const runs = (...errors: string[]) => {
    for (const error of errors) {
      jest.mocked(spawn).mockImplementationOnce(() => {
        const child = Object.assign(new EventEmitter(), {
          stdout: new EventEmitter(),
          stderr: new EventEmitter(),
        });
        setImmediate(() => {
          if (error) child.stderr.emit('data', Buffer.from(error));
          child.emit('close', error ? 1 : 0, null);
        });
        return child as unknown as ReturnType<typeof spawn>;
      });
    }
  };
  const osmium = (onOutput?: (line: string) => void) =>
    runTool({ tool: 'osmium', args: () => ['merge'] }, onOutput);

  beforeEach(() => {
    process.env.OAM_TOOLS = 'local';
    process.env.DATABASE_URL = 'postgresql://oam:test@localhost:5432/oam';
    jest.mocked(spawn).mockReset();
    jest.mocked(wait).mockReset();
  });
  afterAll(() => {
    process.env = before;
  });

  const shared = 'Read failed: Cannot allocate memory';

  it('runs again when the shared folder could not be read', async () => {
    runs(shared, '');
    const lines: string[] = [];
    await osmium((line) => lines.push(line));
    expect(spawn).toHaveBeenCalledTimes(2);
    expect(lines.at(-1)).toContain('Trying again in 5 s');
    expect(wait).toHaveBeenCalledWith(5_000);
  });

  it('gives up after four runs', async () => {
    runs(shared, shared, shared, shared);
    await expect(osmium()).rejects.toThrow(shared);
    expect(spawn).toHaveBeenCalledTimes(4);
  });

  it('does not run again for another error', async () => {
    runs('PBF error: invalid file');
    await expect(osmium()).rejects.toThrow('invalid file');
    expect(spawn).toHaveBeenCalledTimes(1);
    expect(wait).not.toHaveBeenCalled();
  });
});
