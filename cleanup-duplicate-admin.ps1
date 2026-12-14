<#
  cleanup-duplicate-admin.ps1
  Run this from your project root (C:\dev\own\ionic_course2023).

  What it does:
    Removes the mistaken duplicate admin scaffold at
    src/app/shared/admin/ that conflicted with the real,
    pre-existing structure at src/app/admin/.

  What it KEEPS (does not touch):
    - src/app/shared/admin/admin.service.ts (+ its .spec.ts)
    - src/app/shared/admin/admin.guard.ts (+ its .spec.ts)
    - Everything under src/app/admin/ (the real structure)

  What it REMOVES:
    - src/app/shared/admin/admin-routing.module.ts
    - src/app/shared/admin/admin.module.ts (+ its .spec.ts, if present)
    - src/app/shared/admin/dashboard/ (entire folder)

  Safety: only deletes a path if it actually exists. Prints exactly
  what it did (or skipped) so nothing happens silently.
#>

$ErrorActionPreference = 'Stop'

$root = Get-Location
Write-Host "Running in: $root" -ForegroundColor Cyan
Write-Host ""

function Remove-IfExists {
    param([string]$Path, [string]$Label)

    if (Test-Path $Path) {
        Remove-Item -Path $Path -Recurse -Force
        Write-Host "REMOVED: $Label" -ForegroundColor Green
    } else {
        Write-Host "SKIP: $Label (not found at $Path)" -ForegroundColor Yellow
    }
}

function Confirm-Kept {
    param([string]$Path, [string]$Label)

    if (Test-Path $Path) {
        Write-Host "KEPT (untouched): $Label" -ForegroundColor Cyan
    } else {
        Write-Host "WARNING: expected to keep $Label but it wasn't found at $Path -- check manually" -ForegroundColor Red
    }
}

$adminSharedDir = "src/app/shared/admin"

# --- Remove the mistaken duplicate files ---
Remove-IfExists "$adminSharedDir/admin-routing.module.ts" "admin-routing.module.ts (duplicate scaffold)"
Remove-IfExists "$adminSharedDir/admin.module.ts" "admin.module.ts (duplicate scaffold)"
Remove-IfExists "$adminSharedDir/admin.module.spec.ts" "admin.module.spec.ts (duplicate scaffold spec)"
Remove-IfExists "$adminSharedDir/dashboard" "dashboard/ folder (duplicate scaffold)"

Write-Host ""

# --- Confirm the real files are untouched ---
Confirm-Kept "$adminSharedDir/admin.service.ts" "admin.service.ts"
Confirm-Kept "$adminSharedDir/admin.service.spec.ts" "admin.service.spec.ts"
Confirm-Kept "$adminSharedDir/admin.guard.ts" "admin.guard.ts"
Confirm-Kept "$adminSharedDir/admin.guard.spec.ts" "admin.guard.spec.ts"
Confirm-Kept "src/app/admin/admin.module.ts" "src/app/admin/admin.module.ts (the REAL AdminPageModule)"
Confirm-Kept "src/app/admin/admin-routing.module.ts" "src/app/admin/admin-routing.module.ts (the REAL routing)"

Write-Host ""
Write-Host "Done. Next: share src/app/app-routing.module.ts so the broken" -ForegroundColor Cyan
Write-Host "duplicate 'admin' entry there can be removed and guards added" -ForegroundColor Cyan
Write-Host "to the real one." -ForegroundColor Cyan
