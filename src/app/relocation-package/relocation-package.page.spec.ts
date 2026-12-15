import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RelocationPackagePage } from './relocation-package.page';

describe('RelocationPackagePage', () => {
  let component: RelocationPackagePage;
  let fixture: ComponentFixture<RelocationPackagePage>;

  beforeEach(async(() => {
    fixture = TestBed.createComponent(RelocationPackagePage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }));

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
