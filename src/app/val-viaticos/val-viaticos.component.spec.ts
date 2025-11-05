import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ValViaticosComponent } from './val-viaticos.component';

describe('ValViaticosComponent', () => {
  let component: ValViaticosComponent;
  let fixture: ComponentFixture<ValViaticosComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [ ValViaticosComponent ]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ValViaticosComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
