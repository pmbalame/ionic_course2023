# fix-bookable.ps1
# Run from project root: .\fix-bookable.ps1

$file = "src\app\places\discover\place-detail\place-detail.page.ts"
$content = Get-Content $file -Raw

# Replace both occurrences of the userId check
$fixed = $content -replace 'this\.isBookable = place\.userId !== fetchedUserId;', 'this.isBookable = new Date(place.availableTo) >= new Date();'

Set-Content $file $fixed

Write-Host "Done! isBookable now checks date availability instead of userId."
Write-Host ""

# Verify
$verify = Get-Content $file | Select-String "isBookable"
Write-Host "Current isBookable lines:"
$verify | ForEach-Object { Write-Host "  $_" }
