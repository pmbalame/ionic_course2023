# regenerate-via-cli.ps1
#
# Deletes the 4 hand-written folders (profile, shared/platform,
# shared/admin, shared/country-picker) and regenerates their skeletons
# using the Angular/Ionic CLI generators instead -- matching how
# admin/host-tools/reports/support were created, which tested clean in
# our bisection. This is a known fix for "Maximum call stack size
# exceeded" in @ngtools/webpack tied to manually-authored NgModules
# (see: https://github.com/angular/angular-cli/issues/23814).
#
# After running this, the generated files will be EMPTY BOILERPLATE --
# Claude will give you the exact content to paste into each one next.
#
# Run from your project root:
#   .\regenerate-via-cli.ps1

Write-Host "Removing hand-written folders..." -ForegroundColor Cyan
Remove-Item -Recurse -Force "src\app\profile" -ErrorAction SilentlyContinue
Remove-Item -Recurse -Force "src\app\shared\platform" -ErrorAction SilentlyContinue
Remove-Item -Recurse -Force "src\app\shared\admin" -ErrorAction SilentlyContinue
Remove-Item -Recurse -Force "src\app\shared\country-picker" -ErrorAction SilentlyContinue

Write-Host ""
Write-Host "Regenerating via CLI..." -ForegroundColor Cyan

# Profile page (was hand-written before -- regenerate properly this time)
npx ionic generate page profile

# Platform service + web-only directive + web-only guard
npx ng generate service shared/platform/platform
npx ng generate directive shared/platform/web-only
npx ng generate guard shared/platform/web-only

# Admin service (admin.guard.ts already exists correctly from earlier CLI generation)
npx ng generate service shared/admin/admin

# Country picker component + module
npx ng generate component shared/country-picker/country-picker
npx ng generate module shared/country-picker/country-picker

Write-Host ""
Write-Host "Done. These files now exist as CLI-generated skeletons (empty logic)." -ForegroundColor Green
Write-Host "Claude will now give you the exact content to paste into each one." -ForegroundColor Green
