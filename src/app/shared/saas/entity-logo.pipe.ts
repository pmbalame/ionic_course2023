import { Pipe, PipeTransform } from '@angular/core';

import { logoOf } from './entity.model';

/** <img [src]="entity.logo | entityLogo">: the customer's logo, or the Stay+ logo as placeholder. */
@Pipe({ name: 'entityLogo' })
export class EntityLogoPipe implements PipeTransform {
  /** Returns the logo to show. */
  transform(logo?: string | null): string {
    return logoOf(logo);
  }
}
