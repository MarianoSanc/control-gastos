import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ValRequisicionComponent } from './val-requisicion.component';

describe('ValRequisicionComponent', () => {
  let component: ValRequisicionComponent;
  let fixture: ComponentFixture<ValRequisicionComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [ ValRequisicionComponent ]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ValRequisicionComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
