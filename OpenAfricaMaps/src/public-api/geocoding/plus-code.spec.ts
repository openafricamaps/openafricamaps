import {
  decodePlusCode,
  encodePlusCode,
  isFullPlusCode,
  isShortPlusCode,
  isValidPlusCode,
  recoverNearestPlusCode,
  shortenPlusCode,
} from './plus-code';

describe('Open Location Code (Plus Codes)', () => {
  it('matches known reference vectors (Googleplex & Bamako)', () => {
    expect(encodePlusCode(37.421908, -122.08405)).toBe('849VCWC8+Q9');
    const bamakoCode = encodePlusCode(12.6392, -8.0028);
    expect(bamakoCode.startsWith('7C4HJ')).toBe(true);
    expect(isFullPlusCode(bamakoCode)).toBe(true);

    const decoded = decodePlusCode(bamakoCode);
    expect(decoded.latitude).toBeCloseTo(12.6392, 3);
    expect(decoded.longitude).toBeCloseTo(-8.0028, 3);
  });

  it('validates full vs short Plus Codes accurately', () => {
    expect(isValidPlusCode('849VCWC8+Q9')).toBe(true);
    expect(isFullPlusCode('849VCWC8+Q9')).toBe(true);
    expect(isShortPlusCode('849VCWC8+Q9')).toBe(false);

    expect(isValidPlusCode('CWC8+Q9')).toBe(true);
    expect(isShortPlusCode('CWC8+Q9')).toBe(true);
    expect(isFullPlusCode('CWC8+Q9')).toBe(false);

    expect(isValidPlusCode('Badalabougou')).toBe(false);
    expect(isValidPlusCode('1234+')).toBe(false);
  });

  it('shortens and recovers nearest full Plus Code relative to reference', () => {
    const full = encodePlusCode(12.6392, -8.0028);
    const short = shortenPlusCode(full, 12.64, -8.0);
    expect(isShortPlusCode(short)).toBe(true);
    expect(recoverNearestPlusCode(short, 12.64, -8.0)).toBe(full);
  });
});
