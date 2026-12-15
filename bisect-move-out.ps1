# bisect-move-out.ps1
#
# Temporarily MOVES (not deletes) all newly-added folders out of src/app
# into a sibling folder called _disabled_for_bisection, so we can test
# whether the Angular build succeeds without them physically present in
# the TypeScript compilation scope (not just unreferenced in routing).
#
# Run from your project root:
#   .\bisect-move-out.ps1
#
# To restore everything afterward, run: .\bisect-restore.ps1

$disabledRoot = "_disabled_for_bisection"
New-Item -ItemType Directory -Force -Path $disabledRoot | Out-Null

$foldersToMove = @(
    "src\app\admin",
    "src\app\host-tools",
    "src\app\reports",
    "src\app\support",
    "src\app\profile",
    "src\app\shared\platform",
    "src\app\shared\admin",
    "src\app\shared\country-picker"
)

foreach ($folder in $foldersToMove) {
    if (Test-Path $folder) {
        $destName = $folder -replace '[\\/]', '__'
        Write-Host "Moving $folder -> $disabledRoot\$destName"
        Move-Item -Path $folder -Destination "$disabledRoot\$destName"
    } else {
        Write-Host "Skipping (not found): $folder" -ForegroundColor Yellow
    }
}

Write-Host ""
Write-Host "Done. Now run: ionic serve" -ForegroundColor Green
Write-Host "When finished testing, run .\bisect-restore.ps1 to put everything back." -ForegroundColor Green
