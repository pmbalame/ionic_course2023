import { Injectable } from '@angular/core';
import { CanLoad, UrlTree, Route, UrlSegment } from '@angular/router';
import { Observable, of } from 'rxjs';
import { switchMap, take, tap} from 'rxjs/operators';
import { AuthService } from './auth.service';
import { Router } from '@angular/router';
import { goToLogin } from './login-redirect';

@Injectable({
  providedIn: 'root'
})
export class AuthGuard implements CanLoad {

  constructor(private authService: AuthService, private router: Router){

  }
  canLoad(
    route: Route,
    segments: UrlSegment[]
    ): Observable<boolean > | Promise<boolean > | boolean{


      return this.authService.userIsAuthenticated.pipe(
        take(1),
        switchMap(isAuthenticated => {
          if(!isAuthenticated){
            return this.authService.autoLogin();
          }else {
            return of (isAuthenticated);
          }
        }),
        tap(isAuthenticated => {
          if (!isAuthenticated){
          goToLogin(this.router, '/' + segments.map(s => s.path).join('/'));
        }
      }));

  }

}
