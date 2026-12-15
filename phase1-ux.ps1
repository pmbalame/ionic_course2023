# phase1-ux.ps1 — Apply all Phase 1 UX improvements

Write-Host "`n=== StayDiscover Phase 1 UX Improvements ===`n"

# ── 1. PULL-TO-REFRESH on discover page ──────────────────────────────────────
$discoverHtml = "src\app\places\discover\discover.page.html"
if (Test-Path $discoverHtml) {
    $c = Get-Content $discoverHtml -Raw
    if ($c -notmatch "ion-refresher") {
        $c = $c -replace '(<ion-content)', '<ion-content>
  <ion-refresher slot="fixed" (ionRefresh)="onRefresh($event)">
    <ion-refresher-content pullingIcon="chevron-down-circle-outline" refreshingSpinner="crescent"></ion-refresher-content>
  </ion-refresher>
  <!-- REPLACED -->'
        $c = $c -replace '<ion-content>
  <ion-refresher', '<ion-content'
        $c = $c -replace '<!-- REPLACED -->', ''
        Set-Content $discoverHtml $c
        Write-Host "  pull-to-refresh added to discover.page.html"
    } else {
        Write-Host "  pull-to-refresh already present"
    }
}

# ── 2. SEARCH BAR on discover page ───────────────────────────────────────────
$discoverTs = "src\app\places\discover\discover.page.ts"
if (Test-Path $discoverTs) {
    $c = Get-Content $discoverTs -Raw
    if ($c -notmatch "searchTerm") {
        # Add searchTerm property after loadedPlaces
        $c = $c -replace '(private loadedPlaces: Place\[\] = \[\];)', '$1
  searchTerm = '''';'
        # Add onSearch method before applyFilter
        $c = $c -replace '(private applyFilter\(\))', 'onSearch(event: any) {
    this.searchTerm = event.target.value?.toLowerCase() || '''';
    this.applyFilter();
  }

  onRefresh(event: any) {
    this.placesService.fetchPlaces().subscribe(() => {
      event.target.complete();
    });
  }

  $1'
        # Filter by searchTerm in applyFilter
        $c = $c -replace '(let bookable = this\.loadedPlaces\.filter\(place => place\.userId !== userId\);)', '$1
      if (this.searchTerm) {
        bookable = bookable.filter(place =>
          place.title.toLowerCase().includes(this.searchTerm) ||
          (place.location?.address || '''').toLowerCase().includes(this.searchTerm)
        );
      }'
        Set-Content $discoverTs $c
        Write-Host "  search + refresh methods added to discover.page.ts"
    } else {
        Write-Host "  search already present"
    }
}

Write-Host ""
Write-Host "=== Phase 1 UX script done ==="
Write-Host "Now copy the new HTML files and run ionic serve"
