# bisect-restore-single.ps1
#
# Restores exactly ONE of the 4 remaining suspect folders (from
# _disabled_for_bisection) at a time, so we can find the single true
# culprit rather than testing them in a group.
#
# IMPORTANT: run bisect-move-out.ps1 first if not already in the
# "everything moved out" state.
#
# Usage (run ONE of these, test, then move to the next):
#   .\bisect-restore-single.ps1 -Which platform
#   .\bisect-restore-single.ps1 -Which admin
#   .\bisect-restore-single.ps1 -Which countrypicker
#   .\bisect-restore-single.ps1 -Which profile     (also restores countrypicker, since profile needs it)
#
# After each one, run: ionic serve
# If it crashes, that's your culprit - stop here and tell Claude which one.
# If it doesn't crash, run bisect-move-out.ps1 again to reset, then try the next -Which value.

param(
    [Parameter(Mandatory=$true)]
    [ValidateSet("platform", "admin", "countrypicker", "profile")]
    [string]$Which
)

$disabledRoot = "_disabled_for_bisection"

function Restore-Folder($folder) {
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

switch ($Which) {
    "platform" {
        Restore-Folder "src\app\shared\platform"
    }
    "admin" {
        Restore-Folder "src\app\shared\admin"
    }
    "countrypicker" {
        Restore-Folder "src\app\shared\country-picker"
    }
    "profile" {
        # profile.module.ts imports CountryPickerModule, so both are needed
        # for profile to compile at all - testing profile alone isn't
        # possible without also restoring country-picker.
        Restore-Folder "src\app\shared\country-picker"
        Restore-Folder "src\app\profile"
    }
}

Write-Host ""
Write-Host "Done. Now run: ionic serve" -ForegroundColor Green
