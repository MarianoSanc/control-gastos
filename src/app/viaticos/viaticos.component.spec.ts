/// <reference types="jasmine" />

import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { ActivatedRoute } from '@angular/router';
import { NgMultiSelectDropDownModule } from 'ng-multiselect-dropdown';
import { of } from 'rxjs';
import { By } from '@angular/platform-browser';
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

  it('captura facturas PDF en una partida y deja los importes individuales pendientes para RH', async () => {
    const component = fixture.componentInstance;
    await component.seleccionarItem(null);
    component.editedItem = { description: 'Hospedaje', estimatedPrice: 300 };
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    const child = fixture.debugElement.query(By.directive(ComprobantesPartidaComponent)).componentInstance as ComprobantesPartidaComponent;
    child.nuevoFormatoFactura = 'soporte'; fixture.detectChanges();
    const pdf = new File(['factura'], 'factura.pdf', { type: 'application/pdf' });
    const input = fixture.nativeElement.querySelector('app-comprobantes-partida input[type="file"]') as HTMLInputElement;
    const transfer = new DataTransfer(); transfer.items.add(pdf); input.files = transfer.files;
    input.dispatchEvent(new Event('change')); fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    const importe = fixture.nativeElement.querySelector('#viatico-importe') as HTMLInputElement;
    expect(importe.readOnly).toBeFalse(); expect(child.documentos[0].total).toBeNull();
    expect(fixture.nativeElement.querySelector('details input[type="number"]')).toBeNull();
    importe.value = '350'; importe.dispatchEvent(new Event('input'));
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    expect(child.documentos[0].total).toBeNull();
    child.documentos[0].tarjeta = 'otra'; child.cambio(child.documentos[0]);
    const segundo = new File(['otra factura'], 'segunda.pdf', { type: 'application/pdf' });
    child.agregar({ target: { files: [segundo], value: 'seleccion' } } as unknown as Event);
    child.documentos[1].tarjeta = 'negocios'; child.cambio(child.documentos[1]);
    expect(component.editedItem.estimatedPrice).toBe(350);
    component.aplicarPartida(); fixture.detectChanges();
    expect(component.errorPartida).toBe(''); expect(component.items[0].total).toBe(350);
    expect(component.documentosCargados[1].length).toBe(2); expect(component.documentosCargados[1][0].file).toBe(pdf);
    expect(component.documentosCargados[1].every(doc => doc.total === null)).toBeTrue();
    expect(component.partidaComprobada(component.items[0])).toBeFalse();
    expect(component.partidaListaParaValidacion(component.items[0])).toBeTrue();
    expect(component.resumen.pendiente).toBe(350); expect(component.calcularTotal()).toBe(350);
  });

  it('permite aplicar Otro con el importe de la partida vacío y sin solicitar aclaraciones', async () => {
    const component = fixture.componentInstance;
    component.gastosViaticos = [{ gasto: 'Alimentos' }]; await component.seleccionarItem(null);
    component.editedItem.description = 'Alimentos'; fixture.detectChanges(); await fixture.whenStable();
    const child = fixture.debugElement.query(By.directive(ComprobantesPartidaComponent)).componentInstance as ComprobantesPartidaComponent;
    child.nuevoTipo = 'Otro'; fixture.detectChanges();
    const file = new File(['ticket'], 'ticket.png', { type: 'image/png' });
    const input = fixture.nativeElement.querySelector('app-comprobantes-partida input[type="file"]') as HTMLInputElement;
    const transfer = new DataTransfer(); transfer.items.add(file); input.files = transfer.files;
    input.dispatchEvent(new Event('change')); fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    const importe = fixture.nativeElement.querySelector('#viatico-importe') as HTMLInputElement;
    expect(importe.required).toBeFalse(); expect(importe.min).toBe('0');
    importe.value = ''; importe.dispatchEvent(new Event('input'));
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    expect(importe.validity.valid).toBeTrue(); expect(component.editorRequiereAclaraciones).toBeFalse();
    expect(fixture.nativeElement.textContent).not.toContain('Completa las aclaraciones de las facturas');
    component.aplicarPartida(); fixture.detectChanges();
    expect(component.errorPartida).toBe(''); expect(component.items[0].total).toBe(0);
    expect(component.documentosCargados[1][0].total).toBeNull();
    expect(component.documentosCargados[1][0].aclaraciones).toBe('');
    expect(component.partidasSinAclaraciones).toBe(0);
  });
  it('conserva importes históricos al reabrir una partida y no los reparte entre nuevas facturas', async () => {
    const component = fixture.componentInstance;
    const item = { item: 1, description: 'Hospedaje', total: 500, estimatedPrice: 500 };
    component.items = [item];
    component.documentosCargados = { 1: [{ id: 30, tipoDocumento: 'Factura', tarjeta: 'otra', total: 200, concepto_documento: 'Hospedaje revisado por RH' }] };
    await component.seleccionarItem(item);
    component.documentosEdicion.push({ tipoDocumento: 'Factura', tarjeta: 'otra', total: null,
      file: new File(['nuevo'], 'nuevo.pdf', { type: 'application/pdf' }) });
    component.alCambiarComprobantes(); component.editedItem.estimatedPrice = 600;
    component.aplicarPartida();
    expect(component.errorPartida).toBe(''); expect(component.items[0].total).toBe(600);
    expect(component.documentosCargados[1][0].total).toBe(200);
    expect(component.documentosCargados[1][0].concepto_documento).toBe('Hospedaje revisado por RH');
    expect(component.documentosCargados[1][1].total).toBeNull();
    expect(component.resumen.otra).toBe(200); expect(component.resumen.pendiente).toBe(400);
  });

});
