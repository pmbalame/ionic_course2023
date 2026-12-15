# bisect-restore-half2.ps1
#
# Round 2 of narrowing down the stack-overflow crash. Round 1 confirmed
# admin/host-tools/reports/support are NOT the cause. This restores the
# remaining four candidates: profile, shared/platform, shared/admin,
# shared/country-picker.
#
# Run from your project root, after bisect-restore-half1.ps1:
#   .\bisect-restore-half2.ps1
# Then run: ionic serve
#
# This time there should be NO "module not found" errors left at all -
# if the build still fails, it should ONLY be with "Maximum call stack
# size exceeded" (confirming the culprit is among these 4), or it
# succeeds entirely (meaning bisection somehow missed something and we
# need to re-check).

$disabledRoot = "_disabled_for_bisection"

$half2 = @(
    "src\app\profile",
    "src\app\shared\platform",
    "src\app\shared\admin",
    "src\app\shared\country-picker"
)

foreach ($folder in $half2) {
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
