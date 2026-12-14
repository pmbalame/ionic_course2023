# apply-capulana.ps1
# Applies Capulana theme to StayDiscover Ionic app

$globalScss = "src\global.scss"

$theme = @"

/* ═══════════════════════════════════════════
   STAYDISCOVER — CAPULANA THEME
   Dark charcoal · Rust · Capulana gold
   ═══════════════════════════════════════════ */

:root {
  --sd-charcoal:    #1A1814;
  --sd-rust:        #C4531E;
  --sd-rust-light:  #F0997B;
  --sd-gold:        #E8A020;
  --sd-gold-light:  #FAEEDA;
  --sd-forest:      #0D3D30;
  --sd-ocean:       #1D9E75;
  --sd-sand:        #F5F0E8;
  --sd-white:       #FFFFFF;
  --sd-muted:       #7A7570;

  /* Ionic overrides */
  --ion-color-primary:          #C4531E;
  --ion-color-primary-rgb:      196, 83, 30;
  --ion-color-primary-contrast: #FFFFFF;
  --ion-color-primary-shade:    #993C1D;
  --ion-color-primary-tint:     #D85A30;

  --ion-color-secondary:          #E8A020;
  --ion-color-secondary-rgb:      232, 160, 32;
  --ion-color-secondary-contrast: #412402;
  --ion-color-secondary-shade:    #BA7517;
  --ion-color-secondary-tint:     #EF9F27;

  --ion-color-dark:          #1A1814;
  --ion-color-dark-rgb:      26, 24, 20;
  --ion-color-dark-contrast: #FFFFFF;
  --ion-color-dark-shade:    #0D0C0A;
  --ion-color-dark-tint:     #2A2520;

  --ion-background-color:     #F5F0E8;
  --ion-background-color-rgb: 245, 240, 232;
  --ion-text-color:           #1A1814;
  --ion-text-color-rgb:       26, 24, 20;

  --ion-font-family: -apple-system, BlinkMacSystemFont, 'Helvetica Neue', sans-serif;
}

/* ── TOOLBAR (header bars) ── */
ion-toolbar {
  --background: #1A1814;
  --color:      #FFFFFF;
  --border-color: transparent;
}

/* Capulana stripe under every toolbar */
ion-toolbar::after {
  content: '';
  display: block;
  height: 3px;
  background: linear-gradient(
    90deg,
    #C4531E 0% 33%,
    #E8A020 33% 66%,
    #0D3D30 66% 100%
  );
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
}

ion-title {
  color: #FFFFFF;
  font-weight: 600;
  letter-spacing: 0.02em;
}

/* ── TAB BAR ── */
ion-tab-bar {
  --background:        #1A1814;
  --color:             rgba(255,255,255,0.5);
  --color-selected:    #E8A020;
  --border-color:      #2A2520;
  border-top: 3px solid transparent;
  border-image: linear-gradient(90deg, #C4531E 33%, #E8A020 33% 66%, #0D3D30 66%) 1;
}

ion-tab-button {
  --color:          rgba(255,255,255,0.5);
  --color-selected: #E8A020;
}

/* ── BUTTONS ── */
ion-button[color="primary"],
ion-button:not([color]) {
  --background:         #C4531E;
  --background-hover:   #993C1D;
  --background-activated: #993C1D;
  --color:              #FFFFFF;
  --border-radius:      8px;
  font-weight: 600;
  letter-spacing: 0.03em;
}

ion-button[color="secondary"] {
  --background:         #E8A020;
  --color:              #412402;
  --border-radius:      8px;
  font-weight: 600;
}

/* ── SEGMENT (ALL PLACES / BOOKABLE) ── */
ion-segment {
  --background: rgba(26,24,20,0.06);
}

ion-segment-button {
  --color:               #7A7570;
  --color-checked:       #FFFFFF;
  --background-checked:  #C4531E;
  --indicator-color:     #C4531E;
  font-weight: 500;
  font-size: 13px;
  text-transform: uppercase;
  letter-spacing: 0.06em;
}

/* ── CARDS ── */
ion-card {
  --background:    #FFFFFF;
  border-radius:   12px;
  border:          0.5px solid rgba(26,24,20,0.10);
  box-shadow:      none;
  overflow:        hidden;
}

ion-card-header {
  padding-bottom: 4px;
}

ion-card-title {
  font-size:   16px;
  font-weight: 600;
  color:       #1A1814;
}

ion-card-subtitle {
  color:       #C4531E;
  font-weight: 500;
  font-size:   13px;
}

/* Left accent stripe on list items */
ion-item {
  --background:           #FFFFFF;
  --border-color:         rgba(26,24,20,0.08);
  --padding-start:        16px;
  --inner-padding-end:    16px;
}

/* ── PRICE LABELS ── */
.price-label {
  color:       #C4531E;
  font-weight: 600;
  font-size:   14px;
}

/* ── HEALTH BADGES ── */
.health-badge-safe    { background: #E1F5EE; color: #085041; border-radius: 4px; padding: 2px 7px; font-size: 11px; font-weight: 500; }
.health-badge-warning { background: #FAEEDA; color: #633806; border-radius: 4px; padding: 2px 7px; font-size: 11px; font-weight: 500; }
.health-badge-blocked { background: #FAECE7; color: #712B13; border-radius: 4px; padding: 2px 7px; font-size: 11px; font-weight: 500; }

/* ── CAPULANA DIVIDER ── */
.capulana-divider {
  height: 3px;
  background: linear-gradient(90deg, #C4531E 33%, #E8A020 33% 66%, #0D3D30 66%);
  border-radius: 2px;
  margin: 12px 0;
}

/* ── BACK BUTTON ── */
ion-back-button {
  --color: #E8A020;
}

/* ── SPINNER ── */
ion-spinner {
  color: #C4531E;
}

/* ── TOAST ── */
ion-toast {
  --background: #1A1814;
  --color:      #FFFFFF;
}

/* ── LOADING ── */
ion-loading {
  --background: #1A1814;
  --spinner-color: #E8A020;
  --message-color: #FFFFFF;
}
"@

# Append to global.scss
Add-Content $globalScss $theme
Write-Host "Capulana theme applied to $globalScss"
Write-Host ""
Write-Host "Changes made:"
Write-Host "  toolbar     -> charcoal #1A1814 + capulana stripe"
Write-Host "  tab bar     -> charcoal + gold selected + capulana border"
Write-Host "  buttons     -> rust #C4531E primary, gold #E8A020 secondary"
Write-Host "  segment     -> rust checked state"
Write-Host "  cards       -> white + subtle border"
Write-Host "  back button -> gold"
Write-Host "  health badges -> teal/amber/coral"
Write-Host ""
Write-Host "Run: ionic serve"
