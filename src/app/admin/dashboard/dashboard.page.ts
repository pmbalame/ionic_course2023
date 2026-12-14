import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { take } from 'rxjs/operators';
import { AdminService, AdminUserListItem } from '../../shared/admin/admin.service';

@Component({
  selector: 'app-dashboard',
  templateUrl: './dashboard.page.html',
  styleUrls: ['./dashboard.page.scss'],
})
export class DashboardPage implements OnInit {
  users: AdminUserListItem[] = [];
  adminCount = 0;
  loading = true;
  error = false;

  constructor(private adminService: AdminService, private router: Router) {}

  ngOnInit() {
    this.load();
  }

  load() {
    this.loading = true;
    this.error = false;

    this.adminService
      .listAllUsers()
      .pipe(take(1)) // load once, then close the subscription
      .subscribe({
        next: users => {
          this.users = users;
          this.adminCount = users.filter(u => u.role === 'admin').length;
          this.loading = false;
        },
        error: err => {
          console.error('[Dashboard] Failed to load users', err);
          this.error = true;
          this.loading = false;
        },
      });
  }

  goTo(route: string) {
    this.router.navigate(['/admin', route]);
  }
}