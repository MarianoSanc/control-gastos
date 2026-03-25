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
  observaciones: string = '';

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

  gastosViaticos: any[] = [];
  otroGastoSeleccionado: boolean = false;
  otroGastoDescripcion: string = '';
  otroGastoSeleccionadoEdit: boolean = false;
  otroGastoDescripcionEdit: string = '';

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
    private route: ActivatedRoute,
  ) {}

  ngOnInit(): void {
    this.cargarProyectos();
    this.cargarUsuarios();
    this.cargarGastosViaticos();

    this.route.queryParams.subscribe((params: any) => {
      this.idUser = params['id'];

      this.cargarRequisicionesDisponibles();
    });
  }

  toggleViatico(): void {
    this.isViatico = !this.isViatico;
    this.resetearFormulario();
    this.cargarRequisicionesDisponibles();
  }

  private cargarRequisicionesDisponibles(): void {
    const whereConditions: any = {
      validated: 0,
      finalizado: 0,
    };

    if (this.idUser !== '683dd82ec9cc4f102') {
      whereConditions.created_by_id = this.idUser;
    }

    const req = {
      bd: this.database,
      action: 'get',
      table: 'requisition',
      opts: {
        where: whereConditions,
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
      this.observaciones = '';
      this.items = [];
      this.originalData = null;
      this.hasChanges = false;
      this.actualizarEstadoCompletado();
      return;
    }

    this.originalData = {
      requiredDate: this.selectedRequisicion.requireddate || '',
      observations: this.selectedRequisicion.observations || '',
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
    };

    this.requisitionName = this.selectedRequisicion.requisitionname || '';
    this.observaciones = this.selectedRequisicion.observations || '';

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
        (u) => u.fullName === this.selectedRequisicion.solicitadopor,
      );

      if (this.viaticoTipoProyecto) {
        this.setSelectedProyectoForViatico();
      }
    } else {
      this.requisitionNumber = this.selectedRequisicion.requisitionnumber;
      this.requiredDate = this.selectedRequisicion.requireddate;
    }

    this.cargarItems().then(() => {
      this.originalData.items = JSON.parse(JSON.stringify(this.items));
      this.checkForChanges();
    });
  }

  private actualizarEstadoCompletado(): void {
    setTimeout(() => {
      this.checkForChanges();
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
          (p) => (p.name || p.nombre) === proyectoName,
        );
        break;
      case 'PC':
        this.viaticoProyectoSelected = this.proyectosPC.filter(
          (p) => (p.name || p.nombre) === proyectoName,
        );
        break;
      case 'PO':
        this.viaticoProyectoSelected = this.proyectosPO.filter(
          (p) => (p.name || p.nombre) === proyectoName,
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

    const originalObservations = this.selectedRequisicion.observations || '';
    const observationsChanged = this.observaciones !== originalObservations;

    this.hasChanges =
      dateChanged ||
      itemsChanged ||
      viaticoFieldsChanged ||
      observationsChanged;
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
        'warning',
      );
      return;
    }

    if (this.isViatico) {
      if (this.description === 'Otro' && !this.otroGastoDescripcion.trim()) {
        Swal.fire(
          'Atención',
          'Por favor ingrese la descripción del gasto',
          'warning',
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

    if (this.isViatico && item.description.startsWith('Otro/')) {
      this.editedItem.description = 'Otro';
      this.otroGastoSeleccionadoEdit = true;
      this.otroGastoDescripcionEdit = item.description.replace('Otro/', '');
    } else {
      this.otroGastoSeleccionadoEdit = false;
      this.otroGastoDescripcionEdit = '';
    }

    this.itemRequesterSelected = this.usuarios.filter(
      (u) => u.fullName === item.requester,
    );

    this.itemProyectoPHSeleccionado = null;
    this.itemProyectoPCSeleccionado = null;
    this.itemProyectoPOSeleccionado = null;

    this.itemTipoProyecto = item.tipoProyecto;

    switch (item.tipoProyecto) {
      case 'PH':
        this.itemProyectoPHSeleccionado = this.proyectosPH.filter(
          (p) => p.name === item.projectName || p.nombre === item.projectName,
        );
        break;
      case 'PC':
        this.itemProyectoPCSeleccionado = this.proyectosPC.filter(
          (p) => p.name === item.projectName || p.nombre === item.projectName,
        );
        break;
      case 'PO':
        this.itemProyectoPOSeleccionado = this.proyectosPO.filter(
          (p) => p.name === item.projectName || p.nombre === item.projectName,
        );
        break;
    }
  }

  editarItem(): void {
    if (!this.selectedItem) return;

    this.selectedItem.description = this.editedItem.description;
    this.selectedItem.estimatedPrice = this.editedItem.estimatedPrice;

    if (this.isViatico) {
      if (
        this.editedItem.description === 'Otro' &&
        !this.otroGastoDescripcionEdit.trim()
      ) {
        Swal.fire(
          'Atención',
          'Por favor ingrese la descripción del gasto',
          'warning',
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
  }

  calcularTotal(): number {
    return this.items.reduce((sum, item) => sum + (item.total || 0), 0);
  }

  calcularSaldoActual(): number {
    if (!this.isViatico) return 0;
    const total = this.calcularTotal();
    return this.viaticoPresupuesto - total;
  }

  formValidoParaCompletar(): boolean {
    if (!this.selectedRequisicion) {
      return false;
    }

    const commonValid = !!(
      this.requiredDate &&
      this.items.length > 0 &&
      this.items.length <= 20 &&
      this.observaciones &&
      this.observaciones.trim() !== ''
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
        )
      );
    } else {
      return commonValid;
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
      observations: this.observaciones,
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
          observations: viaticoData.observations,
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
    completarDespues: boolean = false,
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
          'error',
        );
      },
    });
  }

  private crearItemsViatico(
    viaticoData: any,
    completarDespues: boolean = false,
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
        if (completarDespues) {
          this.marcarComoCompletado();
        } else {
          this.mostrarExito();
        }
      },
      error: (err) => {
        console.error('Error al crear items de bitácora:', err);
        Swal.fire(
          'Error',
          'No se pudieron guardar los items de la bitácora',
          'error',
        );
      },
    });
  }

  private guardarRequisicion(completarDespues: boolean = false): void {
    const requisicionData = {
      modified_by_id: this.idUser,
      requisition_number: this.requisitionNumber,
      requisition_name: this.requisitionName,
      required_date: this.requiredDate,
      observations: this.observaciones,
      total: this.calcularTotal(),
      items: this.items,
    };

    const reqPrincipal = {
      bd: this.database,
      action: 'update',
      table: 'requisition',
      opts: {
        attributes: {
          requisitionname: requisicionData.requisition_name,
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
    completarDespues: boolean = false,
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
    completarDespues: boolean = false,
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
        if (completarDespues) {
          this.marcarComoCompletado();
        } else {
          this.mostrarExito();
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
      'success',
    );
    this.checkForChanges();
    this.recargarPagina();
    this.limpiarCambiosGuardados();
  }

  private resetearFormulario(): void {
    this.selectedRequisicion = null;
    this.requisitionNumber = '';
    this.viaticoNumber = '';
    this.requiredDate = '';
    this.observaciones = '';
    this.items = [];

    this.numeroPersonas = 0;
    this.numeroDias = 0;
    this.viaticoPresupuesto = 0;
    this.viaticoTipoProyecto = '';
    this.viaticoSolicitante = '';
    this.viaticoSolicitanteSelected = [];
    this.viaticoProyectoSelected = null;

    this.limpiarFormItem();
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
        ? 'No se puede completar el viático. Verifique que todos los campos del viático estén llenos.'
        : 'No se puede completar la requisición. Verifique que todos los campos requeridos estén llenos.';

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

  private marcarComoCompletado(): void {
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
        if (!this.isViatico) {
          this.enviarCorreoAutorizacion();
        }

        Swal.fire(
          '¡Completado!',
          (this.isViatico ? 'Viático' : 'Requisición') +
            ' marcado como completado correctamente.',
          'success',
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

  private enviarCorreoAutorizacion(): void {
    // Lista de destinatarios con sus respectivos IDs
    const destinatarios = [
      {
        email: 'fmartinez@hvtest.com.mx',
        name: 'Fabiola Martinez Reyes',
        id: '655552ca6bb9b4c0b',
      },
      {
        email: 'iesquivel@hvtest.com.mx',
        name: 'Itzel Esquivel',
        id: '65e8ff88e7e09826d',
      },
      {
        email: 'rjimenez@hvtest.com.mx',
        name: 'Rubén Eduardo Jiménez Serna',
        id: '695ec5a682b1f8b4f',
      },
    ];

    // Enviar correo a cada destinatario con su enlace personalizado
    destinatarios.forEach((destinatario) => {
      const cuerpoCorreo = this.generarCuerpoCorreoAutorizacion(
        destinatario.id,
      );

      const mailData = {
        from: 'notificacion_sistemas@hvtest.com.mx',
        name: 'HV Notificación de Requisición',
        subject: `Requisición ${this.requisitionNumber} lista para autorizar`,
        body: cuerpoCorreo,
        correos: [
          {
            email: destinatario.email,
            name: destinatario.name,
          },
        ],
      };

      console.log(
        `Enviando correo de requisición completada a ${destinatario.email} con ID: ${destinatario.id}`,
        mailData,
      );

      this.http
        .post(Global.URLRequisicion + 'mailAutorizar.php', mailData)
        .subscribe({
          next: (response: any) => {
            console.log(`Correo enviado exitosamente a ${destinatario.email}`);
          },
          error: (err) => {
            console.error(
              `Error al enviar correo a ${destinatario.email}:`,
              err,
            );
          },
        });
    });
  }

  private generarCuerpoCorreoAutorizacion(userId: string): string {
    const enlaceEdicion = `http://192.168.1.200:81/control-gastos/val-requisicion?id=${userId}`;

    return `
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Requisición Lista para Validar</title>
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
        }
        .info-section {
            background-color: #ffffff;
            padding: 15px;
            border-radius: 5px;
            margin: 15px 0;
        }
        .btn-validar {
            display: inline-block;
            background-color: #ffffffff;
            color: #000000ff;
            padding: 12px 24px;
            border-radius: 5px;
            font-weight: bold;
            text-decoration: none;
            margin-top: 20px;
            transition: background-color 0.3s;
        }
        .btn-validar:hover {
            background-color: #218838;
            color: #fff;
        }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h2>✅ Requisición Lista para Validar</h2>
            <p>Se ha completado una requisición que está lista para su validación.</p>
        </div>
        
        <div class="info-section">
            <h4>Información de la Requisición:</h4>
            <p><strong>Número de Requisición:</strong> ${this.requisitionNumber}</p>
            <p><strong>Nombre:</strong> ${this.requisitionName}</p>
            <p><strong>Fecha requerida:</strong> ${this.requiredDate}</p>
            <p><strong>Total:</strong> ${this.calcularTotal().toLocaleString(
              'es-MX',
              {
                style: 'currency',
                currency: 'MXN',
              },
            )}</p>
            <p><strong>Número de ítems:</strong> ${this.items.length}</p>
            <p><strong>Observaciones:</strong> ${this.observaciones || 'Ninguna'}</p>
        </div>
        
        <p>La requisición ha sido completada por el solicitante y está lista para ser validada.</p>
        
        <a href="${enlaceEdicion}" class="btn-validar">
            📋 Validar Requisición
        </a>
        
        <p style="margin-top: 20px; font-size: 0.9em; color: #6c757d;">
            Este es un mensaje automático, por favor no responder.
        </p>
    </div>
</body>
</html>
    `;
  }

  puedeGenerarWord(): boolean {
    return this.formValidoParaWord();
  }

  puedeEditar(): boolean {
    return this.hasChanges;
  }

  private recargarPagina(): void {
    setTimeout(() => {
      window.location.reload();
    }, 1500);
  }

  private limpiarCambiosGuardados(): void {
    if (this.selectedRequisicion) {
      this.selectedRequisicion.observations = this.observaciones;
      this.onRequisicionSeleccionada();
    }
    this.hasChanges = false;
  }
}
