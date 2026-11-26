import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Global } from '../../global';
import { ComprobanteGasto, DatosCfdi, datosCfdi, leerCfdi, nombreImpuesto } from './viaticos-comprobantes';

@Component({
  selector: 'app-comprobantes-partida',
  standalone: true,
  imports: [CommonModule, FormsModule],
  styles: [`summary { cursor: pointer; } summary:focus-visible { outline: 2px solid var(--bs-primary, #0d6efd); outline-offset: -2px; border-radius: 0.25rem; }`],
  template: `
    <div class="border rounded p-3 mb-3">
      <h6>Comprobantes de la partida</h6>
      <p class="small text-muted">Cada PDF o imagen representa un gasto. Puedes acompañar una factura con su XML para llenar sus datos. Importes en MXN.</p>
      <div class="row g-2 mb-3">
        <div class="col-12"><label class="form-label">Tipo de comprobante</label>
          <select class="form-select form-select-sm" [(ngModel)]="nuevoTipo" [ngModelOptions]="{standalone:true}">
            <option value="Factura">Factura</option><option value="Otro">Otro</option>
          </select>
        </div>
        <div class="col-12"><label class="form-label">Agregar PDF o imagen</label>
          <input type="file" class="form-control form-control-sm" accept=".pdf,.jpg,.jpeg,.png" multiple (change)="agregar($event)" />
        </div>
      </div>
      <div *ngIf="error" class="alert alert-danger py-2" role="alert">{{ error }}</div>
      <ng-container *ngFor="let doc of documentos; let i = index">
        <details *ngIf="!doc.deleted" class="bg-light border rounded mb-2">
          <summary class="p-3">
            <strong class="text-break">{{ doc.file_name || doc.name }}</strong>
            <span class="badge ms-1" [class.bg-success]="doc.tipoDocumento === 'Factura'" [class.bg-secondary]="doc.tipoDocumento !== 'Factura'">{{ doc.tipoDocumento }}</span>
            <span class="d-block small text-muted mt-1">
              {{ doc.tarjeta === 'negocios' ? 'Tarjeta de negocios' : doc.tarjeta === 'otra' ? 'Otra' : 'Pago pendiente de seleccionar' }}
              · <ng-container *ngIf="doc.total != null; else sinImporte">{{ doc.total | currency:'MXN' }}</ng-container>
              <ng-template #sinImporte>Importe pendiente</ng-template>
              <span *ngIf="doc.cfdi_nombre" class="badge bg-info text-dark ms-1">XML adjunto</span>
            </span>
          </summary>
          <div class="px-3 pb-3">
            <div class="d-flex flex-wrap gap-2 align-items-center mb-2">
              <a *ngIf="doc.file_path" [href]="url(doc.file_path)" target="_blank" rel="noopener" class="btn btn-sm btn-outline-primary">Ver comprobante</a>
              <button type="button" class="btn btn-sm btn-outline-danger ms-auto" (click)="quitar(doc)">Quitar</button>
            </div>
            <div class="row g-2">
              <div class="col-sm-6"><label class="form-label small">Pagado con *</label>
                <select class="form-select form-select-sm" [(ngModel)]="doc.tarjeta" [ngModelOptions]="{standalone:true}" (ngModelChange)="cambio(doc)">
                  <option value="">Seleccione...</option><option value="negocios">Tarjeta de negocios</option><option value="otra">Otra</option>
                </select>
              </div>
              <div class="col-sm-6"><label class="form-label small">Importe del gasto (MXN) *</label>
                <input type="number" class="form-control form-control-sm" min="0.01" step="0.01" [(ngModel)]="doc.total" [ngModelOptions]="{standalone:true}" (ngModelChange)="cambio(doc)" />
              </div>
              <div class="col-12"><label class="form-label small">¿A qué corresponde el gasto? *</label>
                <textarea class="form-control form-control-sm" rows="2" [(ngModel)]="doc.concepto_documento" [ngModelOptions]="{standalone:true}" (ngModelChange)="cambio(doc)"></textarea>
              </div>
              <div class="col-12"><label class="form-label small">Aclaraciones (personas, motivo u otros detalles)</label>
                <textarea class="form-control form-control-sm" rows="2" [(ngModel)]="doc.aclaraciones" [ngModelOptions]="{standalone:true}" (ngModelChange)="cambio(doc)"></textarea>
              </div>
              <div *ngIf="doc.tipoDocumento === 'Factura'" class="col-12">
                <label class="form-label small">XML de esta factura (opcional)</label>
                <input type="file" class="form-control form-control-sm" accept=".xml" [disabled]="leyendoXml" (change)="adjuntarXml($event, doc)" />
                <small *ngIf="doc.cfdi_nombre" class="d-block mt-1">{{ doc.cfdi_nombre }}
                  <button type="button" class="btn btn-sm btn-link" (click)="quitarXml(doc)">Quitar XML</button>
                </small>
              </div>
            </div>
            <small class="d-block mt-2" [class.text-info]="doc.tarjeta === 'negocios'">{{ doc.tarjeta === 'negocios' ? 'Este gasto no descuenta del saldo de viáticos.' : doc.tarjeta === 'otra' ? 'Este gasto descuenta del saldo de viáticos.' : 'Selecciona el medio de pago de este comprobante.' }}</small>
            <div *ngIf="cfdi(doc) as xml" class="alert alert-info mt-2 mb-0 py-2 small">
              <strong>Datos del XML</strong><br />{{ xml.proveedor }} · {{ xml.rfc }} · {{ xml.fecha }}<br />
              Folio fiscal: <span class="text-break">{{ xml.uuid }}</span><br />
              Subtotal: {{ xml.subtotal | currency:'MXN' }} · Descuento: {{ xml.descuento | currency:'MXN' }} · Total: {{ xml.total | currency:'MXN' }}
              <details class="mt-1"><summary>Conceptos e impuestos</summary>
                <ul class="mb-1"><li *ngFor="let concepto of xml.conceptos">{{ concepto }}</li></ul>
                <div *ngFor="let impuesto of xml.impuestos">{{ nombreImpuesto(impuesto) }} {{ impuesto.factor }}<span *ngIf="impuesto.tasa !== null"> ({{ impuesto.tasa * 100 | number:'1.0-6' }}%)</span>: {{ impuesto.importe | currency:'MXN' }}</div>
              </details>
              <div *ngFor="let warning of xml.advertencias" class="text-danger">{{ warning }}</div>
              <div *ngIf="importeDistinto(doc, xml)" class="text-danger">El importe capturado difiere del total del XML; se mostrará al validador.</div>
            </div>
          </div>
        </details>
      </ng-container>
      <p *ngIf="!activos" class="small text-muted mb-0">Sin comprobantes. El importe de la partida quedará pendiente de clasificar.</p>
      <p *ngIf="leyendoXml" class="small mb-0" role="status">Leyendo XML...</p>
    </div>
  `,
})
export class ComprobantesPartidaComponent {
  @Input() documentos: ComprobanteGasto[] = [];
  @Output() changed = new EventEmitter<void>();
  @Output() processingChange = new EventEmitter<boolean>();
  nombreImpuesto = nombreImpuesto;
  nuevoTipo: 'Factura' | 'Otro' = 'Factura';
  leyendoXml = false;
  error = '';
  get activos(): number { return this.documentos.filter(doc => !doc.deleted).length; }
  cfdi(doc: ComprobanteGasto): DatosCfdi | null { return datosCfdi(doc); }
  importeDistinto(doc: ComprobanteGasto, xml: DatosCfdi): boolean { return Math.abs(Number(doc.total || 0) - xml.total) > 0.01; }
  url(file: string): string { return Global.URLViatico.replace(/api\/$/, '') + file.replace(/^\.\.\//, ''); }
  cambio(doc: ComprobanteGasto): void { doc.modificado = true; this.changed.emit(); }
  quitar(doc: ComprobanteGasto): void { doc.deleted = 1; this.cambio(doc); }
  agregar(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.error = '';
    for (const file of Array.from(input.files || [])) {
      if (!/\.(pdf|jpe?g|png)$/i.test(file.name) || !['application/pdf', 'image/jpeg', 'image/png'].includes(file.type) || file.size > 15 * 1024 * 1024) {
        this.error = 'Selecciona PDF, JPG o PNG de hasta 15 MB.'; continue;
      }
      if (this.documentos.some(doc => !doc.deleted && doc.file?.name === file.name && doc.file?.size === file.size)) {
        this.error = 'Uno de los archivos ya está seleccionado en esta partida.'; continue;
      }
      this.documentos.push({ file, name: file.name, tipoDocumento: this.nuevoTipo, tarjeta: '', total: null, concepto_documento: '', aclaraciones: '', modificado: true });
    }
    input.value = '';
    this.changed.emit();
  }
  async adjuntarXml(event: Event, doc: ComprobanteGasto): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0]; input.value = ''; if (!file) return;
    this.error = '';
    if (!/\.xml$/i.test(file.name) || file.size > 2 * 1024 * 1024) { this.error = 'Selecciona un XML de hasta 2 MB.'; return; }
    this.leyendoXml = true; this.processingChange.emit(true);
    try {
      const content = await file.text(); const xml = leerCfdi(content);
      if (this.documentos.some(other => other !== doc && !other.deleted && datosCfdi(other)?.uuid === xml.uuid)) throw new Error('Este folio fiscal ya está adjunto en esta partida.');
      doc.cfdi_xml = content; doc.cfdi_nombre = file.name; doc.cfdi_datos = xml; doc.cfdi_uuid = xml.uuid;
      doc.xml_modificado = true; doc.total = xml.total; doc.concepto_documento = xml.conceptos.join('; ');
      this.cambio(doc);
    } catch (error) { this.error = error instanceof Error ? error.message : 'No se pudo leer el XML.'; }
    finally { this.leyendoXml = false; this.processingChange.emit(false); }
  }
  quitarXml(doc: ComprobanteGasto): void {
    doc.cfdi_xml = null; doc.cfdi_datos = null; doc.cfdi_uuid = null; doc.cfdi_nombre = null;
    doc.xml_modificado = true; this.cambio(doc);
  }
}
