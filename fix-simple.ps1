# fix-simple.ps1
# Fixes isBookable and adds health profile menu link
# Events files are copied separately

Write-Host "`n=== StayDiscover Fixes ===`n"

# FIX 1: isBookable - remove old userId line
$f1 = "src\app\places\discover\place-detail\place-detail.page.ts"
if (Test-Path $f1) {
    $c = Get-Content $f1 -Raw
    $old = 'this.isBookable = place.userId !== fetchedUserId;'
    if ($c -match [regex]::Escape($old)) {
        $c = $c.Replace($old, '')
        Set-Content $f1 $c
        Write-Host "Fix 1 done: removed old userId isBookable check"
    } else {
        Write-Host "Fix 1: userId check already removed"
    }
    Get-Content $f1 | Select-String "isBookable"
} else {
    Write-Host "Fix 1 ERROR: file not found - $f1"
}

Write-Host ""

# FIX 2: Add health profile to menu
$f2 = "src\app\app.component.html"
if (Test-Path $f2) {
    $c = Get-Content $f2 -Raw
    if ($c -notmatch "health-profile") {
        $link = '<ion-item lines="none" routerLink="/health-profile" routerDirection="forward" button>'
        $link += "`n        <ion-icon name=`"heart-circle-outline`" slot=`"start`"></ion-icon>"
        $link += "`n        <ion-label>Perfil de Saude</ion-label>"
        $link += "`n      </ion-item>"
        $target = '<ion-item lines="none" (click)="onLogout()" button>'
        $c = $c.Replace($target, $link + "`n      " + $target)
        Set-Content $f2 $c
        Write-Host "Fix 2 done: health profile link added to menu"
    } else {
        Write-Host "Fix 2: health profile link already in menu"
    }
} else {
    Write-Host "Fix 2 ERROR: app.component.html not found"
}

Write-Host ""

# SHOW booking files
Write-Host "=== Booking files ==="
Get-ChildItem -Recurse src\app\bookings -Include *.ts | Select-Object Name, FullName

Write-Host ""
Write-Host "=== Done. Now copy events files and run ionic serve ==="
