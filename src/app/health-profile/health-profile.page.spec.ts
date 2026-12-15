import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HealthProfilePage } from './health-profile.page';

describe('HealthProfilePage', () => {
  let component: HealthProfilePage;
  let fixture: ComponentFixture<HealthProfilePage>;

  beforeEach(async(() => {
    fixture = TestBed.createComponent(HealthProfilePage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }));

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
