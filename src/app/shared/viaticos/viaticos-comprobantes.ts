export type TarjetaGasto = 'negocios' | 'otra';

export interface ImpuestoCfdi {
  tipo: 'traslado' | 'retencion' | 'local';
  impuesto: string;
  factor: string;
  tasa: number | null;
  base: number | null;
  importe: number;
}

export interface DatosCfdi {
  version: string;
  uuid: string;
  moneda: string;
  fecha: string;
  proveedor: string;
  rfc: string;
  receptorRfc: string;
  conceptos: string[];
  subtotal: number;
  descuento: number;
  total: number;
  impuestos: ImpuestoCfdi[];
  bases: { iva16: number; iva0: number; exento: number };
  advertencias: string[];
}

export function nombreImpuesto(tax: ImpuestoCfdi): string {
  const name = ({ '001': 'ISR', '002': 'IVA', '003': 'IEPS' } as Record<string, string>)[tax.impuesto] || tax.impuesto;
  return tax.tipo === 'retencion' ? `Retención de ${name}` : name;
}

export interface ComprobanteGasto {
  id?: number;
  carga_id?: string;
  viatico_id?: string;
  item_number?: number;
  file_id?: string;
  file_name?: string;
  file_path?: string;
  name?: string;
  file?: File;
  tipoDocumento?: 'Factura' | 'Otro';
  tipo_documento?: 'Factura' | 'Otro';
  tarjeta?: TarjetaGasto | '' | null;
  total?: number | string | null;
  concepto_documento?: string;
  aclaraciones?: string;
  cfdi_xml?: string | null;
  cfdi_nombre?: string | null;
  cfdi_uuid?: string | null;
  cfdi_datos?: DatosCfdi | string | null;
  xml_modificado?: boolean;
  modificado?: boolean;
  deleted?: number;
}

export const dinero = (value: unknown): number => {
  const amount = Number(value);
  return Number.isFinite(amount) ? Math.round((amount + Number.EPSILON) * 100) / 100 : 0;
};

export function nuevaCargaId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40; bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function efectoMovimientoSaldo(mov: { tarjeta?: string | null; monto_deposito?: unknown; monto_retiro?: unknown }): number {
  return mov.tarjeta === 'negocios' ? 0 : dinero(dinero(mov.monto_deposito) - dinero(mov.monto_retiro));
}

const hijos = (element: Element, name: string): Element[] =>
  Array.from(element.children).filter(child => child.localName === name && child.namespaceURI === element.namespaceURI);

/** Lee importes declarados; no valida sellos ni consulta el estado fiscal del CFDI. */
export function leerCfdi(xml: string): DatosCfdi {
  if (xml.length > 2 * 1024 * 1024) throw new Error('El XML supera el límite de 2 MB.');
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new Error('No se permiten declaraciones DTD ni entidades en el XML.');
  const doc = new DOMParser().parseFromString(xml.replace(/^\uFEFF/, '').trim(), 'application/xml');
  if (doc.getElementsByTagName('parsererror').length || doc.getElementsByTagNameNS('*', 'parsererror').length) {
    throw new Error('El archivo XML está incompleto o tiene un formato inválido.');
  }
  const root = doc.documentElement;
  const version = root.getAttribute('Version') || '';
  if (root.localName !== 'Comprobante' || !['3.3', '4.0'].includes(version) ||
      root.namespaceURI !== (version === '4.0' ? 'http://www.sat.gob.mx/cfd/4' : 'http://www.sat.gob.mx/cfd/3')) {
    throw new Error('Se requiere una factura CFDI 3.3 o 4.0.');
  }
  if (root.getAttribute('TipoDeComprobante') !== 'I') throw new Error('El XML debe ser una factura de ingreso, no un complemento de pago o nota de crédito.');
  if (root.getAttribute('Moneda') !== 'MXN') throw new Error('Por el momento sólo se admiten facturas en MXN.');
  const numero = (el: Element, name: string, optional = false): number => {
    const raw = el.getAttribute(name);
    if ((raw === null || raw === '') && optional) return 0;
    const value = Number(raw);
    if (raw === null || raw === '' || !Number.isFinite(value) || value < 0) throw new Error(`Importe ${name} inválido en el XML.`);
    return value;
  };
  const emisor = hijos(root, 'Emisor')[0];
  const receptor = hijos(root, 'Receptor')[0];
  const complemento = hijos(root, 'Complemento')[0];
  const timbre = complemento?.getElementsByTagNameNS('http://www.sat.gob.mx/TimbreFiscalDigital', 'TimbreFiscalDigital')[0];
  const uuid = (timbre?.getAttribute('UUID') || '').toUpperCase();
  if (!emisor || !receptor || !/^[0-9A-F]{8}(?:-[0-9A-F]{4}){3}-[0-9A-F]{12}$/.test(uuid)) throw new Error('La factura debe incluir emisor, receptor y un folio fiscal válido.');
  const impuestos: ImpuestoCfdi[] = [];
  const nodoImpuestos = hijos(root, 'Impuestos')[0];
  if (nodoImpuestos) {
    for (const [group, node, tipo] of [['Traslados', 'Traslado', 'traslado'], ['Retenciones', 'Retencion', 'retencion']] as const) {
      const container = hijos(nodoImpuestos, group)[0];
      if (!container) continue;
      for (const tax of hijos(container, node)) {
        impuestos.push({ tipo, impuesto: tax.getAttribute('Impuesto') || '', factor: tax.getAttribute('TipoFactor') || '',
          tasa: tax.hasAttribute('TasaOCuota') ? numero(tax, 'TasaOCuota') : null,
          base: tax.hasAttribute('Base') ? numero(tax, 'Base') : null, importe: numero(tax, 'Importe', true) });
      }
    }
  }
  for (const local of Array.from(doc.getElementsByTagNameNS('http://www.sat.gob.mx/implocal', 'TrasladosLocales'))) {
    impuestos.push({ tipo: 'local', impuesto: local.getAttribute('ImpLocTrasladado') || 'Local', factor: 'Tasa',
      tasa: numero(local, 'TasadeTraslado', true) / 100, base: null, importe: numero(local, 'Importe') });
  }
  for (const local of Array.from(doc.getElementsByTagNameNS('http://www.sat.gob.mx/implocal', 'RetencionesLocales'))) {
    impuestos.push({ tipo: 'retencion', impuesto: local.getAttribute('ImpLocRetenido') || 'Local', factor: 'Tasa',
      tasa: numero(local, 'TasadeRetencion', true) / 100, base: null, importe: numero(local, 'Importe') });
  }
  // Las bases se toman de conceptos: el resumen 3.3 no siempre las incluye.
  const bases = { iva16: 0, iva0: 0, exento: 0 };
  const conceptos: string[] = [];
  const container = hijos(root, 'Conceptos')[0];
  for (const concepto of container ? hijos(container, 'Concepto') : []) {
    conceptos.push(concepto.getAttribute('Descripcion') || '');
    const taxes = hijos(concepto, 'Impuestos')[0];
    const traslados = taxes && hijos(taxes, 'Traslados')[0];
    for (const tax of traslados ? hijos(traslados, 'Traslado') : []) {
      if (tax.getAttribute('Impuesto') !== '002') continue;
      const base = numero(tax, 'Base');
      if (tax.getAttribute('TipoFactor') === 'Exento') bases.exento += base;
      else if (numero(tax, 'TasaOCuota', true) === 0.16) bases.iva16 += base;
      else if (numero(tax, 'TasaOCuota', true) === 0) bases.iva0 += base;
    }
  }
  Object.keys(bases).forEach(key => { bases[key as keyof typeof bases] = dinero(bases[key as keyof typeof bases]); });
  const subtotal = numero(root, 'SubTotal');
  const descuento = numero(root, 'Descuento', true);
  const total = numero(root, 'Total');
  const calculado = subtotal - descuento + impuestos.reduce((sum, tax) => sum + (tax.tipo === 'retencion' ? -tax.importe : tax.importe), 0);
  const advertencias: string[] = [];
  if (Math.abs(dinero(calculado) - dinero(total)) > 0.02) advertencias.push('El desglose no coincide con el total declarado. El validador debe revisarlo; se conserva el total del XML.');
  if (!conceptos.length) advertencias.push('No se encontraron conceptos en la factura.');
  return { version, uuid, moneda: 'MXN', fecha: (root.getAttribute('Fecha') || '').split('T')[0],
    proveedor: emisor.getAttribute('Nombre') || '', rfc: emisor.getAttribute('Rfc') || '', receptorRfc: receptor.getAttribute('Rfc') || '',
    conceptos, subtotal: dinero(subtotal), descuento: dinero(descuento), total: dinero(total), impuestos, bases, advertencias };
}

export function datosCfdi(doc: ComprobanteGasto): DatosCfdi | null {
  try { return typeof doc.cfdi_datos === 'string' ? JSON.parse(doc.cfdi_datos) : doc.cfdi_datos || null; }
  catch { return null; }
}

export function numeroPartida(doc: ComprobanteGasto): number {
  if (Number(doc.item_number) > 0) return Number(doc.item_number);
  const match = (doc.file_id || doc.file_name || '').match(/^[^_]+_\d+_(\d+)_/);
  return match ? Number(match[1]) : 0;
}

export function tipoComprobante(doc: ComprobanteGasto): 'Factura' | 'Otro' {
  return doc.tipoDocumento || doc.tipo_documento ||
    (tieneXml(doc) || (doc.file_id || doc.file_name || '').startsWith('Factura') ? 'Factura' : 'Otro');
}

export function tieneXml(doc: ComprobanteGasto): boolean {
  return !!(doc.cfdi_xml || doc.cfdi_nombre || doc.cfdi_uuid || datosCfdi(doc));
}

export function facturaSinXml(doc: ComprobanteGasto): boolean {
  return tipoComprobante(doc) === 'Factura' && !tieneXml(doc);
}

export function importePendienteRh(doc: ComprobanteGasto): boolean {
  return (tipoComprobante(doc) === 'Otro' || facturaSinXml(doc)) &&
    (doc.total == null || doc.total === '' || Number(doc.total) === 0);
}

export function pendienteRevisionRh(doc: ComprobanteGasto): boolean {
  return importePendienteRh(doc) ||
    (tipoComprobante(doc) === 'Otro' && !doc.concepto_documento?.trim());
}

export function requiereAclaraciones(descripcion: string, doc: ComprobanteGasto): boolean {
  return tipoComprobante(doc) === 'Factura' && /alimentos|^otro(?:\/|$)/i.test(descripcion);
}

export function soporteValido(file: File | undefined): boolean {
  return !!file && /\.(pdf|jpe?g|png)$/i.test(file.name) &&
    ['application/pdf', 'image/jpeg', 'image/png'].includes(file.type) &&
    file.size > 0 && file.size <= 15 * 1024 * 1024;
}

export function normalizarComprobante(doc: ComprobanteGasto): ComprobanteGasto {
  return { ...doc, tipoDocumento: tipoComprobante(doc), tarjeta: doc.tarjeta || (doc.id ? 'otra' : ''),
    cfdi_datos: datosCfdi(doc), modificado: false, xml_modificado: false };
}

export function resumenGastos(items: { item: number; total?: number; estimatedPrice?: number }[], documentos: Record<number, ComprobanteGasto[]>) {
  let negocios = 0, otra = 0, pendiente = 0;
  for (const item of items) {
    let comprobado = 0;
    for (const doc of (documentos[item.item] || []).filter(d => !d.deleted)) {
      const importe = Math.max(0, dinero(doc.total));
      comprobado += importe;
      if (doc.tarjeta === 'negocios') negocios += importe;
      else if (doc.tarjeta === 'otra' || (doc.id && !doc.tarjeta)) otra += importe;
      else pendiente += importe;
    }
    pendiente += Math.max(0, dinero(item.total ?? item.estimatedPrice) - dinero(comprobado));
  }
  return { negocios: dinero(negocios), otra: dinero(otra), pendiente: dinero(pendiente), total: dinero(negocios + otra + pendiente) };
}

/** RH puede completar importes sin XML; en Otro también puede completar el concepto. */
export function comprobanteCompleto(doc: ComprobanteGasto): boolean {
  if (tipoComprobante(doc) === 'Otro') {
    const importeValido = importePendienteRh(doc) ||
      (Number.isFinite(Number(doc.total)) && Number(doc.total) > 0);
    return !!(doc.tarjeta && importeValido && (doc.id || soporteValido(doc.file)));
  }
  const xmlValido = !!(doc.cfdi_xml && datosCfdi(doc));
  const archivo = doc.xml_modificado ? xmlValido : !!doc.id || xmlValido || soporteValido(doc.file);
  const concepto = facturaSinXml(doc) || !!doc.concepto_documento?.trim();
  const importeValido = importePendienteRh(doc) ||
    (Number.isFinite(Number(doc.total)) && Number(doc.total) > 0);
  return !!(doc.tarjeta && importeValido && concepto && archivo);
}

/** Descarga el contenido original almacenado, sin reconstruir el CFDI. */
export function descargarXml(doc: ComprobanteGasto): void {
  if (!doc.cfdi_xml) return;
  const nombre = (doc.cfdi_nombre || doc.cfdi_uuid || 'factura').split(/[\\/]/).pop()!.replace(/[<>:"|?*\u0000-\u001f]/g, '_');
  const url = URL.createObjectURL(new Blob([doc.cfdi_xml], { type: 'application/xml;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url; link.download = /\.xml$/i.test(nombre) ? nombre : nombre + '.xml';
  document.body.appendChild(link);
  try { link.click(); }
  finally { link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
}
