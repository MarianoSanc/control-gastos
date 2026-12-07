/// <reference types="jasmine" />

import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { ActivatedRoute } from '@angular/router';
import { NgMultiSelectDropDownModule } from 'ng-multiselect-dropdown';
import { of } from 'rxjs';
import Swal from 'sweetalert2';
import { ApiService } from '../api.service';
import { ComprobantesPartidaComponent } from '../shared/viaticos/comprobantes-partida.component';
import { ViaticosComponent } from './viaticos.component';

describe('Interfaz compartida de viáticos', () => {
  let fixture: ComponentFixture<ViaticosComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [ViaticosComponent],
      imports: [CommonModule, FormsModule, HttpClientTestingModule, NgMultiSelectDropDownModule.forRoot(), ComprobantesPartidaComponent],
      providers: [
        { provide: ActivatedRoute, useValue: { snapshot: { data: {} }, queryParams: of({ id: 'usuario' }) } },
        { provide: ApiService, useValue: { postPO: () => of({ result: [] }) } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ViaticosComponent); fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
  });

  it('mantiene un único formulario y alterna las secciones sin perder datos', () => {
    const element: HTMLElement = fixture.nativeElement;
    const fecha = element.querySelector<HTMLInputElement>('#viatico-fecha')!;
    fecha.value = '2026-11-26'; fecha.dispatchEvent(new Event('input')); fixture.detectChanges();
    element.querySelector<HTMLButtonElement>('#viatico-tab-partidas')!.click(); fixture.detectChanges();
    expect(element.querySelector<HTMLElement>('#viatico-panel-datos')!.hidden).toBeTrue();
    expect(element.querySelector<HTMLElement>('#viatico-panel-partidas')!.hidden).toBeFalse();
    element.querySelector<HTMLButtonElement>('#viatico-tab-datos')!.click(); fixture.detectChanges();
    expect(fecha.value).toBe('2026-11-26'); expect(element.querySelectorAll('#viatico-fecha').length).toBe(1);
  });

  it('presenta la selección de existentes e informa cuando no hay registros', async () => {
    await fixture.componentInstance.cambiarModo('existente'); fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('#viatico-record')).not.toBeNull();
    expect(element.textContent).toContain('No tienes viáticos pendientes');
  });

  it('restaura el selector al rechazar el descarte de cambios', async () => {
    const component = fixture.componentInstance;
    component.modo = 'existente';
    component.viaticosDisponibles = [{ name: 'VTC001-2026' }, { name: 'VTC002-2026' }];
    component.viaticoSeleccionado = component.viaticosDisponibles[0];
    component.viaticoNumber = component.folioSeleccionado = 'VTC001-2026';
    component.requiredDate = '2026-11-26';
    spyOn(Swal, 'fire').and.resolveTo({ isConfirmed: false, isDenied: false, isDismissed: true });
    fixture.detectChanges(); await fixture.whenStable();
    const select = fixture.nativeElement.querySelector('#viatico-record') as HTMLSelectElement;
    select.value = 'VTC002-2026'; select.dispatchEvent(new Event('change'));
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges(); await fixture.whenStable();
    expect(component.viaticoNumber).toBe('VTC001-2026'); expect(select.value).toBe('VTC001-2026');
    expect(component.requiredDate).toBe('2026-11-26');
  });
});
