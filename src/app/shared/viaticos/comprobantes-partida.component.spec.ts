import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ComprobantesPartidaComponent } from './comprobantes-partida.component';

describe('Captura por comprobante', () => {
  let fixture: ComponentFixture<ComprobantesPartidaComponent>;
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [ComprobantesPartidaComponent] }).compileComponents();
    fixture = TestBed.createComponent(ComprobantesPartidaComponent);
  });
  it('presenta el pago por documento y ofrece XML únicamente a facturas', async () => {
    fixture.componentInstance.documentos = [{ name: 'Factura.pdf', tipoDocumento: 'Factura', tarjeta: 'negocios', total: 116 }, { name: 'Ticket.png', tipoDocumento: 'Otro', tarjeta: 'otra', total: 50 }];
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelectorAll('input[accept=".xml"]').length).toBe(1);
    expect(el.textContent).toContain('Este gasto no descuenta'); expect(el.textContent).toContain('Este gasto descuenta');
    expect(el.querySelectorAll('select').length).toBe(3);
  });
  it('una eliminación queda pendiente hasta guardar y no borra archivos directamente', () => {
    const doc = { id: 4, tipoDocumento: 'Factura' as const, tarjeta: 'otra' as const };
    fixture.componentInstance.documentos = [doc]; let emitted = false;
    fixture.componentInstance.changed.subscribe(() => emitted = true); fixture.componentInstance.quitar(doc);
    expect(fixture.componentInstance.activos).toBe(0); expect(emitted).toBeTrue(); expect(fixture.componentInstance.documentos[0].modificado).toBeTrue();
  });
});
