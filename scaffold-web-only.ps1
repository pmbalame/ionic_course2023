# scaffold-web-only.ps1
#
# Scaffolds the page/module skeletons for the four web-only feature areas
# (Admin dashboard, Host tools, Reports, Customer support), plus the
# AdminGuard used to protect admin-only routes.
#
# Run this from your project root:
#   C:\dev\own\ionic_course2023> .\scaffold-web-only.ps1
#
# If PowerShell blocks the script from running, either:
#   - Run: Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
#     then re-run this script, OR
#   - Just copy/paste the individual "npx ionic generate ..." lines
#     below directly into your terminal one at a time instead.
#
# WHAT THIS DOES NOT DO (you still need to do these manually after):
#   1. Add WebOnlyGuard (and AdminGuard where noted) to each generated
#      *-routing.module.ts's canActivate array.
#   2. Register each new page's route in app-routing.module.ts.
#   3. Declare WebOnlyDirective in AppModule (or wherever your menu
#      component lives) so *appWebOnly works in the template.
#   4. Add menu entries wrapped in *appWebOnly for each new section.
#
# This script assumes platform.service.ts, web-only.directive.ts,
# web-only.guard.ts, and admin.service.ts already exist under
# src/app/shared/ (from earlier) — it does NOT recreate those.

Write-Host "Scaffolding web-only feature pages..." -ForegroundColor Cyan

# --- Admin dashboard -------------------------------------------------
# User management + listings moderation live as sub-pages under /admin.
npx ionic generate page admin
npx ionic generate page admin/users
npx ionic generate page admin/listings

# --- Host tools --------------------------------------------------------
# Host-facing management of their own listings, pricing, bookings.
npx ionic generate page host-tools

# --- Reports / analytics ----------------------------------------------
npx ionic generate page reports

# --- Customer support (chat/ticket handling) ---------------------------
npx ionic generate page support

# --- Admin role guard ---------------------------------------------------
# Separate from WebOnlyGuard: this one checks AdminService.isCurrentUserAdmin$
# and is needed on /admin and /reports (not /host-tools or /support, which
# only need WebOnlyGuard).
npx ionic generate guard shared/admin/admin

Write-Host ""
Write-Host "Done. Next steps:" -ForegroundColor Green
Write-Host "  1. Send me app-routing.module.ts so I can wire up the new routes"
Write-Host "     with WebOnlyGuard / AdminGuard applied correctly."
Write-Host "  2. Send me app.component.html/.ts so I can add the menu entries"
Write-Host "     wrapped in *appWebOnly, and declare WebOnlyDirective."
Write-Host "  3. I'll then fill in the actual page logic for each generated"
Write-Host "     page.ts/.html (currently just empty Ionic CLI boilerplate)."
