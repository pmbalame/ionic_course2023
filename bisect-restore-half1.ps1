# bisect-restore-half1.ps1
#
# Round 1 of narrowing down the stack-overflow crash: restores ONLY the
# CLI-generated folders (admin, host-tools, reports, support), leaving
# profile and the shared/* additions still moved out.
#
# Run from your project root, AFTER bisect-move-out.ps1:
#   .\bisect-restore-half1.ps1
# Then run: ionic serve
#
# NOTE: This will still show "module not found" errors for profile/
# shared/platform/shared/admin/shared/country-picker since those stay
# moved out - that's expected and fine. We're only checking whether the
# "Maximum call stack size exceeded" crash comes back or not.

$disabledRoot = "_disabled_for_bisection"

$half1 = @(
    "src\app\admin",
    "src\app\host-tools",
    "src\app\reports",
    "src\app\support"
)

foreach ($folder in $half1) {
    $destName = $folder -replace '[\\/]', '__'
    $sourcePath = "$disabledRoot\$destName"
    if (Test-Path $sourcePath) {
        $originalParent = Split-Path $folder -Parent
        if (-not (Test-Path $originalParent)) {
            New-Item -ItemType Directory -Force -Path $originalParent | Out-Null
        }
        Write-Host "Restoring $sourcePath -> $folder"
        Move-Item -Path $sourcePath -Destination $folder
    } else {
        Write-Host "Already restored or not found: $sourcePath" -ForegroundColor Yellow
    }
}

Write-Host ""
Write-Host "Done. Now run: ionic serve" -ForegroundColor Green
Write-Host "Check specifically for 'Maximum call stack size exceeded' vs just 'module not found' errors." -ForegroundColor Green
