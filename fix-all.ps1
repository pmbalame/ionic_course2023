# fix-all.ps1 — fixes all 4 wiring issues in StayDiscover

Write-Host "`n=== StayDiscover — Wiring All Components ===`n"

# ── FIX 1: isBookable — remove old userId line ────────────────────────────────
$f1 = "src\app\places\discover\place-detail\place-detail.page.ts"
if (Test-Path $f1) {
    $c = Get-Content $f1 -Raw
    $c = $c -replace "this\.isBookable = place\.userId !== fetchedUserId;`r`n", ""
    $c = $c -replace "this\.isBookable = place\.userId !== fetchedUserId;\n", ""
    $c = $c -replace "this\.isBookable = place\.userId !== fetchedUserId;", ""
    Set-Content $f1 $c
    Write-Host "✓ Fix 1: isBookable now uses date check only"
    Get-Content $f1 | Select-String "isBookable"
} else {
    Write-Host "✗ Fix 1: place-detail.page.ts not found at $f1"
}

Write-Host ""

# ── FIX 2: Add health profile link to side menu ───────────────────────────────
$f2 = "src\app\app.component.html"
if (Test-Path $f2) {
    $c = Get-Content $f2 -Raw
    if ($c -notmatch "health-profile") {
        $healthLink = @"
      <ion-item lines="none" routerLink="/health-profile" routerDirection="forward" button>
        <ion-icon name="heart-circle-outline" slot="start"></ion-icon>
        <ion-label>Perfil de Saude</ion-label>
      </ion-item>
"@
        $c = $c -replace '(<ion-item lines="none" \(click\)="onLogout\(\)" button>)', "$healthLink`$1"
        Set-Content $f2 $c
        Write-Host "✓ Fix 2: Health profile link added to menu"
    } else {
        Write-Host "✓ Fix 2: Health profile link already in menu"
    }
} else {
    Write-Host "✗ Fix 2: app.component.html not found"
}

Write-Host ""

# ── FIX 3: Find booking files ─────────────────────────────────────────────────
Write-Host "=== Booking files found: ==="
Get-ChildItem -Recurse src\app\bookings -Include *.ts | Select-Object Name, FullName
Write-Host ""

# ── FIX 4: Write events page ──────────────────────────────────────────────────
$f4 = "src\app\events\events.page.ts"
if (Test-Path $f4) {
    $eventsContent = @'
import { Component, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../auth/auth.service';
import { take, switchMap } from 'rxjs/operators';

export interface AppEvent {
  id: string;
  title: string;
  category: string;
  description: string;
  date: string;
  location: string;
  city: string;
  imageUrl: string;
  isFree: boolean;
  price?: number;
}

@Component({
  selector: 'app-events',
  templateUrl: './events.page.html',
  styleUrls: ['./events.page.scss']
})
export class EventsPage implements OnInit {
  events: AppEvent[] = [];
  filteredEvents: AppEvent[] = [];
  isLoading = true;
  selectedCategory = 'all';

  readonly categories = [
    { value: 'all',      label: 'Todos' },
    { value: 'cultural', label: 'Cultural' },
    { value: 'business', label: 'Negócios' },
    { value: 'food',     label: 'Gastronomia' },
    { value: 'music',    label: 'Música' },
    { value: 'sport',    label: 'Desporto' },
  ];

  readonly DB = 'https://ioniccourse2023-default-rtdb.firebaseio.com';

  constructor(
    private http: HttpClient,
    private authService: AuthService
  ) {}

  ngOnInit() {
    this.loadEvents();
  }

  loadEvents() {
    this.isLoading = true;
    this.authService.token.pipe(
      take(1),
      switchMap(token =>
        this.http.get<any>(`${this.DB}/events.json?auth=${token}`)
      )
    ).subscribe(
      data => {
        this.events = data
          ? Object.keys(data).map(k => ({ id: k, ...data[k] }))
          : [];
        this.applyFilter();
        this.isLoading = false;
      },
      () => { this.isLoading = false; }
    );
  }

  applyFilter() {
    this.filteredEvents = this.selectedCategory === 'all'
      ? [...this.events]
      : this.events.filter(e => e.category === this.selectedCategory);
  }

  onCategoryChange(cat: string) {
    this.selectedCategory = cat;
    this.applyFilter();
  }
}
'@
    Set-Content $f4 $eventsContent
    Write-Host "✓ Fix 4: events.page.ts written with full implementation"
} else {
    Write-Host "✗ Fix 4: events.page.ts not found at $f4"
}

Write-Host ""

# ── FIX 5: Write events HTML ──────────────────────────────────────────────────
$f5 = "src\app\events\events.page.html"
if (Test-Path $f5) {
    $htmlContent = @'
<ion-header>
  <ion-toolbar>
    <ion-title>Eventos</ion-title>
  </ion-toolbar>
</ion-header>

<ion-content>
  <div style="padding: 12px; display: flex; gap: 8px; overflow-x: auto;">
    <ion-chip
      *ngFor="let cat of categories"
      [color]="selectedCategory === cat.value ? 'primary' : 'medium'"
      (click)="onCategoryChange(cat.value)">
      {{ cat.label }}
    </ion-chip>
  </div>

  <div *ngIf="isLoading" style="text-align:center; padding: 40px;">
    <ion-spinner name="crescent" color="primary"></ion-spinner>
  </div>

  <div *ngIf="!isLoading && filteredEvents.length === 0" style="text-align:center; padding: 40px;">
    <ion-icon name="calendar-outline" style="font-size: 48px; color: #ccc;"></ion-icon>
    <p style="color: #7A7570; margin-top: 12px;">Nenhum evento encontrado</p>
  </div>

  <ion-list *ngIf="!isLoading && filteredEvents.length > 0">
    <ion-card *ngFor="let event of filteredEvents">
      <img [src]="event.imageUrl" [alt]="event.title" style="width:100%; height:160px; object-fit:cover;" *ngIf="event.imageUrl"/>
      <ion-card-header>
        <ion-badge [color]="event.category === 'cultural' ? 'secondary' :
                           event.category === 'business' ? 'dark' :
                           event.category === 'food' ? 'warning' : 'primary'">
          {{ event.category }}
        </ion-badge>
        <ion-card-title style="margin-top: 8px;">{{ event.title }}</ion-card-title>
        <ion-card-subtitle>{{ event.date }} · {{ event.location }}</ion-card-subtitle>
      </ion-card-header>
      <ion-card-content>
        <p>{{ event.description }}</p>
        <div style="margin-top: 10px; display: flex; align-items: center; justify-content: space-between;">
          <span style="font-weight: 600; color: #C4531E;">
            {{ event.isFree ? 'Entrada livre' : '$' + event.price }}
          </span>
          <ion-chip color="success" *ngIf="event.isFree">Grátis</ion-chip>
        </div>
      </ion-card-content>
    </ion-card>
  </ion-list>
</ion-content>
'@
    Set-Content $f5 $htmlContent
    Write-Host "✓ Fix 5: events.page.html written"
} else {
    Write-Host "✗ Fix 5: events.page.html not found"
}

Write-Host ""
Write-Host "=== All fixes applied. Run: ionic serve ==="
Write-Host ""
