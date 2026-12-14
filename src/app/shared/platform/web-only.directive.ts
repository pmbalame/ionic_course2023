import { Directive, TemplateRef, ViewContainerRef, OnInit } from '@angular/core';
import { PlatformService } from './platform.service';

/**
 * Structural directive to show content only when running in a browser
 * (web-only features: Admin dashboard, Host tools, Reports/analytics,
 * Customer support). Hidden entirely in the native Android/iOS app build.
 *
 * Usage:
 *   <ion-item *appWebOnly routerLink="/admin">Admin Dashboard</ion-item>
 *
 * Note: this only hides the UI entry point. It does NOT stop someone
 * from navigating straight to a web-only route via a direct URL — pair
 * this with WebOnlyGuard on the actual route for real protection.
 */
@Directive({
  selector: '[appWebOnly]'
})
export class WebOnlyDirective implements OnInit {
  constructor(
    private templateRef: TemplateRef<any>,
    private viewContainer: ViewContainerRef,
    private platformService: PlatformService
  ) {}

  ngOnInit() {
    if (this.platformService.isWeb) {
      this.viewContainer.createEmbeddedView(this.templateRef);
    } else {
      this.viewContainer.clear();
    }
  }
}