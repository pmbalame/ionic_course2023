/**
 * Ways to pay OUTSIDE the automatic M-Pesa / e-Mola / card payments:
 * cash on arrival, the host's own M-Pesa / e-Mola / mKesh number, bank transfer, anything else.
 * Hosts set them in entities/{id}/payOptions; Stay+ sets its own (for Premium) in platformPay.
 * The customer pays, says "I paid" (booking -> 'awaiting'), the host confirms (server -> 'paid').
 */
export interface PayOptions {
  cash?: boolean;
  mpesa?: string;
  emola?: string;
  mkesh?: string;
  /** Bank, account / NIB, holder (free text). */
  bank?: string;
  /** Anything else: PayPal, Western Union, POS on site... (free text). */
  other?: string;
}

export type ManualMethod = 'cash' | 'mpesa' | 'emola' | 'mkesh' | 'bank' | 'other';
export const MANUAL_METHODS: ManualMethod[] = ['cash', 'mpesa', 'emola', 'mkesh', 'bank', 'other'];

/** Icons for the list. */
export const MANUAL_ICONS: Record<ManualMethod, string> = {
  cash: 'cash-outline', mpesa: 'phone-portrait-outline', emola: 'phone-portrait-outline',
  mkesh: 'phone-portrait-outline', bank: 'business-outline', other: 'wallet-outline'
};

/** The methods that are set, each with what the customer needs to know. */
export function manualMethods(o: PayOptions | null | undefined): { id: ManualMethod; detail: string }[] {
  if (!o) {
    return [];
  }
  return MANUAL_METHODS
    .filter(id => (id === 'cash' ? o.cash === true : !!String(o[id] || '').trim()))
    .map(id => ({ id, detail: id === 'cash' ? '' : String(o[id]).trim() }));
}

/** Keeps only known fields, trimmed and short (what is saved). */
export function cleanPayOptions(o: PayOptions | null | undefined): PayOptions {
  const out: PayOptions = {};
  if (o?.cash) {
    out.cash = true;
  }
  (['mpesa', 'emola', 'mkesh'] as const).forEach(k => {
    const v = String(o?.[k] || '').replace(/[^\d+ ]/g, '').trim().slice(0, 20);
    if (v) { out[k] = v; }
  });
  (['bank', 'other'] as const).forEach(k => {
    const v = String(o?.[k] || '').trim().slice(0, 300);
    if (v) { out[k] = v; }
  });
  return out;
}
