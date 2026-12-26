import {
  buildInvocation,
  databaseFromUrl,
  type ToolCommand,
} from './tool-runner';

const env = {
  DATABASE_URL: 'postgresql://oam:s3cret@db.local:5433/oam?schema=public',
  OAM_DATA_DIR: '/srv/oam-data',
};

const osm2pgsql: ToolCommand = {
  tool: 'osm2pgsql',
  usesDatabase: true,
  args: ({ data, db }) => [
    '-H',
    db.host,
    '-P',
    db.port,
    data('extracts/ml.osm.pbf'),
  ],
};

describe('buildInvocation', () => {
  const saved = process.env.OAM_DATA_DIR;
  beforeAll(() => {
    process.env.OAM_DATA_DIR = env.OAM_DATA_DIR;
  });
  afterAll(() => {
    process.env.OAM_DATA_DIR = saved;
  });

  it('runs the binary directly in local mode, with the real paths and database', () => {
    const run = buildInvocation(osm2pgsql, 'local', env);
    expect(run.executable).toBe('osm2pgsql');
    expect(run.args).toEqual([
      '-H',
      'db.local',
      '-P',
      '5433',
      '/srv/oam-data/extracts/ml.osm.pbf',
    ]);
    expect(run.env).toEqual({ PGPASSWORD: 's3cret' });
  });

  it('runs a container in docker mode, reaching the database by service name', () => {
    const run = buildInvocation(osm2pgsql, 'docker', env);
    expect(run.executable).toBe('docker');
    expect(run.args).toEqual(
      expect.arrayContaining(['run', '--rm', '-v', '/srv/oam-data:/data']),
    );
    expect(run.args).toContain('openafricamaps_default');
    expect(run.args).toContain('PGPASSWORD');
    expect(run.args).not.toContain('PGPASSWORD=s3cret');
    expect(run.env).toEqual({ PGPASSWORD: 's3cret' });
    expect(run.args.slice(-5)).toEqual([
      '-H',
      'postgres',
      '-P',
      '5432',
      '/data/extracts/ml.osm.pbf',
    ]);
  });

  it('mounts OSRM profiles in docker mode and reads them from /opt', () => {
    const run = buildInvocation(
      {
        tool: 'osrm-extract',
        profiles: ['moto'],
        args: ({ data, profile }) => [
          '-p',
          profile('moto'),
          data('osrm/x.pbf'),
        ],
      },
      'docker',
      env,
    );
    expect(
      run.args.some((a) =>
        a.endsWith('/docker/osrm/moto.lua:/opt/moto.lua:ro'),
      ),
    ).toBe(true);
    expect(run.args.slice(-4)).toEqual([
      'osrm-extract',
      '-p',
      '/opt/moto.lua',
      '/data/osrm/x.pbf',
    ]);
  });

  it('does not repeat the executable for entrypoint images (osmium, pmtiles)', () => {
    const osmiumRun = buildInvocation(
      { tool: 'osmium', args: () => ['--version'] },
      'docker',
      env,
    );
    expect(osmiumRun.args.slice(-2)).toEqual([
      'openafricamaps-osmium',
      '--version',
    ]);

    const pmtilesRun = buildInvocation(
      {
        tool: 'pmtiles',
        args: (ctx) => ['extract', 'https://x', ctx.data('tiles/a.pmtiles')],
      },
      'docker',
      env,
    );
    expect(pmtilesRun.args.slice(-4)).toEqual([
      expect.stringContaining('protomaps/go-pmtiles:v1.31.2@sha256:'),
      'extract',
      'https://x',
      '/data/tiles/a.pmtiles',
    ]);
  });
});

describe('databaseFromUrl', () => {
  it('decodes credentials and defaults the port', () => {
    expect(databaseFromUrl('postgresql://a%40b:p%2Fw@h/db')).toEqual({
      host: 'h',
      port: '5432',
      user: 'a@b',
      password: 'p/w',
      database: 'db',
    });
  });

  it('refuses a missing URL', () => {
    expect(() => databaseFromUrl(undefined)).toThrow(/DATABASE_URL/);
  });
});
