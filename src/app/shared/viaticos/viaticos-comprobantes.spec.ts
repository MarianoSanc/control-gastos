import { comprobanteCompleto, descargarXml, datosCfdi, dinero, efectoMovimientoSaldo, importePendienteRh, leerCfdi, normalizarComprobante, numeroPartida, pendienteRevisionRh, resumenGastos } from './viaticos-comprobantes';

// Facturas sintéticas para pruebas; no son comprobantes fiscales reales.
const xml = (options: { version?: string; prefix?: string; moneda?: string; tipo?: string; extra?: string; total?: string; taxes?: string; concepts?: string } = {}) => {
  const p = options.prefix || 'cfdi'; const v = options.version || '4.0';
  const tras = '<' + p + ':Traslado Base="100" Impuesto="002" TipoFactor="Tasa" TasaOCuota="0.160000" Importe="16"/>';
  return `<?xml version="1.0"?><${p}:Comprobante xmlns:${p}="http://www.sat.gob.mx/cfd/${v === '4.0' ? '4' : '3'}" xmlns:t="http://www.sat.gob.mx/TimbreFiscalDigital" Version="${v}" TipoDeComprobante="${options.tipo || 'I'}" Moneda="${options.moneda || 'MXN'}" Fecha="2026-11-26T10:00:00" SubTotal="100" Total="${options.total || '116'}">
    <${p}:Emisor Rfc="AAA010101AAA" Nombre="Proveedor de prueba"/><${p}:Receptor Rfc="BBB010101BBB"/>
    <${p}:Conceptos>${options.concepts || `<${p}:Concepto Descripcion="Alimentos"><${p}:Impuestos><${p}:Traslados>${tras}</${p}:Traslados></${p}:Impuestos></${p}:Concepto>`}</${p}:Conceptos>
    ${options.taxes || `<${p}:Impuestos><${p}:Traslados>${tras}</${p}:Traslados></${p}:Impuestos>`}
    <${p}:Complemento><t:TimbreFiscalDigital UUID="11111111-2222-4333-8444-555555555555"/>${options.extra || ''}</${p}:Complemento></${p}:Comprobante>`;
};

describe('Lectura y cálculo de comprobantes de viáticos', () => {
  it('lee datos, conceptos e IVA sin sumar dos veces el resumen y el detalle', () => {
    const data = leerCfdi(xml());
    expect(data.proveedor).toBe('Proveedor de prueba'); expect(data.rfc).toBe('AAA010101AAA');
    expect(data.total).toBe(116); expect(data.impuestos.length).toBe(1); expect(data.impuestos[0].importe).toBe(16);
    expect(data.bases.iva16).toBe(100); expect(data.conceptos).toEqual(['Alimentos']); expect(data.advertencias).toEqual([]);
  });
  it('acepta namespaces con otro prefijo y CFDI 3.3', () => {
    expect(leerCfdi(xml({ prefix: 'factura', version: '3.3' })).total).toBe(116);
  });
  it('conserva descuento, varias retenciones e impuesto local con su total declarado', () => {
    const content = xml({ total: '96.5', taxes: '<cfdi:Impuestos><cfdi:Traslados><cfdi:Traslado Impuesto="002" TipoFactor="Tasa" Base="90" TasaOCuota="0.16" Importe="14.4"/></cfdi:Traslados><cfdi:Retenciones><cfdi:Retencion Impuesto="001" Importe="9"/><cfdi:Retencion Impuesto="002" Importe="2.4"/></cfdi:Retenciones></cfdi:Impuestos>',
      extra: '<local:ImpuestosLocales xmlns:local="http://www.sat.gob.mx/implocal"><local:TrasladosLocales ImpLocTrasladado="ISH" TasadeTraslado="3.5" Importe="3.5"/></local:ImpuestosLocales>' }).replace('SubTotal="100"', 'SubTotal="100" Descuento="10"');
    const data = leerCfdi(content);
    expect(data.descuento).toBe(10); expect(data.impuestos.length).toBe(4); expect(data.total).toBe(96.5); expect(data.advertencias).toEqual([]);
  });
  it('distingue IVA exento de tasa cero', () => {
    const content = xml({ total: '100', concepts: '<cfdi:Concepto Descripcion="Exento"><cfdi:Impuestos><cfdi:Traslados><cfdi:Traslado Impuesto="002" TipoFactor="Exento" Base="100"/></cfdi:Traslados></cfdi:Impuestos></cfdi:Concepto>', taxes: '<cfdi:Impuestos/>' });
    const data = leerCfdi(content); expect(data.bases.exento).toBe(100); expect(data.bases.iva0).toBe(0);
  });
  it('rechaza XML inválido, entidades, moneda extranjera y complementos de pago', () => {
    expect(() => leerCfdi('<xml>')).toThrow();
    expect(() => leerCfdi('<!DOCTYPE x [<!ENTITY test SYSTEM "file:///secret">]>' + xml())).toThrow();
    expect(() => leerCfdi(xml({ moneda: 'USD' }))).toThrow(); expect(() => leerCfdi(xml({ tipo: 'P' }))).toThrow();
    expect(() => leerCfdi(xml().replace('11111111-2222-4333-8444-555555555555', 'inválido'))).toThrow();
  });
  it('advierte diferencias sin alterar el total declarado', () => {
    const data = leerCfdi(xml({ total: '120' })); expect(data.total).toBe(120); expect(data.advertencias.length).toBe(1);
  });
  it('separa dos medios de pago dentro de una misma partida sin duplicar el XML', () => {
    const totals = resumenGastos([{ item: 1, total: 316 }], { 1: [
      { tarjeta: 'negocios', total: 116, cfdi_datos: leerCfdi(xml()) }, { tarjeta: 'otra', total: '200' },
    ] });
    expect(totals).toEqual({ negocios: 116, otra: 200, pendiente: 0, total: 316 });
    expect(500 - totals.otra).toBe(300);
  });
  it('mantiene el arrastre histórico y los movimientos de negocios son informativos', () => {
    const movements = [ { monto_deposito: '1000', tarjeta: null }, { monto_retiro: '116', tarjeta: 'negocios' }, { monto_retiro: '200', tarjeta: 'otra' } ];
    expect(dinero(movements.reduce((balance, mov) => balance + efectoMovimientoSaldo(mov), 0))).toBe(800);
    expect(efectoMovimientoSaldo({ tarjeta: 'negocios', monto_deposito: 500 })).toBe(0);
  });
  it('preserva importes pendientes y excluye comprobantes eliminados', () => {
    expect(resumenGastos([{ item: 1, total: 300 }], { 1: [{ tarjeta: 'negocios', total: 100 }, { tarjeta: 'otra', total: 200, deleted: 1 }] }))
      .toEqual({ negocios: 100, otra: 0, pendiente: 200, total: 300 });
  });
  it('admite documentos históricos y números de partida con huecos', () => {
    expect(normalizarComprobante({ id: 1, tarjeta: null }).tarjeta).toBe('otra');
    expect(normalizarComprobante({}).tarjeta).toBe('');
    expect(numeroPartida({ item_number: 7, file_id: 'Factura_1_2_VTC001-2026' })).toBe(7);
    expect(numeroPartida({ file_id: 'Factura_1_2_VTC001-2026' })).toBe(2);
    expect(datosCfdi({ cfdi_datos: '{incorrecto' })).toBeNull();
  });

  it('permite editar facturas históricas sin XML y no permite borrar un XML ya guardado', () => {
    const base = { id: 1, file_id: 'Factura_1_1_VTC001-2026', tarjeta: 'otra' as const, total: 100, concepto_documento: 'Histórico' };
    expect(comprobanteCompleto(base)).toBeTrue();
    expect(comprobanteCompleto({ ...base, xml_modificado: true, cfdi_xml: null })).toBeFalse();
  });

  it('acepta facturas PDF/imagen con importe pendiente para RH y exige pago y soporte válido', () => {
    const factura = { tipoDocumento: 'Factura' as const, tarjeta: 'otra' as const, total: 100,
      file: new File(['factura'], 'factura.pdf', { type: 'application/pdf' }) };
    expect(comprobanteCompleto(factura)).toBeTrue();
    expect(comprobanteCompleto({ ...factura, file: undefined })).toBeFalse();
    expect(comprobanteCompleto({ ...factura, tarjeta: '' })).toBeFalse();
    expect(comprobanteCompleto({ ...factura, total: 0 })).toBeTrue();
    expect(comprobanteCompleto({ ...factura, total: null })).toBeTrue();
    expect(comprobanteCompleto({ ...factura, total: -1 })).toBeFalse();
    expect(importePendienteRh({ ...factura, total: null })).toBeTrue();
    expect(pendienteRevisionRh({ ...factura, total: null })).toBeTrue();
    expect(resumenGastos([{ item: 1, total: 500 }], { 1: [{ ...factura, total: null }, { ...factura, total: null }] }))
      .toEqual({ negocios: 0, otra: 0, pendiente: 500, total: 500 });
    expect(comprobanteCompleto({ ...factura, total: Infinity })).toBeFalse();
    expect(comprobanteCompleto({ ...factura, file: new File(['xml'], 'factura.xml', { type: 'application/xml' }) })).toBeFalse();
    expect(comprobanteCompleto({ ...factura, xml_modificado: true })).toBeFalse();
  });

  it('reconoce al reabrir el tipo devuelto por el servidor y suma una vez los dos formatos', () => {
    const doc = normalizarComprobante({ id: 4, tipo_documento: 'Factura', file_name: 'soporte.pdf',
      tarjeta: 'otra', total: 116, concepto_documento: 'Hospedaje', cfdi_xml: xml(), cfdi_datos: leerCfdi(xml()) });
    expect(doc.tipoDocumento).toBe('Factura'); expect(comprobanteCompleto(doc)).toBeTrue();
    expect(resumenGastos([{ item: 1, total: 116 }], { 1: [doc] }))
      .toEqual({ negocios: 0, otra: 116, pendiente: 0, total: 116 });
  });

  it('permite capturar Otro sin importe ni concepto y mantiene pendientes los datos de RH', () => {
    const doc = { tipoDocumento: 'Otro' as const, tarjeta: 'otra' as const, total: null,
      file: new File(['ticket'], 'ticket.png', { type: 'image/png' }), concepto_documento: '' };
    expect(comprobanteCompleto(doc)).toBeTrue(); expect(importePendienteRh(doc)).toBeTrue();
    expect(pendienteRevisionRh(doc)).toBeTrue();
    expect(comprobanteCompleto({ ...doc, total: 100 })).toBeTrue();
    expect(comprobanteCompleto({ ...doc, total: -1 })).toBeFalse();
    expect(comprobanteCompleto({ ...doc, total: Infinity })).toBeFalse();
    expect(comprobanteCompleto({ ...doc, tarjeta: '' })).toBeFalse();
    expect(comprobanteCompleto({ ...doc, file: undefined })).toBeFalse();
    const reopened = normalizarComprobante({ id: 40, tipo_documento: 'Otro', tarjeta: 'negocios', total: null, concepto_documento: '' });
    expect(reopened.total).toBeNull(); expect(pendienteRevisionRh(reopened)).toBeTrue();
    expect(resumenGastos([{ item: 1, total: 300 }], { 1: [doc, reopened] }))
      .toEqual({ negocios: 0, otra: 0, pendiente: 300, total: 300 });
  });

  it('descarga exactamente el XML almacenado con un nombre de archivo XML', async () => {
    let downloaded: Blob | undefined; let nombre = '';
    spyOn(URL, 'createObjectURL').and.callFake(blob => { downloaded = blob as Blob; return 'blob:prueba'; });
    spyOn(URL, 'revokeObjectURL');
    spyOn(HTMLAnchorElement.prototype, 'click').and.callFake(function(this: HTMLAnchorElement) { nombre = this.download; });
    const original = xml(); descargarXml({ cfdi_xml: original, cfdi_nombre: 'factura.xml' });
    expect(nombre).toBe('factura.xml'); expect(await downloaded!.text()).toBe(original);
  });

  it('continúa exigiendo importe y concepto cuando la factura tiene XML', () => {
    const factura = { tipoDocumento: 'Factura' as const, tarjeta: 'otra' as const, total: 116,
      concepto_documento: 'Hospedaje', cfdi_xml: xml(), cfdi_datos: leerCfdi(xml()) };
    expect(comprobanteCompleto(factura)).toBeTrue();
    expect(comprobanteCompleto({ ...factura, total: null })).toBeFalse();
    expect(comprobanteCompleto({ ...factura, total: 0 })).toBeFalse();
    expect(importePendienteRh({ ...factura, total: null })).toBeFalse();
  });

});
