import { ComponentFixture, TestBed } from '@angular/core/testing';

import { EditRequisicionComponent } from './edit-requisicion.component';

describe('EditRequisicionComponent', () => {
  let component: EditRequisicionComponent;
  let fixture: ComponentFixture<EditRequisicionComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [ EditRequisicionComponent ]
    })
    .compileComponents();

    fixture = TestBed.createComponent(EditRequisicionComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
it('should calculate the total as the sum of all item totals', () => {
  component.items = [
    { total: 100 },
    { total: 200 },
    { total: 50 }
  ];
  expect(component.calcularTotal()).toBe(350);
});

it('should return 0 if there are no items', () => {
  component.items = [];
  expect(component.calcularTotal()).toBe(0);
});

it('should return 0 if items have no total property', () => {
  component.items = [{}, {}, {}];
  expect(component.calcularTotal()).toBe(0);
});

it('should return true for formValido if required fields and items are present', () => {
  component.requisitionName = 'Test Req';
  component.approvedBy = 'User';
  component.requiredDate = '2024-06-01';
  component.items = [{ total: 100 }];
  expect(component.formValido()).toBeTrue();
});

it('should return false for formValido if any required field is missing', () => {
  component.requisitionName = '';
  component.approvedBy = 'User';
  component.requiredDate = '2024-06-01';
  component.items = [{ total: 100 }];
  expect(component.formValido()).toBeFalse();

  component.requisitionName = 'Test Req';
  component.approvedBy = '';
  expect(component.formValido()).toBeFalse();

  component.approvedBy = 'User';
  component.requiredDate = '';
  expect(component.formValido()).toBeFalse();

  component.requiredDate = '2024-06-01';
  component.items = [];
  expect(component.formValido()).toBeFalse();
});
