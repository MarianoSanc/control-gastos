import { TestBed, fakeAsync, flushMicrotasks } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { ComprobantesService } from './comprobantes.service';
import { ComprobanteGasto } from './viaticos-comprobantes';

describe('Guardado de comprobantes', () => {
  let service: ComprobantesService; let http: HttpTestingController;
  beforeEach(() => { TestBed.configureTestingModule({ imports: [HttpClientTestingModule] }); service = TestBed.inject(ComprobantesService); http = TestBed.inject(HttpTestingController); });
  afterEach(() => http.verify());
  const draft = (name: string): ComprobanteGasto => ({ file: new File(['test'], name, { type: 'application/pdf' }), name,
    tarjeta: 'otra', total: 100, concepto_documento: 'Alimentos', tipoDocumento: 'Otro', modificado: true });
  it('conserva el archivo fallido y no vuelve a subir el guardado al reintentar', fakeAsync(() => {
    const a = draft('a.pdf'), b = draft('b.pdf'); const docs = { 1: [a, b] }; let failure = '';
    service.guardar('VTC001-2026', docs).catch(error => failure = error.message);
    http.expectOne(req => req.url.endsWith('guardarComprobante.php')).flush({ result: true, documento: { id: 10, file_name: 'a.pdf', file_id: 'Otro_1_1_VTC001-2026', tarjeta: 'otra', total: 100 } });
    flushMicrotasks();
    http.expectOne(req => req.url.endsWith('guardarComprobante.php')).flush({ result: false, message: 'fallo de prueba' });
    flushMicrotasks(); expect(failure).toBe('fallo de prueba'); expect(a.id).toBe(10); expect(a.file).toBeUndefined(); expect(b.file).toBeDefined();
    let completed = false; service.guardar('VTC001-2026', docs).then(() => completed = true);
    const retry = http.expectOne(req => req.url.endsWith('guardarComprobante.php'));
    expect((retry.request.body as FormData).get('file') instanceof File).toBeTrue();
    expect((retry.request.body as FormData).get('carga_id')).toBe(b.carga_id || '');
    expect(b.carga_id).toMatch(/^[0-9a-f-]{36}$/);
    retry.flush({ result: true, documento: { id: 11, file_name: 'b.pdf', tarjeta: 'otra', total: 100 } });
    flushMicrotasks(); expect(completed).toBeTrue(); expect(b.file).toBeUndefined();
  }));
  it('no guarda comprobantes sin clasificación', fakeAsync(() => {
    const doc = draft('a.pdf'); doc.tarjeta = ''; let failed = false;
    service.guardar('VTC001-2026', { 1: [doc] }).catch(() => failed = true); flushMicrotasks(); expect(failed).toBeTrue();
    http.expectNone(req => req.url.endsWith('guardarComprobante.php'));
  }));

  const factura = (): ComprobanteGasto => ({ name: 'factura.xml', tipoDocumento: 'Factura', tarjeta: 'negocios', total: 116,
    concepto_documento: 'Hospedaje', cfdi_xml: "<?xml version=\"1.0\"?><cfdi:Comprobante xmlns:cfdi=\"http://www.sat.gob.mx/cfd/4\" xmlns:t=\"http://www.sat.gob.mx/TimbreFiscalDigital\" Version=\"4.0\" TipoDeComprobante=\"I\" Moneda=\"MXN\" Fecha=\"2026-11-27T10:00:00\" SubTotal=\"100\" Total=\"116\"><cfdi:Emisor Rfc=\"AAA010101AAA\" Nombre=\"Proveedor de prueba\"/><cfdi:Receptor Rfc=\"BBB010101BBB\"/><cfdi:Conceptos><cfdi:Concepto Descripcion=\"Hospedaje\"/></cfdi:Conceptos><cfdi:Impuestos><cfdi:Traslados><cfdi:Traslado Impuesto=\"002\" TipoFactor=\"Tasa\" TasaOCuota=\"0.16\" Base=\"100\" Importe=\"16\"/></cfdi:Traslados></cfdi:Impuestos><cfdi:Complemento><t:TimbreFiscalDigital UUID=\"11111111-2222-4333-8444-555555555555\"/></cfdi:Complemento></cfdi:Comprobante>", cfdi_nombre: 'factura.xml',
    cfdi_datos: { version: '4.0' } as any, xml_modificado: true, modificado: true });

  it('envía una factura con XML original sin exigir ni fabricar un PDF', fakeAsync(() => {
    const doc = factura(); let complete = false; service.guardar('VTC001-2026', { 1: [doc] }).then(() => complete = true);
    const req = http.expectOne(r => r.url.endsWith('guardarComprobante.php')); const form = req.request.body as FormData;
    expect(form.get('file')).toBeNull(); expect(form.get('cfdi_xml')).toBe(doc.cfdi_xml || '');
    expect(JSON.parse(String(form.get('metadata'))).tipo_documento).toBe('Factura');
    req.flush({ result: true, documento: { ...doc, id: 20, file_id: 'Factura_20_1_VTC001-2026', file_name: 'factura.xml', file_path: '' } });
    flushMicrotasks(); expect(complete).toBeTrue(); expect(doc.id).toBe(20); expect(doc.xml_modificado).toBeFalse();
  }));

  it('sube el soporte con su nombre PDF aunque el comprobante tenga nombre XML', fakeAsync(() => {
    const doc = factura(); doc.id = 20; doc.xml_modificado = false;
    doc.file = new File(['pdf'], 'soporte.pdf', { type: 'application/pdf' });
    service.guardar('VTC001-2026', { 1: [doc] });
    const req = http.expectOne(r => r.url.endsWith('guardarComprobante.php')); const form = req.request.body as FormData;
    expect((form.get('file') as File).name).toBe('soporte.pdf'); expect(form.get('cfdi_xml')).toBeNull(); expect(form.get('id')).toBe('20');
    req.flush({ result: true, documento: { ...doc, file_name: 'soporte.pdf', file_path: '../attachments/soporte.pdf' } });
    flushMicrotasks(); expect(doc.cfdi_xml).toBeDefined(); expect(doc.file).toBeUndefined();
  }));

  it('rechaza una factura nueva sin XML y Otro sin PDF o imagen antes de enviar', fakeAsync(() => {
    const sinXml = draft('factura.pdf'); sinXml.tipoDocumento = 'Factura';
    const sinSoporte = draft('ticket.pdf'); sinSoporte.file = undefined;
    let failures = 0;
    service.guardar('VTC001-2026', { 1: [sinXml] }).catch(() => failures++);
    service.guardar('VTC001-2026', { 1: [sinSoporte] }).catch(() => failures++);
    flushMicrotasks(); expect(failures).toBe(2); http.expectNone(r => r.url.endsWith('guardarComprobante.php'));
  }));

});
