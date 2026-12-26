import { CountryStatus, GeoJobType } from '@prisma/client';

/**
 * The state of a country as an operator reads it, DERIVED from facts (running
 * job, imported data) rather than stored, so it cannot drift.
 */
export type CountryOpsStatus =
  'not_configured' | 'importing' | 'imported' | 'working' | 'disabled';

export const COUNTRY_OPS_LABELS: Record<CountryOpsStatus, string> = {
  not_configured: 'Not imported',
  importing: 'Import running',
  imported: 'Imported',
  working: 'Job running',
  disabled: 'Disabled',
};

export function deriveOpsStatus(
  country: { status: CountryStatus },
  activeJob: { type: GeoJobType } | null,
  counts: Record<string, number>,
): CountryOpsStatus {
  if (activeJob?.type === GeoJobType.IMPORT_COUNTRY) return 'importing';
  if (activeJob) return 'working';
  if (country.status === CountryStatus.DISABLED) return 'disabled';
  if ((counts.total ?? 0) === 0) return 'not_configured';
  return 'imported';
}
