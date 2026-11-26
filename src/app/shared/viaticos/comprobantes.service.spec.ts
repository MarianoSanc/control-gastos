import { TestBed, fakeAsync, flushMicrotasks } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { ComprobantesService } from './comprobantes.service';
import { ComprobanteGasto } from './viaticos-comprobantes';

describe('Guardado de comprobantes', () => {
  let service: ComprobantesService; let http: HttpTestingController;
  beforeEach(() => { TestBed.configureTestingModule({ imports: [HttpClientTestingModule] }); service = TestBed.inject(ComprobantesService); http = TestBed.inject(HttpTestingController); });
  afterEach(() => http.verify());
  const draft = (name: string): ComprobanteGasto => ({ file: new File(['test'], name, { type: 'application/pdf' }), name,
    tarjeta: 'otra', total: 100, concepto_documento: 'Alimentos', tipoDocumento: 'Factura', modificado: true });
  it('conserva el archivo fallido y no vuelve a subir el guardado al reintentar', fakeAsync(() => {
    const a = draft('a.pdf'), b = draft('b.pdf'); const docs = { 1: [a, b] }; let failure = '';
    service.guardar('VTC001-2026', docs).catch(error => failure = error.message);
    http.expectOne(req => req.url.endsWith('guardarComprobante.php')).flush({ result: true, documento: { id: 10, file_name: 'a.pdf', file_id: 'Factura_1_1_VTC001-2026', tarjeta: 'otra', total: 100 } });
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
});
