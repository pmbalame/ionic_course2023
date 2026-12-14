# bisect-restore.ps1
#
# Restores everything moved out by bisect-move-out.ps1 back to its
# original location under src/app.
#
# Run from your project root:
#   .\bisect-restore.ps1

$disabledRoot = "_disabled_for_bisection"

if (-not (Test-Path $disabledRoot)) {
    Write-Host "Nothing to restore - $disabledRoot does not exist." -ForegroundColor Yellow
    exit
}

Get-ChildItem -Path $disabledRoot -Directory | ForEach-Object {
    $originalPath = $_.Name -replace '__', '\'
    $originalParent = Split-Path $originalPath -Parent
    if ($originalParent -and -not (Test-Path $originalParent)) {
        New-Item -ItemType Directory -Force -Path $originalParent | Out-Null
    }
    Write-Host "Restoring $($_.FullName) -> $originalPath"
    Move-Item -Path $_.FullName -Destination $originalPath
}

Remove-Item -Path $disabledRoot -Recurse -Force -ErrorAction SilentlyContinue

Write-Host ""
Write-Host "Done. All folders restored." -ForegroundColor Green
