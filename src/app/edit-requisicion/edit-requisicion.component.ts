import { HttpClient } from '@angular/common/http';
import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import Swal from 'sweetalert2';
import { ApiService } from '../api.service';
import { Global } from '../global';
import * as JSZip from 'pizzip';
import * as Docxtemplater from 'docxtemplater';
import { saveAs } from 'file-saver';
import { IDropdownSettings } from 'ng-multiselect-dropdown';

@Component({
  selector: 'app-edit-requisicion',
  templateUrl: './edit-requisicion.component.html',
  styleUrls: ['./edit-requisicion.component.scss'],
})
export class EditRequisicionComponent implements OnInit {
  idUser: any;

  isTesting: boolean = false;
  database: string = this.isTesting ? 'prueba' : 'hvtest2';
  uploadFile: string = this.isTesting ? 'uploadFileTest.php' : 'uploadFile.php';

  requisitionNumber: string = '';
  requisitionName: string = '';
  requiredDate: string = '';

  requisicionesDisponibles: any[] = [];
  selectedRequisicion: any = null;
  originalData: any = null;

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

  selectedItem: any;
  editedItem: any = {};
  hasChanges: boolean = false;

  // Agregar al inicio de la clase
  isViatico: boolean = false;

  // Campos específicos para bitácora
  viaticoNumber: string = '';
  numeroPersonas: number = 0;
  numeroDias: number = 0;
  viaticoSolicitante: string = '';
  viaticoPresupuesto: number = 0;
  viaticoTipoProyecto: string = '';
  viaticoProyectoSelected: any = null;
  viaticoSolicitanteSelected: any[] = [];

  // Campos de validación
  approvedBy: string = '';
  approvedDate: string = '';
  receivedBy: string = '';
  receivedDate: string = '';
  observaciones: string = '';
  selectedFile: File | null = null;
  pdfs: { name: string; file?: File; url?: string; uploaded?: boolean }[] = [];
  formSubmitted: boolean = false;

  selectedItemFiles: File[] = [];
  itemDocumentos: { [key: number]: any[] } = {};

  selectedDocumentType: string = '';

  documentosCargados: { [key: number]: any[] } = {};

  documentoCargadoPrincipal: any = null;

  selectedMainFiles: File[] = [];
  mainDocumentos: any[] = [];

  gastosViaticos: any[] = [];
  otroGastoSeleccionado: boolean = false;
  otroGastoDescripcion: string = '';
  otroGastoSeleccionadoEdit: boolean = false;
  otroGastoDescripcionEdit: string = '';

  nombreDocumentoItem: string = '';

  documentosPendientes: any[] = [];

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

  itemRequesterSelected: any[] = [];

  constructor(
    private apiService: ApiService,
    private http: HttpClient,
    private route: ActivatedRoute
  ) {}

  ngOnInit(): void {
    this.cargarProyectos();
    this.cargarUsuarios();
    this.cargarGastosViaticos();
    this.cargarRequisicionesDisponibles();

    this.route.queryParams.subscribe((params: any) => {
      this.idUser = params['id'];
      //console.log('Valor de id:', this.idUser);
    });
  }

  toggleViatico(): void {
    this.isViatico = !this.isViatico;
    this.resetearFormulario();
    this.limpiarDocumentosItems();
    this.cargarRequisicionesDisponibles();
  }

  private limpiarDocumentosItems(): void {
    this.itemDocumentos = {};
    this.selectedItemFiles = [];
    this.selectedItem = null;
    this.editedItem = {};
  }

  private cargarRequisicionesDisponibles(): void {
    const req = {
      bd: this.database,
      action: 'get',
      table: 'requisition',
      opts: {
        where: {
          validated: 0,
          finalizado: 0,
          created_by_id: this.idUser,
        },
      },
    };

    this.apiService.postPO(req).subscribe((res: any) => {
      this.requisicionesDisponibles = (res.result || []).filter((req: any) => {
        const number = req.name || '';

        const cumplePrefijo = this.isViatico
          ? number.startsWith('VTC')
          : number.startsWith('RQ');

        return cumplePrefijo;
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

  private cumpleLimiteTiempo(fechaCreacion: string): boolean {
    if (!fechaCreacion) return false;

    const fechaCreacionDate = new Date(fechaCreacion);
    const hoy = new Date();
    const diasDiferencia = this.calcularDiasDiferencia(fechaCreacionDate, hoy);

    if (this.isViatico) {
      return diasDiferencia <= 30;
    } else {
      return diasDiferencia <= 5;
    }
  }

  private calcularDiasDiferencia(fecha1: Date, fecha2: Date): number {
    const unDia = 24 * 60 * 60 * 1000;
    const diferenciaMs = Math.abs(fecha2.getTime() - fecha1.getTime());
    return Math.floor(diferenciaMs / unDia);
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
    this.checkForChanges();
  }

  onRequisicionSeleccionada(): void {
    if (!this.selectedRequisicion) {
      this.requisitionNumber = '';
      this.requisitionName = '';
      this.requiredDate = '';
      this.items = [];
      this.originalData = null;
      this.documentosCargados = {};
      this.hasChanges = false;
      this.actualizarEstadoCompletado();
      return;
    }

    this.originalData = {
      requiredDate: this.selectedRequisicion.requireddate || '',
      items: [],
      viaticoData: this.isViatico
        ? {
            numeroPersonas: this.selectedRequisicion.numeropersonas || 0,
            numeroDias: this.selectedRequisicion.numerodias || 0,
            solicitadoPor: this.selectedRequisicion.solicitadopor || '',
            presupuesto: this.selectedRequisicion.presupuesto || 0,
            tipoProyecto: this.selectedRequisicion.tipoproyecto || '',
            proyecto: this.selectedRequisicion.proyecto || '',
          }
        : null,
      validationData: !this.isViatico
        ? {
            approvedBy: this.selectedRequisicion.approvedby || '',
            approvedDate: this.selectedRequisicion.approveddate || '',
            receivedBy: this.selectedRequisicion.receivedby || '',
            receivedDate: this.selectedRequisicion.receiveddate || '',
            observaciones: this.selectedRequisicion.observations || '',
            hasDocument: !!this.selectedRequisicion.hasDocument,
          }
        : null,
    };

    this.requisitionName = this.selectedRequisicion.requisitionname || '';

    if (this.isViatico) {
      this.viaticoNumber =
        this.selectedRequisicion.viaticonumber ||
        this.selectedRequisicion.requisitionnumber;
      this.requiredDate = this.selectedRequisicion.requireddate || '';
      this.numeroPersonas = this.selectedRequisicion.numeropersonas || 0;
      this.numeroDias = this.selectedRequisicion.numerodias || 0;
      this.viaticoPresupuesto = this.selectedRequisicion.presupuesto || 0;
      this.viaticoTipoProyecto = this.selectedRequisicion.tipoproyecto || '';
      this.viaticoSolicitante = this.selectedRequisicion.solicitadopor || '';

      this.viaticoSolicitanteSelected = this.usuarios.filter(
        (u) => u.fullName === this.selectedRequisicion.solicitadopor
      );

      if (this.viaticoTipoProyecto) {
        this.setSelectedProyectoForViatico();
      }
    } else {
      this.requisitionNumber = this.selectedRequisicion.requisitionnumber;
      this.requiredDate = this.selectedRequisicion.requireddate;
      this.approvedBy = this.selectedRequisicion.approvedby || '';
      this.approvedDate = this.selectedRequisicion.approveddate || '';
      this.receivedBy = this.selectedRequisicion.receivedby || '';
      this.receivedDate = this.selectedRequisicion.receiveddate || '';
      this.observaciones = this.selectedRequisicion.observations || '';
      this.cargarDocumentos();
    }

    this.cargarItems().then(() => {
      this.originalData.items = JSON.parse(JSON.stringify(this.items));

      this.cargarDocumentosDeTodosLosItems().then(() => {
        this.checkForChanges();
      });
    });
  }

  private cargarTodosLosDocumentos(): void {
    this.documentosCargados = {};

    if (!this.selectedRequisicion) return;

    const requisicionId = this.isViatico
      ? this.viaticoNumber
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

        this.checkForChanges();
      },
      error: (err) => {
        console.error('Error al cargar documentos:', err);
        this.documentosCargados = {};
        this.checkForChanges();
      },
    });
  }

  private actualizarEstadoCompletado(): void {
    setTimeout(() => {
      this.checkForChanges();

      // console.log('Estado de completado actualizado:', {
      //   itemsCount: this.items.length,
      //   documentosCargados: this.documentosCargados,
      //   formValidoParaCompletar: this.formValidoParaCompletar(),
      // });
    }, 100);
  }

  private setSelectedProyectoForViatico(): void {
    const proyectoName = this.selectedRequisicion.proyecto;

    if (!proyectoName) {
      this.viaticoProyectoSelected = null;
      return;
    }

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
      default:
        this.viaticoProyectoSelected = null;
    }
  }

  checkForChanges(): void {
    if (!this.selectedRequisicion) {
      this.hasChanges = false;
      return;
    }

    const originalDate = this.isViatico
      ? this.selectedRequisicion.requireddate
      : this.selectedRequisicion.requireddate;

    const dateChanged = this.requiredDate !== originalDate;

    let itemsChanged = false;

    if (
      !this.originalData?.items ||
      this.originalData.items.length !== this.items.length
    ) {
      itemsChanged = true;
    } else {
      itemsChanged = this.items.some((item, index) => {
        const originalItem = this.originalData.items[index];
        if (!originalItem) return true;

        return (
          item.description !== originalItem.description ||
          item.qty !== originalItem.qty ||
          item.unit !== originalItem.unit ||
          item.requester !== originalItem.requester ||
          item.tipoProyecto !== originalItem.tipoProyecto ||
          item.projectName !== originalItem.projectName ||
          item.estimatedPrice !== originalItem.estimatedPrice ||
          item.total !== originalItem.total
        );
      });
    }

    const documentosChanged = this.hayDocumentosNuevosEnItems();

    let viaticoFieldsChanged = false;
    if (this.isViatico) {
      const originalViaticoData = {
        numeroPersonas: this.selectedRequisicion.numeropersonas || 0,
        numeroDias: this.selectedRequisicion.numerodias || 0,
        solicitadoPor: this.selectedRequisicion.solicitadopor || '',
        presupuesto: this.selectedRequisicion.presupuesto || 0,
        tipoProyecto: this.selectedRequisicion.tipoproyecto || '',
        proyecto: this.selectedRequisicion.proyecto || '',
      };

      const proyectoActual =
        this.viaticoProyectoSelected && this.viaticoProyectoSelected.length > 0
          ? this.viaticoProyectoSelected[0]?.name ||
            this.viaticoProyectoSelected[0]?.nombre ||
            ''
          : '';

      viaticoFieldsChanged =
        this.numeroPersonas !== originalViaticoData.numeroPersonas ||
        this.numeroDias !== originalViaticoData.numeroDias ||
        this.viaticoPresupuesto !== originalViaticoData.presupuesto ||
        this.viaticoTipoProyecto !== originalViaticoData.tipoProyecto ||
        proyectoActual !== originalViaticoData.proyecto ||
        this.viaticoSolicitante !== originalViaticoData.solicitadoPor;
    }

    let validationFieldsChanged = false;
    if (!this.isViatico) {
      validationFieldsChanged =
        this.approvedBy !== (this.selectedRequisicion.approvedby || '') ||
        this.approvedDate !== (this.selectedRequisicion.approveddate || '') ||
        this.receivedBy !== (this.selectedRequisicion.receivedby || '') ||
        this.receivedDate !== (this.selectedRequisicion.receiveddate || '') ||
        this.observaciones !== (this.selectedRequisicion.observations || '') ||
        this.pdfs.length !== (this.selectedRequisicion.hasDocument ? 1 : 0);
    }

    this.hasChanges =
      dateChanged ||
      itemsChanged ||
      documentosChanged ||
      viaticoFieldsChanged ||
      validationFieldsChanged;

    console.log('Estado de cambios:', {
      dateChanged,
      itemsChanged,
      documentosChanged,
      viaticoFieldsChanged,
      validationFieldsChanged,
      hasChanges: this.hasChanges,
      originalData: this.originalData,
      currentData: {
        requiredDate: this.requiredDate,
        itemsCount: this.items.length,
        viaticoData: this.isViatico
          ? {
              numeroPersonas: this.numeroPersonas,
              numeroDias: this.numeroDias,
              presupuesto: this.viaticoPresupuesto,
              tipoProyecto: this.viaticoTipoProyecto,
              solicitadoPor: this.viaticoSolicitante,
            }
          : null,
        validationData: !this.isViatico
          ? {
              approvedBy: this.approvedBy,
              approvedDate: this.approvedDate,
              receivedBy: this.receivedBy,
              receivedDate: this.receivedDate,
              observaciones: this.observaciones,
            }
          : null,
      },
    });
  }

  private normalizeItem(item: any): any {
    return {
      description: item.description,
      qty: item.qty,
      unit: item.unit,
      requester: item.requester,
      tipoProyecto: item.tipoProyecto,
      projectName: item.projectName,
      estimatedPrice: item.estimatedPrice,
      total: item.total,
    };
  }

  private hayDocumentosNuevosEnItems(): boolean {
    for (const key in this.itemDocumentos) {
      if (this.itemDocumentos[key] && this.itemDocumentos[key].length > 0) {
        return true;
      }
    }
    return false;
  }

  private cargarItems(): Promise<void> {
    return new Promise((resolve, reject) => {
      const reqItems = {
        bd: this.database,
        action: 'get',
        table: 'requisicion_items',
        opts: {
          where: {
            requisicion_id: this.isViatico
              ? this.viaticoNumber
              : this.requisitionNumber,
            deleted: 0,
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
                  total: Number(item.total),
                };
              } else {
                return {
                  item: Number(item.item_number),
                  description: item.description,
                  qty: Number(item.quantity),
                  unit: item.unit,
                  requester: item.requester,
                  tipoProyecto: this.determinarTipoProyecto(item.project_name),
                  projectName: item.project_name,
                  estimatedPrice: Number(item.estimated_price),
                  total: Number(item.total),
                };
              }
            }) || [];
          resolve();
        },
        error: (err) => {
          console.error('Error al cargar items:', err);
          Swal.fire('Error', 'No se pudieron cargar los items', 'error');
          reject(err);
        },
      });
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

  private cargarProyectos(): void {
    // PH
    const reqPH = {
      bd: this.database,
      action: 'get',
      table: 'opportunity',
      opts: {},
    };
    this.apiService.postPO(reqPH).subscribe((res: any) => {
      this.proyectosPH = res.result || [];
    });

    // PC
    const reqPC = {
      bd: this.database,
      action: 'get',
      table: 'opportunity_calpro',
      opts: {},
    };
    this.apiService.postPO(reqPC).subscribe((res: any) => {
      this.proyectosPC = res.result || [];
    });

    // PO
    const reqPO = {
      bd: this.database,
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
        total: this.estimatedPrice,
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
        unit: this.unit,
        requester: this.itemRequester,
        tipoProyecto: this.itemTipoProyecto,
        projectName: itemProject,
        estimatedPrice: this.estimatedPrice,
        total: this.qty * this.estimatedPrice,
      };

      this.items.push(newItem);
    }

    this.limpiarFormItem();
    this.checkForChanges();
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
    this.editedItem = { ...item };
    this.selectedItemFiles = [];

    if (this.isViatico && item.description.startsWith('Otro/')) {
      this.editedItem.description = 'Otro';
      this.otroGastoSeleccionadoEdit = true;
      this.otroGastoDescripcionEdit = item.description.replace('Otro/', '');
    } else {
      this.otroGastoSeleccionadoEdit = false;
      this.otroGastoDescripcionEdit = '';
    }

    this.cargarDocumentosItem(item.item);

    if (!this.itemDocumentos[item.item]) {
      this.itemDocumentos[item.item] = [];
    }

    if (!this.editedItem.tipoDocumento) {
      this.editedItem.tipoDocumento = '';
    }

    this.itemRequesterSelected = this.usuarios.filter(
      (u) => u.fullName === item.requester
    );

    this.itemProyectoPHSeleccionado = null;
    this.itemProyectoPCSeleccionado = null;
    this.itemProyectoPOSeleccionado = null;

    this.itemTipoProyecto = item.tipoProyecto;

    switch (item.tipoProyecto) {
      case 'PH':
        this.itemProyectoPHSeleccionado = this.proyectosPH.filter(
          (p) => p.name === item.projectName || p.nombre === item.projectName
        );
        break;
      case 'PC':
        this.itemProyectoPCSeleccionado = this.proyectosPC.filter(
          (p) => p.name === item.projectName || p.nombre === item.projectName
        );
        break;
      case 'PO':
        this.itemProyectoPOSeleccionado = this.proyectosPO.filter(
          (p) => p.name === item.projectName || p.nombre === item.projectName
        );
        break;
    }
  }

  private cargarDocumentosItem(itemNumber: number): void {
    const requisicionId = this.isViatico
      ? this.viaticoNumber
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

        documentosFiltrados.sort((a: any, b: any) => {
          const tipoA = this.extraerTipoDocumento(a.file_id || a.file_name);
          const tipoB = this.extraerTipoDocumento(b.file_id || b.file_name);

          if (tipoA === 'Factura' && tipoB !== 'Factura') return -1;
          if (tipoA !== 'Factura' && tipoB === 'Factura') return 1;
          return 0;
        });

        this.documentosCargados[itemNumber] = documentosFiltrados;

        this.checkForChanges();
        this.actualizarEstadoCompletado();
      },
      error: (err) => {
        console.error('Error al cargar documentos del ítem:', err);
        this.documentosCargados[itemNumber] = [];
        this.checkForChanges();
        this.actualizarEstadoCompletado();
      },
    });
  }

  private extraerTipoDocumento(fileNameOrId: string): string {
    if (!fileNameOrId) return 'Otro';

    const info = this.extraerInfoDocumento(fileNameOrId);
    return info.tipo || 'Otro';
  }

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

    return { tipo: 'Otro', numeroSecuencial: 0, item: 0, requisicion: '' };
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
        ? this.viaticoNumber
        : this.requisitionNumber;

      if (!this.itemDocumentos[itemIndex]) {
        this.itemDocumentos[itemIndex] = [];
      }

      const documentosDelMismoTipo = this.itemDocumentos[itemIndex].filter(
        (doc) => doc.tipoDocumento === tipoDocumento
      );

      const documentosCargadosDelMismoTipo = (
        this.documentosCargados[itemIndex] || []
      ).filter((doc) => {
        const info = this.extraerInfoDocumento(doc.file_id || doc.file_name);
        return info.tipo === tipoDocumento;
      });

      const numeroSecuencialBase =
        documentosDelMismoTipo.length + documentosCargadosDelMismoTipo.length;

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

        const archivoExistente = this.itemDocumentos[itemIndex].find(
          (doc) =>
            doc.file &&
            doc.file.name === file.name &&
            doc.file.size === file.size
        );

        if (archivoExistente) {
          Swal.fire(
            'Advertencia',
            `El archivo ${file.name} ya ha sido seleccionado`,
            'warning'
          );
          continue;
        }

        const reader = new FileReader();

        reader.onload = () => {
          const numeroSecuencial = numeroSecuencialBase + i + 1;

          const fileId = `${tipoDocumento}_${numeroSecuencial}_${itemIndex}_${requisicionId}`;

          const documentoExistente = this.itemDocumentos[itemIndex].find(
            (doc) => doc.fileId === fileId
          );

          if (!documentoExistente) {
            this.itemDocumentos[itemIndex].push({
              name: file.name,
              fileId: fileId,
              file: file,
              url: reader.result as string,
              tipoDocumento: tipoDocumento,
              nombrePersonalizado: file.name,
            });

            this.itemDocumentos[itemIndex].sort((a: any, b: any) => {
              if (
                a.tipoDocumento === 'Factura' &&
                b.tipoDocumento !== 'Factura'
              )
                return -1;
              if (
                a.tipoDocumento !== 'Factura' &&
                b.tipoDocumento === 'Factura'
              )
                return 1;
              return 0;
            });

            this.checkForChanges();
          }
        };

        reader.readAsDataURL(file);
      }

      this.resetearSelectorTipoDocumento();
      event.target.value = '';
    }
  }

  private limpiarDocumentosDuplicados(): void {
    for (const itemIndex in this.itemDocumentos) {
      if (this.itemDocumentos.hasOwnProperty(itemIndex)) {
        const documentosUnicos = [];
        const fileIdsVistos = new Set();

        for (const doc of this.itemDocumentos[itemIndex]) {
          if (!fileIdsVistos.has(doc.fileId)) {
            fileIdsVistos.add(doc.fileId);
            documentosUnicos.push(doc);
          }
        }

        this.itemDocumentos[itemIndex] = documentosUnicos;
      }
    }
  }

  agregarDocumentosItem(): void {
    if (
      this.selectedItemFiles.length > 0 &&
      this.selectedItem &&
      this.nombreDocumentoItem.trim()
    ) {
      const itemIndex = this.selectedItem.item;
      const tipoDocumento = this.editedItem.tipoDocumento || 'Otro';
      const requisicionId = this.isViatico
        ? this.viaticoNumber
        : this.requisitionNumber;

      const nombreDocumento = this.nombreDocumentoItem.trim();

      if (!this.itemDocumentos[itemIndex]) {
        this.itemDocumentos[itemIndex] = [];
      }

      const documentosDelMismoTipo = this.itemDocumentos[itemIndex].filter(
        (doc) => doc.tipoDocumento === tipoDocumento
      );

      const documentosCargadosDelMismoTipo = (
        this.documentosCargados[itemIndex] || []
      ).filter((doc) => {
        const info = this.extraerInfoDocumento(doc.file_id || doc.file_name);
        return info.tipo === tipoDocumento;
      });

      const numeroSecuencialBase =
        documentosDelMismoTipo.length + documentosCargadosDelMismoTipo.length;

      const archivosAProcesar = [...this.selectedItemFiles];
      this.selectedItemFiles = [];

      archivosAProcesar.forEach((file, index) => {
        const archivoExistente = this.itemDocumentos[itemIndex].find(
          (doc) =>
            doc.file &&
            doc.file.name === file.name &&
            doc.file.size === file.size
        );

        if (archivoExistente) {
          console.warn('Archivo duplicado detectado, omitiendo:', file.name);
          return;
        }

        const reader = new FileReader();

        reader.onload = () => {
          const numeroSecuencial = numeroSecuencialBase + index + 1;

          const extension = this.obtenerExtension(file.name);

          const fileId = `${tipoDocumento}_${numeroSecuencial}_${itemIndex}_${requisicionId}`;

          const documentoExistente = this.itemDocumentos[itemIndex].find(
            (doc) => doc.fileId === fileId
          );

          if (!documentoExistente) {
            this.itemDocumentos[itemIndex].push({
              name: nombreDocumento + extension,
              fileId: fileId,
              file: file,
              url: reader.result as string,
              tipoDocumento: tipoDocumento,
              nombrePersonalizado: nombreDocumento,
            });

            this.itemDocumentos[itemIndex].sort((a: any, b: any) => {
              if (
                a.tipoDocumento === 'Factura' &&
                b.tipoDocumento !== 'Factura'
              )
                return -1;
              if (
                a.tipoDocumento !== 'Factura' &&
                b.tipoDocumento === 'Factura'
              )
                return 1;
              return 0;
            });
          } else {
            console.warn('Documento duplicado detectado, omitiendo:', fileId);
          }
        };

        reader.readAsDataURL(file);
      });

      this.resetearSelectorTipoDocumento();

      this.nombreDocumentoItem = '';
      this.checkForChanges();
    }
  }

  private obtenerExtension(nombreArchivo: string): string {
    const partes = nombreArchivo.split('.');
    return partes.length > 1 ? '.' + partes[partes.length - 1] : '';
  }

  obtenerExtensionVisual(nombreArchivo: string): string {
    const partes = nombreArchivo.split('.');
    return partes.length > 1 ? '.' + partes[partes.length - 1] : '';
  }

  eliminarDocumentoItem(
    itemIndex: number,
    docIndex: number,
    esDocumentoCargado: boolean = false
  ): void {
    if (esDocumentoCargado) {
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
          this.actualizarEstadoCompletado();
        },
        error: (err) => {
          console.error('Error al eliminar documento:', err);
          Swal.fire('Error', 'No se pudo eliminar el documento', 'error');
        },
      });
    } else {
      if (this.itemDocumentos[itemIndex]) {
        this.itemDocumentos[itemIndex].splice(docIndex, 1);
        this.checkForChanges();
        this.actualizarEstadoCompletado();
      }
    }
  }

  editarItem(): void {
    if (!this.selectedItem) return;

    this.selectedItem.description = this.editedItem.description;
    this.selectedItem.estimatedPrice = this.editedItem.estimatedPrice;
    this.selectedItem.tipoDocumento = this.editedItem.tipoDocumento || 'Otro';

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

      this.selectedItem.estimatedPrice = this.editedItem.estimatedPrice;
      this.selectedItem.total = this.selectedItem.estimatedPrice;
    } else {
      this.selectedItem.qty = this.editedItem.qty;
      this.selectedItem.unit = this.editedItem.unit;

      if (this.itemRequesterSelected && this.itemRequesterSelected.length > 0) {
        this.selectedItem.requester = this.itemRequesterSelected[0].fullName;
      }

      this.selectedItem.tipoProyecto = this.editedItem.tipoProyecto;
      this.itemTipoProyecto = this.editedItem.tipoProyecto;
      this.selectedItem.projectName = this.obtenerNombreProyecto();
      this.selectedItem.total =
        this.selectedItem.qty * this.selectedItem.estimatedPrice;
    }

    this.selectedItem.documentos =
      this.itemDocumentos[this.selectedItem.item] || [];

    this.limpiarEdicion();
    this.checkForChanges();
  }

  onEditTipoProyectoChange(): void {
    this.itemTipoProyecto = this.editedItem.tipoProyecto;
    this.itemProyectoPHSeleccionado = null;
    this.itemProyectoPCSeleccionado = null;
    this.itemProyectoPOSeleccionado = null;
  }

  eliminarItem(item: any): void {
    const index = this.items.indexOf(item);
    if (index > -1) {
      this.items.splice(index, 1);
      this.reindexarItems();
      this.checkForChanges();
    }
  }

  onDateChange(): void {
    this.checkForChanges();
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
    this.itemRequesterSelected = [];
    this.itemProject = '';
    this.itemTipoProyecto = '';
    this.itemProyectoPHSeleccionado = null;
    this.itemProyectoPCSeleccionado = null;
    this.itemProyectoPOSeleccionado = null;
    this.otroGastoSeleccionado = false;
    this.otroGastoDescripcion = '';
  }

  private limpiarEdicion(): void {
    this.editedItem = {};
    this.selectedItem = null;
    this.selectedItemFiles = [];
  }

  calcularTotal(): number {
    return this.items.reduce((sum, item) => sum + (item.total || 0), 0);
  }

  calcularSaldoActual(): number {
    if (!this.isViatico) return 0;

    const total = this.calcularTotal();
    return this.viaticoPresupuesto - total;
  }

  formValidoParaEditar(): boolean {
    return this.hasChanges && this.formValidoParaWord();
  }

  formValidoParaCompletar(): boolean {
    if (!this.selectedRequisicion) {
      return false;
    }

    const commonValid = !!(
      this.requiredDate &&
      this.items.length > 0 &&
      this.items.length <= 20
    );

    if (this.isViatico) {
      return (
        commonValid &&
        !!(
          this.numeroPersonas > 0 &&
          this.numeroDias > 0 &&
          this.viaticoPresupuesto > 0 &&
          this.viaticoTipoProyecto &&
          this.viaticoProyectoSelected &&
          this.viaticoProyectoSelected.length > 0 &&
          this.viaticoSolicitante
        ) &&
        this.verificarDocumentosPorItem()
      );
    } else {
      return (
        commonValid &&
        !!(
          this.approvedBy &&
          this.approvedDate &&
          this.receivedBy &&
          this.receivedDate
        ) &&
        this.pdfs.length > 0 &&
        this.verificarDocumentosPorItem()
      );
    }
  }

  formValido(): boolean {
    return this.formValidoParaCompletar();
  }

  formValidoParaWord(): boolean {
    if (!this.selectedRequisicion) {
      return false;
    }

    const tieneDatosBasicos = !!(
      this.requisitionNumber &&
      this.requiredDate &&
      this.items.length > 0
    );

    return tieneDatosBasicos;
  }

  getMinDate(): string {
    const today = new Date();
    const pastDate = new Date(today);
    pastDate.setDate(today.getDate() - 15);
    return pastDate.toISOString().split('T')[0];
  }

  onSubmit(): void {
    Swal.fire({
      title: '¿Guardar cambios?',
      text: '¿Estás seguro de guardar los cambios en esta requisición?',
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
    if (this.isViatico) {
      this.guardarViatico();
    } else {
      this.guardarRequisicion();
    }
  }

  private guardarViatico(completarDespues: boolean = false): void {
    const proyectoNombre =
      this.viaticoProyectoSelected && this.viaticoProyectoSelected.length > 0
        ? this.viaticoProyectoSelected[0]?.name ||
          this.viaticoProyectoSelected[0]?.nombre ||
          ''
        : '';

    const saldoActual = this.calcularSaldoActual();

    const viaticoData = {
      modified_by_id: this.idUser,
      viatico_number: this.viaticoNumber,
      required_date: this.requiredDate,
      numero_personas: this.numeroPersonas,
      numero_dias: this.numeroDias,
      solicitado_por: this.viaticoSolicitante,
      presupuesto: this.viaticoPresupuesto,
      presupuesto_final: saldoActual,
      tipo_proyecto: this.viaticoTipoProyecto,
      proyecto: proyectoNombre,
      total: this.calcularTotal(),
      items: this.items,
      completarDespues: completarDespues,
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
          presupuesto_final: viaticoData.presupuesto_final,
          tipoproyecto: viaticoData.tipo_proyecto,
          proyecto: viaticoData.proyecto,
          total: viaticoData.total,
          modified_by_id: viaticoData.modified_by_id,
        },
        where: {
          requisitionnumber: viaticoData.viatico_number,
        },
      },
    };

    this.apiService.postPO(reqPrincipal).subscribe({
      next: (response) => {
        // console.log('Bitácora actualizada:', response);
        this.actualizarItemsViatico(viaticoData, completarDespues);
      },
      error: (err) => {
        console.error('Error al actualizar bitácora:', err);
        Swal.fire('Error', 'No se pudo actualizar la bitácora', 'error');
      },
    });
  }

  private actualizarItemsViatico(
    viaticoData: any,
    completarDespues: boolean = false
  ): void {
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
        this.crearItemsViatico(viaticoData, completarDespues);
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

  private crearItemsViatico(
    viaticoData: any,
    completarDespues: boolean = false
  ): void {
    const itemsData = viaticoData.items.map((item: any) => ({
      requisicion_id: viaticoData.viatico_number,
      item_number: item.item,
      description: item.description,
      total: item.total,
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
        this.subirDocumentosItems(
          {
            requisition_number: viaticoData.viatico_number,
            items: viaticoData.items,
          },
          completarDespues
        );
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

  private guardarRequisicion(completarDespues: boolean = false): void {
    const requisicionData = {
      modified_by_id: this.idUser,
      requisition_number: this.requisitionNumber,
      requisition_name: this.requisitionName,
      approved_by: this.approvedBy,
      approved_date: this.approvedDate,
      received_by: this.receivedBy,
      received_date: this.receivedDate,
      required_date: this.requiredDate,
      observations: this.observaciones,
      total: this.calcularTotal(),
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
          modified_by_id: requisicionData.modified_by_id,
        },
        where: {
          name: requisicionData.requisition_number,
        },
      },
    };

    this.apiService.postPO(reqPrincipal).subscribe({
      next: () => {
        this.actualizarItems(requisicionData, completarDespues);
      },
      error: (err) => {
        console.error('Error al actualizar requisición:', err);
        Swal.fire('Error', 'No se pudo actualizar la requisición', 'error');
      },
    });
  }

  private actualizarItems(
    requisicionData: any,
    completarDespues: boolean = false
  ): void {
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
        this.crearItems(requisicionData, completarDespues);
      },
      error: (err) => {
        console.error('Error al eliminar items:', err);
        Swal.fire('Error', 'No se pudieron actualizar los items', 'error');
      },
    });
  }

  private crearItems(
    requisicionData: any,
    completarDespues: boolean = false
  ): void {
    const itemsData = requisicionData.items.map((item: any) => ({
      requisicion_id: requisicionData.requisition_number,
      item_number: item.item,
      description: item.description,
      quantity: item.qty,
      unit: item.unit,
      requester: item.requester,
      project_name: item.projectName,
      estimated_price: item.estimatedPrice,
      total: item.total,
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
        this.subirDocumentosItems(requisicionData, completarDespues);

        if (!completarDespues) {
          this.generarDocumentoWord();
        }
      },
      error: (err) => {
        console.error('Error al crear items:', err);
        Swal.fire('Error', 'No se pudieron guardar los items', 'error');
      },
    });
  }

  private mostrarExito(): void {
    Swal.fire(
      '¡Guardado!',
      'Los cambios se han guardado correctamente.',
      'success'
    );
    Object.keys(this.itemDocumentos).forEach((key) => {
      this.itemDocumentos[parseInt(key)] = [];
    });
    this.checkForChanges();
    this.recargarPagina();
    this.limpiarCambiosGuardados();
  }

  private resetearFormulario(): void {
    this.selectedRequisicion = null;
    this.requisitionNumber = '';
    this.viaticoNumber = '';
    this.requiredDate = '';
    this.items = [];

    this.approvedBy = '';
    this.approvedDate = '';
    this.receivedBy = '';
    this.receivedDate = '';
    this.observaciones = '';
    this.pdfs = [];
    this.selectedFile = null;

    this.numeroPersonas = 0;
    this.numeroDias = 0;
    this.viaticoPresupuesto = 0;
    this.viaticoTipoProyecto = '';
    this.viaticoSolicitante = '';
    this.viaticoSolicitanteSelected = [];
    this.viaticoProyectoSelected = null;

    this.limpiarFormItem();
    this.limpiarDocumentosItems();
  }

  private construirDatosDocumento(): any {
    const itemsConDatos = this.items.map((item, index) => ({
      part: index + 1,
      cantidad: item.qty,
      unidad: item.unit,
      descripcion: item.description,
      solicitadoPor: item.requester,
      proyecto: this.extraerCodigoProyecto(item.tipoProyecto, item.projectName),
      costo: item.total,
    }));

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

    return {
      requisitionNumber: this.requisitionNumber,
      fecha: this.requiredDate,
      items: itemsConDatos,
      totalRequisicion: this.calcularTotal(),
      totalFinal: this.calcularTotal().toLocaleString('es-MX', {
        style: 'currency',
        currency: 'MXN',
      }),
    };
  }

  private extraerCodigoProyecto(tipo: string, nombreProyecto: string): string {
    if (!tipo || !nombreProyecto) return '';

    const match = nombreProyecto.match(/(\d{2,})/);
    const codigo = match ? match[1] : '';
    return codigo ? `${tipo}${codigo}` : tipo;
  }

  generarDocumentoWord(): void {
    // console.log('Datos para Word:', {
    //   requisitionNumber: this.requisitionNumber,
    //   requiredDate: this.requiredDate,
    //   items: this.items,
    //   total: this.calcularTotal(),
    // });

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

          const datos = this.construirDatosDocumento();
          // console.log('Datos que se enviarán al template:', datos);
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

          saveAs(out, `Requisicion_${this.requisitionNumber}.docx`);
        },
        error: (err) => {
          console.error('Error al cargar la plantilla Word:', err);
          Swal.fire('Error', 'No se pudo cargar la plantilla Word', 'error');
        },
      });
  }

  completarRequisicion(): void {
    if (!this.cumpleRequisitosCompletar()) {
      const mensaje = this.isViatico
        ? 'No se puede completar el viático. Verifique que: 1) Cada ítem tenga al menos un documento, 2) Todos los campos del viático estén llenos.'
        : 'No se puede completar la requisición. Verifique que: 1) El documento formato esté subido, 2) Cada ítem tenga al menos un documento, 3) Todos los campos de validación estén llenos.';

      Swal.fire({
        title: 'Requisitos incompletos',
        text: mensaje,
        icon: 'warning',
        confirmButtonText: 'Entendido',
      });
      return;
    }

    Swal.fire({
      title: '¿Completar requisición?',
      text: '¿Estás seguro de marcar como completado? Esta acción no se puede deshacer.',
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Sí, completar',
      cancelButtonText: 'Cancelar',
    }).then((result) => {
      if (result.isConfirmed) {
        this.guardarCambiosYCompletar();
      }
    });
  }

  private guardarCambiosYCompletar(): void {
    // console.log('guardarCambiosYCompletar llamado');
    Swal.fire({
      title: 'Guardando cambios...',
      text: 'Por favor espere',
      allowOutsideClick: false,
      didOpen: () => {
        Swal.showLoading();
      },
    });

    if (this.isViatico) {
      this.guardarViatico(true);
    } else {
      this.guardarRequisicion(true);
    }
  }

  cumpleRequisitosCompletar(): boolean {
    return this.formValidoParaCompletar();
  }

  private cumpleRequisitosCompletarRequisicion(): boolean {
    const documentoFormatoSubido = !!(
      this.pdfs.length > 0 && this.pdfs[0]?.uploaded
    );

    const todosItemsConDocumentos = this.verificarDocumentosPorItem();

    const camposValidacionLlenos = !!(
      this.approvedBy &&
      this.approvedDate &&
      this.receivedBy &&
      this.receivedDate
    );

    const sinCambiosPendientes = !this.hasChanges;

    return (
      documentoFormatoSubido &&
      todosItemsConDocumentos &&
      camposValidacionLlenos &&
      sinCambiosPendientes
    );
  }

  private cumpleRequisitosCompletarViatico(): boolean {
    const camposViaticoLlenos = !!(
      this.numeroPersonas > 0 &&
      this.numeroDias > 0 &&
      this.viaticoPresupuesto > 0 &&
      this.viaticoTipoProyecto &&
      this.viaticoProyectoSelected &&
      this.viaticoProyectoSelected.length > 0 &&
      this.viaticoSolicitante
    );

    const todosItemsConDocumentos = this.verificarDocumentosPorItem();

    const tieneItems = this.items.length > 0;

    return camposViaticoLlenos && todosItemsConDocumentos && tieneItems;
  }

  verificarDocumentosPorItem(): boolean {
    if (this.items.length === 0) return false;

    for (const item of this.items) {
      const itemNumber = item.item;

      const documentosCargados = this.documentosCargados[itemNumber] || [];

      const documentosNuevos = this.itemDocumentos[itemNumber] || [];

      const totalDocumentos =
        documentosCargados.length + documentosNuevos.length;

      if (totalDocumentos === 0) {
        // console.log(`Ítem ${itemNumber} no tiene documentos`);
        return false;
      }
    }

    return true;
  }

  private marcarComoCompletado(): void {
    // console.log('marcarComoCompletado llamado');
    const numeroRequisicion = this.isViatico
      ? this.viaticoNumber
      : this.requisitionNumber;

    const reqCompletar = {
      bd: this.database,
      action: 'update',
      table: 'requisition',
      opts: {
        attributes: {
          finalizado: 1,
          modified_by_id: this.idUser,
        },
        where: {
          requisitionnumber: numeroRequisicion,
        },
      },
    };

    this.apiService.postPO(reqCompletar).subscribe({
      next: (response) => {
        Swal.fire(
          '¡Completado!',
          (this.isViatico ? 'Viático' : 'Requisición') +
            ' marcado como completado correctamente.',
          'success'
        );

        this.cargarRequisicionesDisponibles();
        this.resetearFormulario();
      },
      error: (err) => {
        console.error('Error al completar:', err);
        Swal.fire('Error', 'No se pudo marcar como completado', 'error');
      },
    });
    this.recargarPagina();
  }

  private async subirDocumentosItems(
    requisicionData: any,
    completarDespues: boolean = false
  ): Promise<void> {
    const documentosParaSubir: any[] = [];
    const requisicionNumber = this.isViatico
      ? this.viaticoNumber
      : this.requisitionNumber;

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
      if (completarDespues) {
        this.marcarComoCompletado();
      } else {
        this.mostrarExito();
      }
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

      if (completarDespues) {
        if (resultados.fallidos.length === 0 && subidaExitosa) {
          this.marcarComoCompletado();
        } else {
          Swal.fire({
            title: 'No se puede completar',
            html: `No se puede marcar como completado porque <strong>${resultados.fallidos.length}</strong> documento(s) no se pudieron subir.<br><br>Por favor, intente subir los documentos nuevamente antes de completar.`,
            icon: 'error',
            confirmButtonText: 'Entendido',
          });

          this.documentosPendientes = resultados.fallidos.map((f) => f.doc);
        }
      } else {
        if (resultados.fallidos.length === 0) {
          this.mostrarExito();
        } else {
          Swal.fire(
            'Guardado parcial',
            'Los cambios se guardaron pero algunos documentos no pudieron subirse.',
            'warning'
          );
        }
      }
    } catch (error) {
      console.error('Error crítico en el proceso de subida:', error);
      Swal.fire(
        'Error',
        'Ocurrió un error inesperado al subir los documentos',
        'error'
      );

      if (completarDespues) {
        Swal.fire({
          title: 'No se puede completar',
          text: 'Ocurrió un error crítico durante la subida de documentos.',
          icon: 'error',
          confirmButtonText: 'Entendido',
        });
      }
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

        console.log(`Continuando con siguiente documento...`);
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
      formData.append('tipo_documento', doc.tipo_documento);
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

  private obtenerMensajeError(error: any): string {
    if (error?.status === 413) return 'Archivo demasiado grande';
    if (error?.status === 408) return 'Timeout en la subida';
    if (error?.status === 500) return 'Error del servidor';
    if (error?.status === 0) return 'Error de conexión';
    return error?.message || 'Error desconocido';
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

  onTipoDocumentoChange(): void {
    const fileInput = document.querySelector('#fileInput') as HTMLInputElement;
    if (fileInput) {
      fileInput.value = '';
    }

    this.checkForChanges();
  }

  private resetearSelectorTipoDocumento(): void {
    if (this.editedItem) {
      this.editedItem.tipoDocumento = '';
    }

    this.selectedDocumentType = '';

    this.checkForChanges();
  }

  getDocumentUrl(url: string): string {
    const urlFile = url.substring(2);
    const urlDomain = window.location.host.includes('192.168.1')
      ? '192.168.1.201'
      : '26.187.160.72';
    const timestamp = new Date().getTime(); // Cache
    return `http://${urlDomain}:81/requisiciones/${urlFile}?t=${timestamp}`;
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
    // Verificar si ya hay un documento subido
    if (this.pdfs.length > 0 && this.pdfs[0].uploaded) {
      Swal.fire(
        'Advertencia',
        'Ya existe un documento adjunto. Elimínelo primero para subir uno nuevo.',
        'warning'
      );
      return;
    }

    if (this.selectedFile && this.pdfs.length === 0) {
      const extension = this.selectedFile.name.split('.').pop();
      const nuevoNombre = `${this.requisitionNumber}.${extension}`;

      const reader = new FileReader();
      reader.readAsDataURL(this.selectedFile);
      reader.onload = () => {
        this.pdfs = [
          {
            name: nuevoNombre,
            file: this.selectedFile!,
            url: reader.result as string,
            uploaded: false,
          },
        ];
        this.selectedFile = null;
        this.subirDocumentoPrincipal();
        this.checkForChanges();
      };
    }
  }

  private subirDocumentoPrincipal(): void {
    if (this.pdfs.length > 0 && this.pdfs[0].file && this.requisitionNumber) {
      const formData = new FormData();
      formData.append('file', this.pdfs[0].file, this.pdfs[0].name);
      formData.append('requisicion_id', this.requisitionNumber);
      formData.append('tipo', 'principal');

      this.http
        .post<any>(Global.URLRequisicion + 'uploadFile.php', formData)
        .subscribe({
          next: (response) => {
            // console.log('Documento principal subido exitosamente:', response);
            this.pdfs[0].uploaded = true;
            Swal.fire('Éxito', 'Documento subido correctamente', 'success');
          },
          error: (err) => {
            console.error('Error al subir documento principal:', err);
            Swal.fire('Error', 'No se pudo subir el documento', 'error');
            this.pdfs = [];
          },
        });
    }
  }

  eliminarPDF(index: number): void {
    if (
      this.pdfs[index] &&
      this.pdfs[index].uploaded &&
      this.documentoCargadoPrincipal
    ) {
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
          Swal.fire('Éxito', 'Documento eliminado correctamente', 'success');
          this.pdfs = [];
          this.documentoCargadoPrincipal = null;
          this.checkForChanges();
        },
        error: (err) => {
          console.error('Error al eliminar documento:', err);
          Swal.fire('Error', 'No se pudo eliminar el documento', 'error');
        },
      });
    } else {
      this.pdfs = [];
      this.checkForChanges();
    }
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
            console.warn(
              'No se encontró el documento principal con el nombre esperado:',
              this.requisitionNumber
            );
          }
          this.checkForChanges();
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

  private recargarPagina(): void {
    setTimeout(() => {
      window.location.reload();
    }, 1500);
  }

  private cargarDocumentosDeTodosLosItems(): Promise<void> {
    return new Promise((resolve) => {
      if (!this.selectedRequisicion || this.items.length === 0) {
        this.actualizarEstadoCompletado();
        resolve();
        return;
      }

      const requisicionId = this.isViatico
        ? this.viaticoNumber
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
          this.documentosCargados = {};

          todosDocumentos.forEach((doc: any) => {
            const itemNumber = this.extraerNumeroItemDeDocumento(doc);
            if (itemNumber > 0 && !this.esDocumentoPrincipal(doc)) {
              if (!this.documentosCargados[itemNumber]) {
                this.documentosCargados[itemNumber] = [];
              }
              this.documentosCargados[itemNumber].push(doc);
            }
          });

          this.actualizarEstadoCompletado();
          resolve();
        },
        error: (err) => {
          console.error('Error al cargar documentos:', err);
          this.documentosCargados = {};
          this.actualizarEstadoCompletado();
          resolve();
        },
      });
    });
  }

  private extraerNumeroItemDeDocumento(doc: any): number {
    if (doc.file_id) {
      const matches = doc.file_id.match(/_[^_]*_(\d+)_[^_\.]*$/);
      if (matches && matches[1]) {
        return parseInt(matches[1]);
      }
    }

    if (doc.file_name) {
      const matches = doc.file_name.match(/_[^_]*_(\d+)_[^_\.]*\./);
      if (matches && matches[1]) {
        return parseInt(matches[1]);
      }
    }

    return 0;
  }

  private esDocumentoPrincipal(doc: any): boolean {
    if (doc.file_name) {
      const fileNameWithoutExt = doc.file_name
        .split('.')
        .slice(0, -1)
        .join('.');
      const requisicionId = this.isViatico
        ? this.viaticoNumber
        : this.requisitionNumber;
      return fileNameWithoutExt === requisicionId;
    }
    return false;
  }

  puedeGenerarWord(): boolean {
    return !this.hasChanges && this.formValidoParaWord();
  }

  puedeEditar(): boolean {
    return this.hasChanges && this.formValidoParaWord();
  }

  private limpiarCambiosGuardados(): void {
    Object.keys(this.itemDocumentos).forEach((key) => {
      this.itemDocumentos[parseInt(key)] = [];
    });

    if (this.selectedRequisicion) {
      this.onRequisicionSeleccionada();
    }

    this.hasChanges = false;
  }
}
