import { Pipe, PipeTransform } from '@angular/core';

import { DEFAULT_CURRENCY, formatMoney } from './entity.model';

/** {{ 1500 | money: 'USD' }} -> "US$1,500.00"; without currency -> "1 500 MT". */
@Pipe({ name: 'money' })
export class MoneyPipe implements PipeTransform {
  /** Formats the amount in the currency. */
  transform(value: number | null | undefined, currency?: string | null): string {
    return formatMoney(Number(value) || 0, currency || DEFAULT_CURRENCY);
  }
}
