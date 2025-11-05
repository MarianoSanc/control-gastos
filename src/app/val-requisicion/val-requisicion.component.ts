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

  isViatico: boolean = false;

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
    this.cargarRequisicionesDisponibles();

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

        this.isAuthorized =
          !!this.userDB.length &&
          (this.userDB[0]?.type === 'admin' ||
            this.teamUserDB.some((e) => e.team_id === '5f38176ddf269bb93') ||
            usuariosEspecificos.includes(this.idUser));

        this.checkAccess();

        this.spinner.hide();
      });
    });
  }

  checkAccess(): void {
    if (!this.isAuthorized) {
      alert('Acceso Denegado: No tienes permiso para acceder a esta página.');

      window.location.href = URL + 'CRM/#';

      return;
    } else {
      alert(
        'Acceso correcto. Bienvenid@ ' +
          this.userDB[0].first_name +
          ' ' +
          this.userDB[0].last_name
      );
    }
  }

  toggleViatico(): void {
    this.isViatico = !this.isViatico;
    this.resetearFormulario();
    this.cargarRequisicionesDisponibles();
  }

  private cargarRequisicionesDisponibles(): void {
    const req = {
      bd: this.database,
      action: 'get',
      table: 'requisition',
      opts: {
        where: {
          validated: 0,
          finalizado: 1,
        },
      },
    };
    this.apiService.postPO(req).subscribe((res: any) => {
      this.requisicionesDisponibles = (res.result || []).filter((req: any) => {
        const number = req.requisitionnumber || '';
        return this.isViatico
          ? number.startsWith('VTC')
          : number.startsWith('RQ');
      });
    });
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

    // Asignar datos principales según el tipo
    if (this.isViatico) {
      this.viaticoNumber = this.selectedRequisicion.requisitionnumber;
      this.requiredDate = this.selectedRequisicion.requireddate;
      this.numeroPersonas = this.selectedRequisicion.numeropersonas;
      this.numeroDias = this.selectedRequisicion.numerodias;
      this.viaticoPresupuesto = this.selectedRequisicion.presupuesto;
      this.viaticoTipoProyecto = this.selectedRequisicion.tipoproyecto;
      this.viaticoSolicitante = this.selectedRequisicion.solicitadopor;

      // Establecer solicitante seleccionado
      this.viaticoSolicitanteSelected = this.usuarios.filter(
        (u) => u.fullName === this.selectedRequisicion.solicitadopor
      );

      // Establecer proyecto seleccionado según el tipo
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

    // Cargar items
    this.cargarItems();
    if (!this.isViatico) {
      this.cargarDocumentos();
    }
    this.cargarTodosLosDocumentos();
  }

  private cargarTodosLosDocumentos(): void {
    // Limpiar documentos cargados previos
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

        // Organizar documentos por número de ítem
        todosDocumentos.forEach((doc: any) => {
          const fileName = doc.file_name || '';

          // Extraer el número de ítem del nombre del archivo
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
                confirmed: !!item.price_final && item.price_final > 0,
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
                confirmed: !!item.price_final && item.price_final > 0,
              };
            }
          }) || [];

        // Verificar estado de confirmación
        this.verificarTodosItemsConfirmados();

        // Cargar documentos para cada ítem
        if (!this.isViatico) {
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
          // Buscar el documento que tenga el nombre igual al número de requisición
          const docPrincipal = res.result.find((doc: any) => {
            const fileName = doc.file_name || '';
            // Verificar si el nombre del archivo es exactamente el número de requisición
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
            // Si no encuentra el documento con el nombre exacto, no mostrar ningún documento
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

  // Métodos para items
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

  onItemFilesSelected(event: any): void {
    const files: FileList = event.target.files;
    const allowedTypes = [
      'application/pdf',
      'image/jpeg',
      'image/png',
      'image/jpg',
    ];

    if (files && files.length > 0) {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (allowedTypes.includes(file.type)) {
          this.selectedItemFiles.push(file);
        } else {
          Swal.fire(
            'Error',
            `El archivo ${file.name} no es un PDF o imagen válido`,
            'error'
          );
        }
      }
    }
  }

  // Método para agregar documentos al ítem (múltiples archivos)
  agregarDocumentosItem(): void {
    if (this.selectedItemFiles.length > 0 && this.selectedItem) {
      const itemIndex = this.selectedItem.item;
      const tipoDocumento = this.editedItem.tipoDocumento || 'Otro';
      const requisicionId = this.isViatico
        ? this.selectedRequisicion.requisitionnumber
        : this.requisitionNumber;

      if (!this.itemDocumentos[itemIndex]) {
        this.itemDocumentos[itemIndex] = [];
      }

      this.selectedItemFiles.forEach((file) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = () => {
          const documentosDelMismoTipo = this.itemDocumentos[itemIndex].filter(
            (doc) => doc.tipoDocumento === tipoDocumento
          );

          const documentosCargadosDelMismoTipo = (
            this.documentosCargados[itemIndex] || []
          ).filter((doc) => {
            const info = this.extraerInfoDocumento(
              doc.file_id || doc.file_name
            );
            return info.tipo === tipoDocumento;
          });

          const numeroSecuencial =
            documentosDelMismoTipo.length +
            documentosCargadosDelMismoTipo.length +
            1;

          const fileId = `${tipoDocumento}_${numeroSecuencial}_${itemIndex}_${requisicionId}`;

          const fileName = file.name;

          this.itemDocumentos[itemIndex].push({
            name: fileName,
            fileId: fileId,
            file: file,
            url: reader.result as string,
            tipoDocumento: tipoDocumento,
          });

          // Ordenar documentos: primero Facturas, luego Otros
          this.itemDocumentos[itemIndex].sort((a: any, b: any) => {
            if (a.tipoDocumento === 'Factura' && b.tipoDocumento !== 'Factura')
              return -1;
            if (a.tipoDocumento !== 'Factura' && b.tipoDocumento === 'Factura')
              return 1;
            return 0;
          });
        };
      });

      this.selectedItemFiles = [];
    }
  }

  // Método auxiliar para extraer información del nombre del archivo
  private extraerInfoDocumento(fileNameOrId: string): {
    tipo: string;
    numeroSecuencial: number;
    item: number;
    requisicion: string;
  } {
    const patternFileId = /^([^_]+)_(\d+)_(\d+)_([^\.]+)$/;
    const matchesFileId = fileNameOrId.match(patternFileId);

    if (matchesFileId) {
      return {
        tipo: matchesFileId[1],
        numeroSecuencial: parseInt(matchesFileId[2]),
        item: parseInt(matchesFileId[3]),
        requisicion: matchesFileId[4],
      };
    }

    // Luego intentar con el formato antiguo de nombre de archivo
    const patternOld = /^([^_]+)_(\d+)_(\d+)_([^\.]+)\.[^\.]+$/;
    const matchesOld = fileNameOrId.match(patternOld);

    if (matchesOld) {
      return {
        tipo: matchesOld[1],
        numeroSecuencial: parseInt(matchesOld[2]),
        item: parseInt(matchesOld[3]),
        requisicion: matchesOld[4],
      };
    }

    // Si el formato no coincide, devolver valores por defecto
    return { tipo: 'Otro', numeroSecuencial: 0, item: 0, requisicion: '' };
  }

  confirmarItem(): void {
    if (!this.selectedItem) return;

    // Verificar que al menos haya un documento (ya sea cargado o nuevo)
    const documentosCargados =
      this.documentosCargados[this.selectedItem.item] || [];
    const documentosNuevos = this.itemDocumentos[this.selectedItem.item] || [];

    if (documentosCargados.length === 0 && documentosNuevos.length === 0) {
      Swal.fire(
        'Advertencia',
        'Debe adjuntar al menos un documento para el ítem',
        'warning'
      );
      return;
    }

    this.selectedItem.qtyFinal = this.editedItem.qtyFinal;
    this.selectedItem.priceFinal = this.editedItem.priceFinal;
    this.selectedItem.observaciones = this.editedItem.observaciones;
    this.selectedItem.tipoDocumento = this.editedItem.tipoDocumento;
    this.selectedItem.confirmed = true; // Marcar como confirmado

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

    // Verificar si todos los ítems están confirmados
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
    this.selectedItem = item;
    this.editedItem = {
      ...item,
      qtyFinal: item.qtyFinal || item.qty,
      priceFinal: item.priceFinal || item.estimatedPrice,
      observaciones: item.observaciones || '',
      tipoDocumento: item.tipoDocumento || '',
    };

    if (this.isViatico && item.description.startsWith('Otro/')) {
      this.editedItem.description = 'Otro';
      this.otroGastoSeleccionadoEdit = true;
      this.otroGastoDescripcionEdit = item.description.replace('Otro/', '');
    } else {
      this.otroGastoSeleccionadoEdit = false;
      this.otroGastoDescripcionEdit = '';
    }

    // Inicializar array de documentos para este ítem si no existe
    if (!this.itemDocumentos[item.item]) {
      this.itemDocumentos[item.item] = [];
    }

    this.selectedItemFiles = [];

    // Cargar documentos existentes para este ítem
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

  // Métodos para documentos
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

  // Métodos de cálculo y validación
  calcularTotal(): number {
    return this.items.reduce((sum, item) => sum + (item.total || 0), 0);
  }

  calcularTotalFinal(): number {
    if (this.isViatico) {
      // Para viáticos, sumar priceFinal de cada item (no hay cantidad)
      return this.items.reduce(
        (sum, item) => sum + (item.priceFinal || item.estimatedPrice || 0),
        0
      );
    } else {
      // Para requisiciones, sumar qtyFinal * priceFinal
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

  // Agregar este método en la clase ValRequisicionComponent
  private verificarDocumentosPorItem(): boolean {
    if (this.items.length === 0) return false;

    // Verificar cada ítem
    for (const item of this.items) {
      const itemNumber = item.item;

      // Documentos ya cargados en el sistema (ya subidos anteriormente)
      const documentosCargados = this.documentosCargados[itemNumber] || [];

      // Documentos nuevos (aún no guardados)
      const documentosNuevos = this.itemDocumentos[itemNumber] || [];

      // Total de documentos para este ítem
      const totalDocumentos =
        documentosCargados.length + documentosNuevos.length;

      if (totalDocumentos === 0) {
        return false; // Ítem sin documentos
      }
    }

    return true; // Todos los ítems tienen al menos un documento
  }

  formValido(): boolean {
    // Validaciones comunes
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
      const tieneDocumentoPrincipal = this.pdfs.length > 0;

      return (
        validacionesComunes &&
        tieneDocumentoPrincipal &&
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

  // Método principal para guardar cambios
  onSubmit(): void {
    this.formSubmitted = true;

    if (!this.formValido()) {
      let mensaje = 'Por favor complete todos los campos requeridos';

      if (this.isViatico) {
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
        if (this.pdfs.length === 0) {
          mensaje = 'Por favor adjunte el documento principal';
        } else if (!this.approvedBy) {
          mensaje = 'Por favor seleccione quien autorizó';
        } else if (!this.receivedBy) {
          mensaje = 'Por favor seleccione quien recibió y verificó';
        }
      }

      Swal.fire('Advertencia', mensaje, 'warning');
      return;
    }

    Swal.fire({
      title: '¿Guardar cambios?',
      text:
        '¿Estás seguro de guardar los cambios en esta ' +
        (this.isViatico ? 'bitácora' : 'requisición') +
        '?',
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Sí, guardar',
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
      if (this.isViatico) {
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

    // 1. Actualizar datos principales de la bitácora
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
    // 1. Marcar items existentes como eliminados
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
        // 2. Crear los nuevos items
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

    // 1. Actualizar datos principales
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
    //console.log('Datos a actualizar:', reqPrincipal);

    this.apiService.postPO(reqPrincipal).subscribe({
      next: (response) => {
        //console.log('Respuesta de actualización:', response);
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
        // 2. Crear los nuevos items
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

  // En el método subirDocumentosItems(), corrige la forma de acceder a los documentos:
  private subirDocumentosItems(requisicionData: any): void {
    const isViatico = !!requisicionData.viatico_number;
    const id = isViatico
      ? requisicionData.viatico_number
      : requisicionData.requisition_number;

    const documentosItems: any[] = [];

    // Recopilar documentos de documentosCargados (ya existen en BD pero necesitan tipo_documento)
    Object.keys(this.documentosCargados).forEach((itemKey) => {
      const itemNumber = parseInt(itemKey);
      this.documentosCargados[itemNumber].forEach((doc) => {
        if (!doc.deleted) {
          documentosItems.push({
            id: doc.id, // Para actualizar existentes
            requisicion_id: id,
            item_number: itemNumber,
            tipo_documento:
              doc.tipo_documento ||
              this.getTipoDocumentoFromFileName(doc.file_name),
            esExistente: true,
          });
        }
      });
    });

    // Recopilar documentos nuevos de itemDocumentos
    Object.keys(this.itemDocumentos).forEach((itemKey) => {
      const itemNumber = parseInt(itemKey);
      this.itemDocumentos[itemNumber].forEach((doc) => {
        if (doc.file) {
          documentosItems.push({
            file: doc.file,
            name: doc.name, // Nombre original
            fileId: doc.fileId, // ID estructurado
            requisicion_id: id,
            item_number: itemNumber,
            tipo: 'item',
            tipo_documento: doc.tipoDocumento,
            esExistente: false,
          });
        }
      });
    });

    if (documentosItems.length === 0) {
      this.mostrarExito();
      return;
    }

    // Primero actualizar documentos existentes
    const documentosExistentes = documentosItems.filter(
      (doc) => doc.esExistente
    );
    const promises: Promise<any>[] = [];

    if (documentosExistentes.length > 0) {
      documentosExistentes.forEach((doc) => {
        const reqUpdate = {
          bd: this.database,
          action: 'update',
          table: 'requisicion_documentos',
          opts: {
            attributes: {
              tipo_documento: doc.tipo_documento,
              deleted: 0,
            },
            where: {
              id: doc.id,
            },
          },
        };

        promises.push(this.apiService.postPO(reqUpdate).toPromise());
      });
    }

    // Luego subir nuevos documentos
    const documentosNuevos = documentosItems.filter(
      (doc) => !doc.esExistente && doc.file
    );
    documentosNuevos.forEach((doc) => {
      const formData = new FormData();
      formData.append('file', doc.file, doc.name); // Nombre original
      formData.append('requisicion_id', doc.requisicion_id);
      formData.append('item_number', doc.item_number.toString());
      formData.append('tipo', doc.tipo);
      formData.append('tipo_documento', doc.tipo_documento);
      formData.append('file_id', doc.fileId); // Agregar file_id

      promises.push(
        this.http
          .post<any>(Global.URLRequisicion + 'uploadFile.php', formData)
          .toPromise()
      );
    });

    Promise.all(promises)
      .then(() => this.mostrarExito())
      .catch((err) => {
        console.error('Error al procesar documentos:', err);
        Swal.fire(
          'Error',
          'No se pudieron procesar algunos documentos',
          'error'
        );
      });
  }

  // Método auxiliar para extraer tipo de documento del nombre de archivo
  private getTipoDocumentoFromFileName(fileNameOrId: string): string {
    if (!fileNameOrId) return 'Otro';

    const info = this.extraerInfoDocumento(fileNameOrId);
    return info.tipo || 'Otro';
  }

  private mostrarExito(): void {
    this.spinner.hide();

    Swal.fire({
      title: '¡Guardado!',
      text: 'Los cambios se han guardado correctamente.',
      icon: 'success',
      confirmButtonText: 'OK',
    }).then(() => {
      // Recargar la página después de que el usuario haga clic en OK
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

    // Limpiar campos específicos de bitácora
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
    const timestamp = new Date().getTime(); // Cache buster
    return `http://${urlDomain}:81/requisiciones/${urlFile}?t=${timestamp}`;
  }

  // Método para eliminar documento de un ítem
  eliminarDocumentoItem(
    itemIndex: number,
    docIndex: number,
    esDocumentoCargado: boolean = false
  ): void {
    if (esDocumentoCargado) {
      // Eliminar documento existente de la base de datos
      const documento = this.documentosCargados[itemIndex][docIndex];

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
          Swal.fire('Éxito', 'Documento eliminado correctamente', 'success');
        },
        error: (err) => {
          console.error('Error al eliminar documento:', err);
          Swal.fire('Error', 'No se pudo eliminar el documento', 'error');
        },
      });
    } else {
      // Eliminar documento nuevo
      if (this.itemDocumentos[itemIndex]) {
        this.itemDocumentos[itemIndex].splice(docIndex, 1);
      }
    }
  }

  // Método para eliminar documento principal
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
