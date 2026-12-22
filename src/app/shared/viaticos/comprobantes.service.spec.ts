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

  it('envía Otro con importe y concepto pendientes sin asignar datos que completará RH', fakeAsync(() => {
    const doc = draft('ticket.pdf'); doc.total = null; doc.concepto_documento = '';
    let complete = false; service.guardar('VTC001-2026', { 1: [doc] }).then(() => complete = true);
    const req = http.expectOne(r => r.url.endsWith('guardarComprobante.php'));
    const metadata = JSON.parse(String((req.request.body as FormData).get('metadata')));
    expect(metadata.total).toBeNull(); expect(metadata.concepto_documento).toBe('');
    expect(metadata.tarjeta).toBe('otra'); expect(metadata.tipo_documento).toBe('Otro');
    req.flush({ result: true, documento: { id: 40, file_id: 'Otro_40_1_VTC001-2026', file_path: '../attachments/ticket.pdf',
      total: null, concepto_documento: '', tarjeta: 'otra' } });
    flushMicrotasks(); expect(complete).toBeTrue(); expect(doc.total).toBeNull(); expect(doc.concepto_documento).toBe('');
    expect(doc.file).toBeUndefined();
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

  it('rechaza facturas sin archivo y Otro sin PDF o imagen antes de enviar', fakeAsync(() => {
    const sinXml = draft('factura.pdf'); sinXml.tipoDocumento = 'Factura';
    sinXml.file = undefined;
    const sinSoporte = draft('ticket.pdf'); sinSoporte.file = undefined;
    let failures = 0;
    service.guardar('VTC001-2026', { 1: [sinXml] }).catch(() => failures++);
    service.guardar('VTC001-2026', { 1: [sinSoporte] }).catch(() => failures++);
    flushMicrotasks(); expect(failures).toBe(2); http.expectNone(r => r.url.endsWith('guardarComprobante.php'));
  }));

  it('guarda una factura PDF sin XML y conserva su identidad al añadir el XML complementario', fakeAsync(() => {
    const doc = draft('factura.pdf'); doc.tipoDocumento = 'Factura'; doc.concepto_documento = '';
    let completed = false;
    service.guardar('VTC001-2026', { 1: [doc] }).then(() => completed = true);
    const initial = http.expectOne(r => r.url.endsWith('guardarComprobante.php'));
    const form = initial.request.body as FormData;
    expect((form.get('file') as File).name).toBe('factura.pdf'); expect(form.get('cfdi_xml')).toBeNull();
    expect(JSON.parse(String(form.get('metadata'))).tipo_documento).toBe('Factura');
    initial.flush({ result: true, documento: { id: 30, tipo_documento: 'Factura', file_name: 'factura.pdf',
      file_path: '../attachments/factura.pdf', tarjeta: 'otra', total: 100 } });
    flushMicrotasks(); expect(completed).toBeTrue(); expect(doc.tipoDocumento).toBe('Factura');
    expect(doc.id).toBe(30); expect(doc.file).toBeUndefined();
    const xml = factura();
    Object.assign(doc, { cfdi_xml: xml.cfdi_xml, cfdi_datos: xml.cfdi_datos, cfdi_nombre: 'factura.xml',
      total: 116, concepto_documento: 'Hospedaje', xml_modificado: true, modificado: true });
    service.guardar('VTC001-2026', { 1: [doc] });
    const complement = http.expectOne(r => r.url.endsWith('guardarComprobante.php'));
    const complementForm = complement.request.body as FormData;
    expect(complementForm.get('id')).toBe('30'); expect(complementForm.get('file')).toBeNull();
    expect(complementForm.get('cfdi_xml')).toBe(xml.cfdi_xml || '');
    complement.flush({ result: true, documento: { ...doc, id: 30 } });
    flushMicrotasks(); expect(doc.id).toBe(30); expect(doc.file_path).toBe('../attachments/factura.pdf');
    expect(doc.xml_modificado).toBeFalse();
  }));

  it('guarda varias facturas sin XML con importe nulo y un identificador por archivo', fakeAsync(() => {
    const docs = [draft('primera.pdf'), draft('segunda.pdf')];
    docs.forEach(doc => { doc.tipoDocumento = 'Factura'; doc.total = null; doc.concepto_documento = 'Hospedaje'; });
    docs[1].tarjeta = 'negocios';
    let complete = false;
    service.guardar('VTC001-2026', { 1: docs }).then(() => complete = true);
    const first = http.expectOne(r => r.url.endsWith('guardarComprobante.php'));
    const firstForm = first.request.body as FormData;
    expect(JSON.parse(String(firstForm.get('metadata'))).total).toBeNull();
    first.flush({ result: true, documento: { id: 40, tipo_documento: 'Factura', tarjeta: 'otra', total: null, file_path: 'primera.pdf' } });
    flushMicrotasks();
    const second = http.expectOne(r => r.url.endsWith('guardarComprobante.php'));
    const secondForm = second.request.body as FormData;
    expect(JSON.parse(String(secondForm.get('metadata'))).total).toBeNull();
    expect(JSON.parse(String(secondForm.get('metadata'))).tarjeta).toBe('negocios');
    expect(secondForm.get('carga_id')).not.toBe(firstForm.get('carga_id'));
    second.flush({ result: true, documento: { id: 41, tipo_documento: 'Factura', tarjeta: 'negocios', total: null, file_path: 'segunda.pdf' } });
    flushMicrotasks(); expect(complete).toBeTrue(); expect(docs[0].id).toBe(40); expect(docs[1].id).toBe(41);
    expect(docs.every(doc => doc.total === null)).toBeTrue();
  }));

});
