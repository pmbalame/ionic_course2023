import { ComponentFixture, TestBed } from '@angular/core/testing';
import { LocalServicesPage } from './local-services.page';

describe('LocalServicesPage', () => {
  let component: LocalServicesPage;
  let fixture: ComponentFixture<LocalServicesPage>;

  beforeEach(async(() => {
    fixture = TestBed.createComponent(LocalServicesPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }));

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
