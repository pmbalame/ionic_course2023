import { Component } from '@angular/core';
import { Observable } from 'rxjs';

import { HostService } from '../shared/host/host.service';

@Component({
  selector: 'app-places',
  templateUrl: './places.page.html',
  styleUrls: ['./places.page.scss'],
})
export class PlacesPage {
  /** The "My offers" tab is only for hosts (people who publish places/services). */
  isHost$: Observable<boolean>;

  constructor(hostService: HostService) {
    this.isHost$ = hostService.isHost$;
  }
}
