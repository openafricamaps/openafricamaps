import { EventEmitter } from 'node:events';
import { spawn } from 'node:child_process';
import { prepareTools } from './tool-runner';

jest.mock('child_process', () => ({ spawn: jest.fn() }));
jest.mock('timers/promises', () => ({ setTimeout: jest.fn() }));

/** Answers each command with an exit code, and keeps what was run. */
function computer(exitCode: (command: string) => number) {
  const commands: string[] = [];
  (spawn as unknown as jest.Mock).mockImplementation(
    (executable: string, args: string[]) => {
      const command = [executable, ...args].join(' ');
      commands.push(command);
      const child = Object.assign(new EventEmitter(), {
        stdout: new EventEmitter(),
        stderr: new EventEmitter(),
        kill: jest.fn(),
      });
      setImmediate(() => child.emit('close', exitCode(command)));
      return child;
    },
  );
  return commands;
}

describe('prepareTools', () => {
  const saved = process.env.OAM_TOOLS;
  beforeEach(() => {
    process.env.OAM_TOOLS = 'docker';
  });
  afterAll(() => {
    if (saved === undefined) delete process.env.OAM_TOOLS;
    else process.env.OAM_TOOLS = saved;
  });
  const missing = (command: string) => command.includes('image inspect');

  it('downloads nothing when the images are there', async () => {
    const commands = computer(() => 0);
    await prepareTools(['osm2pgsql', 'planetiler'], jest.fn());
    expect(commands.some((command) => / (pull|build) /.test(command))).toBe(
      false,
    );
  });

  it('downloads a missing image, and builds the one of osmium', async () => {
    const commands = computer((command) => (missing(command) ? 1 : 0));
    const log = jest.fn();
    await prepareTools(['osm2pgsql', 'osmium'], log);
    expect(commands).toEqual(
      expect.arrayContaining([
        expect.stringContaining('docker pull --quiet iboates/osm2pgsql:'),
        expect.stringContaining('docker build --tag openafricamaps-osmium'),
      ]),
    );
    expect(log).toHaveBeenCalledTimes(2);
  });

  it('tries a download three times before it says to check the connection', async () => {
    let failures = 2;
    computer((command) =>
      missing(command) || (command.includes(' pull ') && failures-- > 0)
        ? 1
        : 0,
    );
    await prepareTools(['planetiler'], jest.fn());

    const commands = computer((command) =>
      missing(command) || command.includes(' pull ') ? 1 : 0,
    );
    await expect(prepareTools(['planetiler'], jest.fn())).rejects.toThrow(
      /internet connection/,
    );
    expect(
      commands.filter((command) => command.includes(' pull ')),
    ).toHaveLength(3);
  });

  it('says what to do when Docker is stopped or a tool is not installed', async () => {
    const commands = computer(() => 1);
    await expect(prepareTools(['osm2pgsql'], jest.fn())).rejects.toThrow(
      /Docker is not running/,
    );
    expect(commands.some((command) => command.includes(' pull '))).toBe(false);
    process.env.OAM_TOOLS = 'local';
    await expect(prepareTools(['osm2pgsql'], jest.fn())).rejects.toThrow(
      /not installed/,
    );
  });
});
