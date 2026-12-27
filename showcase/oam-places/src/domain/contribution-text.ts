import {
  FIELD_NAMES,
  REPORT_REASONS,
  changedFields,
  type ContributionKind,
  type PlaceFields,
  type ReportReason,
} from './contribution';

/** Ce que l'envoi demande, en une ligne. */
export function describeContribution(row: {
  kind: ContributionKind;
  before: PlaceFields | null;
  after: PlaceFields | null;
  reason: ReportReason | null;
}): string {
  if (row.kind === 'new_place') return 'Lieu à ajouter au guide';
  if (row.kind === 'report') return row.reason ? REPORT_REASONS[row.reason] : 'Erreur signalée';
  if (!row.before || !row.after) return 'Fiche à corriger';
  const names = changedFields(row.before, row.after).map((name) => FIELD_NAMES[name].toLowerCase());
  return `Change : ${names.join(', ')}`;
}
