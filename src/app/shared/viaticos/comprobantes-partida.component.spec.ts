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
    expect(el.querySelectorAll('input[accept=".xml"]').length).toBe(2);
    expect(el.textContent).toContain('Este gasto no descuenta'); expect(el.textContent).toContain('Este gasto descuenta');
    expect(el.querySelectorAll('select').length).toBe(3);
  });
  it('una eliminación queda pendiente hasta guardar y no borra archivos directamente', () => {
    const doc = { id: 4, tipoDocumento: 'Factura' as const, tarjeta: 'otra' as const };
    fixture.componentInstance.documentos = [doc]; let emitted = false;
    fixture.componentInstance.changed.subscribe(() => emitted = true); fixture.componentInstance.quitar(doc);
    expect(fixture.componentInstance.activos).toBe(0); expect(emitted).toBeTrue(); expect(fixture.componentInstance.documentos[0].modificado).toBeTrue();
  });

  const xmlOriginal = "<?xml version=\"1.0\"?><cfdi:Comprobante xmlns:cfdi=\"http://www.sat.gob.mx/cfd/4\" xmlns:t=\"http://www.sat.gob.mx/TimbreFiscalDigital\" Version=\"4.0\" TipoDeComprobante=\"I\" Moneda=\"MXN\" Fecha=\"2026-11-27T10:00:00\" SubTotal=\"100\" Total=\"116\"><cfdi:Emisor Rfc=\"AAA010101AAA\" Nombre=\"Proveedor de prueba\"/><cfdi:Receptor Rfc=\"BBB010101BBB\"/><cfdi:Conceptos><cfdi:Concepto Descripcion=\"Hospedaje\"/></cfdi:Conceptos><cfdi:Impuestos><cfdi:Traslados><cfdi:Traslado Impuesto=\"002\" TipoFactor=\"Tasa\" TasaOCuota=\"0.16\" Base=\"100\" Importe=\"16\"/></cfdi:Traslados></cfdi:Impuestos><cfdi:Complemento><t:TimbreFiscalDigital UUID=\"11111111-2222-4333-8444-555555555555\"/></cfdi:Complemento></cfdi:Comprobante>";
  const seleccion = (files: File[]) => ({ target: { files, value: 'seleccion' } } as unknown as Event);

  it('agrega una factura desde XML sin PDF, llena sus datos y oculta el panel informativo', async () => {
    const component = fixture.componentInstance;
    const processing: boolean[] = []; component.processingChange.subscribe(value => processing.push(value));
    await component.agregarFacturas(seleccion([new File([xmlOriginal], 'factura.xml', { type: 'application/xml' })]));
    const doc = component.documentos[0];
    expect(doc.file).toBeUndefined(); expect(doc.tipoDocumento).toBe('Factura'); expect(doc.total).toBe(116);
    expect(doc.cfdi_xml).toBe(xmlOriginal); expect(doc.concepto_documento).toBe('Hospedaje');
    expect(component.cfdi(doc)?.impuestos[0].importe).toBe(16); expect(processing).toEqual([true, false]);
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Datos del XML');
    expect(fixture.nativeElement.textContent).toContain('PDF o imagen (opcional)');
  });

  it('rechaza XML incorrectos y duplicados sin quitar la factura que sí se leyó', async () => {
    const component = fixture.componentInstance;
    await component.agregarFacturas(seleccion([new File([xmlOriginal], 'uno.xml'), new File([xmlOriginal], 'dos.xml'), new File(['invalido'], 'tres.xml')]));
    expect(component.documentos.length).toBe(1); expect(component.error).toContain('folio fiscal'); expect(component.error).toContain('tres.xml');
    expect(component.leyendoXml).toBeFalse();
  });

  it('adjunta y quita un soporte opcional sin crear otro gasto ni perder el XML', async () => {
    const component = fixture.componentInstance;
    await component.agregarFacturas(seleccion([new File([xmlOriginal], 'factura.xml')]));
    const doc = component.documentos[0]; const pdf = new File(['pdf de prueba'], 'soporte.pdf', { type: 'application/pdf' });
    component.adjuntarSoporte(seleccion([pdf]), doc);
    expect(component.documentos.length).toBe(1); expect(doc.file).toBe(pdf); expect(doc.cfdi_xml).toBe(xmlOriginal);
    component.quitarSoportePendiente(doc); expect(doc.file).toBeUndefined(); expect(doc.total).toBe(116);
  });

  it('mantiene la carga de PDF o imagen para Otro y rechaza usar un XML como soporte', () => {
    const component = fixture.componentInstance; component.nuevoTipo = 'Otro'; fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement; expect(el.querySelector('input[accept=".xml"]')).toBeNull();
    component.agregar(seleccion([new File(['imagen'], 'ticket.png', { type: 'image/png' })]));
    expect(component.documentos[0].tipoDocumento).toBe('Otro'); expect(component.documentos[0].file).toBeDefined();
    component.agregar(seleccion([new File([xmlOriginal], 'factura.xml', { type: 'application/xml' })]));
    expect(component.documentos.length).toBe(1); expect(component.error).toContain('PDF, JPG o PNG');
  });

});
