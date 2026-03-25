import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AuthRequisicionComponent } from './auth-requisicion.component';

describe('AuthRequisicionComponent', () => {
  let component: AuthRequisicionComponent;
  let fixture: ComponentFixture<AuthRequisicionComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [AuthRequisicionComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(AuthRequisicionComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
