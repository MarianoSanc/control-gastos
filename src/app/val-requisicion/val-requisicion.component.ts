import { HttpClient } from '@angular/common/http';
import { Component, OnInit } from '@angular/core';
import { Router, ActivatedRoute } from '@angular/router';
import Swal from 'sweetalert2';
import { ApiService } from '../api.service';
import { Global } from '../global';
import { IDropdownSettings } from 'ng-multiselect-dropdown';
import { forkJoin, of } from 'rxjs';
import { NgxSpinnerService } from 'ngx-spinner';
import { catchError } from 'rxjs/operators';
import * as bootstrap from 'bootstrap';

@Component({
  selector: 'app-val-requisicion',
  templateUrl: './val-requisicion.component.html',
  styleUrls: ['./val-requisicion.component.scss'],
})
export class ValRequisicionComponent implements OnInit {
  userMail: any = localStorage.getItem('email-hcm');
  idUser: any;
  userDB: any[] = [];
  teamUserDB: any[] = [];
  isAuthorized: boolean = false;

  isTesting: boolean = false;
  database: string = this.isTesting ? 'prueba' : 'hvtest2';
  uploadFile: string = this.isTesting ? 'uploadFileTest.php' : 'uploadFile.php';

  isViatico: boolean = false;
  isModoAutorizacion: boolean = false;

  requisitionNumber: string = '';
  requisitionName: string = '';
  approvedBy: string = '';
  approvedData: string = '';
  receivedBy: string = '';
  receivedData: string = '';
  requiredDate: string = '';
  observaciones: string = '';

  viaticoNumber: string = '';
  numeroPersonas: number = 0;
  numeroDias: number = 0;
  viaticoSolicitante: string = '';
  viaticoPresupuesto: number = 0;
  viaticoTipoProyecto: string = '';
  viaticoProyectoSelected: any = null;
  viaticoSolicitanteSelected: any[] = [];

  requisicionesDisponibles: any[] = [];
  selectedRequisicion: any = null;

  items: any[] = [];
  qty: number = 0;
  unit: string = '';
  description: string = '';
  estimatedPrice: number = 0;
  itemRequester: string = '';
  itemProject: string = '';

  proyectosPH: any[] = [];
  proyectosPC: any[] = [];
  proyectosPO: any[] = [];
  usuarios: any[] = [];
  itemTipoProyecto: string = '';
  itemProyectoPHSeleccionado: any = null;
  itemProyectoPCSeleccionado: any = null;
  itemProyectoPOSeleccionado: any = null;

  selectedFile: File | null = null;
  selectedItemFile: File | null = null;
  pdfs: { name: string; file?: File; url?: string; uploaded?: boolean }[] = [];

  selectedItem: any;
  editedItem: any = {};

  formSubmitted: boolean = false;

  itemRequesterSelected: any[] = [];

  documentosCargados: { [key: number]: any[] } = {};
  documentoCargadoPrincipal: any = null;

  selectedItemFiles: File[] = [];
  itemDocumentos: { [key: number]: any[] } = {};

  gastosViaticos: any[] = [];
  otroGastoSeleccionado: boolean = false;
  otroGastoDescripcion: string = '';
  otroGastoSeleccionadoEdit: boolean = false;
  otroGastoDescripcionEdit: string = '';

  todosItemsConfirmados: boolean = false;

  // NUEVAS VARIABLES PARA MANEJO DE DOCUMENTOS
  selectedDocumento: any = null;
  editedDocumento: any = {};
  documentoConImpuestos: any = {};

  // Variables para gastos múltiples
  cantidadGastos: number = 0;
  fechaUnicaGasto: string = '';
  gastosArray: any[] = [];
  totalGastos: number = 0;

  // Variables para montos base
  mostrarMontosBase: boolean = false;
  montoBase16: number = 0;
  montoBase0: number = 0;

  // Variables para modales
  modalInstances: any = {};

  dropdownSettingsUsuario: IDropdownSettings = {
    singleSelection: true,
    idField: 'no_nomina',
    textField: 'fullName',
    allowSearchFilter: true,
    enableCheckAll: false,
    closeDropDownOnSelection: true,
  };

  dropdownSettings: IDropdownSettings = {
    singleSelection: true,
    idField: 'id',
    textField: 'name',
    allowSearchFilter: true,
    enableCheckAll: false,
    closeDropDownOnSelection: true,
  };

  constructor(
    private apiService: ApiService,
    private http: HttpClient,
    private route: ActivatedRoute,
    private spinner: NgxSpinnerService
  ) {}

  ngOnInit(): void {
    this.cargarProyectos();
    this.cargarUsuarios();
    this.cargarGastosViaticos();

    this.spinner.show();

    this.route.queryParams.subscribe((params: any) => {
      if (!params['id']) {
        alert('Acceso Denegado: ID de usuario no proporcionado.');
        window.location.href = URL + 'CRM/#';
        return;
      }

      this.idUser = params['id'];

      this.isModoAutorizacion = this.idUser === '683dd82ec9cc4f102';

      const usuariosEspecificos = ['660b28b7d4b177532'];

      const userCall = {
        bd: 'hvtest2',
        table: 'user',
        action: 'get',
        opts: { where: { is_active: '1', id: this.idUser } },
      };

      const teamsCall = {
        bd: 'hvtest2',
        table: 'team_user',
        action: 'get',
        opts: { where: { user_id: this.idUser, team_id: '5f38176ddf269bb93' } },
      };

      forkJoin({
        user: this.apiService
          .postPO(userCall)
          .pipe(catchError(() => of({ result: [] }))),
        teams: this.apiService
          .postPO(teamsCall)
          .pipe(catchError(() => of({ result: [] }))),
      }).subscribe((response: { user: any; teams: any }) => {
        const { user, teams } = response;

        this.userDB = user.result || [];
        this.teamUserDB = teams.result || [];

        if (this.isModoAutorizacion) {
          this.isAuthorized = true;
        } else {
          this.isAuthorized =
            !!this.userDB.length &&
            (this.userDB[0]?.type === 'admin' ||
              this.teamUserDB.some((e) => e.team_id === '5f38176ddf269bb93') ||
              usuariosEspecificos.includes(this.idUser));
        }

        this.checkAccess();
        this.cargarRequisicionesDisponibles();
        this.spinner.hide();
      });
    });
  }

  // ========== MÉTODOS CORREGIDOS PARA APERTURA DE MODALES ==========

  seleccionarDocumento(doc: any, itemNumber: number): void {
    this.selectedDocumento = doc;
    this.selectedDocumento.itemNumber = itemNumber;

    // Resetear variables de gastos múltiples
    this.cantidadGastos = 0;
    this.fechaUnicaGasto = '';
    this.gastosArray = [];
    this.totalGastos = 0;
    this.mostrarMontosBase = false;
    this.montoBase16 = 0;
    this.montoBase0 = 0;

    if (doc.file_id && doc.file_id.startsWith('Factura')) {
      this.cargarDatosFactura(doc);
      // Cerrar primero el modal actual antes de abrir el nuevo
      this.cerrarModalActualYAbrirNuevo('modalEditar', 'modalImpuestos');
    } else if (doc.file_id && doc.file_id.startsWith('Otro')) {
      this.cargarDatosOtroGasto(doc);
      // Cerrar primero el modal actual antes de abrir el nuevo
      this.cerrarModalActualYAbrirNuevo('modalEditar', 'modalOtro');
    }
  }

  // Nuevo método para manejar la transición entre modales
  cerrarModalActualYAbrirNuevo(
    modalActualId: string,
    modalNuevoId: string
  ): void {
    // Cerrar el modal actual
    const modalActual = document.getElementById(modalActualId);
    if (modalActual) {
      const bootstrapModal = bootstrap.Modal.getInstance(modalActual);
      if (bootstrapModal) {
        bootstrapModal.hide();
      }
    }

    // Esperar a que se cierre completamente el modal actual
    setTimeout(() => {
      this.limpiarBackdropCompleto();

      // Abrir el nuevo modal
      const modalNuevo = document.getElementById(modalNuevoId);
      if (modalNuevo) {
        const nuevoModal = new bootstrap.Modal(modalNuevo);
        nuevoModal.show();
      }
    }, 300);
  }

  // Método mejorado para abrir modales secundarios
  abrirModalSecundario(modalId: string): void {
    // Cerrar cualquier modal abierto primero
    this.cerrarTodosLosModales();

    setTimeout(() => {
      const modalElement = document.getElementById(modalId);
      if (modalElement) {
        const modal = new bootstrap.Modal(modalElement, {
          backdrop: 'static',
          keyboard: false,
        });
        modal.show();
      }
    }, 400);
  }

  // Método para cerrar todos los modales
  cerrarTodosLosModales(): void {
    const modales = document.querySelectorAll('.modal');
    modales.forEach((modalElement) => {
      const modal = bootstrap.Modal.getInstance(modalElement);
      if (modal) {
        modal.hide();
      }
    });

    this.limpiarBackdropCompleto();
  }

  // Métodos para cerrar modales - ACTUALIZADOS
  cerrarModalImpuestos(): void {
    this.cerrarModal('modalImpuestos');
  }

  cerrarModalOtro(): void {
    this.cerrarModal('modalOtro');
  }

  // Método genérico para cerrar modales
  cerrarModal(modalId: string): void {
    const modalElement = document.getElementById(modalId);
    if (modalElement) {
      const modal = bootstrap.Modal.getInstance(modalElement);
      if (modal) {
        modal.hide();
      }
    }

    this.limpiarBackdropCompleto();
  }

  // Método mejorado para limpiar backdrops
  limpiarBackdropCompleto(): void {
    setTimeout(() => {
      const backdrops = document.querySelectorAll('.modal-backdrop');
      backdrops.forEach((backdrop) => backdrop.remove());

      // También eliminar cualquier estilo inline del body
      document.body.classList.remove('modal-open');
      document.body.style.cssText = '';

      // Restaurar scroll
      document.body.style.overflow = '';
      document.body.style.paddingRight = '';
    }, 150);
  }

  // Método alternativo para abrir modales desde botones
  abrirModalDesdeBoton(doc: any, itemNumber: number): void {
    this.seleccionarDocumento(doc, itemNumber);

    // Cerrar el modal actual inmediatamente
    const modalEditar = document.getElementById('modalEditar');
    if (modalEditar) {
      const modalInstance = bootstrap.Modal.getInstance(modalEditar);
      if (modalInstance) {
        modalInstance.hide();
      }
    }

    // Abrir el nuevo modal después de un breve delay
    setTimeout(() => {
      if (doc.file_id.startsWith('Factura')) {
        this.abrirModalSecundario('modalImpuestos');
      } else {
        this.abrirModalSecundario('modalOtro');
      }
    }, 500);
  }

  // ========== MÉTODO ACTUALIZADO PARA SUBIDA AUTOMÁTICA DE DOCUMENTOS ==========

  onTipoDocumentoChange(): void {
    const fileInput = document.querySelector('#fileInput') as HTMLInputElement;
    if (fileInput) {
      fileInput.value = '';
    }
  }

  onItemFilesSelected(event: any): void {
    const files: FileList = event.target.files;
    const allowedTypes = [
      'application/pdf',
      'image/jpeg',
      'image/png',
      'image/jpg',
    ];

    if (files && files.length > 0) {
      const tipoDocumento = this.editedItem.tipoDocumento || 'Otro';
      const itemIndex = this.selectedItem.item;
      const requisicionId = this.isViatico
        ? this.selectedRequisicion.requisitionnumber
        : this.requisitionNumber;

      if (!this.itemDocumentos[itemIndex]) {
        this.itemDocumentos[itemIndex] = [];
      }

      // Mostrar loading para subida
      Swal.fire({
        title: 'Subiendo documentos...',
        html: `Preparando ${files.length} documento(s) para subir`,
        allowOutsideClick: false,
        showConfirmButton: false,
        didOpen: () => {
          Swal.showLoading();
        },
      });

      // Subir cada archivo inmediatamente
      const uploadPromises = [];

      for (let i = 0; i < files.length; i++) {
        const file = files[i];

        if (!allowedTypes.includes(file.type)) {
          Swal.fire(
            'Error',
            `El archivo ${file.name} no es un PDF o imagen válido`,
            'error'
          );
          continue;
        }

        // Generar fileId único con el formato correcto
        const numeroSecuencial = this.obtenerNumeroSecuencial(
          requisicionId,
          itemIndex,
          tipoDocumento
        );
        const fileId = `${tipoDocumento}_${numeroSecuencial}_${itemIndex}_${requisicionId}`;

        const uploadPromise = this.subirDocumentoInmediato(
          file,
          fileId,
          requisicionId,
          itemIndex,
          tipoDocumento
        );
        uploadPromises.push(uploadPromise);
      }

      // Esperar a que todas las subidas terminen
      Promise.all(uploadPromises)
        .then((results) => {
          Swal.close();

          const exitosos = results.filter((r) => r.exitoso);
          const fallidos = results.filter((r) => !r.exitoso);

          if (fallidos.length > 0) {
            Swal.fire({
              title: 'Subida completada con errores',
              html: `
                <div class="text-start">
                  <p><strong>Resultado:</strong></p>
                  <div class="alert alert-success py-2">
                    <i class="bi bi-check-circle-fill"></i>
                    <strong>${exitosos.length}</strong> documentos subidos exitosamente
                  </div>
                  <div class="alert alert-danger py-2">
                    <i class="bi bi-exclamation-circle-fill"></i>
                    <strong>${fallidos.length}</strong> documentos con error
                  </div>
                </div>
              `,
              icon: 'warning',
              confirmButtonText: 'Entendido',
            });
          } else {
            Swal.fire(
              'Éxito',
              `${exitosos.length} documento(s) subido(s) correctamente`,
              'success'
            );
          }
        })
        .catch((error) => {
          Swal.close();
          console.error('Error en el proceso de subida:', error);
          Swal.fire(
            'Error',
            'Ocurrió un error durante la subida de documentos',
            'error'
          );
        });

      this.resetearSelectorTipoDocumento();
      event.target.value = '';
    }
  }

  // Método para obtener número secuencial correcto
  private obtenerNumeroSecuencial(
    requisicionId: string,
    itemNumber: number,
    tipoDocumento: string
  ): number {
    // Buscar documentos existentes para este ítem y tipo
    const documentosExistentes = this.documentosCargados[itemNumber] || [];
    const documentosMismoTipo = documentosExistentes.filter(
      (doc) => this.getTipoDocumento(doc) === tipoDocumento
    );

    // El número secuencial es la cantidad de documentos del mismo tipo + 1
    return documentosMismoTipo.length + 1;
  }

  // Nuevo método para subir documentos inmediatamente
  private subirDocumentoInmediato(
    file: File,
    fileId: string,
    requisicionId: string,
    itemNumber: number,
    tipoDocumento: string
  ): Promise<any> {
    return new Promise((resolve) => {
      const formData = new FormData();
      formData.append('file', file, file.name);
      formData.append('requisicion_id', requisicionId);
      formData.append('item_number', itemNumber.toString());
      formData.append('tipo', 'item');
      formData.append('tipo_documento', tipoDocumento || 'Otro');
      formData.append('file_id', fileId);

      // Timeout de 2 minutos
      const timeout = setTimeout(() => {
        resolve({
          exitoso: false,
          archivo: file.name,
          error: 'Timeout: La subida tardó demasiado',
        });
      }, 120000);

      this.http
        .post<any>(Global.URLRequisicion + this.uploadFile, formData)
        .subscribe({
          next: (response) => {
            clearTimeout(timeout);

            // Agregar el documento a la lista de documentos cargados
            if (!this.documentosCargados[itemNumber]) {
              this.documentosCargados[itemNumber] = [];
            }

            const nuevoDocumento = {
              id: response.id || Date.now(),
              file_name: file.name,
              file_path: response.file_path || '',
              file_id: fileId,
              requisicion_id: requisicionId,
              item_number: itemNumber,
              tipo_documento: tipoDocumento,
              ...response,
            };

            this.documentosCargados[itemNumber].push(nuevoDocumento);

            resolve({
              exitoso: true,
              archivo: file.name,
              respuesta: response,
            });
          },
          error: (err) => {
            clearTimeout(timeout);
            console.error(`Error subiendo ${file.name}:`, err);
            resolve({
              exitoso: false,
              archivo: file.name,
              error: this.obtenerMensajeError(err),
            });
          },
        });
    });
  }

  // Método auxiliar para obtener mensajes de error
  private obtenerMensajeError(error: any): string {
    if (error?.status === 413) return 'Archivo demasiado grande';
    if (error?.status === 408) return 'Timeout en la subida';
    if (error?.status === 500) return 'Error del servidor';
    if (error?.status === 0) return 'Error de conexión';
    return error?.message || 'Error desconocido';
  }

  private resetearSelectorTipoDocumento(): void {
    if (this.editedItem) {
      this.editedItem.tipoDocumento = '';
    }
  }

  // ========== SISTEMA DE SUBIDA PROGRESIVA ==========

  private async subirDocumentosItems(requisicionData: any): Promise<void> {
    const documentosParaSubir: any[] = [];
    const requisicionNumber = this.isViatico
      ? requisicionData.viatico_number
      : requisicionData.requisition_number;

    this.items.forEach((item: any) => {
      if (
        this.itemDocumentos[item.item] &&
        this.itemDocumentos[item.item].length > 0
      ) {
        this.itemDocumentos[item.item].forEach((doc: any) => {
          if (doc.file) {
            documentosParaSubir.push({
              file: doc.file,
              name: doc.name,
              fileId: doc.fileId,
              requisicion_id: requisicionNumber,
              item_number: item.item,
              tipo_documento: doc.tipoDocumento || 'Otro',
              size: doc.file.size,
            });
          }
        });
      }
    });

    if (documentosParaSubir.length === 0) {
      this.mostrarExito();
      return;
    }

    Swal.fire({
      title: 'Subiendo documentos...',
      html: this.crearHtmlProgreso(
        0,
        documentosParaSubir.length,
        'Iniciando...'
      ),
      allowOutsideClick: false,
      showConfirmButton: false,
      didOpen: () => {
        Swal.showLoading();
      },
    });

    try {
      const resultados = await this.subirDocumentosUnoPorUno(
        documentosParaSubir
      );

      this.limpiarDocumentosTemporales();

      const subidaExitosa = await this.mostrarResultadoFinal(
        resultados,
        documentosParaSubir.length
      );

      if (resultados.fallidos.length === 0) {
        this.mostrarExito();
      }
    } catch (error) {
      console.error('Error crítico en el proceso de subida:', error);
      Swal.fire(
        'Error',
        'Ocurrió un error inesperado al subir los documentos',
        'error'
      );
    }
  }

  private async subirDocumentosUnoPorUno(documentos: any[]): Promise<{
    exitosos: any[];
    fallidos: { doc: any; error: any }[];
  }> {
    const resultados = {
      exitosos: [] as any[],
      fallidos: [] as { doc: any; error: any }[],
    };

    for (let i = 0; i < documentos.length; i++) {
      const doc = documentos[i];
      const numeroDocumento = i + 1;
      const totalDocumentos = documentos.length;

      try {
        Swal.update({
          html: this.crearHtmlProgreso(
            numeroDocumento,
            totalDocumentos,
            doc.name
          ),
        });

        console.log(
          `Subiendo documento ${numeroDocumento}/${totalDocumentos}: ${
            doc.name
          } (${this.formatearBytes(doc.size)})`
        );

        await this.subirDocumentoIndividual(doc);

        resultados.exitosos.push(doc);
        console.log(`✅ Documento ${doc.name} subido exitosamente`);

        if (i < documentos.length - 1) {
          await this.delay(500);
        }
      } catch (error) {
        console.error(`❌ Error subiendo ${doc.name}:`, error);
        resultados.fallidos.push({
          doc,
          error: this.obtenerMensajeError(error),
        });
      }
    }

    return resultados;
  }

  private subirDocumentoIndividual(doc: any): Promise<any> {
    return new Promise((resolve, reject) => {
      const formData = new FormData();
      formData.append('file', doc.file, doc.name);
      formData.append('requisicion_id', doc.requisicion_id);
      formData.append('item_number', doc.item_number.toString());
      formData.append('tipo', 'item');
      formData.append('tipo_documento', doc.tipo_documento || 'Otro');
      formData.append('file_id', doc.fileId);

      const timeout = setTimeout(() => {
        reject(new Error('Timeout: La subida tardó demasiado'));
      }, 60000);

      this.http
        .post<any>(Global.URLRequisicion + this.uploadFile, formData)
        .subscribe({
          next: (response) => {
            clearTimeout(timeout);
            resolve(response);
          },
          error: (err) => {
            clearTimeout(timeout);
            reject(err);
          },
        });
    });
  }

  private crearHtmlProgreso(
    actual: number,
    total: number,
    nombreArchivo: string
  ): string {
    const porcentaje = total > 0 ? Math.round((actual / total) * 100) : 0;
    return `
    <div class="text-center">
      <div class="mb-2">
        <strong>${actual}/${total} documentos</strong> (${porcentaje}%)
      </div>
      <div class="progress mb-3" style="height: 20px;">
        <div class="progress-bar progress-bar-striped progress-bar-animated" 
             role="progressbar" 
             style="width: ${porcentaje}%">
          ${porcentaje}%
        </div>
      </div>
      <small class="text-muted">
        Subiendo: <strong>${nombreArchivo}</strong>
      </small>
      <div class="mt-2">
        <small>Por favor, no cierre esta ventana</small>
      </div>
    </div>
  `;
  }

  private async mostrarResultadoFinal(
    resultados: { exitosos: any[]; fallidos: { doc: any; error: any }[] },
    totalDocumentos: number
  ): Promise<boolean> {
    if (resultados.fallidos.length === 0) {
      await Swal.fire({
        title: '✅ Subida completada',
        html: `Todos los documentos (${totalDocumentos}) se subieron correctamente`,
        icon: 'success',
        confirmButtonText: 'Continuar',
      });
      return true;
    }

    if (resultados.exitosos.length === 0) {
      await Swal.fire({
        title: '❌ Subida fallida',
        html: `Ningún documento pudo subirse. Por favor revise su conexión.`,
        icon: 'error',
        confirmButtonText: 'Entendido',
      });
      return false;
    }

    const mensaje = `
    <div class="text-start">
      <p><strong>Resultado de la subida:</strong></p>
      <div class="alert alert-success py-2">
        <i class="bi bi-check-circle-fill"></i>
        <strong>${
          resultados.exitosos.length
        }</strong> documentos subidos exitosamente
      </div>
      <div class="alert alert-danger py-2">
        <i class="bi bi-exclamation-circle-fill"></i>
        <strong>${resultados.fallidos.length}</strong> documentos con error
      </div>
      
      <details>
        <summary class="btn btn-sm btn-outline-danger">Ver errores</summary>
        <div class="mt-2 p-2 bg-light rounded">
          <ul class="mb-0">
            ${resultados.fallidos
              .map(
                (f) =>
                  `<li><small><strong>${f.doc.name}</strong>: ${f.error}</small></li>`
              )
              .join('')}
          </ul>
        </div>
      </details>
    </div>
  `;

    await Swal.fire({
      title: 'Subida parcialmente exitosa',
      html: mensaje,
      icon: 'warning',
      confirmButtonText: 'Continuar',
    });

    return false;
  }

  private limpiarDocumentosTemporales(): void {
    Object.keys(this.itemDocumentos).forEach((key) => {
      this.itemDocumentos[parseInt(key)] = [];
    });
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  private formatearBytes(bytes: number): string {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  // ========== MÉTODOS PARA CLASIFICACIÓN Y MANEJO DE DOCUMENTOS ==========

  private cargarDatosFactura(doc: any): void {
    const tipoOperacion = doc.descuento_porcentaje === 1 ? 'suma' : 'resta';
    const montoVisual = Math.abs(doc.descuento_monto || 0);

    this.editedDocumento = {
      gasto: doc.subtotal || 0,
      aplicarIVA: doc.iva === 1 || false,
      aplicarRetencion: doc.retencion === 1 || false,
      aplicarISH: doc.ish === 1 || false,
      aplicarIEPS: doc.ieps === 1 || false,
      aplicarOtros: doc.descuento === 1 || false,
      tipoOperacionOtros: tipoOperacion,
      montoOtros: doc.descuento_monto || 0,
      montoOtrosVisual: montoVisual,
      conceptoOtros: doc.concepto_descuento || '',
      subtotal: doc.subtotal || 0,
      total: doc.total || 0,
      fecha: doc.fecha || '',
      proveedor: doc.proveedor || '',
      rfc: doc.rfc || '',
      importe_base_16: doc.importe_base_16 === 1 || false,
      importe_base_0: doc.importe_base_0 === 1 || false,
      ivaPorcentaje: doc.iva_porcentaje || 16,
      retencionPorcentaje: doc.retencion_porcentaje || 4,
      ishPorcentaje: doc.ish_porcentaje || 3.5,
      montoIEPS: doc.ieps_monto || 0,
    };

    this.montoBase16 = doc.monto_base_16 || 0;
    this.montoBase0 = doc.monto_base_0 || 0;
    this.mostrarMontosBase =
      this.editedDocumento.importe_base_16 &&
      this.editedDocumento.importe_base_0;

    this.calcularImpuestosDocumento();
  }

  private cargarDatosOtroGasto(doc: any): void {
    this.editedDocumento = {
      gasto: doc.subtotal || 0,
      total: doc.total || 0,
      fecha: doc.fecha || '',
      importe_base_16: doc.importe_base_16 === 1 || false,
      importe_base_0: doc.importe_base_0 === 1 || false,
    };

    if (doc.concepto_descuento && doc.concepto_descuento !== '') {
      this.fechaUnicaGasto = doc.fecha || '';
      this.totalGastos = doc.total || 0;

      const lineas = doc.concepto_descuento.split('\n');
      if (lineas.length >= 1) {
        this.cantidadGastos = lineas.length;
        this.gastosArray = lineas.map((linea: string, index: number) => {
          const partes = linea.split(' - ');
          const descripcion =
            partes[0]?.replace(/^\d+\.\s*/, '') || `Gasto ${index + 1}`;
          const montoStr = partes[1]?.replace(/[^\d.-]/g, '') || '0';
          return {
            descripcion: descripcion.trim(),
            monto: parseFloat(montoStr) || 0,
          };
        });
      }
    }
  }

  calcularImpuestosDocumento(): void {
    this.mostrarMontosBase =
      this.editedDocumento.importe_base_16 &&
      this.editedDocumento.importe_base_0;

    if (!this.editedDocumento.gasto || this.editedDocumento.gasto <= 0) {
      this.editedDocumento.subtotal = 0;
      this.editedDocumento.total = 0;
      this.editedDocumento.montoIVA = 0;
      this.editedDocumento.montoRetencion = 0;
      this.editedDocumento.montoISH = 0;
      this.editedDocumento.montoIEPS = 0;
      this.editedDocumento.montoOtros = 0;
      this.montoBase16 = 0;
      this.montoBase0 = 0;
      return;
    }

    let gasto = Number(this.editedDocumento.gasto);
    this.editedDocumento.subtotal = gasto;

    if (
      this.editedDocumento.importe_base_16 &&
      this.editedDocumento.importe_base_0
    ) {
      if (this.montoBase16 === 0 && this.montoBase0 === 0) {
        this.montoBase16 = gasto / 2;
        this.montoBase0 = gasto / 2;
      }
    } else if (this.editedDocumento.importe_base_16) {
      this.montoBase16 = gasto;
      this.montoBase0 = 0;
    } else if (this.editedDocumento.importe_base_0) {
      this.montoBase16 = 0;
      this.montoBase0 = gasto;
    } else {
      this.montoBase16 = 0;
      this.montoBase0 = 0;
    }

    let precioFinal = gasto;

    const ivaPorcentaje = this.editedDocumento.ivaPorcentaje || 16;
    const retencionPorcentaje = this.editedDocumento.retencionPorcentaje || 4;
    const ishPorcentaje = this.editedDocumento.ishPorcentaje || 3.5;
    const montoIEPS = this.editedDocumento.montoIEPS || 0;

    let baseParaIVA = 0;
    let baseParaRetencionISH = 0;

    if (
      this.editedDocumento.importe_base_16 &&
      this.editedDocumento.importe_base_0
    ) {
      baseParaIVA = this.montoBase16;
      baseParaRetencionISH = gasto;
    } else if (this.editedDocumento.importe_base_16) {
      baseParaIVA = this.montoBase16;
      baseParaRetencionISH = this.montoBase16;
    } else if (this.editedDocumento.importe_base_0) {
      baseParaIVA = 0;
      baseParaRetencionISH = this.montoBase0;
    } else {
      baseParaIVA = gasto;
      baseParaRetencionISH = gasto;
    }

    this.editedDocumento.montoIVA = this.editedDocumento.aplicarIVA
      ? (baseParaIVA * ivaPorcentaje) / 100
      : 0;

    this.editedDocumento.montoRetencion = this.editedDocumento.aplicarRetencion
      ? (baseParaRetencionISH * retencionPorcentaje) / 100
      : 0;

    this.editedDocumento.montoISH = this.editedDocumento.aplicarISH
      ? (baseParaRetencionISH * ishPorcentaje) / 100
      : 0;

    this.editedDocumento.montoIEPS = this.editedDocumento.aplicarIEPS
      ? montoIEPS
      : 0;

    precioFinal += this.editedDocumento.montoIVA;
    precioFinal += this.editedDocumento.montoISH;
    precioFinal += this.editedDocumento.montoIEPS;
    precioFinal -= this.editedDocumento.montoRetencion;

    if (
      this.editedDocumento.aplicarOtros &&
      this.editedDocumento.montoOtros !== 0
    ) {
      precioFinal += Number(this.editedDocumento.montoOtros);
    }

    this.editedDocumento.total = Math.max(0, precioFinal);
  }

  guardarImpuestosDocumento(): void {
    if (
      !this.selectedDocumento ||
      !this.editedDocumento.gasto ||
      this.editedDocumento.gasto <= 0 ||
      !this.editedDocumento.fecha ||
      !this.editedDocumento.proveedor ||
      !this.editedDocumento.rfc
    ) {
      Swal.fire('Error', 'Por favor ingresa un gasto válido', 'error');
      return;
    }

    if (
      this.editedDocumento.importe_base_16 &&
      this.editedDocumento.importe_base_0
    ) {
      const sumaMontosBase = this.montoBase16 + this.montoBase0;
      const subtotal = Number(this.editedDocumento.gasto);

      if (Math.abs(sumaMontosBase - subtotal) > 0.01) {
        Swal.fire(
          'Error',
          'La suma de los montos base 16% y base 0% debe ser igual al subtotal',
          'error'
        );
        return;
      }
    }

    let montoOtrosConSigno = this.editedDocumento.montoOtros || 0;

    if (this.editedDocumento.tipoOperacionOtros === 'resta') {
      montoOtrosConSigno = -Math.abs(montoOtrosConSigno);
    } else {
      montoOtrosConSigno = Math.abs(montoOtrosConSigno);
    }

    this.actualizarMontoOtrosConSigno(false);

    const req = {
      bd: this.database,
      action: 'update',
      table: 'requisicion_documentos',
      opts: {
        attributes: {
          iva: this.editedDocumento.aplicarIVA ? 1 : 0,
          iva_monto: this.editedDocumento.montoIVA,
          iva_porcentaje: this.editedDocumento.ivaPorcentaje || 16,
          retencion: this.editedDocumento.aplicarRetencion ? 1 : 0,
          retencion_monto: this.editedDocumento.montoRetencion,
          retencion_porcentaje: this.editedDocumento.retencionPorcentaje || 4,
          ish: this.editedDocumento.aplicarISH ? 1 : 0,
          ish_monto: this.editedDocumento.montoISH,
          ish_porcentaje: this.editedDocumento.ishPorcentaje || 3.5,
          ieps: this.editedDocumento.aplicarIEPS ? 1 : 0,
          ieps_monto: this.editedDocumento.montoIEPS,
          ieps_porcentaje: 0,
          descuento: this.editedDocumento.aplicarOtros ? 1 : 0,
          descuento_porcentaje:
            this.editedDocumento.tipoOperacionOtros === 'suma' ? 1 : -1,
          descuento_monto: montoOtrosConSigno,
          concepto_descuento: this.editedDocumento.conceptoOtros,
          subtotal: this.editedDocumento.subtotal,
          total: this.editedDocumento.total,
          fecha: this.editedDocumento.fecha,
          proveedor: this.editedDocumento.proveedor,
          rfc: this.editedDocumento.rfc,
          importe_base_16: this.editedDocumento.importe_base_16 ? 1 : 0,
          importe_base_0: this.editedDocumento.importe_base_0 ? 1 : 0,
          monto_base_16: this.montoBase16,
          monto_base_0: this.montoBase0,
        },
        where: {
          id: this.selectedDocumento.id,
        },
      },
    };

    this.apiService.postPO(req).subscribe({
      next: (res) => {
        const docIndex = this.documentosCargados[
          this.selectedDocumento.itemNumber
        ]?.findIndex((doc) => doc.id === this.selectedDocumento.id);

        if (docIndex !== -1 && docIndex !== undefined) {
          this.documentosCargados[this.selectedDocumento.itemNumber][docIndex] =
            {
              ...this.documentosCargados[this.selectedDocumento.itemNumber][
                docIndex
              ],
              iva: this.editedDocumento.aplicarIVA ? 1 : 0,
              iva_monto: this.editedDocumento.montoIVA,
              iva_porcentaje: this.editedDocumento.ivaPorcentaje || 16,
              retencion: this.editedDocumento.aplicarRetencion ? 1 : 0,
              retencion_monto: this.editedDocumento.montoRetencion,
              retencion_porcentaje:
                this.editedDocumento.retencionPorcentaje || 4,
              ish: this.editedDocumento.aplicarISH ? 1 : 0,
              ish_monto: this.editedDocumento.montoISH,
              ish_porcentaje: this.editedDocumento.ishPorcentaje || 3.5,
              ieps: this.editedDocumento.aplicarIEPS ? 1 : 0,
              ieps_monto: this.editedDocumento.montoIEPS,
              ieps_porcentaje: this.editedDocumento.iepsPorcentaje || 8,
              descuento: this.editedDocumento.aplicarOtros ? 1 : 0,
              descuento_porcentaje:
                this.editedDocumento.tipoOperacionOtros === 'suma' ? 1 : -1,
              descuento_monto: montoOtrosConSigno,
              concepto_descuento: this.editedDocumento.conceptoOtros,
              subtotal: this.editedDocumento.subtotal,
              total: this.editedDocumento.total,
              fecha: this.editedDocumento.fecha,
              proveedor: this.editedDocumento.proveedor,
              rfc: this.editedDocumento.rfc,
              importe_base_16: this.editedDocumento.importe_base_16 ? 1 : 0,
              importe_base_0: this.editedDocumento.importe_base_0 ? 1 : 0,
              monto_base_16: this.montoBase16,
              monto_base_0: this.montoBase0,
            };
        }

        Swal.fire(
          'Éxito',
          'Impuestos y otros conceptos guardados correctamente',
          'success'
        );

        // Cerrar el modal actual y volver al modal de edición
        this.cerrarModalImpuestos();
        this.abrirModalSecundario('modalEditar');
      },
      error: (err) => {
        console.error('Error al guardar impuestos:', err);
        Swal.fire(
          'Error',
          'No se pudieron guardar los impuestos y otros conceptos',
          'error'
        );
      },
    });
  }

  guardarDatosOtro(): void {
    if (
      !this.selectedDocumento ||
      !this.fechaUnicaGasto ||
      this.cantidadGastos < 1 ||
      this.gastosArray.length === 0 ||
      !this.validarGastosCompletos() ||
      this.totalGastos <= 0
    ) {
      Swal.fire(
        'Error',
        'Por favor completa todos los campos requeridos y asegúrate de que todos los gastos tengan descripción y monto válidos',
        'error'
      );
      return;
    }

    const descripcionCompleta = this.gastosArray
      .map(
        (gasto, index) => `${index + 1}. ${gasto.descripcion} - ${gasto.monto}`
      )
      .join('\n');

    const req = {
      bd: this.database,
      action: 'update',
      table: 'requisicion_documentos',
      opts: {
        attributes: {
          subtotal: this.totalGastos,
          total: this.totalGastos,
          fecha: this.fechaUnicaGasto,
          iva: 0,
          iva_monto: 0,
          retencion: 0,
          retencion_monto: 0,
          ish: 0,
          ish_monto: 0,
          ieps: 0,
          ieps_monto: 0,
          descuento: 0,
          descuento_porcentaje: 0,
          descuento_monto: 0,
          concepto_descuento: descripcionCompleta,
          proveedor: '',
          rfc: 'N/A',
          importe_base_16: this.editedDocumento.importe_base_16 ? 1 : 0,
          importe_base_0: this.editedDocumento.importe_base_0 ? 1 : 0,
        },
        where: {
          id: this.selectedDocumento.id,
        },
      },
    };

    this.apiService.postPO(req).subscribe({
      next: (res) => {
        const docIndex = this.documentosCargados[
          this.selectedDocumento.itemNumber
        ]?.findIndex((doc) => doc.id === this.selectedDocumento.id);

        if (docIndex !== -1 && docIndex !== undefined) {
          this.documentosCargados[this.selectedDocumento.itemNumber][docIndex] =
            {
              ...this.documentosCargados[this.selectedDocumento.itemNumber][
                docIndex
              ],
              subtotal: this.totalGastos,
              total: this.totalGastos,
              fecha: this.fechaUnicaGasto,
              iva: 0,
              iva_monto: 0,
              retencion: 0,
              retencion_monto: 0,
              ish: 0,
              ish_monto: 0,
              ieps: 0,
              ieps_monto: 0,
              descuento: 0,
              descuento_porcentaje: 0,
              descuento_monto: 0,
              concepto_descuento: descripcionCompleta,
              proveedor: '',
              rfc: 'N/A',
              importe_base_16: this.editedDocumento.importe_base_16 ? 1 : 0,
              importe_base_0: this.editedDocumento.importe_base_0 ? 1 : 0,
            };
        }

        Swal.fire(
          'Éxito',
          'Datos del gasto guardados correctamente',
          'success'
        );
        this.cerrarModalOtro();
        this.abrirModalSecundario('modalEditar');
      },
      error: (err) => {
        console.error('Error al guardar datos del gasto:', err);
        Swal.fire(
          'Error',
          'No se pudieron guardar los datos del gasto',
          'error'
        );
      },
    });
  }

  // Métodos auxiliares
  generarFormulariosGastos(): void {
    if (this.cantidadGastos > 0 && this.cantidadGastos <= 20) {
      this.gastosArray = [];
      for (let i = 0; i < this.cantidadGastos; i++) {
        this.gastosArray.push({
          descripcion: '',
          monto: 0,
        });
      }
    } else {
      this.gastosArray = [];
      this.totalGastos = 0;
    }
  }

  calcularTotalGastos(): void {
    this.totalGastos = this.gastosArray.reduce((total, gasto) => {
      return total + (Number(gasto.monto) || 0);
    }, 0);
  }

  validarGastosCompletos(): boolean {
    if (this.gastosArray.length === 0) {
      return false;
    }

    return this.gastosArray.every(
      (gasto) =>
        gasto.descripcion &&
        gasto.descripcion.trim() !== '' &&
        gasto.monto &&
        gasto.monto > 0
    );
  }

  actualizarMontoOtrosConSigno(calcularImpuestos: boolean = true): void {
    if (this.editedDocumento.montoOtrosVisual >= 0) {
      if (this.editedDocumento.tipoOperacionOtros === 'resta') {
        this.editedDocumento.montoOtros =
          -this.editedDocumento.montoOtrosVisual;
      } else {
        this.editedDocumento.montoOtros = this.editedDocumento.montoOtrosVisual;
      }

      if (calcularImpuestos) {
        this.calcularImpuestosDocumento();
      }
    }
  }

  onTipoOperacionChange(): void {
    this.actualizarMontoOtrosConSigno();
  }

  // ========== MÉTODOS EXISTENTES (se mantienen igual) ==========

  checkAccess(): void {
    if (!this.isAuthorized) {
      alert('Acceso Denegado: No tienes permiso para acceder a esta página.');
      window.location.href = URL + 'CRM/#';
      return;
    } else {
      const modo = this.isModoAutorizacion ? 'Autorización' : 'Validación';
      alert(
        `Acceso correcto. Bienvenid@ ${this.userDB[0].first_name} ${this.userDB[0].last_name} - Modo ${modo}`
      );
    }
  }

  toggleViatico(): void {
    this.isViatico = !this.isViatico;
    this.resetearFormulario();
    setTimeout(() => {
      this.cargarRequisicionesDisponibles();
    }, 100);
  }

  private cargarRequisicionesDisponibles(): void {
    const whereClause: any = {
      finalizado: 1,
    };

    if (this.isModoAutorizacion) {
      whereClause.autorizado = 0;
      whereClause.validated = 0;
    } else {
      whereClause.autorizado = 1;
      whereClause.validated = 0;
    }

    const req = {
      bd: this.database,
      action: 'get',
      table: 'requisition',
      opts: {
        where: whereClause,
        order: { date_entered: 'DESC' },
      },
    };

    this.apiService.postPO(req).subscribe((res: any) => {
      let requisiciones = (res.result || []).filter((req: any) => {
        const number = req.requisitionnumber || '';
        return this.isViatico
          ? number.startsWith('VTC')
          : number.startsWith('RQ');
      });

      this.requisicionesDisponibles =
        this.ordenarRequisicionesPorFecha(requisiciones);
    });
  }

  private ordenarRequisicionesPorFecha(requisiciones: any[]): any[] {
    return requisiciones.sort((a, b) => {
      const fechaA = this.getFechaRequisicion(a);
      const fechaB = this.getFechaRequisicion(b);
      return fechaB.getTime() - fechaA.getTime();
    });
  }

  private getFechaRequisicion(requisicion: any): Date {
    if (requisicion.date_entered) return new Date(requisicion.date_entered);
    if (requisicion.date_modified) return new Date(requisicion.date_modified);
    if (requisicion.requireddate) return new Date(requisicion.requireddate);
    if (requisicion.approveddate) return new Date(requisicion.approveddate);

    return new Date(0);
  }

  private cargarGastosViaticos(): void {
    const reqGastos = {
      bd: this.database,
      action: 'get',
      table: 'requisicion_gastos',
      opts: {},
    };

    this.apiService.postPO(reqGastos).subscribe((res: any) => {
      this.gastosViaticos = (res.result || []).map((g: any) => ({
        ...g,
        gasto: g.gasto || '',
      }));
    });
  }

  onGastoChange(): void {
    this.otroGastoSeleccionado = this.description === 'Otro';
    if (!this.otroGastoSeleccionado) {
      this.otroGastoDescripcion = '';
    }
  }

  onGastoChangeEdit(): void {
    this.otroGastoSeleccionadoEdit = this.editedItem.description === 'Otro';
    if (!this.otroGastoSeleccionadoEdit) {
      this.otroGastoDescripcionEdit = '';
    }
  }

  onChangeViaticoSolicitante(): void {
    if (
      this.viaticoSolicitanteSelected &&
      this.viaticoSolicitanteSelected.length > 0
    ) {
      this.viaticoSolicitante = this.viaticoSolicitanteSelected[0].fullName;
    } else {
      this.viaticoSolicitante = '';
    }
  }

  onRequisicionSeleccionada(): void {
    if (!this.selectedRequisicion) {
      this.resetearFormulario();
      return;
    }

    if (this.isViatico) {
      this.viaticoNumber = this.selectedRequisicion.requisitionnumber;
      this.requiredDate = this.selectedRequisicion.requireddate;
      this.numeroPersonas = this.selectedRequisicion.numeropersonas;
      this.numeroDias = this.selectedRequisicion.numerodias;
      this.viaticoPresupuesto = this.selectedRequisicion.presupuesto;
      this.viaticoTipoProyecto = this.selectedRequisicion.tipoproyecto;
      this.viaticoSolicitante = this.selectedRequisicion.solicitadopor;

      this.viaticoSolicitanteSelected = this.usuarios.filter(
        (u) => u.fullName === this.selectedRequisicion.solicitadopor
      );

      if (this.viaticoTipoProyecto) {
        this.setSelectedProyectoForViatico();
      }
    } else {
      this.requisitionNumber = this.selectedRequisicion.requisitionnumber;
      this.requisitionName = this.selectedRequisicion.requisitionname;
      this.approvedBy = this.selectedRequisicion.approvedby;
      this.approvedData = this.selectedRequisicion.approveddate;
      this.receivedBy = this.selectedRequisicion.receivedby;
      this.receivedData = this.selectedRequisicion.receiveddate;
      this.requiredDate = this.selectedRequisicion.requireddate;
      this.observaciones = this.selectedRequisicion.observations;
    }

    this.cargarItems();
    if (!this.isViatico && !this.isModoAutorizacion) {
      this.cargarDocumentos();
    }
    this.cargarTodosLosDocumentos();
  }

  private cargarTodosLosDocumentos(): void {
    this.documentosCargados = {};

    if (!this.selectedRequisicion) return;

    const requisicionId = this.isViatico
      ? this.selectedRequisicion.requisitionnumber
      : this.requisitionNumber;

    const reqDocumentos = {
      bd: this.database,
      action: 'get',
      table: 'requisicion_documentos',
      opts: {
        where: {
          requisicion_id: requisicionId,
          deleted: 0,
        },
      },
    };

    this.apiService.postPO(reqDocumentos).subscribe({
      next: (res: any) => {
        const todosDocumentos = res.result || [];

        todosDocumentos.forEach((doc: any) => {
          const fileName = doc.file_name || '';

          const matches = fileName.match(/_[^_]*_(\d+)_[^_\.]*\./);
          if (matches && matches[1]) {
            const itemNumber = parseInt(matches[1]);

            if (!this.documentosCargados[itemNumber]) {
              this.documentosCargados[itemNumber] = [];
            }

            this.documentosCargados[itemNumber].push(doc);
          }
        });
      },
      error: (err) => {
        console.error('Error al cargar documentos:', err);
        this.documentosCargados = {};
      },
    });
  }

  private setSelectedProyectoForViatico(): void {
    const proyectoName = this.selectedRequisicion.proyecto;

    switch (this.viaticoTipoProyecto) {
      case 'PH':
        this.viaticoProyectoSelected = this.proyectosPH.filter(
          (p) => (p.name || p.nombre) === proyectoName
        );
        break;
      case 'PC':
        this.viaticoProyectoSelected = this.proyectosPC.filter(
          (p) => (p.name || p.nombre) === proyectoName
        );
        break;
      case 'PO':
        this.viaticoProyectoSelected = this.proyectosPO.filter(
          (p) => (p.name || p.nombre) === proyectoName
        );
        break;
    }
  }

  private cargarItems(): void {
    const reqItems = {
      bd: this.database,
      action: 'get',
      table: 'requisicion_items',
      opts: {
        where: {
          requisicion_id: this.isViatico
            ? this.selectedRequisicion.requisitionnumber
            : this.requisitionNumber,
        },
      },
    };

    this.apiService.postPO(reqItems).subscribe({
      next: (res: any) => {
        this.items =
          res.result?.map((item: any) => {
            if (this.isViatico) {
              return {
                item: Number(item.item_number),
                description: item.description,
                estimatedPrice: Number(item.total),
                priceFinal:
                  Number(item.price_final) || Number(item.total_final),
                total: Number(item.total),
                totalFinal: Number(item.total_final) || Number(item.total),
                documento: item.document_path
                  ? {
                      name: item.document_name,
                      url: item.document_path,
                      tipoDocumento: item.tipo_documento,
                    }
                  : null,
                // LEER EL ESTADO DE CONFIRMACIÓN DESDE LA BD - CORREGIDO
                confirmed: item.confirmado === 1,
              };
            } else {
              return {
                item: Number(item.item_number),
                description: item.description,
                qty: Number(item.quantity),
                qtyFinal: Number(item.quantity_final) || Number(item.quantity),
                unit: item.unit,
                requester: item.requester,
                tipoProyecto: this.determinarTipoProyecto(item.project_name),
                projectName: item.project_name,
                estimatedPrice: Number(item.estimated_price),
                priceFinal:
                  Number(item.price_final) || Number(item.estimated_price),
                observaciones: item.observations || '',
                documento: item.document_path
                  ? {
                      name: item.document_name,
                      url: item.document_path,
                      tipoDocumento: item.tipo_documento,
                    }
                  : null,
                total: Number(item.total),
                totalFinal: Number(item.total_final) || Number(item.total),
                // LEER EL ESTADO DE CONFIRMACIÓN DESDE LA BD - CORREGIDO
                confirmed: item.confirmado === 1,
              };
            }
          }) || [];

        this.verificarTodosItemsConfirmados();

        if (!this.isViatico && !this.isModoAutorizacion) {
          this.items.forEach((item) => {
            this.cargarDocumentosItem(item.item);
          });
        }
      },
      error: (err) => {
        console.error('Error al cargar items:', err);
        Swal.fire('Error', 'No se pudieron cargar los items', 'error');
      },
    });
  }

  private cargarDocumentosItem(itemNumber: number): void {
    const requisicionId = this.isViatico
      ? this.selectedRequisicion.requisitionnumber
      : this.requisitionNumber;

    const reqDocumentos = {
      bd: this.database,
      action: 'get',
      table: 'requisicion_documentos',
      opts: {
        where: {
          requisicion_id: requisicionId,
          deleted: 0,
        },
      },
    };

    this.apiService.postPO(reqDocumentos).subscribe({
      next: (res: any) => {
        const documentosFiltrados = (res.result || []).filter((doc: any) => {
          if (doc.file_id) {
            const matches = doc.file_id.match(/_[^_]*_(\d+)_[^_\.]*$/);
            if (matches && matches[1]) {
              return parseInt(matches[1]) === itemNumber;
            }
          }
          const fileName = doc.file_name || '';
          const matches = fileName.match(/_[^_]*_(\d+)_[^_\.]*\./);
          if (matches && matches[1]) {
            return parseInt(matches[1]) === itemNumber;
          }
          return false;
        });

        this.documentosCargados[itemNumber] = documentosFiltrados;
      },
      error: (err) => {
        console.error('Error al cargar documentos del ítem:', err);
        this.documentosCargados[itemNumber] = [];
      },
    });
  }

  private determinarTipoProyecto(projectName: string): string {
    if (this.proyectosPH.some((p) => (p.name || p.nombre) === projectName))
      return 'PH';
    if (this.proyectosPC.some((p) => (p.name || p.nombre) === projectName))
      return 'PC';
    if (this.proyectosPO.some((p) => (p.name || p.nombre) === projectName))
      return 'PO';
    return '';
  }

  private cargarDocumentos(): void {
    const reqDocs = {
      bd: this.database,
      action: 'get',
      table: 'requisicion_documentos',
      opts: {
        where: {
          requisicion_id: this.requisitionNumber,
          deleted: 0,
        },
      },
    };

    this.apiService.postPO(reqDocs).subscribe({
      next: (res: any) => {
        if (res.result && res.result.length > 0) {
          const docPrincipal = res.result.find((doc: any) => {
            const fileName = doc.file_name || '';
            const expectedNameWithoutExt = this.requisitionNumber;
            const fileNameWithoutExt = fileName
              .split('.')
              .slice(0, -1)
              .join('.');

            return fileNameWithoutExt === expectedNameWithoutExt;
          });

          if (docPrincipal) {
            this.documentoCargadoPrincipal = docPrincipal;
            this.pdfs = [
              {
                name: docPrincipal.file_name,
                url: docPrincipal.file_path,
                uploaded: true,
              },
            ];
          } else {
            this.documentoCargadoPrincipal = null;
            this.pdfs = [];
          }
        } else {
          this.documentoCargadoPrincipal = null;
          this.pdfs = [];
        }
      },
      error: (err) => {
        console.error('Error al cargar documentos:', err);
        this.documentoCargadoPrincipal = null;
        this.pdfs = [];
      },
    });
  }

  private cargarProyectos(): void {
    // PH
    const reqPH = {
      bd: 'hvtest2',
      action: 'get',
      table: 'opportunity',
      opts: {},
    };
    this.apiService.postPO(reqPH).subscribe((res: any) => {
      this.proyectosPH = res.result || [];
    });

    // PC
    const reqPC = {
      bd: 'hvtest2',
      action: 'get',
      table: 'opportunity_calpro',
      opts: {},
    };
    this.apiService.postPO(reqPC).subscribe((res: any) => {
      this.proyectosPC = res.result || [];
    });

    // PO
    const reqPO = {
      bd: 'hvtest2',
      action: 'get',
      table: 'purchase_order',
      opts: {},
    };
    this.apiService.postPO(reqPO).subscribe((res: any) => {
      this.proyectosPO = res.result || [];
    });
  }

  private cargarUsuarios(): void {
    const userReq = {
      bd: 'administracion',
      action: 'get',
      table: 'user',
      opts: {
        where: {
          organizacion: 0,
        },
      },
    };
    this.apiService.postPO(userReq).subscribe((res: any) => {
      this.usuarios = (res.result || []).map((u: any) => ({
        ...u,
        fullName: `${u.first_name} ${u.last_name}`,
      }));
    });
  }

  onChangeRequester(): void {
    if (this.itemRequesterSelected && this.itemRequesterSelected.length > 0) {
      this.itemRequester = this.itemRequesterSelected[0].fullName;
    } else {
      this.itemRequester = '';
    }
  }

  agregarItem(event: Event): void {
    event.preventDefault();

    if (this.items.length >= 20) {
      Swal.fire(
        'Advertencia',
        'No se pueden agregar más de 20 ítems',
        'warning'
      );
      return;
    }

    if (this.isViatico) {
      if (this.description === 'Otro' && !this.otroGastoDescripcion.trim()) {
        Swal.fire(
          'Atención',
          'Por favor ingrese la descripción del gasto',
          'warning'
        );
        return;
      }

      const descripcionFinal =
        this.description === 'Otro'
          ? `Otro/${this.otroGastoDescripcion}`
          : this.description;

      if (!descripcionFinal || this.estimatedPrice <= 0) {
        return;
      }

      const newItem = {
        item: this.items.length + 1,
        description: descripcionFinal,
        estimatedPrice: this.estimatedPrice,
        priceFinal: this.estimatedPrice,
        total: this.estimatedPrice,
        totalFinal: this.estimatedPrice,
        tipoDocumento: '',
        documento: null,
        confirmed: false,
      };

      this.items.push(newItem);
    } else {
      if (!this.validarItemAntesDeAgregar()) {
        return;
      }

      const itemProject = this.obtenerNombreProyecto();
      const newItem = {
        item: this.items.length + 1,
        description: this.description,
        qty: this.qty,
        qtyFinal: this.qty,
        unit: this.unit,
        requester: this.itemRequester,
        tipoProyecto: this.itemTipoProyecto,
        projectName: itemProject,
        estimatedPrice: this.estimatedPrice,
        priceFinal: this.estimatedPrice,
        total: this.qty * this.estimatedPrice,
        totalFinal: this.qty * this.estimatedPrice,
        tipoDocumento: '',
        documento: null,
        confirmed: false,
      };

      this.items.push(newItem);
    }

    this.limpiarFormItem();
  }

  private validarItemAntesDeAgregar(): boolean {
    return !(
      this.qty <= 0 ||
      !this.description ||
      this.estimatedPrice <= 0 ||
      !this.itemRequester ||
      !this.itemTipoProyecto ||
      (this.itemTipoProyecto === 'PH' && !this.itemProyectoPHSeleccionado) ||
      (this.itemTipoProyecto === 'PC' && !this.itemProyectoPCSeleccionado) ||
      (this.itemTipoProyecto === 'PO' && !this.itemProyectoPOSeleccionado)
    );
  }

  private obtenerNombreProyecto(): string {
    switch (this.itemTipoProyecto) {
      case 'PH':
        return (
          this.itemProyectoPHSeleccionado?.[0]?.name ||
          this.itemProyectoPHSeleccionado?.[0]?.nombre ||
          ''
        );
      case 'PC':
        return (
          this.itemProyectoPCSeleccionado?.[0]?.name ||
          this.itemProyectoPCSeleccionado?.[0]?.nombre ||
          ''
        );
      case 'PO':
        return (
          this.itemProyectoPOSeleccionado?.[0]?.name ||
          this.itemProyectoPOSeleccionado?.[0]?.nombre ||
          ''
        );
      default:
        return '';
    }
  }

  private extraerInfoDocumento(fileNameOrId: string): {
    tipo: string;
    numeroSecuencial: number;
    item: number;
    requisicion: string;
  } {
    // Nuevo formato: Tipo_NumSecuencial_Item_Requisicion
    const patternNuevo = /^([^_]+)_(\d+)_(\d+)_([^_]+)$/;
    const matchesNuevo = fileNameOrId.match(patternNuevo);

    if (matchesNuevo) {
      return {
        tipo: matchesNuevo[1],
        numeroSecuencial: parseInt(matchesNuevo[2]),
        item: parseInt(matchesNuevo[3]),
        requisicion: matchesNuevo[4],
      };
    }

    // Formato antiguo con extensión (para compatibilidad)
    const patternConExtension = /^([^_]+)_(\d+)_(\d+)_([^\.]+)\.[^\.]+$/;
    const matchesConExtension = fileNameOrId.match(patternConExtension);

    if (matchesConExtension) {
      return {
        tipo: matchesConExtension[1],
        numeroSecuencial: parseInt(matchesConExtension[2]),
        item: parseInt(matchesConExtension[3]),
        requisicion: matchesConExtension[4],
      };
    }

    return { tipo: 'Otro', numeroSecuencial: 0, item: 0, requisicion: '' };
  }

  confirmarItem(): void {
    if (!this.selectedItem) return;

    const documentosCargados =
      this.documentosCargados[this.selectedItem.item] || [];

    if (documentosCargados.length === 0) {
      Swal.fire(
        'Advertencia',
        'Debe adjuntar al menos un documento para el ítem',
        'warning'
      );
      return;
    }

    // Actualizar el ítem con los datos editados
    this.selectedItem.qtyFinal = this.editedItem.qtyFinal;
    this.selectedItem.priceFinal = this.editedItem.priceFinal;
    this.selectedItem.observaciones = this.editedItem.observaciones;
    this.selectedItem.tipoDocumento = this.editedItem.tipoDocumento;
    this.selectedItem.confirmed = true;

    if (this.isViatico) {
      if (
        this.editedItem.description === 'Otro' &&
        !this.otroGastoDescripcionEdit.trim()
      ) {
        Swal.fire(
          'Atención',
          'Por favor ingrese la descripción del gasto',
          'warning'
        );
        return;
      }

      this.selectedItem.description =
        this.editedItem.description === 'Otro'
          ? `Otro/${this.otroGastoDescripcionEdit}`
          : this.editedItem.description;

      this.selectedItem.priceFinal = this.editedItem.priceFinal;
      this.selectedItem.totalFinal = this.selectedItem.priceFinal;
    } else {
      this.selectedItem.totalFinal =
        this.selectedItem.qtyFinal * this.selectedItem.priceFinal;
    }

    this.verificarTodosItemsConfirmados();
    this.limpiarEdicion();
    Swal.fire('Éxito', 'Ítem confirmado correctamente', 'success');
  }

  verificarTodosItemsConfirmados(): boolean {
    if (this.items.length === 0) return false;

    this.todosItemsConfirmados = this.items.every(
      (item) => item.confirmed === true
    );
    return this.todosItemsConfirmados;
  }

  todosLosItemsConfirmados(): boolean {
    return this.verificarTodosItemsConfirmados();
  }

  seleccionarItem(item: any): void {
    if (this.isModoAutorizacion) return;

    this.selectedItem = item;
    this.editedItem = {
      ...item,
      qtyFinal: item.qtyFinal || item.qty,
      priceFinal: item.priceFinal || item.estimatedPrice,
      observaciones: item.observaciones || '',
      tipoDocumento: item.tipoDocumento || '', // Resetear tipo documento
    };

    if (this.isViatico && item.description.startsWith('Otro/')) {
      this.editedItem.description = 'Otro';
      this.otroGastoSeleccionadoEdit = true;
      this.otroGastoDescripcionEdit = item.description.replace('Otro/', '');
    } else {
      this.otroGastoSeleccionadoEdit = false;
      this.otroGastoDescripcionEdit = '';
    }

    if (!this.itemDocumentos[item.item]) {
      this.itemDocumentos[item.item] = [];
    }

    this.selectedItemFiles = []; // Limpiar archivos seleccionados

    this.cargarDocumentosItem(item.item);
  }

  editarItem(): void {
    if (!this.selectedItem) return;

    this.selectedItem.description = this.editedItem.description;
    this.selectedItem.qty = this.editedItem.qty;
    this.selectedItem.unit = this.editedItem.unit;
    this.selectedItem.requester = this.editedItem.requester;
    this.selectedItem.tipoProyecto = this.editedItem.tipoProyecto;
    this.selectedItem.projectName = this.editedItem.projectName;
    this.selectedItem.estimatedPrice = this.editedItem.estimatedPrice;
    this.selectedItem.total =
      this.editedItem.qty * this.editedItem.estimatedPrice;

    this.limpiarEdicion();
  }

  eliminarItem(item: any): void {
    if (this.isModoAutorizacion) return;

    const index = this.items.indexOf(item);
    if (index > -1) {
      this.items.splice(index, 1);
      this.reindexarItems();
      this.verificarTodosItemsConfirmados();
    }
  }

  private reindexarItems(): void {
    this.items.forEach((item, i) => {
      item.item = i + 1;
    });
  }

  limpiarFormItem(): void {
    this.qty = 0;
    this.unit = '';
    this.description = '';
    this.estimatedPrice = 0;
    this.itemRequester = '';
    this.itemProject = '';
    this.itemTipoProyecto = '';
    this.itemProyectoPHSeleccionado = null;
    this.itemProyectoPCSeleccionado = null;
    this.itemProyectoPOSeleccionado = null;
  }

  private limpiarEdicion(): void {
    this.editedItem = {};
    this.selectedItem = null;
    this.selectedItemFiles = [];
  }

  onFileSelected(event: any): void {
    const file: File = event.target.files[0];
    const allowedTypes = [
      'application/pdf',
      'image/jpeg',
      'image/png',
      'image/jpg',
    ];

    if (file && allowedTypes.includes(file.type)) {
      this.selectedFile = file;
    } else {
      this.selectedFile = null;
      Swal.fire(
        'Error',
        'Por favor selecciona un archivo PDF o imagen válido',
        'error'
      );
    }
  }

  agregarDocumento(): void {
    if (this.selectedFile && this.pdfs.length === 0) {
      const extension = this.selectedFile.name.split('.').pop();
      const nuevoNombre = `${this.requisitionNumber}_.${extension}`;

      const reader = new FileReader();
      reader.readAsDataURL(this.selectedFile);
      reader.onload = () => {
        this.pdfs = [
          {
            name: nuevoNombre,
            file: this.selectedFile!,
            url: reader.result as string,
          },
        ];
        this.selectedFile = null;
        const fileInput = document.getElementById(
          'documentInput'
        ) as HTMLInputElement;
        if (fileInput) fileInput.value = '';
      };
    }
  }

  eliminarPDF(index: number): void {
    this.pdfs = [];
  }

  calcularTotal(): number {
    return this.items.reduce((sum, item) => sum + (item.total || 0), 0);
  }

  calcularTotalFinal(): number {
    if (this.isViatico) {
      return this.items.reduce(
        (sum, item) => sum + (item.priceFinal || item.estimatedPrice || 0),
        0
      );
    } else {
      return this.items.reduce(
        (sum, item) => sum + (item.qtyFinal || 0) * (item.priceFinal || 0),
        0
      );
    }
  }

  calcularSaldoActual(): number {
    if (!this.isViatico) return 0;

    const total = this.calcularTotalFinal();
    return this.viaticoPresupuesto - total;
  }

  private verificarDocumentosPorItem(): boolean {
    if (this.items.length === 0) return false;

    for (const item of this.items) {
      const itemNumber = item.item;

      const documentosCargados = this.documentosCargados[itemNumber] || [];

      const totalDocumentos = documentosCargados.length;

      if (totalDocumentos === 0) {
        return false;
      }
    }

    return true;
  }

  formValido(): boolean {
    if (this.isModoAutorizacion) {
      return !!(
        this.selectedRequisicion &&
        this.requiredDate &&
        this.approvedBy &&
        this.approvedData
      );
    }

    const todosItemsTienenDocumentos = this.verificarDocumentosPorItem();

    const validacionesComunes = !!(
      this.selectedRequisicion &&
      this.requiredDate &&
      this.items.length > 0 &&
      this.items.length <= 20 &&
      todosItemsTienenDocumentos
    );

    if (this.isViatico) {
      return (
        validacionesComunes &&
        !!(
          this.numeroPersonas > 0 &&
          this.numeroDias > 0 &&
          this.viaticoPresupuesto > 0 &&
          this.viaticoTipoProyecto &&
          this.viaticoProyectoSelected &&
          this.viaticoProyectoSelected.length > 0 &&
          this.viaticoSolicitante
        )
      );
    } else {
      // REMOVIDO: Validación de documento principal
      return (
        validacionesComunes &&
        !!(
          this.approvedBy &&
          this.approvedData &&
          this.receivedBy &&
          this.receivedData
        )
      );
    }
  }

  formValidoParaWord(): boolean {
    return !!(
      this.requisitionNumber &&
      this.requiredDate &&
      this.items.length > 0
    );
  }

  getMinDate(): string {
    const today = new Date();
    const pastDate = new Date(today);
    pastDate.setDate(today.getDate() - 15);
    return pastDate.toISOString().split('T')[0];
  }

  onSubmit(): void {
    this.formSubmitted = true;

    if (!this.formValido()) {
      let mensaje = 'Por favor complete todos los campos requeridos';

      if (this.isModoAutorizacion) {
        if (!this.approvedBy) {
          mensaje = 'Por favor seleccione quien autorizó';
        } else if (!this.approvedData) {
          mensaje = 'Por favor ingrese la fecha de autorización';
        }
      } else if (this.isViatico) {
        if (!this.viaticoSolicitante) {
          mensaje = 'Por favor seleccione el solicitante del viático';
        } else if (!this.viaticoTipoProyecto) {
          mensaje = 'Por favor seleccione el tipo de proyecto';
        } else if (
          !this.viaticoProyectoSelected ||
          this.viaticoProyectoSelected.length === 0
        ) {
          mensaje = 'Por favor seleccione el proyecto';
        }
      } else {
        // REMOVIDO: Validación de documento principal
        if (!this.approvedBy) {
          mensaje = 'Por favor seleccione quien autorizó';
        } else if (!this.receivedBy) {
          mensaje = 'Por favor seleccione quien recibió y verificó';
        }
      }

      Swal.fire('Advertencia', mensaje, 'warning');
      return;
    }

    const accion = this.isModoAutorizacion ? 'autorizar' : 'validar';

    Swal.fire({
      title: `¿${accion.charAt(0).toUpperCase() + accion.slice(1)}?`,
      text: `¿Estás seguro de ${accion} esta ${
        this.isViatico ? 'bitácora' : 'requisición'
      }?`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: `Sí, ${accion}`,
      cancelButtonText: 'Cancelar',
    }).then((result) => {
      if (result.isConfirmed) {
        this.guardarCambios();
      }
    });
  }

  private guardarCambios(): void {
    this.spinner.show();

    try {
      if (this.isModoAutorizacion) {
        this.guardarAutorizacion();
      } else if (this.isViatico) {
        this.guardarViatico();
      } else {
        this.guardarRequisicion();
      }
    } catch (error) {
      console.error('Error al guardar cambios:', error);
      this.spinner.hide();
      Swal.fire('Error', 'Ocurrió un error al intentar guardar', 'error');
    }
  }

  private guardarAutorizacion(): void {
    const autorizacionData = {
      assigned_by_id: this.idUser,
      requisition_number: this.selectedRequisicion.requisitionnumber,
      approved_by: this.approvedBy,
      approved_date: this.approvedData,
      required_date: this.requiredDate,
    };

    const reqPrincipal = {
      bd: this.database,
      action: 'update',
      table: 'requisition',
      opts: {
        attributes: {
          approvedby: autorizacionData.approved_by,
          approveddate: autorizacionData.approved_date,
          requireddate: autorizacionData.required_date,
          assigned_user_id: autorizacionData.assigned_by_id,
          autorizado: 1,
        },
        where: {
          name: autorizacionData.requisition_number,
        },
      },
    };

    this.apiService.postPO(reqPrincipal).subscribe({
      next: (response) => {
        this.enviarCorreoAutorizacion();

        this.spinner.hide();
        Swal.fire({
          title: '¡Autorizado!',
          text: 'La requisición ha sido autorizada correctamente.',
          icon: 'success',
          confirmButtonText: 'OK',
        }).then(() => {
          window.location.reload();
        });
      },
      error: (err) => {
        console.error('Error al autorizar requisición:', err);
        this.spinner.hide();
        Swal.fire('Error', 'No se pudo autorizar la requisición', 'error');
      },
    });
  }

  private enviarCorreoAutorizacion(): void {
    const cuerpoCorreo = this.generarCuerpoCorreoAutorizacion();

    const mailData = {
      from: 'notificacion_sistemas@hvtest.com.mx',
      name: 'HV Notificación de Autorización',
      subject: `Requisición ${this.requisitionNumber} Autorizada - Lista para Validación`,
      body: cuerpoCorreo,
      correos: [
        // {
        //   email: 'fmartinez@hvtest.com.mx',
        //   name: 'Fabiola Martinez Reyes',
        // },
        // {
        //   email: 'iesquivel@hvtest.com.mx',
        //   name: 'Itzel Paola Esquivel Morales',
        // },
        {
          email: 'abeltran@hvtest.com.mx',
          name: 'Abeltran',
        },
      ],
    };

    console.log('Enviando correo de autorización completada:', mailData);

    this.http
      .post(Global.URLRequisicion + 'mailAutorizar.php', mailData)
      .subscribe({
        next: (response: any) => {
          console.log('Correo de autorización enviado exitosamente');
        },
        error: (err) => {
          console.error('Error al enviar correo de autorización:', err);
        },
      });
  }

  private generarCuerpoCorreoAutorizacion(): string {
    const enlaceValidacion = `http://192.168.1.200:81/POHVTEST/val-requisicion?id=${this.idUser}`;

    let tablaItems = '';
    if (this.items && this.items.length > 0) {
      tablaItems = `
      <table style="width: 100%; border-collapse: collapse; margin: 15px 0; font-size: 14px;">
        <thead>
          <tr style="background: #f8f9fa;">
            <th style="border: 1px solid #ddd; padding: 8px; text-align: left;">#</th>
            <th style="border: 1px solid #ddd; padding: 8px; text-align: left;">Descripción</th>
            <th style="border: 1px solid #ddd; padding: 8px; text-align: center;">Cantidad</th>
            <th style="border: 1px solid #ddd; padding: 8px; text-align: center;">Unidad</th>
            <th style="border: 1px solid #ddd; padding: 8px; text-align: left;">Solicitado por</th>
            <th style="border: 1px solid #ddd; padding: 8px; text-align: right;">Precio</th>
            <th style="border: 1px solid #ddd; padding: 8px; text-align: right;">Total</th>
          </tr>
        </thead>
        <tbody>
    `;

      this.items.forEach((item, index) => {
        tablaItems += `
        <tr style="background: ${index % 2 === 0 ? '#ffffff' : '#f8f9fa'}">
          <td style="border: 1px solid #ddd; padding: 8px;">${item.item}</td>
          <td style="border: 1px solid #ddd; padding: 8px;">${
            item.description
          }</td>
          <td style="border: 1px solid #ddd; padding: 8px; text-align: center;">${
            item.qty || '-'
          }</td>
          <td style="border: 1px solid #ddd; padding: 8px; text-align: center;">${
            item.unit || '-'
          }</td>
          <td style="border: 1px solid #ddd; padding: 8px;">${
            item.requester || '-'
          }</td>
          <td style="border: 1px solid #ddd; padding: 8px; text-align: right;">${(
            item.estimatedPrice || 0
          ).toLocaleString('es-MX', {
            style: 'currency',
            currency: 'MXN',
          })}</td>
          <td style="border: 1px solid #ddd; padding: 8px; text-align: right;">${(
            item.total || 0
          ).toLocaleString('es-MX', {
            style: 'currency',
            currency: 'MXN',
          })}</td>
        </tr>
      `;
      });

      tablaItems += `
        <tr style="background: #e9ecef; font-weight: bold;">
          <td colspan="6" style="border: 1px solid #ddd; padding: 8px; text-align: right;">Total:</td>
          <td style="border: 1px solid #ddd; padding: 8px; text-align: right;">
            ${this.calcularTotal().toLocaleString('es-MX', {
              style: 'currency',
              currency: 'MXN',
            })}
          </td>
        </tr>
      </tbody>
    </table>
    `;
    } else {
      tablaItems =
        '<p style="color: #6c757d; font-style: italic;">No hay ítems registrados.</p>';
    }

    return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Requisición Autorizada</title>
</head>
<body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
  <div style="max-width: 700px; margin: 0 auto; padding: 20px;">
    <h2 style="color: #28a745; text-align: center;">✅ Requisición Autorizada</h2>
    
    <p>Se ha autorizado la siguiente requisición:</p>
    
    <div style="background: #f8f9fa; padding: 15px; border-radius: 5px; margin: 15px 0;">
      <p><strong>Número de Requisición:</strong> ${this.requisitionNumber}</p>
      <p><strong>Nombre:</strong> ${this.requisitionName}</p>
      <p><strong>Fecha requerida:</strong> ${this.requiredDate}</p>
      <p><strong>Fecha de autorización:</strong> ${this.approvedData}</p>
      <p><strong>Autorizado por:</strong> ${this.approvedBy}</p>
      <p><strong>Total estimado:</strong> ${this.calcularTotal().toLocaleString(
        'es-MX',
        {
          style: 'currency',
          currency: 'MXN',
        }
      )}</p>
      <p><strong>Número de ítems:</strong> ${this.items.length}</p>
    </div>

    <h3 style="color: #495057; margin-top: 25px;">Detalle de Ítems</h3>
    ${tablaItems}
    
    <p>La requisición está lista para el proceso de validación.</p>
    
    <div style="text-align: center; margin: 25px 0;">
      <a href="${enlaceValidacion}" 
         style="background: #28a745; color: white; padding: 12px 25px; text-decoration: none; border-radius: 5px; display: inline-block; font-weight: bold;">
          📋 Validar Requisición
      </a>
    </div>
    
    <p style="font-size: 0.9em; color: #6c757d; text-align: center;">
      Este es un mensaje automático, por favor no responder.
    </p>
  </div>
</body>
</html>
  `;
  }

  private guardarViatico(): void {
    const viaticoData = {
      assigned_by_id: this.idUser,
      viatico_number: this.selectedRequisicion.requisitionnumber,
      required_date: this.requiredDate,
      numero_personas: this.numeroPersonas,
      numero_dias: this.numeroDias,
      solicitado_por: this.viaticoSolicitante,
      presupuesto: this.viaticoPresupuesto,
      tipo_proyecto: this.viaticoTipoProyecto,
      proyecto:
        this.viaticoProyectoSelected && this.viaticoProyectoSelected.length > 0
          ? this.viaticoProyectoSelected[0]?.name ||
            this.viaticoProyectoSelected[0]?.nombre ||
            ''
          : '',
      total: this.calcularTotal(),
      totalFinal: this.calcularTotalFinal(),
      items: this.items,
    };

    const reqPrincipal = {
      bd: this.database,
      action: 'update',
      table: 'requisition',
      opts: {
        attributes: {
          requireddate: viaticoData.required_date,
          numeropersonas: viaticoData.numero_personas,
          numerodias: viaticoData.numero_dias,
          solicitadopor: viaticoData.solicitado_por,
          presupuesto: viaticoData.presupuesto,
          tipoproyecto: viaticoData.tipo_proyecto,
          proyecto: viaticoData.proyecto,
          total: viaticoData.total,
          total_final: viaticoData.totalFinal,
          assigned_user_id: viaticoData.assigned_by_id,
          validated: 1,
        },
        where: {
          requisitionnumber: viaticoData.viatico_number,
        },
      },
    };

    this.apiService.postPO(reqPrincipal).subscribe({
      next: (response) => {
        console.log('Respuesta de actualización:', response);
        this.actualizarItemsViatico(viaticoData);
      },
      error: (err) => {
        console.error('Error al actualizar bitácora:', err);
        this.spinner.hide();
        Swal.fire('Error', 'No se pudo actualizar la bitácora', 'error');
      },
    });
  }

  private actualizarItemsViatico(viaticoData: any): void {
    const reqDeleteItems = {
      bd: this.database,
      action: 'update',
      table: 'requisicion_items',
      opts: {
        attributes: { deleted: 1 },
        where: {
          requisicion_id: viaticoData.viatico_number,
          deleted: 0,
        },
      },
    };

    this.apiService.postPO(reqDeleteItems).subscribe({
      next: () => {
        this.crearItemsViatico(viaticoData);
      },
      error: (err) => {
        console.error('Error al eliminar items de bitácora:', err);
        Swal.fire(
          'Error',
          'No se pudieron actualizar los items de la bitácora',
          'error'
        );
      },
    });
  }

  private crearItemsViatico(viaticoData: any): void {
    const itemsData = viaticoData.items.map((item: any) => ({
      requisicion_id: viaticoData.viatico_number,
      item_number: item.item,
      description: item.description,
      estimated_price: item.estimatedPrice,
      price_final: item.priceFinal,
      total: item.total,
      total_final: item.totalFinal,
      // GUARDAR ESTADO DE CONFIRMACIÓN EN LA BD - CORREGIDO
      confirmado: item.confirmed ? 1 : 0,
    }));

    const attributes: any = {};
    itemsData.forEach((item: any) => {
      Object.keys(item).forEach((key) => {
        if (!attributes[key]) attributes[key] = [];
        attributes[key].push(item[key]);
      });
    });

    const reqItems = {
      bd: this.database,
      action: 'createSeveral',
      table: 'requisicion_items',
      opts: {
        attributes,
      },
    };

    this.apiService.postPO(reqItems).subscribe({
      next: () => {
        this.subirDocumentosItems(viaticoData);
      },
      error: (err) => {
        console.error('Error al crear items de bitácora:', err);
        Swal.fire(
          'Error',
          'No se pudieron guardar los items de la bitácora',
          'error'
        );
      },
    });
  }

  private guardarRequisicion(): void {
    const requisicionData = {
      assigned_by_id: this.idUser,
      requisition_number: this.requisitionNumber,
      requisition_name: this.requisitionNumber,
      approved_by: this.approvedBy,
      approved_date: this.approvedData,
      received_by: this.receivedBy,
      received_date: this.receivedData,
      required_date: this.requiredDate,
      observations: this.observaciones,
      total: this.calcularTotal(),
      totalFinal: this.calcularTotalFinal(),
      items: this.items,
      pdfs: this.pdfs,
    };

    const reqPrincipal = {
      bd: this.database,
      action: 'update',
      table: 'requisition',
      opts: {
        attributes: {
          requisitionname: requisicionData.requisition_name,
          approvedby: requisicionData.approved_by,
          approveddate: requisicionData.approved_date,
          receivedby: requisicionData.received_by,
          receiveddate: requisicionData.received_date,
          requireddate: requisicionData.required_date,
          observations: requisicionData.observations,
          total: requisicionData.total,
          total_final: requisicionData.totalFinal,
          assigned_user_id: requisicionData.assigned_by_id,
          validated: 1,
        },
        where: {
          name: requisicionData.requisition_number,
        },
      },
    };

    this.apiService.postPO(reqPrincipal).subscribe({
      next: (response) => {
        this.actualizarItems(requisicionData);
      },
      error: (err) => {
        console.error('Error al actualizar requisición:', err);
        Swal.fire('Error', 'No se pudo actualizar la requisición', 'error');
      },
    });
  }

  private actualizarItems(requisicionData: any): void {
    const reqDeleteItems = {
      bd: this.database,
      action: 'update',
      table: 'requisicion_items',
      opts: {
        attributes: { deleted: 1 },
        where: {
          requisicion_id: requisicionData.requisition_number,
          deleted: 0,
        },
      },
    };

    this.apiService.postPO(reqDeleteItems).subscribe({
      next: () => {
        this.crearItems(requisicionData);
      },
      error: (err) => {
        console.error('Error al eliminar items:', err);
        Swal.fire('Error', 'No se pudieron actualizar los items', 'error');
      },
    });
  }

  private crearItems(requisicionData: any): void {
    const itemsData = requisicionData.items.map((item: any) => ({
      requisicion_id: requisicionData.requisition_number,
      item_number: item.item,
      description: item.description,
      quantity: item.qty,
      quantity_final: item.qtyFinal,
      unit: item.unit,
      requester: item.requester,
      project_name: item.projectName,
      estimated_price: item.estimatedPrice,
      price_final: item.priceFinal,
      total: item.total,
      total_final: item.totalFinal,
      // GUARDAR ESTADO DE CONFIRMACIÓN EN LA BD - CORREGIDO
      confirmado: item.confirmed ? 1 : 0,
    }));

    const attributes: any = {};
    itemsData.forEach((item: any) => {
      Object.keys(item).forEach((key) => {
        if (!attributes[key]) attributes[key] = [];
        attributes[key].push(item[key]);
      });
    });

    const reqItems = {
      bd: this.database,
      action: 'createSeveral',
      table: 'requisicion_items',
      opts: {
        attributes,
      },
    };

    this.apiService.postPO(reqItems).subscribe({
      next: (res) => {
        this.actualizarDocumentos(requisicionData);
      },
      error: (err) => {
        console.error('Error al crear items:', err);
        Swal.fire('Error', 'No se pudieron guardar los items', 'error');
      },
    });
  }

  private actualizarDocumentos(requisicionData: any): void {
    if (this.pdfs.length > 0 && this.pdfs[0].file) {
      const formDataPrincipal = new FormData();
      formDataPrincipal.append('file', this.pdfs[0].file!, this.pdfs[0].name);
      formDataPrincipal.append(
        'requisicion_id',
        requisicionData.requisition_number
      );
      formDataPrincipal.append('tipo', 'principal');
      formDataPrincipal.append('file_id', requisicionData.requisition_number);

      this.http
        .post<any>(Global.URLRequisicion + 'uploadFile.php', formDataPrincipal)
        .subscribe({
          next: () => {
            this.subirDocumentosItems(requisicionData);
          },
          error: (err) => {
            console.error('Error al subir documento principal:', err);
            Swal.fire(
              'Error',
              'No se pudo subir el documento principal',
              'error'
            );
          },
        });
    } else {
      this.subirDocumentosItems(requisicionData);
    }
  }

  private subirDocumentosItemsNuevo(requisicionData: any): void {
    this.subirDocumentosItems(requisicionData);
  }

  getTipoDocumento(doc: any): string {
    if (doc.file_id || doc.file_name) {
      const fileNameOrId = doc.file_id || doc.file_name;
      const info = this.extraerInfoDocumento(fileNameOrId);
      return info.tipo || 'Otro';
    }

    if (doc.tipoDocumento) {
      return doc.tipoDocumento;
    }

    return 'Otro';
  }

  private mostrarExito(): void {
    this.spinner.hide();

    const accion = this.isModoAutorizacion ? 'autorizada' : 'validada';
    const tipo = this.isViatico ? 'bitácora' : 'requisición';

    Swal.fire({
      title: '¡Guardado!',
      text: `La ${tipo} ha sido ${accion} correctamente.`,
      icon: 'success',
      confirmButtonText: 'OK',
    }).then(() => {
      window.location.reload();
    });
  }

  private resetearFormulario(): void {
    this.selectedRequisicion = null;
    this.requisitionNumber = '';
    this.requisitionName = '';
    this.approvedBy = '';
    this.approvedData = '';
    this.receivedBy = '';
    this.receivedData = '';
    this.requiredDate = '';
    this.observaciones = '';
    this.items = [];
    this.pdfs = [];

    this.numeroPersonas = 0;
    this.numeroDias = 0;
    this.viaticoPresupuesto = 0;
    this.viaticoTipoProyecto = '';
    this.viaticoSolicitante = '';
    this.viaticoSolicitanteSelected = [];
    this.viaticoProyectoSelected = null;

    this.limpiarFormItem();
  }

  getDocumentUrl(url: string): string {
    const urlFile = url.substring(2);
    const urlDomain = window.location.host.includes('192.168.1')
      ? '192.168.1.201'
      : '26.187.160.72';
    const timestamp = new Date().getTime();
    return `http://${urlDomain}:81/requisiciones/${urlFile}?t=${timestamp}`;
  }

  eliminarDocumentoItem(
    itemIndex: number,
    docIndex: number,
    esDocumentoCargado: boolean = false
  ): void {
    if (esDocumentoCargado) {
      const documento = this.documentosCargados[itemIndex][docIndex];

      Swal.fire({
        title: '¿Eliminar documento?',
        text: '¿Estás seguro de que deseas eliminar este documento del servidor?',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Sí, eliminar',
        cancelButtonText: 'Cancelar',
      }).then((result) => {
        if (result.isConfirmed) {
          const reqEliminar = {
            bd: this.database,
            action: 'update',
            table: 'requisicion_documentos',
            opts: {
              attributes: { deleted: 1 },
              where: {
                id: documento.id,
              },
            },
          };

          this.apiService.postPO(reqEliminar).subscribe({
            next: () => {
              this.documentosCargados[itemIndex].splice(docIndex, 1);
              Swal.fire(
                'Éxito',
                'Documento eliminado correctamente',
                'success'
              );
            },
            error: (err) => {
              console.error('Error al eliminar documento:', err);
              Swal.fire('Error', 'No se pudo eliminar el documento', 'error');
            },
          });
        }
      });
    } else {
      // Para documentos que no se han subido (no debería pasar con la subida automática)
      if (this.itemDocumentos[itemIndex]) {
        this.itemDocumentos[itemIndex].splice(docIndex, 1);
      }
    }
  }

  eliminarDocumentoPrincipal(): void {
    if (!this.documentoCargadoPrincipal) return;

    Swal.fire({
      title: '¿Eliminar documento?',
      text: '¿Estás seguro de que deseas eliminar este documento?',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar',
    }).then((result) => {
      if (result.isConfirmed) {
        const reqEliminar = {
          bd: this.database,
          action: 'update',
          table: 'requisicion_documentos',
          opts: {
            attributes: { deleted: 1 },
            where: {
              id: this.documentoCargadoPrincipal.id,
            },
          },
        };

        this.apiService.postPO(reqEliminar).subscribe({
          next: () => {
            this.documentoCargadoPrincipal = null;
            this.pdfs = [];
            Swal.fire('Éxito', 'Documento eliminado correctamente', 'success');
          },
          error: (err) => {
            console.error('Error al eliminar documento:', err);
            Swal.fire('Error', 'No se pudo eliminar el documento', 'error');
          },
        });
      }
    });
  }
}
