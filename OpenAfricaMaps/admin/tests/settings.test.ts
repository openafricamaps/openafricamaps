import { describe, expect, it } from 'vitest';
import type { SettingRule, SettingView } from '@/lib/api';
import { problemOf, rangesOf, textOfRanges } from '@/lib/settings';

const view = (rule: SettingRule): SettingView => ({ value: '', source: 'default', initial: '', rule });
const TEXT = view({ type: 'text' });

describe('problemOf', () => {
  it('follows the limits given by the service', () => {
    const whole = view({ type: 'number', min: 2, max: 100, decimals: false });
    for (const value of ['2', '100']) expect(problemOf('X', whole, value)).toBeNull();
    for (const value of ['1', '101', '2.5', '', '-3', '1e1']) expect(problemOf('X', whole, value)).not.toBeNull();
    const factor = view({ type: 'number', min: 0.5, max: 3, decimals: true });
    expect(problemOf('X', factor, '1.35')).toBeNull();
    expect(problemOf('X', factor, '3.01')).not.toBeNull();
  });
  it('checks the rush hours and days', () => {
    expect(problemOf('OAM_RUSH_HOURS', TEXT, '07:30-09:30,17:00-24:00')).toBeNull();
    expect(problemOf('OAM_RUSH_HOURS', TEXT, '09:30-07:30')).not.toBeNull();
    expect(problemOf('OAM_RUSH_HOURS', TEXT, '-09:30')).not.toBeNull();
    expect(problemOf('OAM_RUSH_DAYS', TEXT, '')).not.toBeNull();
  });
  it('lets the update window cross midnight', () => {
    expect(problemOf('OAM_UPDATE_WINDOW', TEXT, '23:00-04:00')).toBeNull();
    expect(problemOf('OAM_UPDATE_WINDOW', TEXT, '02:00-02:00')).not.toBeNull();
  });
  it('accepts an email address, a link or nothing as a contact', () => {
    for (const value of ['', 'a@b.org', 'https://b.org/contact']) expect(problemOf('OAM_OPERATOR_CONTACT', TEXT, value)).toBeNull();
    expect(problemOf('OAM_OPERATOR_CONTACT', TEXT, 'javascript:alert(1)')).not.toBeNull();
  });
});

it('writes the periods as the service reads them', () => {
  expect(textOfRanges(rangesOf('7:30-09:30, 17:00 - 19:30'))).toBe('07:30-09:30,17:00-19:30');
});
