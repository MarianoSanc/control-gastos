import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { Global } from '../../global';
import { ComprobanteGasto, comprobanteCompleto, normalizarComprobante, nuevaCargaId } from './viaticos-comprobantes';

interface GuardarRespuesta { result: boolean; message?: string; documento?: ComprobanteGasto; }

@Injectable({ providedIn: 'root' })
export class ComprobantesService {
  constructor(private http: HttpClient) {}

  async guardar(viatico: string, documentos: Record<number, ComprobanteGasto[]>, database = 'hvtest2'): Promise<void> {
    if (database !== 'hvtest2') throw new Error('La carga de comprobantes está configurada sólo para hvtest2.');
    for (const [partida, docs] of Object.entries(documentos)) {
      for (const doc of docs) {
        if (doc.deleted && !doc.id) continue;
        if (doc.id && !doc.modificado) continue;
        if (!doc.deleted && !comprobanteCompleto(doc)) throw new Error(`Completa el medio de pago y los datos del comprobante; adjunta XML o PDF/imagen para facturas, o PDF/imagen para otros comprobantes de la partida ${partida}.`);
        if (!doc.id && !doc.carga_id) doc.carga_id = nuevaCargaId();
        const form = new FormData();
        if (doc.carga_id) form.append('carga_id', doc.carga_id);
        form.append('bd', database); form.append('viatico_id', viatico); form.append('item_number', partida);
        if (doc.id) form.append('id', String(doc.id));
        if (doc.deleted) form.append('eliminar', '1');
        if (doc.file) form.append('file', doc.file, doc.file.name);
        form.append('metadata', JSON.stringify({ tarjeta: doc.tarjeta, total: doc.total ?? null, concepto_documento: doc.concepto_documento || '',
          aclaraciones: doc.aclaraciones || '', tipo_documento: doc.tipoDocumento || 'Otro', xml_modificado: !!doc.xml_modificado, cfdi_nombre: doc.cfdi_nombre || '' }));
        if (doc.xml_modificado) form.append('cfdi_xml', doc.cfdi_xml || '');
        const response = await firstValueFrom(this.http.post<GuardarRespuesta>(Global.URLViatico + 'guardarComprobante.php', form));
        if (response.result !== true || (!doc.deleted && !response.documento?.id)) throw new Error(response.message || 'No se pudo guardar el comprobante. Los pendientes se conservaron para reintentar.');
        if (response.documento) Object.assign(doc, normalizarComprobante(response.documento), { file: undefined, name: undefined });
        doc.modificado = false;
      }
    }
  }
}
