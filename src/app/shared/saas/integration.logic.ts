/** Integrations (Power BI, Primavera, DHIS2): types and pure helpers, no Angular (unit tested). */

/** DHIS2 figures Stay+ can send (same names as functions/integrations.js). */
export const DHIS2_METRICS = ['bookings', 'guests', 'nights', 'guestNights', 'revenuePaid'] as const;
export type Dhis2Metric = (typeof DHIS2_METRICS)[number];

/** entityIntegrations/{entityId}: settings the owner edits (no secrets here). */
export interface IntegrationConfig {
  apiKeyLast4?: string;
  apiKeyCreatedAt?: string;
  primavera?: { docType?: string; series?: string; customerCode?: string; itemCode?: string; vatRate?: number };
  dhis2?: {
    url?: string;
    orgUnit?: string;
    dataSet?: string;
    categoryOptionCombo?: string;
    dataElements?: Partial<Record<Dhis2Metric, string>>;
    /** true once a username/password was saved (they are never read back). */
    hasCredentials?: boolean;
  };
  dhis2Log?: { at: string; period: string; status: string; imported: number; updated: number; ignored: number };
}

/** True for a DHIS2 UID (11 characters, starts with a letter). */
export function isDhis2Uid(v: string | undefined): boolean {
  return /^[A-Za-z][A-Za-z0-9]{10}$/.test(v || '');
}

/** "YYYYMM" of the month before `now` (the usual month to report). */
export function lastMonth(now: Date = new Date()): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}
