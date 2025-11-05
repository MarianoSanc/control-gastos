import { ComponentFixture, TestBed } from '@angular/core/testing';

import { EditViaticosComponent } from './edit-viaticos.component';

describe('EditViaticosComponent', () => {
  let component: EditViaticosComponent;
  let fixture: ComponentFixture<EditViaticosComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [ EditViaticosComponent ]
    })
    .compileComponents();

    fixture = TestBed.createComponent(EditViaticosComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
