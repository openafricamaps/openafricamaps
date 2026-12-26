import { redactUrl } from './redact-url.util';
import { assertSafeExternalUrl } from './safe-url.util';
import { boundSearchQuery, escapeLikePattern } from './sql-like.util';
import { publicBaseUrl } from '../../public-api/public-base-url';
import type { PublicRequest } from '../../public-api/guards/api-key.guard';
import { readZip } from '../../geo-ops/boundaries/zip-reader';
import * as zlib from 'node:zlib';

describe('Security utilities', () => {
  describe('redactUrl', () => {
    it('masks sensitive query parameters while keeping non-sensitive ones', () => {
      expect(
        redactUrl('/v1/maps/styles/light?lang=fr&key=oam_live_secret123'),
      ).toBe('/v1/maps/styles/light?lang=fr&key=[REDACTED]');
      expect(redactUrl('/metrics?token=abc123&format=prom')).toBe(
        '/metrics?token=[REDACTED]&format=prom',
      );
      expect(redactUrl('/v1/places')).toBe('/v1/places');
    });
  });

  describe('sql-like utilities', () => {
    it('escapes SQL LIKE metacharacters and bounds query length', () => {
      expect(escapeLikePattern('100%_test\\path')).toBe(
        '100\\%\\_test\\\\path',
      );
      expect(boundSearchQuery('  ' + 'a'.repeat(300) + '  ')).toHaveLength(200);
    });
  });

  describe('assertSafeExternalUrl', () => {
    it('accepts valid HTTPS external URLs', () => {
      expect(
        assertSafeExternalUrl('https://data.humdata.org/dataset/ml.zip'),
      ).toBe('https://data.humdata.org/dataset/ml.zip');
    });

    it('rejects non-HTTPS, credentials, private IPs, metadata endpoints and disallowed hosts', () => {
      expect(() =>
        assertSafeExternalUrl('http://data.humdata.org/file.zip'),
      ).toThrow();
      expect(() =>
        assertSafeExternalUrl('https://user:pass@data.humdata.org/file.zip'),
      ).toThrow();
      expect(() =>
        assertSafeExternalUrl('https://169.254.169.254/latest/meta-data/'),
      ).toThrow();
      expect(() => assertSafeExternalUrl('https://127.0.0.1/secret')).toThrow();
      expect(() =>
        assertSafeExternalUrl('https://10.0.0.5/internal'),
      ).toThrow();
      expect(() => assertSafeExternalUrl('https://[::1]/secret')).toThrow();
      expect(() => assertSafeExternalUrl('https://localhost/admin')).toThrow();
      expect(() =>
        assertSafeExternalUrl('https://evil.example/file.geojson', [
          'geoboundaries.org',
        ]),
      ).toThrow();
    });
  });

  describe('publicBaseUrl', () => {
    const savedPublicUrl = process.env.OAM_PUBLIC_URL;
    afterEach(() => {
      if (savedPublicUrl === undefined) delete process.env.OAM_PUBLIC_URL;
      else process.env.OAM_PUBLIC_URL = savedPublicUrl;
    });

    it('uses trusted req.protocol and validates Host header against injection', () => {
      delete process.env.OAM_PUBLIC_URL;
      const forged = {
        protocol: 'http',
        headers: {
          'x-forwarded-proto': 'javascript',
          host: 'evil.com/path@victim.com',
        },
      } as unknown as PublicRequest;
      expect(publicBaseUrl(forged)).toBe('http://localhost/v1');

      const valid = {
        protocol: 'https',
        headers: { host: 'maps.mali.org:8443' },
      } as unknown as PublicRequest;
      expect(publicBaseUrl(valid)).toBe('https://maps.mali.org:8443/v1');
    });
  });

  describe('readZip', () => {
    it('rejects archives declaring uncompressed size above limit', () => {
      const payload = zlib.deflateRawSync(Buffer.from('hello'));
      const name = Buffer.from('admin1.geojson');
      const localHeader = Buffer.alloc(30 + name.length);
      localHeader.writeUInt32LE(0x04034b50, 0);
      localHeader.writeUInt16LE(8, 8);
      localHeader.writeUInt32LE(payload.length, 18);
      localHeader.writeUInt32LE(0xffffffff, 22); // > 128 MiB declared
      localHeader.writeUInt16LE(name.length, 26);
      name.copy(localHeader, 30);

      const central = Buffer.alloc(46 + name.length);
      central.writeUInt32LE(0x02014b50, 0);
      central.writeUInt16LE(8, 10);
      central.writeUInt32LE(payload.length, 20);
      central.writeUInt32LE(0xffffffff, 24);
      central.writeUInt16LE(name.length, 28);
      central.writeUInt32LE(0, 42);
      name.copy(central, 46);

      const eocd = Buffer.alloc(22);
      eocd.writeUInt32LE(0x06054b50, 0);
      eocd.writeUInt16LE(1, 8);
      eocd.writeUInt16LE(1, 10);
      eocd.writeUInt32LE(central.length, 12);
      eocd.writeUInt32LE(localHeader.length + payload.length, 16);

      const zipBuf = Buffer.concat([localHeader, payload, central, eocd]);
      expect(() => readZip(zipBuf)).toThrow(/dépasse la limite/);
    });
  });
});
