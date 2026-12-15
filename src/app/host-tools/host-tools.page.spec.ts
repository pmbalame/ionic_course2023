import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HostToolsPage } from './host-tools.page';

describe('HostToolsPage', () => {
  let component: HostToolsPage;
  let fixture: ComponentFixture<HostToolsPage>;

  beforeEach(() => {
    fixture = TestBed.createComponent(HostToolsPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
