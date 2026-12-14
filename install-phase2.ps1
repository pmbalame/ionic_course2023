# install-phase2.ps1

Write-Host ""
Write-Host "=== StayDiscover Phase 2 Install ==="
Write-Host ""

$dl = "$env:USERPROFILE\Downloads\phase2\phase2"

foreach ($mod in @("healthcare","authorities","jobs")) {
    if (!(Test-Path "src\app\$mod")) {
        New-Item -ItemType Directory "src\app\$mod" | Out-Null
    }
}

$files = @(
    "healthcare\healthcare.page.ts",
    "healthcare\healthcare.page.html",
    "healthcare\healthcare.page.scss",
    "healthcare\healthcare.module.ts",
    "authorities\authorities.page.ts",
    "authorities\authorities.page.html",
    "authorities\authorities.page.scss",
    "authorities\authorities.module.ts",
    "jobs\jobs.page.ts",
    "jobs\jobs.page.html",
    "jobs\jobs.page.scss",
    "jobs\jobs.module.ts"
)

foreach ($f in $files) {
    $src = "$dl\$f"
    $folder = ($f -split "\\")[0]
    $dest = "src\app\$folder\"
    if (Test-Path $src) {
        Copy-Item $src -Destination $dest -Force
        Write-Host "OK: $f"
    } else {
        Write-Host "MISSING: $src"
    }
}

$rf = "src\app\app-routing.module.ts"
$rc = Get-Content $rf -Raw
if ($rc -notmatch "healthcare") {
    $r1 = "  { path: 'healthcare', loadChildren: () => import('./healthcare/healthcare.module').then(m => m.HealthcarePageModule) },"
    $r2 = "  { path: 'authorities', loadChildren: () => import('./authorities/authorities.module').then(m => m.AuthoritiesPageModule) },"
    $r3 = "  { path: 'jobs', loadChildren: () => import('./jobs/jobs.module').then(m => m.JobsPageModule) },"
    $rc = $rc.Replace("];", "$r1`n$r2`n$r3`n];")
    Set-Content $rf $rc
    Write-Host "Routes added"
}

$mf = "src\app\app.component.html"
$mc = Get-Content $mf -Raw
$logout = '<ion-item lines="none" (click)="onLogout()" button>'
if ($mc -notmatch "routerLink=""/healthcare""") {
    $links  = '<ion-item lines="none" routerLink="/healthcare" routerDirection="forward" button>' + "`n"
    $links += '        <ion-icon name="medical-outline" slot="start"></ion-icon>' + "`n"
    $links += '        <ion-label>Saude</ion-label>' + "`n"
    $links += '      </ion-item>' + "`n"
    $links += '      <ion-item lines="none" routerLink="/authorities" routerDirection="forward" button>' + "`n"
    $links += '        <ion-icon name="shield-outline" slot="start"></ion-icon>' + "`n"
    $links += '        <ion-label>Autoridades</ion-label>' + "`n"
    $links += '      </ion-item>' + "`n"
    $links += '      <ion-item lines="none" routerLink="/jobs" routerDirection="forward" button>' + "`n"
    $links += '        <ion-icon name="briefcase-outline" slot="start"></ion-icon>' + "`n"
    $links += '        <ion-label>Empregos</ion-label>' + "`n"
    $links += '      </ion-item>' + "`n"
    $links += "      $logout"
    $mc = $mc.Replace($logout, $links)
    Set-Content $mf $mc
    Write-Host "Menu links added"
}

Write-Host ""
Write-Host "Done! Now run: ionic serve"
Write-Host "Test: localhost:8100/healthcare"
Write-Host "Test: localhost:8100/authorities"
Write-Host "Test: localhost:8100/jobs"
