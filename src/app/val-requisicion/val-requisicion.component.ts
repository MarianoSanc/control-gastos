import { HttpClient } from '@angular/common/http';
import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import Swal from 'sweetalert2';
import { ApiService } from '../api.service';
import { Global } from '../global';
import { IDropdownSettings } from 'ng-multiselect-dropdown';
import { forkJoin, of } from 'rxjs';
import { NgxSpinnerService } from 'ngx-spinner';
import { catchError } from 'rxjs/operators';
import * as bootstrap from 'bootstrap';
import * as JSZip from 'pizzip';
import * as Docxtemplater from 'docxtemplater';
import { saveAs } from 'file-saver';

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

  isModoAutorizacion: boolean = false;

  requisitionNumber: string = '';
  requisitionName: string = '';
  approvedBy: string = '';
  approvedData: string = '';
  receivedBy: string = '';
  receivedData: string = '';
  requiredDate: string = '';
  observaciones: string = '';

  requisicionesDisponibles: any[] = [];
  selectedRequisicion: any = null;

  items: any[] = [];
  qty: number = 0;
  unit: string = '';
  description: string = '';
  estimatedPrice: number = 0;
  itemRequester: string = '';
  itemProject: string = '';
  stage: string = '';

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

  todosItemsConfirmados: boolean = false;

  selectedDocumento: any = null;
  editedDocumento: any = {};
  documentoConImpuestos: any = {};

  cantidadGastos: number = 0;
  fechaUnicaGasto: string = '';
  proveedorOtro: string = '';
  gastosArray: any[] = [];
  totalGastos: number = 0;

  mostrarMontosBase: boolean = false;
  montoBase16: number = 0;
  montoBase0: number = 0;

  modalInstances: any = {};

  // Variables para manejo de XML CFDI
  uuidBusqueda: string = '';
  xmlEncontrado: boolean = false;
  xmlInfo: any = null;

  // NUEVAS VARIABLES PARA "NO COMPRADO"
  motivoNoComprado: string = '';
  itemParaNoComprado: any = null;
  isModalNoCompradoOpen: boolean = false;

  // NUEVA VARIABLE PARA CONTROL DE GUARDADO
  guardandoItem: boolean = false;

  tipoDocumentoSeleccionado: boolean = false;

  guardandoObservaciones: boolean = false;

  cargaInicial: boolean = true;

  autorizadorGuardado: boolean = false;

  esFijo: boolean = false;
  esVariable: boolean = false;

  autorizacionEnProceso: boolean = false;

  autorizadoresMap: { [nombre: string]: { id: string; email: string } } = {
    'Jose Ortiz Hernandez': {
      id: '5f3817473a254d2d2',
      email: 'jortiz@hvtest.com.mx',
    },
    'Luis Manuel Lopez Zacarias': {
      id: '5f2dac78d04e1cb80',
      email: 'lmlopez@hvtest.com.mx',
    },
    'Jose Daniel Ortiz Guardian': {
      id: '61c2518e44d7dedff',
      email: 'jdortiz@hvtest.com.mx',
    },
    'Juan Salvador Perez Carmona': {
      id: '6123b8216f22f3877',
      email: 'sperez@hvtest.com.mx',
    },
  };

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
    private spinner: NgxSpinnerService,
  ) {}

  ngOnInit(): void {
    this.cargarProyectos();
    this.cargarUsuarios();

    this.spinner.show();

    this.route.queryParams.subscribe((params: any) => {
      if (!params['id']) {
        alert('Acceso Denegado: ID de usuario no proporcionado.');
        window.location.href = URL + 'CRM/#';
        return;
      }

      this.idUser = params['id'];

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

        // Solo modo validación - eliminar lógica de autorización
        this.isAuthorized =
          !!this.userDB.length &&
          (this.userDB[0]?.type === 'admin' ||
            this.teamUserDB.some((e) => e.team_id === '5f38176ddf269bb93') ||
            usuariosEspecificos.includes(this.idUser));

        this.checkAccess();
        this.cargarRequisicionesDisponibles();
        this.spinner.hide();
      });
    });
  }

  // ========== NUEVOS MÉTODOS PARA "NO COMPRADO" ==========

  abrirModalNoComprado(item: any): void {
    this.itemParaNoComprado = item;
    this.motivoNoComprado = '';

    const modalNoComprado = document.getElementById('modalNoComprado');
    if (modalNoComprado) {
      const bootstrapModal = new bootstrap.Modal(modalNoComprado);
      bootstrapModal.show();
    }
  }

  confirmarNoComprado(): void {
    if (!this.motivoNoComprado.trim()) {
      Swal.fire(
        'Error',
        'Por favor ingresa el motivo por el cual no se compró el ítem',
        'error',
      );
      return;
    }

    Swal.fire({
      title: '¿Confirmar no comprado?',
      html: `¿Estás seguro de marcar el ítem <strong>${this.itemParaNoComprado.item}</strong> como no comprado?<br><br>
             <strong>Descripción:</strong> ${this.itemParaNoComprado.description}`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#dc3545',
      cancelButtonColor: '#6c757d',
      confirmButtonText: 'Sí, marcar como no comprado',
      cancelButtonText: 'Cancelar',
    }).then((result) => {
      if (result.isConfirmed) {
        this.ejecutarNoComprado();
      }
    });
  }

  private ejecutarNoComprado(): void {
    this.spinner.show();

    // 1. Actualizar el ítem en requisicion_items a deleted: 1
    const reqUpdateItem = {
      bd: this.database,
      action: 'update',
      table: 'requisicion_items',
      opts: {
        attributes: {
          deleted: 1,
        },
        where: {
          requisicion_id: this.requisitionNumber,
          item_number: this.itemParaNoComprado.item,
        },
      },
    };

    this.apiService.postPO(reqUpdateItem).subscribe({
      next: () => {
        // 2. Eliminar documentos asociados al ítem
        this.eliminarDocumentosItem(this.itemParaNoComprado.item);

        // 3. Enviar correo al solicitante
        this.enviarCorreoNoComprado();

        // 4. Actualizar lista local
        this.items = this.items.filter(
          (item) => item.item !== this.itemParaNoComprado.item,
        );
        this.reindexarItems();

        // 5. Cerrar modal y mostrar éxito
        this.cerrarModalNoComprado();
        this.spinner.hide();

        Swal.fire(
          'Éxito',
          'Ítem marcado como no comprado correctamente',
          'success',
        );
      },
      error: (err) => {
        console.error('Error al marcar ítem como no comprado:', err);
        this.spinner.hide();
        Swal.fire(
          'Error',
          'No se pudo marcar el ítem como no comprado',
          'error',
        );
      },
    });
  }

  private eliminarDocumentosItem(itemNumber: number): void {
    const reqGetDocs = {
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

    this.apiService.postPO(reqGetDocs).subscribe({
      next: (res: any) => {
        const documentos = res.result || [];

        const documentosDelItem = documentos.filter((doc: any) => {
          if (!doc.file_id) return false;

          const partes = doc.file_id.split('_');
          if (partes.length >= 3) {
            try {
              const itemEnDoc = parseInt(partes[2], 10);
              return itemEnDoc === itemNumber;
            } catch (e) {
              return false;
            }
          }
          return false;
        });

        if (documentosDelItem.length === 0) {
          return;
        }

        const updatePromises = documentosDelItem.map((doc: any) => {
          const reqUpdateDoc = {
            bd: this.database,
            action: 'update',
            table: 'requisicion_documentos',
            opts: {
              attributes: {
                deleted: 1,
              },
              where: {
                id: doc.id,
              },
            },
          };

          return this.apiService.postPO(reqUpdateDoc).toPromise();
        });

        Promise.all(updatePromises)
          .then(() => {
            console.log(`Documentos del ítem ${itemNumber} eliminados`);
          })
          .catch((err) => {
            console.error('Error al eliminar documentos del ítem:', err);
          });
      },
      error: (err) => {
        console.error('Error al obtener documentos para eliminar:', err);
      },
    });
  }

  private enviarCorreoNoComprado(): void {
    const solicitante = this.usuarios.find(
      (u) => u.fullName === this.itemParaNoComprado.requester,
    );

    if (!solicitante || !solicitante.email) {
      console.warn(
        'No se pudo enviar correo: solicitante sin email o no encontrado',
      );
      return;
    }

    const cuerpoCorreo = this.generarCuerpoCorreoNoComprado();

    const mailData = {
      from: 'notificacion_sistemas@hvtest.com.mx',
      name: 'HV Notificación de Requisición',
      subject: `Requisición ${this.requisitionNumber} - Ítem ${this.itemParaNoComprado.item} no comprado`,
      body: cuerpoCorreo,
      correos: [
        {
          email: solicitante.email,
          name: solicitante.fullName,
        },
      ],
    };

    console.log('Datos del correo a enviar (no comprado):', mailData);

    this.http
      .post(Global.URLRequisicion + 'mailAutorizar.php', mailData)
      .subscribe({
        next: (response: any) => {
          console.log('Correo de no comprado enviado exitosamente');
        },
        error: (err) => {
          console.error('Error al enviar correo de no comprado:', err);
        },
      });
  }

  private generarCuerpoCorreoNoComprado(): string {
    return `
    <!DOCTYPE html>
    <html lang="es">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Ítem No Comprado</title>
        <style>
            body {
                font-family: Arial, sans-serif;
                margin: 0;
                padding: 0;
                background-color: #ffffff;
            }
            .container {
                background-color: #ffffff;
                color: #333333;
                border-radius: 8px;
                padding: 20px;
                box-shadow: 0 2px 5px rgba(0, 0, 0, 0.1);
                width: 100%;
                max-width: 600px;
                margin: 20px auto;
            }
            .header {
                background-color: #ffffff;
                color: #000000ff;
                padding: 15px;
                border-radius: 5px;
                margin-bottom: 20px;
                border-left: 4px solid #ffffff;
            }
            .motivo-section {
                background-color: #f8f9fa;
                padding: 15px;
                border-radius: 5px;
                margin: 15px 0;
                border: 1px solid #dee2e6;
            }
            .item-details {
                background-color: #ffffff;
                padding: 15px;
                border-radius: 5px;
                margin: 15px 0;
                border: 1px solid #e9ecef;
            }
            .badge {
                display: inline-block;
                padding: 5px 10px;
                border-radius: 4px;
                font-weight: bold;
                margin-right: 10px;
            }
            .badge-danger {
                background-color: #ffffff;
                color: white;
            }
            .badge-info {
                background-color: #17a2b8;
                color: white;
            }
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <h2>⚠️ Ítem No Comprado - Requisición ${
                  this.requisitionNumber
                }</h2>
                <p><strong>Fecha:</strong> ${new Date().toLocaleDateString(
                  'es-MX',
                )}</p>
            </div>
            
            <div class="item-details">
                <h4>Detalles del ítem:</h4>
                <p><strong>Ítem N°:</strong> <span class="badge badge-info">${
                  this.itemParaNoComprado.item
                }</span></p>
                <p><strong>Descripción:</strong> ${
                  this.itemParaNoComprado.description
                }</p>
                <p><strong>Cantidad solicitada:</strong> ${
                  this.itemParaNoComprado.qty
                }</p>
                <p><strong>Proyecto:</strong> ${
                  this.itemParaNoComprado.projectName
                }</p>
                <p><strong>Estado:</strong> <span class="badge badge-danger">NO COMPRADO</span></p>
            </div>
            
            <div class="motivo-section">
                <h4>Motivo por el cual no se compró:</h4>
                <p>${this.motivoNoComprado.replace(/\n/g, '<br>')}</p>
            </div>
            
            <p>Este ítem ha sido marcado como no comprado en el sistema y no será procesado para esta requisición.</p>
            
            <p style="margin-top: 20px; font-size: 0.9em; color: #6c757d;">
                Este es un mensaje automático, por favor no responder.
            </p>
        </div>
    </body>
    </html>
    `;
  }

  cerrarModalNoComprado(): void {
    const modalNoComprado = document.getElementById('modalNoComprado');
    if (modalNoComprado) {
      const bootstrapModal = bootstrap.Modal.getInstance(modalNoComprado);
      if (bootstrapModal) {
        bootstrapModal.hide();
      }
    }
    this.limpiarBackdropCompleto();
    this.itemParaNoComprado = null;
    this.motivoNoComprado = '';
  }

  // ========== MÉTODO MODIFICADO eliminarItem ==========
  eliminarItem(item: any): void {
    Swal.fire({
      title: 'Acción sobre el ítem',
      text: '¿Qué acción deseas realizar con este ítem?',
      icon: 'question',
      showCancelButton: true,
      showDenyButton: true,
      confirmButtonText: 'Eliminar definitivamente',
      denyButtonText: 'Marcar como no comprado',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#dc3545',
      denyButtonColor: '#ffc107',
      cancelButtonColor: '#6c757d',
    }).then((result) => {
      if (result.isConfirmed) {
        // Eliminación normal
        this.eliminarItemDeBaseDeDatos(item);
      } else if (result.isDenied) {
        // Marcar como no comprado
        this.abrirModalNoComprado(item);
      }
    });
  }

  private eliminarItemDeBaseDeDatos(item: any): void {
    this.spinner.show();

    // Primero buscar el ID del ítem en la base de datos
    const reqBuscar = {
      bd: this.database,
      action: 'get',
      table: 'requisicion_items',
      opts: {
        where: {
          requisicion_id: this.requisitionNumber,
          item_number: item.item,
          deleted: 0,
        },
      },
    };

    this.apiService.postPO(reqBuscar).subscribe({
      next: (res: any) => {
        if (res.result && res.result.length > 0) {
          const itemDb = res.result[0];

          // Marcar como eliminado en la BD
          const reqEliminar = {
            bd: this.database,
            action: 'update',
            table: 'requisicion_items',
            opts: {
              attributes: {
                deleted: 1,
              },
              where: {
                id: itemDb.id,
              },
            },
          };

          this.apiService.postPO(reqEliminar).subscribe({
            next: () => {
              // Eliminar del array local
              const index = this.items.indexOf(item);
              if (index > -1) {
                this.items.splice(index, 1);
                this.reindexarItems();
                this.verificarTodosItemsConfirmados();
              }

              Swal.fire('Éxito', 'Ítem eliminado definitivamente', 'success');
            },
            error: (err) => {
              console.error('Error al eliminar ítem:', err);
              Swal.fire('Error', 'No se pudo eliminar el ítem', 'error');
            },
            complete: () => {
              this.spinner.hide();
            },
          });
        } else {
          this.spinner.hide();
          Swal.fire(
            'Error',
            'No se encontró el ítem en la base de datos',
            'error',
          );
        }
      },
      error: (err) => {
        console.error('Error al buscar ítem:', err);
        this.spinner.hide();
        Swal.fire('Error', 'No se pudo eliminar el ítem', 'error');
      },
    });
  }

  // ========== MÉTODO MODIFICADO agregarItem ==========
  agregarItem(event: Event): void {
    event.preventDefault();

    if (this.guardandoItem) return;

    if (this.items.length >= 20) {
      Swal.fire(
        'Advertencia',
        'No se pueden agregar más de 20 ítems',
        'warning',
      );
      return;
    }

    if (this.autorizadorGuardado) {
      Swal.fire(
        'No permitido',
        'No se pueden agregar ítems después de guardar el autorizador',
        'error',
      );
      return;
    }

    if (!this.validarItemAntesDeAgregar()) {
      return;
    }

    if (!this.selectedRequisicion) {
      Swal.fire('Error', 'No hay una requisición seleccionada', 'error');
      return;
    }

    // Mostrar loading
    this.guardandoItem = true;
    this.spinner.show();

    const itemProject = this.obtenerNombreProyecto();
    const nuevoNumeroItem = this.obtenerSiguienteNumeroItem();

    const newItem = {
      item: nuevoNumeroItem,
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

    // 1. Primero guardar en la base de datos
    this.guardarItemEnBaseDeDatos(newItem)
      .then((itemGuardado) => {
        // 2. Agregar al array local con el ID de la base de datos
        this.items.push({
          ...newItem,
          id: itemGuardado.id || itemGuardado,
        });

        // 3. Limpiar formulario y cerrar modal
        this.limpiarFormItem();
        this.cerrarModalAgregar();

        Swal.fire('Éxito', 'Ítem agregado y guardado correctamente', 'success');
      })
      .catch((error) => {
        console.error('Error al guardar ítem:', error);
        Swal.fire('Error', 'No se pudo guardar el ítem', 'error');
      })
      .finally(() => {
        this.guardandoItem = false;
        this.spinner.hide();
      });
  }

  private obtenerSiguienteNumeroItem(): number {
    if (this.items.length === 0) return 1;
    const numeros = this.items.map((item) => item.item);
    return Math.max(...numeros) + 1;
  }

  private guardarItemEnBaseDeDatos(item: any): Promise<any> {
    return new Promise((resolve, reject) => {
      const itemData = {
        requisicion_id: this.selectedRequisicion.requisitionnumber,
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
        confirmado: 0,
        deleted: 0,
      };

      const req = {
        bd: this.database,
        action: 'create',
        table: 'requisicion_items',
        opts: {
          attributes: itemData,
        },
      };

      this.apiService.postPO(req).subscribe({
        next: (response: any) => {
          // El backend debería devolver el ID del item creado
          const itemConId = {
            ...item,
            id: response.id || response.result?.id,
          };
          resolve(itemConId);
        },
        error: (err) => {
          reject(err);
        },
      });
    });
  }

  private cerrarModalAgregar(): void {
    const modal = document.getElementById('modalAgregar');
    if (modal) {
      const bootstrapModal = bootstrap.Modal.getInstance(modal);
      if (bootstrapModal) {
        bootstrapModal.hide();
      }
      this.limpiarBackdropCompleto();
    }
  }

  // ========== MÉTODOS PARA MANEJO DE XML CFDI ==========

  private extraerUUIDdeNombreArchivo(fileName: string): string | null {
    // Buscar patrones comunes de UUID en nombres de archivo
    const uuidPatterns = [
      /[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}/i, // UUID estándar
      /[0-9A-F]{32}/i, // UUID sin guiones
      /(?:UUID|uuid|Cfdi|CFDI)[_\-\s]*([0-9A-F\-]{36,})/i, // UUID con prefijo
    ];

    for (const pattern of uuidPatterns) {
      const match = fileName.match(pattern);
      if (match) {
        // Extraer el UUID encontrado
        let uuid = match[0];

        // Si el match contiene grupos, usar el primer grupo
        if (match.length > 1 && match[1]) {
          uuid = match[1];
        }

        // Asegurar formato estándar XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX
        uuid = uuid.toUpperCase();
        uuid = uuid.replace(/[^0-9A-F]/g, '');

        if (uuid.length === 32) {
          // Formatear con guiones
          uuid = `${uuid.substr(0, 8)}-${uuid.substr(8, 4)}-${uuid.substr(
            12,
            4,
          )}-${uuid.substr(16, 4)}-${uuid.substr(20, 12)}`;
        }

        return uuid;
      }
    }

    return null;
  }

  private buscarXMLPorUUID(uuid: string): Promise<any> {
    return new Promise((resolve, reject) => {
      const req = {
        bd: 'administracion',
        action: 'get',
        table: 'xml_cfdi',
        opts: {
          where: {
            uuid: uuid,
            deleted: 0,
          },
        },
      };

      this.apiService.postPO(req).subscribe({
        next: (res: any) => {
          if (res.result && res.result.length > 0) {
            resolve(res.result[0]);
          } else {
            resolve(null);
          }
        },
        error: (err) => {
          console.error('Error al buscar XML:', err);
          reject(err);
        },
      });
    });
  }

  private parsearXMLCFDI(xmlContent: string): any {
    try {
      const parser = new DOMParser();
      const xmlDoc = parser.parseFromString(xmlContent, 'text/xml');
      const comprobante = xmlDoc.getElementsByTagName('cfdi:Comprobante')[0];

      // Verificar si es un CFDI de pago
      const pagos = xmlDoc.getElementsByTagName('pago20:Pagos');
      const esComplementoPago = pagos.length > 0;

      let datos = {
        tipo: esComplementoPago ? 'pago' : 'factura',
        emisor: null as any,
        receptor: null as any,
        fecha: null as string | null,
        subtotal: 0,
        baseIVA16: 0,
        baseIVA0: 0,
        baseExenta: 0,
        total: 0,
        impuestos: [] as any[],
        pagos: [] as any[],
        conceptos: [] as any[],
      };

      // Datos del emisor
      const emisor = xmlDoc.getElementsByTagName('cfdi:Emisor')[0];
      if (emisor) {
        datos.emisor = {
          rfc: emisor.getAttribute('Rfc') || '',
          nombre: emisor.getAttribute('Nombre') || '',
          regimen: emisor.getAttribute('RegimenFiscal') || '',
        };
      }

      // Datos del receptor
      const receptor = xmlDoc.getElementsByTagName('cfdi:Receptor')[0];
      if (receptor) {
        datos.receptor = {
          rfc: receptor.getAttribute('Rfc') || '',
          nombre: receptor.getAttribute('Nombre') || '',
          usoCFDI: receptor.getAttribute('UsoCFDI') || '',
        };
      }

      // Fecha
      const fecha = comprobante.getAttribute('Fecha');
      if (fecha) {
        datos.fecha = fecha.split('T')[0];
      }

      // Totales básicos
      datos.subtotal = parseFloat(comprobante.getAttribute('SubTotal') || '0');
      datos.total = parseFloat(comprobante.getAttribute('Total') || '0');

      if (esComplementoPago) {
        // Procesar complemento de pago
        datos = this.extraerDatosComplementoPago(xmlDoc, datos);
      } else {
        // Procesar factura normal
        datos = this.extraerDatosFacturaNormal(xmlDoc, datos);
      }

      return datos;
    } catch (error) {
      console.error('Error al parsear XML CFDI:', error);
      return null;
    }
  }

  private extraerDatosComplementoPago(xmlDoc: Document, datos: any): any {
    try {
      // Totales del complemento de pago
      const totales = xmlDoc.getElementsByTagName('pago20:Totales')[0];
      if (totales) {
        datos.montoTotalPagos = parseFloat(
          totales.getAttribute('MontoTotalPagos') || '0',
        );

        // Intentar capturar todas las bases posibles
        datos.totalTrasladosBaseIVA16 = parseFloat(
          totales.getAttribute('TotalTrasladosBaseIVA16') || '0',
        );
        datos.totalTrasladosBaseIVA8 = parseFloat(
          totales.getAttribute('TotalTrasladosBaseIVA8') || '0',
        );
        datos.totalTrasladosBaseIVA0 = parseFloat(
          totales.getAttribute('TotalTrasladosBaseIVA0') || '0',
        );
        datos.totalTrasladosBaseExento = parseFloat(
          totales.getAttribute('TotalTrasladosBaseExento') || '0',
        );

        // También buscar cualquier atributo que contenga "Base"
        const atributos = totales.attributes;
        for (let i = 0; i < atributos.length; i++) {
          const attr = atributos[i];
          if (attr.name.toLowerCase().includes('base')) {
            const valor = parseFloat(attr.value || '0');
            if (valor > 0 && !datos[attr.name]) {
              datos[attr.name] = valor;
            }
          }
        }

        // Si no hay subtotal, intentar calcularlo sumando las bases
        if (datos.subtotal === 0) {
          datos.subtotal =
            datos.totalTrasladosBaseIVA16 +
            datos.totalTrasladosBaseIVA8 +
            datos.totalTrasladosBaseIVA0 +
            datos.totalTrasladosBaseExento;
        }
      }

      // Pago individual
      const pago = xmlDoc.getElementsByTagName('pago20:Pago')[0];
      if (pago) {
        const pagoData = {
          fechaPago: pago.getAttribute('FechaPago')?.split('T')[0] || '',
          formaDePago: pago.getAttribute('FormaDePagoP') || '',
          moneda: pago.getAttribute('MonedaP') || '',
          monto: parseFloat(pago.getAttribute('Monto') || '0'),
          tipoCambio: parseFloat(pago.getAttribute('TipoCambioP') || '1'),
        };
        datos.pagos.push(pagoData);

        // Documentos relacionados
        const doctoRelacionado = xmlDoc.getElementsByTagName(
          'pago20:DoctoRelacionado',
        )[0];
        if (doctoRelacionado) {
          datos.documentoRelacionado = {
            idDocumento: doctoRelacionado.getAttribute('IdDocumento') || '',
            folio: doctoRelacionado.getAttribute('Folio') || '',
            serie: doctoRelacionado.getAttribute('Serie') || '',
            moneda: doctoRelacionado.getAttribute('MonedaDR') || '',
            impPagado: parseFloat(
              doctoRelacionado.getAttribute('ImpPagado') || '0',
            ),
            impSaldoAnt: parseFloat(
              doctoRelacionado.getAttribute('ImpSaldoAnt') || '0',
            ),
          };
        }

        // Impuestos del pago
        datos.impuestos = this.extraerImpuestosComplementoPago(xmlDoc);
      }

      return datos;
    } catch (error) {
      console.error('Error al extraer datos de complemento de pago:', error);
      return datos;
    }
  }

  private extraerImpuestosComplementoPago(xmlDoc: Document): any[] {
    const impuestos = [];

    try {
      // Buscar impuestos en TrasladosP
      const impuestosP = xmlDoc.getElementsByTagName('pago20:ImpuestosP')[0];
      if (impuestosP) {
        const trasladosP =
          impuestosP.getElementsByTagName('pago20:TrasladosP')[0];
        if (trasladosP) {
          const traslados = trasladosP.getElementsByTagName('pago20:TrasladoP');
          for (let i = 0; i < traslados.length; i++) {
            const traslado = traslados[i];
            const impuesto = traslado.getAttribute('ImpuestoP');
            const tipo = this.obtenerTipoImpuesto(impuesto);

            impuestos.push({
              tipo: tipo,
              base: parseFloat(traslado.getAttribute('BaseP') || '0'),
              impuesto: impuesto || '',
              tipoFactor: traslado.getAttribute('TipoFactorP') || '',
              tasaOCuota: parseFloat(
                traslado.getAttribute('TasaOCuotaP') || '0',
              ),
              importe: parseFloat(traslado.getAttribute('ImporteP') || '0'),
            });
          }
        }
      }

      // Buscar impuestos en TrasladosDR
      const impuestosDR = xmlDoc.getElementsByTagName('pago20:ImpuestosDR');
      if (impuestosDR.length > 0) {
        for (let i = 0; i < impuestosDR.length; i++) {
          const trasladosDR =
            impuestosDR[i].getElementsByTagName('pago20:TrasladosDR')[0];
          if (trasladosDR) {
            const traslados =
              trasladosDR.getElementsByTagName('pago20:TrasladoDR');
            for (let j = 0; j < traslados.length; j++) {
              const traslado = traslados[j];
              const impuesto = traslado.getAttribute('ImpuestoDR');
              const tipo = this.obtenerTipoImpuesto(impuesto);

              impuestos.push({
                tipo: tipo,
                base: parseFloat(traslado.getAttribute('BaseDR') || '0'),
                impuesto: impuesto || '',
                tipoFactor: traslado.getAttribute('TipoFactorDR') || '',
                tasaOCuota: parseFloat(
                  traslado.getAttribute('TasaOCuotaDR') || '0',
                ),
                importe: parseFloat(traslado.getAttribute('ImporteDR') || '0'),
              });
            }
          }
        }
      }
    } catch (error) {
      console.error(
        'Error al extraer impuestos del complemento de pago:',
        error,
      );
    }

    return impuestos;
  }

  private extraerDatosFacturaNormal(xmlDoc: Document, datos: any): any {
    try {
      // Conceptos
      const conceptos = xmlDoc.getElementsByTagName('cfdi:Concepto');
      if (conceptos.length > 0) {
        datos.conceptos = [];
        for (let i = 0; i < conceptos.length; i++) {
          const concepto = conceptos[i];
          const conceptoData = {
            descripcion: concepto.getAttribute('Descripcion') || '',
            cantidad: parseFloat(concepto.getAttribute('Cantidad') || '0'),
            valorUnitario: parseFloat(
              concepto.getAttribute('ValorUnitario') || '0',
            ),
            importe: parseFloat(concepto.getAttribute('Importe') || '0'),
          };
          datos.conceptos.push(conceptoData);
        }
      }

      // Impuestos - buscar en varios lugares posibles
      datos.impuestos = this.extraerTodosLosImpuestos(xmlDoc);

      // Calcular bases si no están explícitas en los totales
      if (datos.impuestos.length > 0) {
        datos.baseIVA16 = datos.impuestos
          .filter(
            (i: any) =>
              i.tipo === 'IVA' && Math.abs(i.tasaOCuota - 0.16) < 0.001,
          )
          .reduce((sum: number, i: any) => sum + (i.base || 0), 0);

        datos.baseIVA0 = datos.impuestos
          .filter((i: any) => i.tipo === 'IVA' && i.tasaOCuota === 0)
          .reduce((sum: number, i: any) => sum + (i.base || 0), 0);
      }

      return datos;
    } catch (error) {
      console.error('Error al extraer datos de factura normal:', error);
      return datos;
    }
  }

  private extraerTodosLosImpuestos(xmlDoc: Document): any[] {
    const impuestos = [];

    try {
      // Buscar en cfdi:Impuestos (nivel comprobante)
      const impuestosComprobante =
        xmlDoc.getElementsByTagName('cfdi:Impuestos')[0];
      if (impuestosComprobante) {
        // Traslados
        const traslados =
          impuestosComprobante.getElementsByTagName('cfdi:Traslados')[0];
        if (traslados) {
          const trasladoElements =
            traslados.getElementsByTagName('cfdi:Traslado');
          for (let i = 0; i < trasladoElements.length; i++) {
            const traslado = trasladoElements[i];
            impuestos.push(this.crearObjetoImpuesto(traslado, 'traslado'));
          }
        }

        // Retenciones
        const retenciones =
          impuestosComprobante.getElementsByTagName('cfdi:Retenciones')[0];
        if (retenciones) {
          const retencionElements =
            retenciones.getElementsByTagName('cfdi:Retencion');
          for (let i = 0; i < retencionElements.length; i++) {
            const retencion = retencionElements[i];
            impuestos.push(this.crearObjetoImpuesto(retencion, 'retencion'));
          }
        }
      }

      // Buscar en cfdi:Concepto (nivel concepto)
      const conceptos = xmlDoc.getElementsByTagName('cfdi:Concepto');
      for (let i = 0; i < conceptos.length; i++) {
        const concepto = conceptos[i];
        const impuestosConcepto =
          concepto.getElementsByTagName('cfdi:Impuestos')[0];
        if (impuestosConcepto) {
          const trasladosConcepto =
            impuestosConcepto.getElementsByTagName('cfdi:Traslados')[0];
          if (trasladosConcepto) {
            const trasladoElements =
              trasladosConcepto.getElementsByTagName('cfdi:Traslado');
            for (let j = 0; j < trasladoElements.length; j++) {
              const traslado = trasladoElements[j];
              impuestos.push(this.crearObjetoImpuesto(traslado, 'traslado'));
            }
          }
        }
      }
    } catch (error) {
      console.error('Error al extraer todos los impuestos:', error);
    }

    return impuestos;
  }

  private crearObjetoImpuesto(elemento: Element, tipo: string): any {
    const impuesto = elemento.getAttribute('Impuesto');
    const tipoImpuesto = this.obtenerTipoImpuesto(impuesto);

    // Buscar base en diferentes atributos posibles
    let base = 0;
    const atributosBase = ['Base', 'BaseP', 'BaseDR'];

    for (const attr of atributosBase) {
      const valor = elemento.getAttribute(attr);
      if (valor && !isNaN(parseFloat(valor))) {
        base = parseFloat(valor);
        break;
      }
    }

    return {
      tipo: tipoImpuesto,
      base: base,
      impuesto: impuesto || '',
      tipoFactor:
        elemento.getAttribute('TipoFactor') ||
        elemento.getAttribute('TipoFactorP') ||
        elemento.getAttribute('TipoFactorDR') ||
        '',
      tasaOCuota: parseFloat(
        elemento.getAttribute('TasaOCuota') ||
          elemento.getAttribute('TasaOCuotaP') ||
          elemento.getAttribute('TasaOCuotaDR') ||
          '0',
      ),
      importe: parseFloat(
        elemento.getAttribute('Importe') ||
          elemento.getAttribute('ImporteP') ||
          elemento.getAttribute('ImporteDR') ||
          '0',
      ),
      categoria: tipo,
    };
  }

  private obtenerTipoImpuesto(codigo: string | null): string {
    if (!codigo) return 'Otro';

    switch (codigo) {
      case '002':
        return 'IVA';
      case '003':
        return 'IEPS';
      case '001':
        return 'ISR';
      case '004':
        return 'ISH';
      default:
        return 'Otro';
    }
  }

  private async aplicarDatosDesdeXML(
    parsedXML: any,
    xmlData: any,
  ): Promise<void> {
    // Primero, determinar el valor de gasto/subtotal
    let gasto = 0;
    let subtotal = 0;

    if (parsedXML.tipo === 'pago') {
      // Para complemento de pago, usar TotalTrasladosBaseIVA16 u otras bases
      if (parsedXML.totalTrasladosBaseIVA16 > 0) {
        gasto = parsedXML.totalTrasladosBaseIVA16;
        subtotal = parsedXML.totalTrasladosBaseIVA16;
        this.editedDocumento.importe_base_16 = true;
        this.montoBase16 = gasto;
      } else if (parsedXML.subtotal > 0) {
        gasto = parsedXML.subtotal;
        subtotal = parsedXML.subtotal;
      } else if (parsedXML.montoTotalPagos > 0) {
        // Si solo tenemos el total con impuestos, intentar calcular la base
        gasto = parsedXML.montoTotalPagos;
        subtotal = parsedXML.montoTotalPagos;
      }
    } else {
      // Para facturas normales
      if (parsedXML.subtotal > 0) {
        gasto = parsedXML.subtotal;
        subtotal = parsedXML.subtotal;
      } else if (parsedXML.baseIVA16 > 0) {
        gasto = parsedXML.baseIVA16;
        subtotal = parsedXML.baseIVA16;
        this.editedDocumento.importe_base_16 = true;
        this.montoBase16 = gasto;
      }
    }

    // Si no se encontró gasto, intentar extraer de los conceptos
    if (gasto === 0 && parsedXML.conceptos && parsedXML.conceptos.length > 0) {
      gasto = parsedXML.conceptos.reduce(
        (sum: number, concepto: any) => sum + (concepto.importe || 0),
        0,
      );
      subtotal = gasto;
    }

    // Aplicar valores al documento
    this.editedDocumento.gasto = gasto;
    this.editedDocumento.subtotal = subtotal;

    // Aplicar total
    if (parsedXML.total > 0) {
      this.editedDocumento.total = parsedXML.total;
    } else if (parsedXML.montoTotalPagos > 0) {
      this.editedDocumento.total = parsedXML.montoTotalPagos;
    }

    // Aplicar proveedor y RFC
    if (parsedXML.emisor) {
      this.editedDocumento.proveedor = parsedXML.emisor.nombre;
      this.editedDocumento.rfc = parsedXML.emisor.rfc;
    }

    // Aplicar fecha si no existe
    if (!this.editedDocumento.fecha && parsedXML.fecha) {
      this.editedDocumento.fecha = parsedXML.fecha;
    }

    // Aplicar impuestos
    if (parsedXML.impuestos && parsedXML.impuestos.length > 0) {
      for (const impuesto of parsedXML.impuestos) {
        switch (impuesto.tipo) {
          case 'IVA':
            this.editedDocumento.aplicarIVA = true;
            this.editedDocumento.ivaPorcentaje =
              impuesto.tasaOCuota * 100 || 16;
            this.editedDocumento.montoIVA = impuesto.importe;
            break;
          case 'IEPS':
            this.editedDocumento.aplicarIEPS = true;
            this.editedDocumento.montoIEPS = impuesto.importe;
            break;
          case 'ISR':
            this.editedDocumento.aplicarRetencion = true;
            this.editedDocumento.retencionPorcentaje =
              impuesto.tasaOCuota * 100 || 4;
            this.editedDocumento.montoRetencion = impuesto.importe;
            break;
          case 'ISH':
            this.editedDocumento.aplicarISH = true;
            this.editedDocumento.ishPorcentaje =
              impuesto.tasaOCuota * 100 || 3.5;
            this.editedDocumento.montoISH = impuesto.importe;
            break;
        }
      }
    }

    // Si el XML de la base de datos tiene datos adicionales
    if (xmlData) {
      if (
        xmlData.total_pagos &&
        xmlData.total_pagos > 0 &&
        !this.editedDocumento.total
      ) {
        this.editedDocumento.total = xmlData.total_pagos;
      }

      if (xmlData.monto && xmlData.monto > 0 && !this.editedDocumento.gasto) {
        this.editedDocumento.gasto = xmlData.monto;
        this.editedDocumento.subtotal = xmlData.monto;
      }
    }

    this.calcularImpuestosDocumento();
  }

  private buscarSubtotalEnArchivo(fileName: string): number {
    // Buscar patrones comunes de subtotal en nombres de archivo
    const patterns = [
      /SubTotal[_\-\s]*([\d,]+\.?\d*)/i,
      /Base[_\-\s]*([\d,]+\.?\d*)/i,
      /Importe[_\-\s]*([\d,]+\.?\d*)/i,
      /Monto[_\-\s]*([\d,]+\.?\d*)/i,
      /TotalTrasladosBaseIVA16[_\-\s]*([\d,]+\.?\d*)/i,
    ];

    for (const pattern of patterns) {
      const match = fileName.match(pattern);
      if (match && match[1]) {
        const valor = match[1].replace(/,/g, '');
        const numero = parseFloat(valor);
        if (!isNaN(numero) && numero > 0) {
          return numero;
        }
      }
    }

    return 0;
  }

  buscarXMLManual(): void {
    if (!this.uuidBusqueda) {
      Swal.fire('Advertencia', 'Por favor ingrese un UUID', 'warning');
      return;
    }

    Swal.fire({
      title: 'Buscando XML...',
      html: 'Consultando base de datos',
      allowOutsideClick: false,
      showConfirmButton: false,
      didOpen: () => {
        Swal.showLoading();
      },
    });

    this.buscarXMLPorUUID(this.uuidBusqueda.toUpperCase())
      .then((xmlData) => {
        Swal.close();

        if (xmlData) {
          const parsedXML = this.parsearXMLCFDI(xmlData.xml_content);
          if (parsedXML) {
            this.xmlEncontrado = true;
            this.xmlInfo = {
              uuid: xmlData.uuid,
              emisor: xmlData.emisor_nombre,
              receptor: xmlData.receptor_nombre,
              fecha: xmlData.fecha_timbrado,
              total: xmlData.total_pagos || xmlData.monto,
              ruta: xmlData.ruta_archivo,
            };
            this.aplicarDatosDesdeXML(parsedXML, xmlData);
            this.calcularImpuestosDocumento();
            Swal.fire(
              'Éxito',
              'Datos del XML cargados correctamente',
              'success',
            );
          } else {
            this.xmlEncontrado = false;
            this.xmlInfo = null;
            Swal.fire('Error', 'No se pudo procesar el XML', 'error');
          }
        } else {
          this.xmlEncontrado = false;
          this.xmlInfo = null;
          Swal.fire(
            'No encontrado',
            'No se encontró XML con ese UUID',
            'warning',
          );
        }
      })
      .catch((error) => {
        Swal.close();
        this.xmlEncontrado = false;
        this.xmlInfo = null;
        console.error('Error en búsqueda manual:', error);
        Swal.fire('Error', 'Ocurrió un error al buscar el XML', 'error');
      });
  }

  buscarXMLPorArchivo(): void {
    if (!this.selectedDocumento) {
      Swal.fire('Advertencia', 'No hay documento seleccionado', 'warning');
      return;
    }

    const uuid = this.extraerUUIDdeNombreArchivo(
      this.selectedDocumento.file_name || '',
    );

    if (uuid) {
      this.uuidBusqueda = uuid;
      this.buscarXMLManual();
    } else {
      // Intentar extraer información del nombre del archivo
      const subtotalArchivo = this.buscarSubtotalEnArchivo(
        this.selectedDocumento.file_name || '',
      );

      if (subtotalArchivo > 0) {
        this.editedDocumento.gasto = subtotalArchivo;
        this.editedDocumento.subtotal = subtotalArchivo;
        this.calcularImpuestosDocumento();

        Swal.fire({
          title: 'Información extraída del archivo',
          text: `Se encontró un subtotal de ${subtotalArchivo.toFixed(
            2,
          )} en el nombre del archivo.`,
          icon: 'info',
          confirmButtonText: 'OK',
        });
      } else {
        Swal.fire({
          title: 'UUID no encontrado',
          text: 'No se pudo extraer información del nombre del archivo. ¿Desea ingresar el UUID manualmente?',
          icon: 'warning',
          showCancelButton: true,
          confirmButtonText: 'Sí, ingresar manualmente',
          cancelButtonText: 'Cancelar',
        }).then((result) => {
          if (result.isConfirmed) {
            setTimeout(() => {
              const input = document.getElementById(
                'uuidInput',
              ) as HTMLInputElement;
              if (input) {
                input.focus();
              }
            }, 100);
          }
        });
      }
    }
  }

  limpiarDatosXML(): void {
    this.xmlEncontrado = false;
    this.xmlInfo = null;
    this.uuidBusqueda = '';
  }

  // ========== MÉTODOS EXISTENTES ==========

  checkAccess(): void {
    if (!this.isAuthorized) {
      alert('Acceso Denegado: No tienes permiso para acceder a esta página.');
      window.location.href = URL + 'CRM/#';
      return;
    } else {
      // Solo modo validación
      alert(
        `Acceso correcto. Bienvenid@ ${this.userDB[0].first_name} ${this.userDB[0].last_name}`,
      );
    }
  }

  private cargarRequisicionesDisponibles(): void {
    const whereClause: any = {
      finalizado: 1,
      // autorizado: 1,
      validated: 0,
    };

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
        return number.startsWith('RQ');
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

  // ========== MÉTODOS DE CARGA DE DATOS ==========

  private cargarProyectos(): void {
    const reqPH = {
      bd: 'hvtest2',
      action: 'get',
      table: 'opportunity',
      opts: {},
    };
    this.apiService.postPO(reqPH).subscribe((res: any) => {
      this.proyectosPH = res.result || [];
    });

    const reqPC = {
      bd: 'hvtest2',
      action: 'get',
      table: 'opportunity_calpro',
      opts: {},
    };
    this.apiService.postPO(reqPC).subscribe((res: any) => {
      this.proyectosPC = res.result || [];
    });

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

  // ========== MÉTODOS DE SELECCIÓN Y CARGA DE REQUISICIÓN ==========

  onRequisicionSeleccionada(): void {
    if (!this.selectedRequisicion) {
      this.resetearFormulario();
      return;
    }

    this.cargaInicial = true;
    this.autorizacionEnProceso = false; // Resetear estado

    this.requisitionNumber = this.selectedRequisicion.requisitionnumber;
    this.requisitionName = this.selectedRequisicion.requisitionname;

    // CONVERTIR ID A NOMBRE
    const approvedById = this.selectedRequisicion.approvedby;
    this.approvedBy = this.convertirIdANombre(approvedById) || '';

    this.approvedData = this.selectedRequisicion.approveddate;
    this.receivedBy = this.selectedRequisicion.receivedby;
    this.receivedData = this.selectedRequisicion.receiveddate;
    this.requiredDate = this.selectedRequisicion.requireddate;
    this.observaciones = this.selectedRequisicion.observations;

    this.stage = this.selectedRequisicion.stage || '';

    this.esFijo = this.selectedRequisicion.fijo === 1;
    this.esVariable = this.selectedRequisicion.variable === 1;

    this.autorizadorGuardado = !!this.approvedBy;

    // Verificar si hay autorización en proceso
    this.verificarAutorizacionEnProceso();

    this.cargarItems();
    this.cargarDocumentos();
    this.cargarTodosLosDocumentos();

    setTimeout(() => {
      this.cargaInicial = false;
    }, 1000);
  }

  private verificarAutorizacionEnProceso(): void {
    if (
      !this.selectedRequisicion ||
      this.selectedRequisicion.autorizado === 1
    ) {
      this.autorizacionEnProceso = false;
      return;
    }

    // Verificar si hay una petición de autorización pendiente
    const reqAutorizacion = {
      bd: this.database,
      action: 'get',
      table: 'requisicion_autorizaciones',
      opts: {
        where: {
          requisicion_id: this.requisitionNumber,
          autorizado: 0, // Pendiente de autorizar
        },
        order: { fecha_peticion: 'DESC' },
        limit: 1,
      },
    };

    this.apiService.postPO(reqAutorizacion).subscribe({
      next: (res: any) => {
        if (res.result && res.result.length > 0) {
          this.autorizacionEnProceso = true;

          // Si hay una petición pendiente, mostrar el nombre del autorizador
          const peticion = res.result[0];
          if (peticion.nombre_autorizador && !this.approvedBy) {
            this.approvedBy = peticion.nombre_autorizador;
          }
        } else {
          this.autorizacionEnProceso = false;
        }
      },
      error: (err) => {
        console.error('Error al verificar autorización en proceso:', err);
        this.autorizacionEnProceso = false;
      },
    });
  }

  // Agregar este método para convertir ID a Nombre
  private convertirIdANombre(id: string): string {
    if (!id) return '';

    // Buscar en el mapa de autorizadores
    for (const [nombre, info] of Object.entries(this.autorizadoresMap)) {
      if (info.id === id) {
        return nombre;
      }
    }

    if (id.length === 16 || id.includes('_')) {
      return '';
    }

    return id;
  }

  // Agrega este método en la clase, después del método onTipoCambio
  guardarTipoRequisicion(): void {
    if (!this.selectedRequisicion) {
      return;
    }

    // Mostrar loading
    this.spinner.show();

    const req = {
      bd: this.database,
      action: 'update',
      table: 'requisition',
      opts: {
        attributes: {
          fijo: this.esFijo ? 1 : 0,
          variable: this.esVariable ? 1 : 0,
        },
        where: {
          requisitionnumber: this.requisitionNumber,
        },
      },
    };

    this.apiService.postPO(req).subscribe({
      next: (response) => {
        this.spinner.hide();

        // Actualizar la requisición localmente
        this.selectedRequisicion.fijo = this.esFijo ? 1 : 0;
        this.selectedRequisicion.variable = this.esVariable ? 1 : 0;

        // Mostrar confirmación sutil
        Swal.fire({
          title: '¡Guardado!',
          text: 'Tipo de requisición actualizado correctamente',
          icon: 'success',
          timer: 1500,
          showConfirmButton: false,
          toast: true,
          position: 'top-end',
        });
      },
      error: (err) => {
        this.spinner.hide();
        console.error('Error al guardar tipo de requisición:', err);

        // Revertir cambios en caso de error
        this.esFijo = this.selectedRequisicion.fijo === 1;
        this.esVariable = this.selectedRequisicion.variable === 1;

        Swal.fire(
          'Error',
          'No se pudo guardar el tipo de requisición',
          'error',
        );
      },
    });
  }

  // Modifica el método onTipoCambio para que guarde automáticamente
  onTipoCambio(): void {
    // Si se selecciona Fijo, desmarca Variable
    if (this.esFijo) {
      this.esVariable = false;
    }
    // Si se selecciona Variable, desmarca Fijo
    if (this.esVariable) {
      this.esFijo = false;
    }

    // Guardar automáticamente en la base de datos
    if (this.selectedRequisicion) {
      this.guardarTipoRequisicion();
    }
  }

  private cargarItems(): void {
    const reqItems = {
      bd: this.database,
      action: 'get',
      table: 'requisicion_items',
      opts: {
        where: {
          requisicion_id: this.requisitionNumber,
          deleted: 0,
        },
        order: { item_number: 'ASC' },
      },
    };

    this.apiService.postPO(reqItems).subscribe({
      next: (res: any) => {
        this.items = (res.result || []).map((item: any) => {
          return {
            id: item.id, // <-- IMPORTANTE: Guardar el ID de la BD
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
            confirmed: item.confirmado === 1,
          };
        });

        this.verificarTodosItemsConfirmados();

        this.items.forEach((item) => {
          this.cargarDocumentosItem(item.item);
        });
      },
      error: (err) => {
        console.error('Error al cargar items:', err);
        Swal.fire('Error', 'No se pudieron cargar los items', 'error');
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

  private cargarTodosLosDocumentos(): void {
    this.documentosCargados = {};

    if (!this.selectedRequisicion) return;

    const reqDocumentos = {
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

  private cargarDocumentosItem(itemNumber: number): void {
    const reqDocumentos = {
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

  onChangeRequester(): void {
    if (this.itemRequesterSelected && this.itemRequesterSelected.length > 0) {
      this.itemRequester = this.itemRequesterSelected[0].fullName;
    } else {
      this.itemRequester = '';
    }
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

  seleccionarItem(item: any): void {
    this.selectedItem = item;
    this.editedItem = {
      ...item,
      qtyFinal: item.qtyFinal || item.qty,
      priceFinal: item.priceFinal || item.estimatedPrice,
      observaciones: item.observaciones || '',
      tipoDocumento: item.tipoDocumento || '',
    };

    this.tipoDocumentoSeleccionado = !!this.editedItem.tipoDocumento;

    if (!this.itemDocumentos[item.item]) {
      this.itemDocumentos[item.item] = [];
    }

    this.selectedItemFiles = [];
    this.cargarDocumentosItem(item.item);
  }

  confirmarItem(): void {
    if (!this.selectedItem) return;

    // VALIDACIÓN: Verificar que haya tipo de documento para los nuevos archivos
    const documentosNuevos = this.itemDocumentos[this.selectedItem.item] || [];
    if (documentosNuevos.length > 0 && !this.editedItem.tipoDocumento) {
      Swal.fire(
        'Advertencia',
        'Los documentos nuevos requieren que seleccione un tipo de documento',
        'warning',
      );
      return;
    }

    const documentosCargados =
      this.documentosCargados[this.selectedItem.item] || [];

    if (documentosCargados.length === 0 && documentosNuevos.length === 0) {
      Swal.fire(
        'Advertencia',
        'Debe adjuntar al menos un documento para el ítem',
        'warning',
      );
      return;
    }

    this.selectedItem.qtyFinal = this.editedItem.qtyFinal;
    this.selectedItem.priceFinal = this.editedItem.priceFinal;
    this.selectedItem.confirmed = true;
    this.selectedItem.totalFinal =
      this.selectedItem.qtyFinal * this.selectedItem.priceFinal;
    this.selectedItem.tipoDocumento = this.editedItem.tipoDocumento;

    // Guardar cambios en la base de datos
    this.guardarCambiosItem(this.selectedItem)
      .then(() => {
        this.verificarTodosItemsConfirmados();
        this.limpiarEdicion();
        Swal.fire('Éxito', 'Ítem confirmado y guardado', 'success');
      })
      .catch((error) => {
        console.error('Error al guardar cambios del ítem:', error);
        Swal.fire('Error', 'No se pudo guardar la confirmación', 'error');
      });
  }

  private guardarCambiosItem(item: any): Promise<void> {
    return new Promise((resolve, reject) => {
      const req = {
        bd: this.database,
        action: 'update',
        table: 'requisicion_items',
        opts: {
          attributes: {
            quantity_final: item.qtyFinal,
            price_final: item.priceFinal,
            total_final: item.totalFinal,
            confirmado: item.confirmed ? 1 : 0,
            // tipo_documento: item.tipoDocumento || '',
          },
          where: {
            requisicion_id: this.requisitionNumber,
            item_number: item.item,
          },
        },
      };

      this.apiService.postPO(req).subscribe({
        next: () => resolve(),
        error: (err) => reject(err),
        complete: () => console.log('Guardado ítem completo'),
      });
    });
  }

  verificarTodosItemsConfirmados(): boolean {
    if (this.items.length === 0) return false;
    this.todosItemsConfirmados = this.items.every(
      (item) => item.confirmed === true,
    );
    return this.todosItemsConfirmados;
  }

  todosLosItemsConfirmados(): boolean {
    return this.verificarTodosItemsConfirmados();
  }

  private limpiarEdicion(): void {
    this.editedItem = {};
    this.selectedItem = null;
    this.selectedItemFiles = [];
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

  // ========== MÉTODOS DE DOCUMENTOS ==========

  onTipoDocumentoChange(): void {
    this.tipoDocumentoSeleccionado = !!this.editedItem.tipoDocumento;

    // Limpiar input de archivos cuando cambia el tipo
    const fileInput = document.querySelector('#fileInput') as HTMLInputElement;
    if (fileInput) {
      fileInput.value = '';
    }

    // Si había documentos seleccionados, limpiarlos
    if (this.selectedItem && this.itemDocumentos[this.selectedItem.item]) {
      this.itemDocumentos[this.selectedItem.item] = [];
    }
  }

  onItemFilesSelected(event: any): void {
    // VALIDACIÓN: Verificar que se haya seleccionado tipo de documento
    if (!this.editedItem.tipoDocumento) {
      Swal.fire(
        'Tipo de documento requerido',
        'Por favor seleccione primero el tipo de documento (Factura u Otro)',
        'warning',
      );

      // Limpiar el input
      event.target.value = '';
      return;
    }

    const files: FileList = event.target.files;
    const allowedTypes = [
      'application/pdf',
      'image/jpeg',
      'image/png',
      'image/jpg',
    ];

    if (files && files.length > 0) {
      const tipoDocumento = this.editedItem.tipoDocumento;
      const itemIndex = this.selectedItem.item;

      if (!this.itemDocumentos[itemIndex]) {
        this.itemDocumentos[itemIndex] = [];
      }

      Swal.fire({
        title: 'Subiendo documentos...',
        html: `Preparando ${files.length} documento(s) para subir`,
        allowOutsideClick: false,
        showConfirmButton: false,
        didOpen: () => {
          Swal.showLoading();
        },
      });

      const uploadPromises = [];

      for (let i = 0; i < files.length; i++) {
        const file = files[i];

        if (!allowedTypes.includes(file.type)) {
          Swal.fire(
            'Error',
            `El archivo ${file.name} no es un PDF o imagen válido`,
            'error',
          );
          continue;
        }

        const numeroSecuencial = this.obtenerNumeroSecuencial(
          this.requisitionNumber,
          itemIndex,
          tipoDocumento,
        );
        const fileId = `${tipoDocumento}_${numeroSecuencial}_${itemIndex}_${this.requisitionNumber}`;

        const uploadPromise = this.subirDocumentoInmediato(
          file,
          fileId,
          this.requisitionNumber,
          itemIndex,
          tipoDocumento,
        );
        uploadPromises.push(uploadPromise);
      }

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
              'success',
            );
          }
        })
        .catch((error) => {
          Swal.close();
          console.error('Error en el proceso de subida:', error);
          Swal.fire(
            'Error',
            'Ocurrió un error durante la subida de documentos',
            'error',
          );
        });

      this.resetearSelectorTipoDocumento();
      event.target.value = '';
    }
  }

  private obtenerNumeroSecuencial(
    requisicionId: string,
    itemNumber: number,
    tipoDocumento: string,
  ): number {
    const documentosExistentes = this.documentosCargados[itemNumber] || [];
    const documentosMismoTipo = documentosExistentes.filter(
      (doc) => this.getTipoDocumento(doc) === tipoDocumento,
    );
    return documentosMismoTipo.length + 1;
  }

  private subirDocumentoInmediato(
    file: File,
    fileId: string,
    requisicionId: string,
    itemNumber: number,
    tipoDocumento: string,
  ): Promise<any> {
    return new Promise((resolve) => {
      const formData = new FormData();
      formData.append('file', file, file.name);
      formData.append('requisicion_id', requisicionId);
      formData.append('item_number', itemNumber.toString());
      formData.append('tipo', 'item');
      formData.append('tipo_documento', tipoDocumento || 'Otro');
      formData.append('file_id', fileId);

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
      this.tipoDocumentoSeleccionado = false;
    }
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

  private extraerInfoDocumento(fileNameOrId: string): {
    tipo: string;
    numeroSecuencial: number;
    item: number;
    requisicion: string;
  } {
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

  // ========== MÉTODOS DE MODALES Y DOCUMENTOS ==========

  seleccionarDocumento(doc: any, itemNumber: number): void {
    this.selectedDocumento = doc;
    this.selectedDocumento.itemNumber = itemNumber;

    this.cantidadGastos = 0;
    this.fechaUnicaGasto = '';
    this.proveedorOtro = '';
    this.gastosArray = [];
    this.totalGastos = 0;
    this.mostrarMontosBase = false;
    this.montoBase16 = 0;
    this.montoBase0 = 0;
    this.uuidBusqueda = '';
    this.xmlEncontrado = false;
    this.xmlInfo = null;

    if (doc.file_id && doc.file_id.startsWith('Factura')) {
      // Intentar cargar XML automáticamente
      const uuid = this.extraerUUIDdeNombreArchivo(
        doc.file_name || doc.file_id || '',
      );
      if (uuid) {
        this.uuidBusqueda = uuid;

        // Buscar en segundo plano sin mostrar loader
        this.buscarXMLPorUUID(uuid)
          .then((xmlData) => {
            if (xmlData) {
              this.xmlEncontrado = true;
              this.xmlInfo = {
                uuid: xmlData.uuid,
                emisor: xmlData.emisor_nombre,
                receptor: xmlData.receptor_nombre,
                fecha: xmlData.fecha_timbrado,
                total: xmlData.total_pagos || xmlData.monto,
                ruta: xmlData.ruta_archivo,
              };
              // Solo mostrar notificación si se encontró
              Swal.fire({
                toast: true,
                position: 'top-end',
                icon: 'success',
                title: 'XML encontrado y cargado',
                showConfirmButton: false,
                timer: 3000,
              });
            }
          })
          .catch(() => {
            // Silenciar errores en carga automática
          });
      }

      this.cargarDatosFactura(doc);
      this.cerrarModalActualYAbrirNuevo('modalEditar', 'modalImpuestos');
    } else if (doc.file_id && doc.file_id.startsWith('Otro')) {
      this.cargarDatosOtroGasto(doc);
      this.cerrarModalActualYAbrirNuevo('modalEditar', 'modalOtro');
    }
  }

  private async cargarDatosFactura(doc: any): Promise<void> {
    // Extraer UUID del nombre del archivo
    const uuid = this.extraerUUIDdeNombreArchivo(
      doc.file_name || doc.file_id || '',
    );

    let xmlData = null;
    let parsedXML = null;

    if (uuid) {
      try {
        // Buscar XML en la base de datos
        xmlData = await this.buscarXMLPorUUID(uuid);

        if (xmlData && xmlData.xml_content) {
          // Parsear el XML
          parsedXML = this.parsearXMLCFDI(xmlData.xml_content);
        }
      } catch (error) {
        console.error('Error al cargar XML desde BD:', error);
      }
    }

    // Determinar tipo de operación para "otros"
    const tipoOperacion = doc.descuento_porcentaje === 1 ? 'suma' : 'resta';
    const montoVisual = Math.abs(doc.descuento_monto || 0);

    // Inicializar editedDocumento con valores por defecto o del XML
    this.editedDocumento = {
      gasto: doc.subtotal || (parsedXML ? parsedXML.total : 0),
      aplicarIVA:
        doc.iva === 1 ||
        (parsedXML
          ? parsedXML.impuestos?.some((i: any) => i.tipo === 'IVA') || false
          : false),
      aplicarRetencion: doc.retencion === 1 || false,
      aplicarISH: doc.ish === 1 || false,
      aplicarIEPS:
        doc.ieps === 1 ||
        (parsedXML
          ? parsedXML.impuestos?.some((i: any) => i.tipo === 'IEPS') || false
          : false),
      aplicarOtros: doc.descuento === 1 || false,
      tipoOperacionOtros: tipoOperacion,
      montoOtros: doc.descuento_monto || 0,
      montoOtrosVisual: montoVisual,
      conceptoOtros: doc.concepto_descuento || '',
      subtotal: doc.subtotal || (parsedXML ? parsedXML.subtotal : 0),
      total: doc.total || (parsedXML ? parsedXML.total : 0),
      fecha: doc.fecha || (parsedXML ? parsedXML.fecha : ''),
      proveedor: doc.proveedor || (parsedXML ? parsedXML.emisor?.nombre : ''),
      rfc: doc.rfc || (parsedXML ? parsedXML.emisor?.rfc : ''),
      importe_base_16: doc.importe_base_16 === 1 || false,
      importe_base_0: doc.importe_base_0 === 1 || false,
      ivaPorcentaje: doc.iva_porcentaje || 16,
      retencionPorcentaje: doc.retencion_porcentaje || 4,
      ishPorcentaje: doc.ish_porcentaje || 3.5,
      montoIEPS: doc.ieps_monto || 0,
    };

    // Si hay datos del XML, completar automáticamente
    if (parsedXML) {
      await this.aplicarDatosDesdeXML(parsedXML, xmlData);
    }

    // Calcular montos base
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

    // Cargar el proveedor si existe
    this.proveedorOtro = doc.proveedor || '';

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

  abrirModalDesdeBoton(doc: any, itemNumber: number): void {
    this.seleccionarDocumento(doc, itemNumber);

    const modalEditar = document.getElementById('modalEditar');
    if (modalEditar) {
      const modalInstance = bootstrap.Modal.getInstance(modalEditar);
      if (modalInstance) {
        modalInstance.hide();
      }
    }

    setTimeout(() => {
      if (doc.file_id.startsWith('Factura')) {
        this.abrirModalSecundario('modalImpuestos');
      } else {
        this.abrirModalSecundario('modalOtro');
      }
    }, 500);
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
          'error',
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
          'success',
        );

        this.cerrarModalImpuestos();
        this.abrirModalSecundario('modalEditar');
      },
      error: (err) => {
        console.error('Error al guardar impuestos:', err);
        Swal.fire(
          'Error',
          'No se pudieron guardar los impuestos y otros conceptos',
          'error',
        );
      },
    });
  }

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
        gasto.monto > 0,
    );
  }

  guardarDatosOtro(): void {
    if (
      !this.selectedDocumento ||
      !this.fechaUnicaGasto ||
      !this.proveedorOtro ||
      this.cantidadGastos < 1 ||
      this.gastosArray.length === 0 ||
      !this.validarGastosCompletos() ||
      this.totalGastos <= 0
    ) {
      Swal.fire(
        'Error',
        'Por favor completa todos los campos requeridos y asegúrate de que todos los gastos tengan descripción y monto válidos',
        'error',
      );
      return;
    }

    // Determinar los montos base según los checkboxes seleccionados
    let montoBase16 = 0;
    let montoBase0 = 0;

    if (
      this.editedDocumento.importe_base_16 &&
      !this.editedDocumento.importe_base_0
    ) {
      // Solo base 16% está seleccionado
      montoBase16 = this.totalGastos;
      montoBase0 = 0;
    } else if (
      !this.editedDocumento.importe_base_16 &&
      this.editedDocumento.importe_base_0
    ) {
      // Solo base 0% está seleccionado
      montoBase16 = 0;
      montoBase0 = this.totalGastos;
    } else if (
      this.editedDocumento.importe_base_16 &&
      this.editedDocumento.importe_base_0
    ) {
      // Ambos están seleccionados - dividir el total
      montoBase16 = this.totalGastos / 2;
      montoBase0 = this.totalGastos / 2;
    } else {
      // Ninguno seleccionado - usar valores por defecto
      montoBase16 = 0;
      montoBase0 = 0;
    }

    const descripcionCompleta = this.gastosArray
      .map(
        (gasto, index) => `${index + 1}. ${gasto.descripcion} - ${gasto.monto}`,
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
          proveedor: this.proveedorOtro,
          rfc: 'N/A',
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
          importe_base_16: this.editedDocumento.importe_base_16 ? 1 : 0,
          importe_base_0: this.editedDocumento.importe_base_0 ? 1 : 0,
          monto_base_16: montoBase16,
          monto_base_0: montoBase0,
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
              proveedor: this.proveedorOtro,
              rfc: 'N/A',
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
              importe_base_16: this.editedDocumento.importe_base_16 ? 1 : 0,
              importe_base_0: this.editedDocumento.importe_base_0 ? 1 : 0,
              monto_base_16: montoBase16,
              monto_base_0: montoBase0,
            };
        }

        Swal.fire(
          'Éxito',
          'Datos del gasto guardados correctamente',
          'success',
        );
        this.cerrarModalOtro();
        this.abrirModalSecundario('modalEditar');
      },
      error: (err) => {
        console.error('Error al guardar datos del gasto:', err);
        Swal.fire(
          'Error',
          'No se pudieron guardar los datos del gasto',
          'error',
        );
      },
    });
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

  // ========== MÉTODOS DE GESTIÓN DE MODALES ==========

  cerrarModalActualYAbrirNuevo(
    modalActualId: string,
    modalNuevoId: string,
  ): void {
    const modalActual = document.getElementById(modalActualId);
    if (modalActual) {
      const bootstrapModal = bootstrap.Modal.getInstance(modalActual);
      if (bootstrapModal) {
        bootstrapModal.hide();
      }
    }

    setTimeout(() => {
      this.limpiarBackdropCompleto();
      const modalNuevo = document.getElementById(modalNuevoId);
      if (modalNuevo) {
        const nuevoModal = new bootstrap.Modal(modalNuevo);
        nuevoModal.show();
      }
    }, 300);
  }

  abrirModalSecundario(modalId: string): void {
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

  cerrarModalImpuestos(): void {
    this.cerrarModal('modalImpuestos');
  }

  cerrarModalOtro(): void {
    this.cerrarModal('modalOtro');
  }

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

  limpiarBackdropCompleto(): void {
    setTimeout(() => {
      const backdrops = document.querySelectorAll('.modal-backdrop');
      backdrops.forEach((backdrop) => backdrop.remove());
      document.body.classList.remove('modal-open');
      document.body.style.cssText = '';
      document.body.style.overflow = '';
      document.body.style.paddingRight = '';
    }, 150);
  }

  // ========== MÉTODOS DE VALIDACIÓN Y ENVÍO ==========

  calcularTotal(): number {
    return this.items.reduce((sum, item) => sum + (item.total || 0), 0);
  }

  calcularTotalFinal(): number {
    return this.items.reduce(
      (sum, item) => sum + (item.qtyFinal || 0) * (item.priceFinal || 0),
      0,
    );
  }

  private verificarDocumentosPorItem(): boolean {
    if (this.items.length === 0) return false;

    for (const item of this.items) {
      const itemNumber = item.item;
      const documentosCargados = this.documentosCargados[itemNumber] || [];
      if (documentosCargados.length === 0) {
        return false;
      }
    }
    return true;
  }

  formValido(): boolean {
    const todosItemsTienenDocumentos = this.verificarDocumentosPorItem();
    const validacionesComunes = !!(
      this.selectedRequisicion &&
      this.requiredDate &&
      this.items.length > 0 &&
      this.items.length <= 20 &&
      todosItemsTienenDocumentos &&
      this.autorizadorGuardado
    );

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

  onSubmit(): void {
    this.formSubmitted = true;

    if (!this.formValido()) {
      let mensaje = 'Por favor complete todos los campos requeridos';

      if (!this.approvedBy) {
        mensaje = 'Por favor seleccione quien autorizó';
      } else if (!this.receivedBy) {
        mensaje = 'Por favor seleccione quien recibió y verificó';
      } else if (!this.autorizadorGuardado) {
        mensaje = 'Por favor guarde primero el autorizador';
      }

      Swal.fire('Advertencia', mensaje, 'warning');
      return;
    }

    Swal.fire({
      title: '¿Validar?',
      text: '¿Estás seguro de validar esta requisición?',
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Sí, validar',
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
      this.guardarRequisicion();
    } catch (error) {
      console.error('Error al guardar cambios:', error);
      this.spinner.hide();
      Swal.fire('Error', 'Ocurrió un error al intentar guardar', 'error');
    }
  }

  // ========== MÉTODOS DE GUARDADO DE REQUISICIÓN ==========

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

    const fechaActual = new Date().toISOString().replace('T', ' ').slice(0, 19);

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
          stage: 'Finalized',
          fijo: this.esFijo ? 1 : 0,
          variable: this.esVariable ? 1 : 0,
          validation_date: fechaActual,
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
        requisicionData.requisition_number,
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
              'error',
            );
          },
        });
    } else {
      this.subirDocumentosItems(requisicionData);
    }
  }

  private async subirDocumentosItems(requisicionData: any): Promise<void> {
    const documentosParaSubir: any[] = [];
    const requisicionNumber = requisicionData.requisition_number;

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
        'Iniciando...',
      ),
      allowOutsideClick: false,
      showConfirmButton: false,
      didOpen: () => {
        Swal.showLoading();
      },
    });

    try {
      const resultados =
        await this.subirDocumentosUnoPorUno(documentosParaSubir);
      this.limpiarDocumentosTemporales();

      if (resultados.fallidos.length === 0) {
        this.mostrarExito();
      }
    } catch (error) {
      console.error('Error crítico en el proceso de subida:', error);
      Swal.fire(
        'Error',
        'Ocurrió un error inesperado al subir los documentos',
        'error',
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
            doc.name,
          ),
        });

        await this.subirDocumentoIndividual(doc);
        resultados.exitosos.push(doc);

        if (i < documentos.length - 1) {
          await this.delay(500);
        }
      } catch (error) {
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
    nombreArchivo: string,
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

  private limpiarDocumentosTemporales(): void {
    Object.keys(this.itemDocumentos).forEach((key) => {
      this.itemDocumentos[parseInt(key)] = [];
    });
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  private mostrarExito(): void {
    this.spinner.hide();

    Swal.fire({
      title: '¡Guardado!',
      text: `La requisición ha sido validada correctamente.`,
      icon: 'success',
      confirmButtonText: 'OK',
    }).then(() => {
      window.location.reload();
    });
  }

  // ========== MÉTODOS DE GENERACIÓN DE DOCUMENTOS WORD ==========

  puedeGenerarWord(): boolean {
    return this.formValidoParaWord();
  }

  generarDocumentoWord(): void {
    // Usar los valores finales (qtyFinal y priceFinal) en lugar de los originales
    const datos = this.construirDatosDocumentoValidacion();

    this.http
      .get('assets/FO-CO-01 REQUISICIÓN (3).docx', {
        responseType: 'arraybuffer',
      })
      .subscribe({
        next: (template) => {
          const zip = new JSZip(template);
          const doc = new Docxtemplater(zip, {
            paragraphLoop: true,
            linebreaks: true,
          });

          doc.setData(datos);

          try {
            doc.render();
          } catch (error) {
            console.error('Error al renderizar el documento:', error);
            Swal.fire('Error', 'No se pudo generar el documento', 'error');
            return;
          }

          const out = doc.getZip().generate({
            type: 'blob',
            mimeType:
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          });

          saveAs(out, `Requisicion_Validada_${this.requisitionNumber}.docx`);
        },
        error: (err) => {
          console.error('Error al cargar la plantilla Word:', err);
          Swal.fire('Error', 'No se pudo cargar la plantilla Word', 'error');
        },
      });
  }

  // ========== MÉTODO MODIFICADO PARA INCLUIR OBSERVACIONES ==========
  private construirDatosDocumentoValidacion(): any {
    // Usar los valores finales de la validación (qtyFinal, priceFinal)
    const itemsConDatos = this.items.map((item, index) => ({
      part: index + 1,
      cantidad: item.qtyFinal || item.qty, // Usar cantidad final si existe
      unidad: item.unit,
      descripcion: item.description,
      // MODIFICACIÓN AQUÍ: Usar siglas en lugar del nombre completo
      solicitadoPor: this.obtenerSiglas(item.requester),
      proyecto: this.extraerCodigoProyecto(item.tipoProyecto, item.projectName),
      costo: item.total, // Calcular con valores finales
    }));

    // Completar hasta 20 filas
    while (itemsConDatos.length < 20) {
      itemsConDatos.push({
        part: itemsConDatos.length + 1,
        cantidad: '',
        unidad: '',
        descripcion: '',
        solicitadoPor: '',
        proyecto: '',
        costo: '',
      });
    }

    const totalFinal = this.calcularTotalFinal();

    // Formatear fecha si es necesario
    const fechaFormateada = this.formatearFecha(this.requiredDate);

    return {
      requisitionNumber: this.requisitionNumber,
      fecha: fechaFormateada,
      items: itemsConDatos,
      totalRequisicion: totalFinal,
      totalFinal: totalFinal.toLocaleString('es-MX', {
        style: 'currency',
        currency: 'MXN',
      }),
      observaciones: this.observaciones || '',
      autorizadoPor: this.obtenerSiglas(this.approvedBy) || '',
      fechaAutorizacion: this.formatearFecha(this.approvedData),
      recibidoPor: this.obtenerSiglas(this.receivedBy) || '',
      fechaRecepcion: this.formatearFecha(this.receivedData),
      fechaGeneracion: this.formatearFecha(
        new Date().toISOString().split('T')[0],
      ),
      cantidadItems: this.items.length,
    };
  }

  // ========== MÉTODO AUXILIAR PARA FORMATEAR FECHAS ==========
  private formatearFecha(fecha: string): string {
    if (!fecha) return 'No especificada';
    try {
      const fechaObj = new Date(fecha);
      return fechaObj.toLocaleDateString('es-MX', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });
    } catch (error) {
      return fecha;
    }
  }

  private extraerCodigoProyecto(tipo: string, nombreProyecto: string): string {
    if (!tipo || !nombreProyecto) return '';

    const match = nombreProyecto.match(/(\d{2,})/);
    const codigo = match ? match[1] : '';
    return codigo ? `${tipo}${codigo}` : tipo;
  }

  // ========== MÉTODOS DE UTILIDAD ==========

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
    this.autorizadorGuardado = false;
    this.esFijo = false;
    this.esVariable = false;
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
    esDocumentoCargado: boolean = false,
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
                'success',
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
        'error',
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
          'documentInput',
        ) as HTMLInputElement;
        if (fileInput) fileInput.value = '';
      };
    }
  }

  eliminarPDF(index: number): void {
    this.pdfs = [];
  }

  getMinDate(): string {
    const today = new Date();
    const pastDate = new Date(today);
    pastDate.setDate(today.getDate() - 15);
    return pastDate.toISOString().split('T')[0];
  }

  formValidoParaWord(): boolean {
    return !!(
      this.requisitionNumber &&
      this.requiredDate &&
      this.items.length > 0
    );
  }

  /**
   * Guarda solo las observaciones sin validar toda la requisición
   */
  guardarObservaciones(): void {
    if (!this.selectedRequisicion) {
      Swal.fire(
        'Advertencia',
        'No hay una requisición seleccionada',
        'warning',
      );
      return;
    }

    if (!this.observaciones.trim()) {
      Swal.fire({
        title: '¿Guardar observaciones vacías?',
        text: 'Las observaciones están vacías. ¿Desea guardar de todas formas?',
        icon: 'question',
        showCancelButton: true,
        confirmButtonText: 'Sí, guardar',
        cancelButtonText: 'Cancelar',
      }).then((result) => {
        if (result.isConfirmed) {
          this.ejecutarGuardadoObservaciones();
        }
      });
      return;
    }

    this.ejecutarGuardadoObservaciones();
  }

  private ejecutarGuardadoObservaciones(): void {
    this.guardandoObservaciones = true;
    this.spinner.show();

    const req = {
      bd: this.database,
      action: 'update',
      table: 'requisition',
      opts: {
        attributes: {
          observations: this.observaciones,
          date_modified: new Date().toISOString().split('T')[0],
        },
        where: {
          requisitionnumber: this.requisitionNumber,
        },
      },
    };

    this.apiService.postPO(req).subscribe({
      next: (response) => {
        this.guardandoObservaciones = false;
        this.spinner.hide();

        // Actualizar la requisición localmente
        if (this.selectedRequisicion) {
          this.selectedRequisicion.observations = this.observaciones;
        }

        Swal.fire({
          title: '¡Guardado!',
          text: 'Las observaciones se han guardado correctamente.',
          icon: 'success',
          timer: 2000,
          showConfirmButton: false,
          toast: true,
          position: 'top-end',
        });
      },
      error: (err) => {
        console.error('Error al guardar observaciones:', err);
        this.guardandoObservaciones = false;
        this.spinner.hide();

        Swal.fire('Error', 'No se pudieron guardar las observaciones', 'error');
      },
    });
  }

  onAutorizadoChange(nombreAutorizador: string): void {
    if (this.autorizacionEnProceso) {
      Swal.fire({
        title: 'No se puede modificar',
        text: 'Esta requisición tiene una autorización en proceso. No se puede cambiar el autorizador.',
        icon: 'warning',
        confirmButtonText: 'Entendido',
      });
      return;
    }

    this.approvedBy = nombreAutorizador;

    this.autorizadorGuardado = true;

    if (this.cargaInicial) {
      return;
    }

    // Verificar si es un autorizador conocido y preguntar por correo
    const autorizadorInfo = this.autorizadoresMap[nombreAutorizador];
    if (autorizadorInfo) {
      this.registrarAutorizacionEnDB();
      this.preguntarEnviarCorreoAutorizacion(
        autorizadorInfo,
        nombreAutorizador,
      );
    }
  }

  private preguntarEnviarCorreoAutorizacion(
    autorizadorInfo: any,
    nombreAutorizador: string,
  ): void {
    Swal.fire({
      title: '¿Enviar correo de autorización?',
      html: `
      <div class="text-start">
        <p>¿Desea enviar un correo a <strong>${nombreAutorizador}</strong> para solicitar la autorización de esta requisición?</p>
      </div>
    `,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Sí, enviar correo',
      cancelButtonText: 'No, se autorizó en papel',
      confirmButtonColor: '#0d6efd',
      cancelButtonColor: '#6c757d',
    }).then((result) => {
      if (result.isConfirmed) {
        this.enviarCorreoAutorizacion(autorizadorInfo, nombreAutorizador);
      }
    });
  }

  private enviarCorreoAutorizacion(
    autorizadorInfo: any,
    nombreAutorizador: string,
  ): void {
    this.verificarYActualizarRegistroAutorizacion(
      autorizadorInfo,
      nombreAutorizador,
    );
    const cuerpoCorreo = this.generarCuerpoCorreoAutorizacion(
      autorizadorInfo,
      nombreAutorizador,
    );

    const mailData = {
      from: 'notificacion_sistemas@hvtest.com.mx',
      name: 'HV Notificación de Autorización',
      subject: `Solicitud de Autorización - Requisición ${this.requisitionNumber}`,
      body: cuerpoCorreo,
      correos: [
        {
          email: autorizadorInfo.email,
          name: nombreAutorizador,
        },
      ],
    };

    console.log('Enviando correo de autorización:', mailData);

    this.http
      .post(Global.URLRequisicion + 'mailAutorizar.php', mailData)
      .subscribe({
        next: (response: any) => {
          console.log('Correo de autorización enviado exitosamente:', response);
          Swal.fire({
            title: 'Correo enviado',
            text: `Se ha enviado la solicitud de autorización a ${nombreAutorizador}`,
            icon: 'success',
            timer: 3000,
            showConfirmButton: false,
          });
        },
        error: (err) => {
          console.error('Error al enviar correo de autorización:', err);
          Swal.fire(
            'Error',
            'No se pudo enviar el correo de autorización',
            'error',
          );
        },
      });
  }

  private generarCuerpoCorreoAutorizacion(
    autorizadorInfo: any,
    nombreAutorizador: string,
  ): string {
    const urlBase = window.location.host.includes('192.168.1')
      ? 'http://192.168.1.200:81'
      : 'http://26.110.177.38:81';

    const enlaceAutorizacion = `${urlBase}/control-gastos/auth-requisicion?id=${autorizadorInfo.id}`;

    return `
  <!DOCTYPE html>
  <html lang="es">
  <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Solicitud de Autorización</title>
      <style>
          body {
              font-family: Arial, sans-serif;
              margin: 0;
              padding: 0;
              background-color: #f5f5f5;
          }
          .container {
              background-color: #ffffff;
              color: #333333;
              border-radius: 8px;
              padding: 25px;
              box-shadow: 0 2px 10px rgba(0, 0, 0, 0.1);
              width: 100%;
              max-width: 650px;
              margin: 30px auto;
          }
          .header {
              background-color: #ffffff;
              color: #000000;
              padding: 20px;
              border-radius: 5px;
              margin-bottom: 25px;
          }
          .btn-primary {
              color: black;
              padding: 12px 25px;
              text-decoration: none;
              border-radius: 5px;
              display: inline-block;
              font-weight: bold;
              margin: 15px 0;
          }
          .details {
              background-color: #f8f9fa;
              padding: 15px;
              border-radius: 5px;
              margin: 15px 0;
              border: 1px solid #dee2e6;
          }
          .footer {
              margin-top: 25px;
              padding-top: 15px;
              border-top: 1px solid #dee2e6;
              font-size: 0.9em;
              color: #6c757d;
          }
      </style>
  </head>
  <body>
      <div class="container">
          <div class="header">
              <h2>📋 Solicitud de Autorización de Requisición</h2>
              <p><strong>Fecha de solicitud:</strong> ${new Date().toLocaleDateString('es-MX')}</p>
          </div>
          
          <p>Estimado(a) <strong>${nombreAutorizador}</strong>,</p>
          
          <p>Se le ha solicitado que autorice la siguiente requisición:</p>
          
          <div class="details">
              <h4>Detalles de la Requisición:</h4>
              <p><strong>Número de Requisición:</strong> ${this.requisitionNumber}</p>
              <p><strong>Solicitante:</strong> ${this.userDB[0]?.first_name || 'Usuario'} ${this.userDB[0]?.last_name || ''}</p>
              <p><strong>Fecha requerida:</strong> ${this.formatearFecha(this.requiredDate)}</p>
              <p><strong>Total estimado:</strong> ${this.calcularTotal()}</p>
          </div>
          
          <p>Para revisar y autorizar esta requisición, por favor haga clic en el siguiente enlace:</p>
          
          <div style="text-align: center; margin: 25px 0;">
              <a href="${enlaceAutorizacion}" class="btn-primary">
                  🔗 Ir a Autorizar Requisición
              </a>
          </div>
          
          <p>O copie y pegue el siguiente enlace en su navegador:</p>
          <div style="background-color: #f1f3f4; padding: 10px; border-radius: 4px; word-break: break-all;">
              ${enlaceAutorizacion}
          </div>
          
          <div class="footer">
              <p><strong>Nota:</strong> Este es un mensaje automático del Sistema de Control de Gastos.</p>
              <p>Por favor, no responda a este correo. Si tiene alguna duda, contacte al departamento correspondiente.</p>
          </div>
      </div>
  </body>
  </html>
  `;
  }

  // En la sección de propiedades del componente, agrega:
  private registrarAutorizacionEnDB(): void {
    if (!this.selectedRequisicion || !this.approvedBy) {
      return;
    }

    // Obtener información del autorizador seleccionado
    const autorizadorInfo = this.autorizadoresMap[this.approvedBy];

    if (!autorizadorInfo) {
      console.warn(
        'No se encontró información del autorizador:',
        this.approvedBy,
      );
      return;
    }

    const fechaActual = new Date().toISOString().split('T')[0];

    const autorizacionData = {
      bd: this.database,
      action: 'create',
      table: 'requisicion_autorizaciones',
      opts: {
        attributes: {
          requisicion_id: this.requisitionNumber,
          solicitante_id: this.idUser,
          autorizador_id: autorizadorInfo.id,
          nombre_autorizador: this.approvedBy,
          fecha_peticion: fechaActual,
        },
      },
    };

    this.apiService.postPO(autorizacionData).subscribe({
      next: (response: any) => {
        console.log('Registro de autorización creado:', response);

        // Opcional: Mostrar notificación
        // Swal.fire({
        //   title: 'Solicitud enviada',
        //   text: `Se ha registrado la solicitud de autorización para ${this.approvedBy}`,
        //   icon: 'success',
        //   timer: 2000,
        //   showConfirmButton: false,
        //   toast: true,
        //   position: 'top-end',
        // });
      },
      error: (err) => {
        console.error('Error al registrar autorización:', err);
        // No mostramos error al usuario para no interrumpir el flujo
      },
    });
  }

  private verificarYActualizarRegistroAutorizacion(
    autorizadorInfo: any,
    nombreAutorizador: string,
  ): void {
    const fechaActual = new Date().toISOString().split('T')[0];

    // Primero, buscar si ya existe un registro para esta combinación
    const reqBuscar = {
      bd: this.database,
      action: 'get',
      table: 'requisicion_autorizaciones',
      opts: {
        where: {
          requisicion_id: this.requisitionNumber,
          autorizador_id: autorizadorInfo.id,
        },
      },
    };

    this.apiService.postPO(reqBuscar).subscribe({
      next: (res: any) => {
        if (res.result && res.result.length > 0) {
          // Ya existe un registro, actualizar la fecha de petición
          const registroId = res.result[0].id;
          this.actualizarRegistroAutorizacion(registroId, fechaActual);
        } else {
          // Crear nuevo registro
          this.crearNuevoRegistroAutorizacion(
            autorizadorInfo,
            fechaActual,
            nombreAutorizador,
          );
        }
      },
      error: (err) => {
        console.error('Error al buscar registro de autorización:', err);
        // Crear nuevo registro como fallback
        this.crearNuevoRegistroAutorizacion(
          autorizadorInfo,
          fechaActual,
          nombreAutorizador,
        );
      },
    });
  }

  private crearNuevoRegistroAutorizacion(
    autorizadorInfo: any,
    fechaActual: string,
    nombreAutorizador: string,
  ): void {
    const autorizacionData = {
      bd: this.database,
      action: 'create',
      table: 'requisicion_autorizaciones',
      opts: {
        attributes: {
          requisicion_id: this.requisitionNumber,
          solicitante_id: this.idUser,
          autorizador_id: autorizadorInfo.id,
          nombre_autorizador: nombreAutorizador,
          fecha_peticion: fechaActual,
        },
      },
    };

    this.apiService.postPO(autorizacionData).subscribe({
      next: (response: any) => {
        console.log('Nuevo registro de autorización creado:', response);
      },
      error: (err) => {
        console.error('Error al crear registro de autorización:', err);
      },
    });
  }

  private actualizarRegistroAutorizacion(
    registroId: number,
    fechaActual: string,
  ): void {
    const reqActualizar = {
      bd: this.database,
      action: 'update',
      table: 'requisicion_autorizaciones',
      opts: {
        attributes: {
          fecha_peticion: fechaActual,
          updated_at: fechaActual,
        },
        where: {
          id: registroId,
        },
      },
    };

    this.apiService.postPO(reqActualizar).subscribe({
      next: (response: any) => {
        console.log('Registro de autorización actualizado:', response);
      },
      error: (err) => {
        console.error('Error al actualizar registro de autorización:', err);
      },
    });
  }

  // Agrega este método en la sección de métodos de utilidad (alrededor de la línea donde están otros métodos auxiliares)
  private obtenerSiglas(nombreCompleto: string): string {
    if (!nombreCompleto) return '';

    // Eliminar títulos como "ING.", "ARQ.", "LIC.", etc.
    const sinTitulos = nombreCompleto
      .replace(/\b(ING\.|ARQ\.|LIC\.|MTRO\.|DR\.|DRA\.|CP\.|M\.|C\.)\s*/gi, '')
      .trim();

    // Separar por espacios y tomar la primera letra de cada palabra
    const palabras = sinTitulos.split(/\s+/);

    // Tomar máximo 3 letras (para nombres como "Jose Daniel Ortiz Guardian" sería "JDO")
    const siglas = palabras
      .slice(0, 4) // Limitar a 4 palabras máximo
      .map((palabra) => palabra.charAt(0).toUpperCase())
      .join('');

    return siglas;
  }

  guardarEdicion(): void {
    if (!this.selectedRequisicion) {
      Swal.fire(
        'Advertencia',
        'No hay una requisición seleccionada',
        'warning',
      );
      return;
    }

    if (this.selectedRequisicion.validated === 1) {
      Swal.fire(
        'No permitido',
        'La requisición ya está validada y no se puede editar.',
        'error',
      );
      return;
    }

    this.spinner.show();

    const attributes: any = {
      requireddate: this.requiredDate,
      fijo: this.esFijo ? 1 : 0,
      variable: this.esVariable ? 1 : 0,
      observations: this.observaciones,
      stage: this.stage,
    };

    if (this.receivedBy && this.receivedBy.trim() !== '') {
      attributes.receivedby = this.receivedBy;
    }

    if (this.receivedData && this.receivedData.trim() !== '') {
      attributes.receiveddate = this.receivedData;
    }

    const req = {
      bd: this.database,
      action: 'update',
      table: 'requisition',
      opts: {
        attributes: attributes,
        where: {
          name: this.requisitionNumber,
        },
      },
    };

    // console.log('Guardando edición de requisición:', req);

    this.apiService.postPO(req).subscribe({
      next: (response) => {
        // console.log('Respuesta del servidor:', response);
        this.spinner.hide();

        this.selectedRequisicion.requireddate = this.requiredDate;
        this.selectedRequisicion.fijo = this.esFijo ? 1 : 0;
        this.selectedRequisicion.variable = this.esVariable ? 1 : 0;
        if (this.receivedBy)
          this.selectedRequisicion.receivedby = this.receivedBy;
        if (this.receivedData)
          this.selectedRequisicion.receiveddate = this.receivedData;
        this.selectedRequisicion.observations = this.observaciones;
        this.selectedRequisicion.stage = this.stage;

        Swal.fire({
          title: '¡Guardado!',
          text: 'Los cambios se han guardado correctamente.',
          icon: 'success',
          timer: 2000,
          showConfirmButton: false,
          toast: true,
          position: 'top-end',
        });
      },
      error: (err) => {
        console.error('Error al guardar edición:', err);
        this.spinner.hide();
        Swal.fire('Error', 'No se pudieron guardar los cambios', 'error');
      },
    });
  }
}
