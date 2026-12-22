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
    expect(el.querySelectorAll('select').length).toBe(4);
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

  it('inicia Otro con pago Otra, permite cambiarlo y rechaza usar un XML como soporte', async () => {
    const component = fixture.componentInstance; component.nuevoTipo = 'Otro'; fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement; expect(el.querySelector('input[accept=".xml"]')).toBeNull();
    component.agregar(seleccion([new File(['imagen'], 'ticket.png', { type: 'image/png' })]));
    expect(component.documentos[0].tipoDocumento).toBe('Otro'); expect(component.documentos[0].file).toBeDefined();
    expect(component.documentos[0].tarjeta).toBe('otra');
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    const pago = el.querySelector<HTMLSelectElement>('details select')!;
    expect(pago.value).toBe('otra'); expect(pago.disabled).toBeFalse();
    expect(el.textContent).toContain('Importe del gasto (MXN) (opcional)');
    expect(el.textContent).toContain('¿A qué corresponde el gasto? (opcional)');
    expect(el.textContent).toContain('RH los completará');
    pago.value = 'negocios'; pago.dispatchEvent(new Event('change'));
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    expect(component.documentos[0].tarjeta).toBe('negocios');
    component.agregar(seleccion([new File([xmlOriginal], 'factura.xml', { type: 'application/xml' })]));
    expect(component.documentos.length).toBe(1); expect(component.error).toContain('PDF, JPG o PNG');
  });

  it('permite elegir PDF/imagen como factura inicial y reserva importe y concepto para XML', async () => {
    const component = fixture.componentInstance;
    component.nuevoFormatoFactura = 'soporte';
    const pdf = new File(['factura'], 'factura.pdf', { type: 'application/pdf' });
    component.agregar(seleccion([pdf]));
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    const doc = component.documentos[0]; const el: HTMLElement = fixture.nativeElement;
    expect(doc.tipoDocumento).toBe('Factura'); expect(doc.file).toBe(pdf); expect(doc.cfdi_xml).toBeUndefined();
    expect(doc.tarjeta).toBe('');
    expect(el.querySelector('details input[type="number"]')).toBeNull();
    expect(el.textContent).not.toContain('¿A qué corresponde el gasto?');
    expect(el.textContent).toContain('XML complementario (opcional)');
    expect(el.querySelector('#factura-formato')).not.toBeNull();
    expect(el.querySelector('input[type="file"]')?.getAttribute('accept')).toBe('.pdf,.jpg,.jpeg,.png');
  });

  it('incorpora el XML a la misma factura PDF y habilita sus datos sin duplicar el soporte', async () => {
    const component = fixture.componentInstance;
    const pdf = new File(['factura'], 'factura.pdf', { type: 'application/pdf' });
    component.agregar(seleccion([pdf])); const doc = component.documentos[0];
    doc.tarjeta = 'otra'; doc.total = 100;
    await component.adjuntarXml(seleccion([new File([xmlOriginal], 'factura.xml')]), doc);
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    expect(component.documentos.length).toBe(1); expect(doc.file).toBe(pdf);
    expect(doc.total).toBe(116); expect(doc.concepto_documento).toBe('Hospedaje');
    expect(doc.tarjeta).toBe('otra'); expect(doc.cfdi_xml).toBe(xmlOriginal);
    expect(fixture.nativeElement.querySelector('details input[type="number"]')).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('¿A qué corresponde el gasto?');
  });

  it('permite varias facturas PDF/imagen pagadas con Otra y deja sus importes para RH', async () => {
    const component = fixture.componentInstance;
    component.nuevoFormatoFactura = 'soporte';
    const primero = new File(['uno'], 'uno.pdf', { type: 'application/pdf' });
    component.agregar(seleccion([primero]));
    component.documentos[0].tarjeta = 'otra'; component.cambio(component.documentos[0]);
    component.agregar(seleccion([new File(['dos'], 'dos.png', { type: 'image/png' }), new File(['tres'], 'tres.pdf', { type: 'application/pdf' })]));
    expect(component.documentos.length).toBe(3); expect(component.error).toBe('');
    expect(component.documentos.every(doc => doc.total === null)).toBeTrue();
    component.agregar(seleccion([primero]));
    expect(component.documentos.length).toBe(3); expect(component.error).toContain('ya está seleccionado');
    await component.adjuntarXml(seleccion([new File([xmlOriginal], 'uno.xml')]), component.documentos[0]);
    expect(component.documentos[0].total).toBe(116); expect(component.documentos[0].tarjeta).toBe('otra');
    expect(component.documentos[1].total).toBeNull();
    fixture.detectChanges();
    expect((fixture.nativeElement.querySelector('input[accept=".pdf,.jpg,.jpeg,.png"]') as HTMLInputElement).multiple).toBeTrue();
  });

  it('conserva la factura y sus datos al rechazar un complemento inválido', async () => {
    const component = fixture.componentInstance;
    const pdf = new File(['factura'], 'factura.pdf', { type: 'application/pdf' });
    component.agregar(seleccion([pdf])); const doc = component.documentos[0]; doc.total = 300;
    await component.adjuntarXml(seleccion([new File(['incorrecto'], 'invalido.xml')]), doc);
    expect(doc.file).toBe(pdf); expect(doc.total).toBe(300); expect(doc.cfdi_xml).toBeUndefined();
    expect(component.error).not.toBe('');
    await component.adjuntarXml(seleccion([new File([xmlOriginal], 'factura.xml')]), doc);
    component.adjuntarSoporte(seleccion([new File(['exe'], 'archivo.exe')]), doc);
    expect(doc.file).toBe(pdf); expect(doc.cfdi_xml).toBe(xmlOriginal);
  });

  it('abre el PDF pendiente y reutiliza su URL temporal hasta quitarlo', () => {
    const component = fixture.componentInstance;
    const pdf = new File(['pdf'], 'pendiente.pdf', { type: 'application/pdf' });
    const doc = { file: pdf, tipoDocumento: 'Otro' as const };
    component.documentos = [doc]; fixture.detectChanges();
    const create = spyOn(URL, 'createObjectURL').and.returnValue('blob:pdf-pendiente');
    const revoke = spyOn(URL, 'revokeObjectURL');
    const open = spyOn(window, 'open');
    fixture.nativeElement.querySelector('details button').click(); component.verArchivo(doc);
    expect(create).toHaveBeenCalledOnceWith(pdf);
    expect(open).toHaveBeenCalledWith('blob:pdf-pendiente', '_blank', 'noopener,noreferrer');
    component.quitar(doc); expect(revoke).toHaveBeenCalledOnceWith('blob:pdf-pendiente');
  });

  it('muestra el archivo nuevo al reemplazar el soporte y vuelve al guardado al cancelar la selección', async () => {
    const component = fixture.componentInstance;
    const image = new File(['imagen'], 'nueva.png', { type: 'image/png' });
    const doc = { id: 4, tipoDocumento: 'Factura' as const, file_path: '../attachments/guardado.pdf' };
    component.documentos = [doc]; fixture.detectChanges();
    const savedLink = fixture.nativeElement.querySelector('details a') as HTMLAnchorElement;
    expect(savedLink.textContent).toContain('Ver archivo');
    expect(savedLink.getAttribute('href')).toBe(component.url(doc.file_path));
    component.adjuntarSoporte(seleccion([image]), doc); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('details a')).toBeNull();
    const create = spyOn(URL, 'createObjectURL').and.returnValue('blob:imagen-nueva');
    const revoke = spyOn(URL, 'revokeObjectURL');
    const open = spyOn(window, 'open'); component.verArchivo(doc);
    expect(create).toHaveBeenCalledOnceWith(image);
    expect(open).toHaveBeenCalledWith('blob:imagen-nueva', '_blank', 'noopener,noreferrer');
    component.quitarSoportePendiente(doc); fixture.detectChanges();
    expect(revoke).toHaveBeenCalledOnceWith('blob:imagen-nueva');
    expect(fixture.nativeElement.querySelector('details a').getAttribute('href')).toBe(component.url(doc.file_path));
  });

  it('libera las vistas previas al reemplazar un archivo y destruir el editor', () => {
    const component = fixture.componentInstance;
    const first = new File(['uno'], 'uno.png', { type: 'image/png' });
    const second = new File(['dos'], 'dos.pdf', { type: 'application/pdf' });
    const doc = { file: first, tipoDocumento: 'Factura' as const };
    spyOn(URL, 'createObjectURL').and.returnValues('blob:uno', 'blob:dos');
    const revoke = spyOn(URL, 'revokeObjectURL'); spyOn(window, 'open');
    component.verArchivo(doc); component.adjuntarSoporte(seleccion([second]), doc);
    expect(revoke).toHaveBeenCalledWith('blob:uno');
    component.verArchivo(doc); fixture.destroy(); expect(revoke).toHaveBeenCalledWith('blob:dos');
    expect(revoke.calls.count()).toBe(2);
  });

});
