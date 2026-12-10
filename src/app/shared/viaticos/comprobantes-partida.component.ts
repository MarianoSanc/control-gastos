import { Component, EventEmitter, Input, OnDestroy, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Global } from '../../global';
import {
  ComprobanteGasto,
  DatosCfdi,
  datosCfdi,
  descargarXml,
  facturaSinXml,
  leerCfdi,
  soporteValido,
  tieneXml,
} from './viaticos-comprobantes';

@Component({
  selector: 'app-comprobantes-partida',
  standalone: true,
  imports: [CommonModule, FormsModule],
  styles: [
    `
      summary {
        cursor: pointer;
      }
      summary:focus-visible {
        outline: 2px solid var(--bs-primary, #0d6efd);
        outline-offset: -2px;
        border-radius: 0.25rem;
      }
    `,
  ],
  template: `
    <div class="border rounded p-3 mb-3">
      <h6>Comprobantes de la partida</h6>
      <p class="small text-muted">
        Para facturas, elige XML o PDF/imagen y agrega el otro formato como
        complemento opcional. Para otros comprobantes, agrega un PDF o imagen.
        Importes en MXN.
      </p>
      <div class="row g-2 mb-3">
        <div class="col-12">
          <label class="form-label">Tipo de comprobante</label>
          <select
            class="form-select form-select-sm"
            [(ngModel)]="nuevoTipo"
            [ngModelOptions]="{ standalone: true }"
            [disabled]="leyendoXml"
          >
            <option value="Factura">Factura</option>
            <option value="Otro">Otro</option>
          </select>
        </div>
        <div *ngIf="nuevoTipo === 'Factura'" class="col-12">
          <label for="factura-formato" class="form-label">Comprobante inicial de la factura</label>
          <select
            id="factura-formato"
            class="form-select form-select-sm"
            [(ngModel)]="nuevoFormatoFactura"
            [ngModelOptions]="{ standalone: true }"
            [disabled]="leyendoXml"
          >
            <option value="xml">XML</option>
            <option value="soporte">PDF o imagen</option>
          </select>
        </div>
        <div *ngIf="nuevoTipo === 'Factura' && nuevoFormatoFactura === 'xml'" class="col-12">
          <label class="form-label">Agregar facturas (XML)</label>
          <input
            type="file"
            class="form-control form-control-sm"
            accept=".xml"
            multiple
            [disabled]="leyendoXml"
            (change)="agregarFacturas($event)"
          />
        </div>
        <div *ngIf="nuevoTipo === 'Otro' || nuevoFormatoFactura === 'soporte'" class="col-12">
          <label class="form-label">Agregar PDF o imagen</label>
          <input
            type="file"
            class="form-control form-control-sm"
            accept=".pdf,.jpg,.jpeg,.png"
            [multiple]="nuevoTipo === 'Otro'"
            [disabled]="leyendoXml"
            (change)="agregar($event)"
          />
          <small *ngIf="nuevoTipo === 'Factura'" class="d-block mt-1 text-muted">
            Una factura sin XML por partida. Su importe se toma del total de la
            partida, descontando los demás comprobantes. Puedes agregar el XML después.
          </small>
        </div>
      </div>
      <div *ngIf="error" class="alert alert-danger py-2" role="alert">
        {{ error }}
      </div>
      <ng-container *ngFor="let doc of documentos">
        <details *ngIf="!doc.deleted" class="bg-light border rounded mb-2">
          <summary class="p-3">
            <strong class="text-break">{{
              doc.cfdi_nombre || doc.file_name || doc.name
            }}</strong>
            <span
              class="badge ms-1"
              [class.bg-success]="doc.tipoDocumento === 'Factura'"
              [class.bg-secondary]="doc.tipoDocumento !== 'Factura'"
              >{{ doc.tipoDocumento }}</span
            >
            <span class="d-block small text-muted mt-1">
              {{
                doc.tarjeta === 'negocios'
                  ? 'Tarjeta de negocios'
                  : doc.tarjeta === 'otra'
                    ? 'Otra'
                    : 'Pago pendiente de seleccionar'
              }}
              ·
              <ng-container *ngIf="doc.total != null; else sinImporte">{{
                doc.total | currency: 'MXN'
              }}</ng-container>
              <ng-template #sinImporte>Importe pendiente</ng-template>
              <span *ngIf="doc.cfdi_nombre" class="badge bg-info text-dark ms-1"
                >XML adjunto</span
              >
            </span>
          </summary>
          <div class="px-3 pb-3">
            <div class="d-flex flex-wrap gap-2 align-items-center mb-2">
              <a
                *ngIf="!doc.file && doc.file_path"
                [href]="url(doc.file_path)"
                target="_blank"
                rel="noopener"
                class="btn btn-sm btn-outline-primary"
                >Ver archivo</a
              >
              <button
                *ngIf="doc.file"
                type="button"
                class="btn btn-sm btn-outline-primary"
                (click)="verArchivo(doc)"
              >Ver archivo</button>
              <button
                *ngIf="doc.cfdi_xml"
                type="button"
                class="btn btn-sm btn-outline-primary"
                (click)="descargarXml(doc)"
              >
                Descargar XML
              </button>
              <button
                type="button"
                class="btn btn-sm btn-outline-danger ms-auto"
                (click)="quitar(doc)"
              >
                Quitar comprobante
              </button>
            </div>
            <div class="row g-2">
              <div class="col-sm-6">
                <label class="form-label small">Pagado con *</label>
                <select
                  class="form-select form-select-sm"
                  [(ngModel)]="doc.tarjeta"
                  [ngModelOptions]="{ standalone: true }"
                  (ngModelChange)="cambio(doc)"
                >
                  <option value="">Seleccione...</option>
                  <option value="negocios">Tarjeta de negocios</option>
                  <option value="otra">Otra</option>
                </select>
              </div>
              <div *ngIf="doc.tipoDocumento !== 'Factura' || tieneXml(doc)" class="col-sm-6">
                <label class="form-label small"
                  >Importe del gasto (MXN) {{ doc.tipoDocumento === 'Otro' ? '(opcional)' : '*' }}</label
                >
                <input
                  type="number"
                  class="form-control form-control-sm"
                  min="0.01"
                  step="0.01"
                  [(ngModel)]="doc.total"
                  [ngModelOptions]="{ standalone: true }"
                  (ngModelChange)="cambio(doc)"
                />
              </div>
              <div *ngIf="doc.tipoDocumento !== 'Factura' || tieneXml(doc)" class="col-12">
                <label class="form-label small"
                  >¿A qué corresponde el gasto? {{ doc.tipoDocumento === 'Otro' ? '(opcional)' : '*' }}</label
                >
                <textarea
                  class="form-control form-control-sm"
                  rows="2"
                  [(ngModel)]="doc.concepto_documento"
                  [ngModelOptions]="{ standalone: true }"
                  (ngModelChange)="cambio(doc)"
                ></textarea>
              </div>
              <p *ngIf="doc.tipoDocumento === 'Otro'" class="small text-muted mb-0">
                Puedes dejar el importe y el concepto vacíos; RH los completará durante la validación.
              </p>
              <div class="col-12">
                <label class="form-label small"
                  >Aclaraciones (personas, motivo u otros detalles){{ doc.tipoDocumento === 'Otro' ? ' (opcional)' : '' }}</label
                >
                <textarea
                  class="form-control form-control-sm"
                  rows="2"
                  [(ngModel)]="doc.aclaraciones"
                  [ngModelOptions]="{ standalone: true }"
                  (ngModelChange)="cambio(doc)"
                ></textarea>
              </div>
              <ng-container *ngIf="doc.tipoDocumento === 'Factura'">
                <div class="col-12">
                  <label class="form-label small">{{ tieneXml(doc) ? 'Reemplazar XML de esta factura' : 'XML complementario (opcional)' }}</label>
                  <input
                    type="file"
                    class="form-control form-control-sm"
                    accept=".xml"
                    [disabled]="leyendoXml"
                    (change)="adjuntarXml($event, doc)"
                  />
                  <small
                    *ngIf="doc.cfdi_nombre"
                    class="d-block mt-1 text-break"
                    >{{ doc.cfdi_nombre }}</small
                  >
                </div>
                <div class="col-12">
                  <label class="form-label small">{{ tieneXml(doc) ? 'PDF o imagen (opcional)' : 'PDF o imagen de esta factura' }}</label>
                  <input type="file" class="form-control form-control-sm" accept=".pdf,.jpg,.jpeg,.png" [disabled]="leyendoXml" (change)="adjuntarSoporte($event, doc)" />
                  <small *ngIf="doc.file" class="d-block mt-1 text-break">{{ doc.file.name }}
                    <button *ngIf="tieneXml(doc) || doc.file_path" type="button" class="btn btn-sm btn-link" (click)="quitarSoportePendiente(doc)">Quitar selección</button>
                  </small>
                </div>
              </ng-container>
            </div>
            <small
              class="d-block mt-2"
              [class.text-info]="doc.tarjeta === 'negocios'"
              >{{
                doc.tarjeta === 'negocios'
                  ? 'Este gasto no descuenta del saldo de viáticos.'
                  : doc.tarjeta === 'otra'
                    ? 'Este gasto descuenta del saldo de viáticos.'
                    : 'Selecciona el medio de pago de este comprobante.'
              }}</small
            >
            <div *ngIf="cfdi(doc) as xml" class="small text-danger mt-2">
              <div *ngFor="let warning of xml.advertencias">{{ warning }}</div>
              <div *ngIf="importeDistinto(doc, xml)">
                El importe capturado difiere del total del XML; se mostrará al
                validador.
              </div>
            </div>
          </div>
        </details>
      </ng-container>
      <p *ngIf="!activos" class="small text-muted mb-0">
        Sin comprobantes. El importe de la partida quedará pendiente de
        clasificar.
      </p>
      <p *ngIf="leyendoXml" class="small mb-0" role="status">Leyendo XML...</p>
    </div>
  `,
})
export class ComprobantesPartidaComponent implements OnDestroy {
  @Input() documentos: ComprobanteGasto[] = [];
  @Output() changed = new EventEmitter<void>();
  @Output() processingChange = new EventEmitter<boolean>();
  descargarXml = descargarXml;
  tieneXml = tieneXml;
  nuevoTipo: 'Factura' | 'Otro' = 'Factura';
  nuevoFormatoFactura: 'xml' | 'soporte' = 'xml';
  leyendoXml = false;
  error = '';
  private vistasPrevias = new Map<File, string>();

  ngOnDestroy(): void {
    for (const url of this.vistasPrevias.values()) URL.revokeObjectURL(url);
    this.vistasPrevias.clear();
  }

  verArchivo(doc: ComprobanteGasto): void {
    if (!doc.file || doc.deleted) return;
    try {
      this.validarSoporte(doc.file);
      let url = this.vistasPrevias.get(doc.file);
      if (!url) {
        url = URL.createObjectURL(doc.file);
        this.vistasPrevias.set(doc.file, url);
      }
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (error) {
      this.error = error instanceof Error ? error.message : 'No se pudo abrir el archivo.';
    }
  }

  private liberarVistaPrevia(file?: File): void {
    if (!file) return;
    const url = this.vistasPrevias.get(file);
    if (url) URL.revokeObjectURL(url);
    this.vistasPrevias.delete(file);
  }
  get activos(): number {
    return this.documentos.filter((doc) => !doc.deleted).length;
  }
  cfdi(doc: ComprobanteGasto): DatosCfdi | null {
    return datosCfdi(doc);
  }
  importeDistinto(doc: ComprobanteGasto, xml: DatosCfdi): boolean {
    return Math.abs(Number(doc.total || 0) - xml.total) > 0.01;
  }
  url(file: string): string {
    return (
      Global.URLViatico.replace(/api\/$/, '') + file.replace(/^\.\.\//, '')
    );
  }
  cambio(doc: ComprobanteGasto): void {
    doc.modificado = true;
    this.changed.emit();
  }
  quitar(doc: ComprobanteGasto): void {
    this.liberarVistaPrevia(doc.file);
    doc.deleted = 1;
    this.cambio(doc);
  }

  private validarSoporte(file: File): void {
    if (!soporteValido(file)) {
      throw new Error('Selecciona PDF, JPG o PNG de hasta 15 MB.');
    }
  }

  agregar(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (this.leyendoXml) return;
    this.error = '';
    for (const file of Array.from(input.files || [])) {
      try {
        this.validarSoporte(file);
        if (this.nuevoTipo === 'Factura' && this.documentos.some(doc => !doc.deleted && facturaSinXml(doc)))
          throw new Error('Usa una partida por factura sin XML, o adjunta el XML a la factura existente antes de agregar otra.');
        if (
          this.documentos.some(
            (doc) =>
              !doc.deleted &&
              doc.file?.name === file.name &&
              doc.file?.size === file.size,
          )
        )
          throw new Error(
            'Uno de los archivos ya está seleccionado en esta partida.',
          );
        this.documentos.push({
          file,
          name: file.name,
          tipoDocumento: this.nuevoTipo,
          tarjeta: this.nuevoTipo === 'Otro' ? 'otra' : '',
          total: null,
          concepto_documento: '',
          aclaraciones: '',
          modificado: true,
        });
      } catch (error) {
        this.error =
          error instanceof Error
            ? error.message
            : 'No se pudo agregar el comprobante.';
      }
    }
    input.value = '';
    this.changed.emit();
  }

  async agregarFacturas(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files || []);
    input.value = '';
    if (!files.length || this.leyendoXml) return;
    this.error = '';
    this.leyendoXml = true;
    this.processingChange.emit(true);
    const errors: string[] = [];
    try {
      for (const file of files) {
        try {
          const doc: ComprobanteGasto = {
            name: file.name,
            tipoDocumento: 'Factura',
            tarjeta: '',
            aclaraciones: '',
          };
          await this.leerXml(file, doc);
          this.documentos.push(doc);
          this.cambio(doc);
        } catch (error) {
          errors.push(
            file.name +
              ': ' +
              (error instanceof Error
                ? error.message
                : 'No se pudo leer el XML.'),
          );
        }
      }
      this.error = errors.join(' ');
    } finally {
      this.leyendoXml = false;
      this.processingChange.emit(false);
    }
  }

  private async leerXml(file: File, doc: ComprobanteGasto): Promise<void> {
    if (
      !/\.xml$/i.test(file.name) ||
      file.size < 1 ||
      file.size > 2 * 1024 * 1024
    )
      throw new Error('Selecciona un XML de hasta 2 MB.');
    const content = await file.text();
    const xml = leerCfdi(content);
    if (
      this.documentos.some(
        (other) =>
          other !== doc &&
          !other.deleted &&
          datosCfdi(other)?.uuid === xml.uuid,
      )
    )
      throw new Error('Este folio fiscal ya está adjunto en esta partida.');
    doc.cfdi_xml = content;
    doc.cfdi_nombre = file.name;
    doc.cfdi_datos = xml;
    doc.cfdi_uuid = xml.uuid;
    doc.xml_modificado = true;
    doc.total = xml.total;
    doc.concepto_documento = xml.conceptos.join('; ');
  }

  async adjuntarXml(event: Event, doc: ComprobanteGasto): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.leyendoXml) return;
    this.error = '';
    this.leyendoXml = true;
    this.processingChange.emit(true);
    try {
      await this.leerXml(file, doc);
      this.cambio(doc);
    } catch (error) {
      this.error =
        error instanceof Error ? error.message : 'No se pudo leer el XML.';
    } finally {
      this.leyendoXml = false;
      this.processingChange.emit(false);
    }
  }

  adjuntarSoporte(event: Event, doc: ComprobanteGasto): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.leyendoXml) return;
    this.error = '';
    try {
      this.validarSoporte(file);
      this.liberarVistaPrevia(doc.file);
      doc.file = file;
      this.cambio(doc);
    } catch (error) {
      this.error =
        error instanceof Error
          ? error.message
          : 'No se pudo agregar el archivo.';
    }
  }

  quitarSoportePendiente(doc: ComprobanteGasto): void {
    this.liberarVistaPrevia(doc.file);
    doc.file = undefined;
    this.cambio(doc);
  }
}
