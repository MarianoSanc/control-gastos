import { firstValueFrom } from 'rxjs';
import { ComprobantesService } from '../shared/viaticos/comprobantes.service';
import { ComprobanteGasto, comprobanteCompleto, dinero, efectoMovimientoSaldo, normalizarComprobante, numeroPartida, resumenGastos } from '../shared/viaticos/viaticos-comprobantes';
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
  selector: 'app-edit-viaticos',
  templateUrl: './edit-viaticos.component.html',
  styleUrls: ['./edit-viaticos.component.scss'],
})
export class EditViaticosComponent implements OnInit {
  idUser: any;
  leyendoXml = false;
  isSaving = false;
  cargandoComprobantes = false;
  errorCargaComprobantes = false;
  recargarComprobantes(): void { this.cargarDocumentosDeTodosLosItems(); }
  private comprobantesModificados = false;
  get resumen() { return resumenGastos(this.items, this.documentosCargados); }
  alCambiarComprobantes(): void {
    this.comprobantesModificados = true;
    const docs = (this.documentosCargados[this.selectedItem?.item] || []).filter((doc: ComprobanteGasto) => !doc.deleted);
    if (this.selectedItem && docs.length && docs.every((doc: ComprobanteGasto) => Number(doc.total) > 0)) {
      this.selectedItem.total = this.selectedItem.estimatedPrice = dinero(docs.reduce((sum: number, doc: ComprobanteGasto) => sum + Number(doc.total), 0));
      this.editedItem.estimatedPrice = this.selectedItem.estimatedPrice;
    }
    this.checkForChanges();
  }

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

  isViatico: boolean = true;

  viaticoNumber: string = '';
  numeroPersonas: number = 0;
  numeroDias: number = 0;
  viaticoSolicitante: string = '';
  viaticoPresupuesto: number = 0;
  viaticoTipoProyecto: string = '';
  viaticoProyectoSelected: any = null;
  viaticoSolicitanteSelected: any[] = [];

  // Nuevo: saldo actual del usuario solicitante
  saldoActualUsuario: number = 0;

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

  personasViatico: any[] = [];
  personasSeleccionadas: any[][] = [];

  aclaracionesPorDocumento: { [key: string]: { [key: number]: string } } = {};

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
    private comprobantesService: ComprobantesService,
  ) {}

  ngOnInit(): void {
    this.cargarProyectos();
    this.cargarUsuarios();
    this.cargarGastosViaticos();
    this.cargarRequisicionesDisponibles();

    this.route.queryParams.subscribe((params: any) => {
      this.idUser = params['id'];
      console.log('Usuario ID:', this.idUser);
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
    const usuariosAutorizados = [
      '63c704bfb9c9d8482',
      '67ec0e276c5faa696',
      '683dd82ec9cc4f102',
      '660b28b7d4b177532',
      '662fb9d89d7d74053',
    ];

    const req = {
      bd: this.database,
      action: 'get',
      table: 'v_t_c',
      opts: {
        where: {
          validated: 0,
          finalizado: 0,
          deleted: 0,
        },
      },
    };

    this.apiService.postPO(req).subscribe((res: any) => {
      this.requisicionesDisponibles = (res.result || []).filter((req: any) => {
        const number = req.name || req.requisitionnumber || '';
        const cumplePrefijo = this.isViatico
          ? number.startsWith('VTC')
          : number.startsWith('RQ');

        const puedeVerlo =
          req.created_by_id === this.idUser ||
          usuariosAutorizados.includes(this.idUser);

        return cumplePrefijo && puedeVerlo;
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

  // Nuevo método para obtener saldo actual del usuario
  private cargarSaldoActualUsuario(usuarioId: string): void {
    const req = {
      bd: this.database,
      action: 'get',
      table: 'viaticos_saldo',
      opts: {
        where: {
          usuario_id: usuarioId,
          deleted: 0,
        },
        order: { fecha: 'ASC' },
      },
    };

    this.apiService.postPO(req).subscribe({
      next: (res: any) => {
        const movimientos = res.result || [];
        let saldo = 0;

        // Suma todos los movimientos (depósitos - retiros) sin importar el año
        for (const mov of movimientos) {
          saldo = dinero(saldo + efectoMovimientoSaldo(mov));
        }

        this.saldoActualUsuario = saldo;
        this.redondearSaldoInicial(); // Redondea a dos decimales
        this.checkForChanges(); // Actualiza estado de cambios
      },
      error: (err) => {
        console.error('Error al cargar saldo del usuario:', err);
        this.saldoActualUsuario = 0; // Valor por defecto seguro
        this.checkForChanges();
      },
    });
  }

  onChangeViaticoSolicitante(): void {
    if (
      this.viaticoSolicitanteSelected &&
      this.viaticoSolicitanteSelected.length > 0
    ) {
      const usuario = this.viaticoSolicitanteSelected[0];
      this.viaticoSolicitante = usuario.fullName;
      this.cargarSaldoActualUsuario(usuario.no_nomina);
    } else {
      this.viaticoSolicitante = '';
      this.saldoActualUsuario = 0;
    }
    this.checkForChanges();
  }

  onRequisicionSeleccionada(): void {
    if (!this.selectedRequisicion) {
      this.resetearFormularioParcial();
      return;
    }

    this.resetearFormularioParcial();
    this.comprobantesModificados = false;
    this.selectedItem = null;
    this.editedItem = {};
    this.cargandoComprobantes = true;
    this.errorCargaComprobantes = false;

    this.viaticoNumber =
      this.selectedRequisicion.name ||
      this.selectedRequisicion.viatico_number ||
      this.selectedRequisicion.requisitionnumber ||
      '';

    this.requiredDate =
      this.selectedRequisicion.requireddate ||
      this.selectedRequisicion.required_date ||
      '';

    this.cargarDatosViatico();

    this.cargarItems()
      .then(() => {
        if (this.originalData) this.originalData.items = JSON.parse(JSON.stringify(this.items));
        this.cargarDocumentosDeTodosLosItems();
        this.checkForChanges();
      })
      .catch((error) => {
        console.error('Error al cargar items:', error);
        Swal.fire(
          'Error',
          'No se pudieron cargar los items del viático',
          'error',
        );
      });
  }

  private cargarDatosViatico(): void {
    if (!this.selectedRequisicion) return;

    this.numeroPersonas =
      this.selectedRequisicion.numeropersonas ||
      this.selectedRequisicion.numero_personas ||
      this.selectedRequisicion.personas ||
      0;

    this.numeroDias =
      this.selectedRequisicion.numerodias ||
      this.selectedRequisicion.numero_dias ||
      this.selectedRequisicion.dias ||
      0;

    this.viaticoPresupuesto =
      this.selectedRequisicion.presupuesto ||
      this.selectedRequisicion.presupuesto_inicial ||
      this.selectedRequisicion.budget ||
      0;

    this.viaticoTipoProyecto =
      this.selectedRequisicion.tipoproyecto ||
      this.selectedRequisicion.tipo_proyecto ||
      this.selectedRequisicion.project_type ||
      '';

    this.viaticoSolicitante =
      this.selectedRequisicion.solicitadopor ||
      this.selectedRequisicion.solicitado_por ||
      this.selectedRequisicion.requested_by ||
      '';

    this.viaticoSolicitanteSelected = this.usuarios.filter(
      (u) => u.fullName === this.viaticoSolicitante,
    );

    // Cargar saldo actual del solicitante original
    if (
      this.viaticoSolicitanteSelected &&
      this.viaticoSolicitanteSelected.length > 0
    ) {
      const usuario = this.viaticoSolicitanteSelected[0];
      this.cargarSaldoActualUsuario(usuario.no_nomina);
    } else {
      this.saldoActualUsuario = 0;
    }

    this.configurarProyectoSeleccionado();

    this.originalData = {
      requiredDate: this.requiredDate,
      items: JSON.parse(JSON.stringify(this.items)),
      viaticoData: {
        numeroPersonas: this.numeroPersonas,
        numeroDias: this.numeroDias,
        solicitadoPor: this.viaticoSolicitante,
        presupuesto: this.viaticoPresupuesto,
        tipoProyecto: this.viaticoTipoProyecto,
        proyectoSelected: this.viaticoProyectoSelected
          ? JSON.parse(JSON.stringify(this.viaticoProyectoSelected))
          : null,
      },
    };
    this.cargarPersonasViatico();
  }

  private cargarPersonasViatico(): void {
    try {
      // Intentar cargar desde personas_detalle (formato JSON)
      if (this.selectedRequisicion.personas_detalle) {
        const personasDetalle = JSON.parse(
          this.selectedRequisicion.personas_detalle,
        );
        this.personasSeleccionadas = [];

        personasDetalle.forEach((persona: any, index: number) => {
          const usuarioEncontrado = this.usuarios.find(
            (u) =>
              u.no_nomina === persona.usuario_id ||
              u.fullName === persona.nombre_completo,
          );

          if (usuarioEncontrado) {
            this.personasSeleccionadas[index] = [usuarioEncontrado];
          } else {
            this.personasSeleccionadas[index] = [];
          }
        });
      }
      // Si no existe personas_detalle, intentar con personas (array de strings)
      else if (this.selectedRequisicion.personas) {
        const personasArray = JSON.parse(this.selectedRequisicion.personas);
        this.personasSeleccionadas = [];

        personasArray.forEach((nombre: string, index: number) => {
          const usuarioEncontrado = this.usuarios.find(
            (u) => u.fullName === nombre,
          );

          if (usuarioEncontrado) {
            this.personasSeleccionadas[index] = [usuarioEncontrado];
          } else {
            this.personasSeleccionadas[index] = [];
          }
        });
      } else {
        // Inicializar array vacío con el número correcto de personas
        this.personasSeleccionadas = Array(this.numeroPersonas).fill([]);
      }

      this.actualizarPersonasViatico();
    } catch (error) {
      console.error('Error al cargar personas del viático:', error);
      this.personasSeleccionadas = Array(this.numeroPersonas).fill([]);
    }
  }

  onNumeroPersonasChange(): void {
    const nuevoNumero = this.numeroPersonas;
    const actualNumero = this.personasSeleccionadas.length;

    if (nuevoNumero > actualNumero) {
      for (let i = actualNumero; i < nuevoNumero; i++) {
        this.personasSeleccionadas.push([]);
      }
    } else {
      this.personasSeleccionadas = this.personasSeleccionadas.slice(
        0,
        nuevoNumero,
      );
    }

    this.actualizarPersonasViatico();
    this.checkForChanges();
  }

  actualizarPersonasViatico(): void {
    this.personasViatico = this.personasSeleccionadas
      .filter((seleccion) => seleccion && seleccion.length > 0)
      .map((seleccion) => seleccion[0].fullName);
  }

  onChangePersona(index: number): void {
    this.actualizarPersonasViatico();
    this.checkForChanges();
  }

  private configurarProyectoSeleccionado(): void {
    const proyectoName =
      this.selectedRequisicion.proyecto ||
      this.selectedRequisicion.project_name ||
      '';

    if (!proyectoName || !this.viaticoTipoProyecto) {
      this.viaticoProyectoSelected = null;
      return;
    }

    const proyectoId = this.extraerIdProyecto(proyectoName);

    let proyectos: any[] = [];

    switch (this.viaticoTipoProyecto) {
      case 'PH':
        proyectos = this.proyectosPH;
        break;
      case 'PC':
        proyectos = this.proyectosPC;
        break;
      case 'PO':
        proyectos = this.proyectosPO;
        break;
      default:
        proyectos = [];
    }

    this.viaticoProyectoSelected = proyectos.filter(
      (p) => p.id && p.id.toString() === proyectoId,
    );

    if (this.viaticoProyectoSelected.length === 0) {
      this.viaticoProyectoSelected = proyectos.filter(
        (p) =>
          p.name === proyectoName ||
          p.nombre === proyectoName ||
          (p.id && p.id.toString() === proyectoName),
      );
    }
  }

  private actualizarEstadoCompletado(): void {
    setTimeout(() => {
      this.checkForChanges();
    }, 100);
  }

  checkForChanges(): void {
    if (!this.selectedRequisicion) {
      this.hasChanges = false;
      return;
    }

    const dateChanged = this.requiredDate !== this.originalData?.requiredDate;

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
          JSON.stringify(this.normalizeItem(item)) !==
          JSON.stringify(this.normalizeItem(originalItem))
        );
      });
    }

    const documentosChanged = this.hayDocumentosNuevosEnItems();

    let viaticoFieldsChanged = false;
    if (this.isViatico && this.originalData?.viaticoData) {
      viaticoFieldsChanged =
        this.numeroPersonas !== this.originalData.viaticoData.numeroPersonas ||
        this.numeroDias !== this.originalData.viaticoData.numeroDias ||
        this.viaticoPresupuesto !== this.originalData.viaticoData.presupuesto ||
        this.viaticoTipoProyecto !==
          this.originalData.viaticoData.tipoProyecto ||
        JSON.stringify(this.viaticoProyectoSelected) !==
          JSON.stringify(this.originalData.viaticoData.proyectoSelected) ||
        this.viaticoSolicitante !== this.originalData.viaticoData.solicitadoPor;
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
      this.comprobantesModificados ||
      dateChanged ||
      itemsChanged ||
      documentosChanged ||
      viaticoFieldsChanged ||
      validationFieldsChanged;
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
      aclaraciones: item.aclaraciones || '',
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
      const viaticoId = this.viaticoNumber;

      if (!viaticoId) {
        console.error('No hay ID de viático para cargar items');
        this.items = [];
        resolve();
        return;
      }

      const reqItems = {
        bd: this.database,
        action: 'get',
        table: 'vtc_items',
        opts: {
          where: {
            viatico_id: viaticoId,
            deleted: 0,
          },
          orderBy: 'item_number ASC',
        },
      };

      this.apiService.postPO(reqItems).subscribe({
        next: (res: any) => {
          if (this.viaticoNumber !== viaticoId) { resolve(); return; }
          if (res.result && res.result.length > 0) {
            this.items = res.result.map((item: any) => ({
              item: Number(item.item_number) || 0,
              description: item.description || '',
              estimatedPrice:
                Number(item.total) || Number(item.estimated_price) || 0,
              total: Number(item.total) || Number(item.estimated_price) || 0,
              aclaraciones: item.aclaraciones || '',
              qty: item.quantity || 0,
              unit: item.unit || '',
              requester: item.requester || '',
              tipoProyecto: item.tipo_proyecto || '',
              projectName: item.project_name || '',
            }));
          } else {
            this.items = [];
            console.warn('No se encontraron items para el viático:', viaticoId);
          }

          resolve();
        },
        error: (err) => {
          console.error('Error al cargar items:', err);
          this.items = [];
          Swal.fire(
            'Error',
            'No se pudieron cargar los items del viático',
            'error',
          );
          reject(err);
        },
      });
    });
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
        item: Math.max(0, ...this.items.map(item => Number(item.item))) + 1,
        description: descripcionFinal,
        estimatedPrice: this.estimatedPrice,
        total: this.estimatedPrice,
        aclaraciones: '',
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
        aclaraciones: '',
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
    let proyectoSeleccionado: any = null;

    switch (this.itemTipoProyecto) {
      case 'PH':
        proyectoSeleccionado = this.itemProyectoPHSeleccionado?.[0];
        break;
      case 'PC':
        proyectoSeleccionado = this.itemProyectoPCSeleccionado?.[0];
        break;
      case 'PO':
        proyectoSeleccionado = this.itemProyectoPOSeleccionado?.[0];
        break;
      default:
        return '';
    }

    return proyectoSeleccionado?.id?.toString() || '';
  }

  seleccionarItem(item: any): void {
    if (this.isViatico && (this.cargandoComprobantes || this.errorCargaComprobantes)) return;
    this.selectedItem = item;
    this.editedItem = { ...item };
    this.selectedItemFiles = [];

    if (!this.editedItem.tipoDocumento) {
      this.editedItem.tipoDocumento = '';
    }

    if (this.isViatico && item.description.startsWith('Otro/')) {
      this.editedItem.description = 'Otro';
      this.otroGastoSeleccionadoEdit = true;
      this.otroGastoDescripcionEdit = item.description.replace('Otro/', '');
    } else {
      this.otroGastoSeleccionadoEdit = false;
      this.otroGastoDescripcionEdit = '';
    }

    if (!this.editedItem.aclaraciones) {
      this.editedItem.aclaraciones = '';
    }

    this.documentosCargados[item.item] ||= [];
    if (!this.isViatico) this.cargarDocumentosItem(item.item);

    if (!this.itemDocumentos[item.item]) {
      this.itemDocumentos[item.item] = [];
    }

    if (!this.editedItem.tipoDocumento) {
      this.editedItem.tipoDocumento = '';
    }

    this.itemRequesterSelected = this.usuarios.filter(
      (u) => u.fullName === item.requester,
    );

    this.itemProyectoPHSeleccionado = null;
    this.itemProyectoPCSeleccionado = null;
    this.itemProyectoPOSeleccionado = null;

    this.itemTipoProyecto = item.tipoProyecto;

    const proyectoId = this.extraerIdProyecto(item.projectName);

    switch (item.tipoProyecto) {
      case 'PH':
        this.itemProyectoPHSeleccionado = this.proyectosPH.filter(
          (p) => p.id?.toString() === proyectoId,
        );
        break;
      case 'PC':
        this.itemProyectoPCSeleccionado = this.proyectosPC.filter(
          (p) => p.id?.toString() === proyectoId,
        );
        break;
      case 'PO':
        this.itemProyectoPOSeleccionado = this.proyectosPO.filter(
          (p) => p.id?.toString() === proyectoId,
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
      table: 'vtc_documentos',
      opts: {
        where: {
          viatico_id: requisicionId,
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

        // Inicializar estructura para aclaraciones por documento
        if (!this.aclaracionesPorDocumento[itemNumber]) {
          this.aclaracionesPorDocumento[itemNumber] = {};
        }

        documentosFiltrados.forEach((doc: any, index: number) => {
          // Guardar aclaraciones existentes
          if (doc.aclaraciones) {
            this.aclaracionesPorDocumento[itemNumber][index] = doc.aclaraciones;
          }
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
        (doc) => doc.tipoDocumento === tipoDocumento,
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
            'error',
          );
          continue;
        }

        const archivoExistente = this.itemDocumentos[itemIndex].find(
          (doc) =>
            doc.file &&
            doc.file.name === file.name &&
            doc.file.size === file.size,
        );

        if (archivoExistente) {
          Swal.fire(
            'Advertencia',
            `El archivo ${file.name} ya ha sido seleccionado`,
            'warning',
          );
          continue;
        }

        const reader = new FileReader();

        reader.onload = () => {
          const numeroSecuencial = numeroSecuencialBase + i + 1;

          const fileId = `${tipoDocumento}_${numeroSecuencial}_${itemIndex}_${requisicionId}`;

          const documentoExistente = this.itemDocumentos[itemIndex].find(
            (doc) => doc.fileId === fileId,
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

      // Inicializar aclaraciones para este item si no existe
      if (!this.aclaracionesPorDocumento[itemIndex]) {
        this.aclaracionesPorDocumento[itemIndex] = {};
      }

      const documentosDelMismoTipo = this.itemDocumentos[itemIndex].filter(
        (doc) => doc.tipoDocumento === tipoDocumento,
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
            doc.file.size === file.size,
        );

        if (archivoExistente) {
          console.warn('Archivo duplicado detectado, omitiendo:', file.name);
          return;
        }

        const reader = new FileReader();

        reader.onload = () => {
          const numeroSecuencial = numeroSecuencialBase + index + 1;
          const docIndex = this.itemDocumentos[itemIndex].length;

          const extension = this.obtenerExtension(file.name);

          const fileId = `${tipoDocumento}_${numeroSecuencial}_${itemIndex}_${requisicionId}`;

          const documentoExistente = this.itemDocumentos[itemIndex].find(
            (doc) => doc.fileId === fileId,
          );

          if (!documentoExistente) {
            // Inicializar aclaración vacía para este documento
            this.aclaracionesPorDocumento[itemIndex][docIndex] = '';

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
    esDocumentoCargado: boolean = false,
  ): void {
    if (esDocumentoCargado) {
      const documento = this.documentosCargados[itemIndex][docIndex];

      const reqEliminar = {
        bd: this.database,
        action: 'update',
        table: 'vtc_documentos',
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
          // Eliminar también las aclaraciones asociadas
          if (this.aclaracionesPorDocumento[itemIndex]) {
            delete this.aclaracionesPorDocumento[itemIndex][docIndex];
          }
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
        // Eliminar también las aclaraciones asociadas
        if (this.aclaracionesPorDocumento[itemIndex]) {
          delete this.aclaracionesPorDocumento[itemIndex][docIndex];
        }
        this.checkForChanges();
        this.actualizarEstadoCompletado();
      }
    }
  }

  actualizarAclaracionesDocumento(
    itemIndex: number,
    docIndex: number,
    aclaracion: string,
    esDocumentoCargado: boolean = false,
  ): void {
    if (!this.aclaracionesPorDocumento[itemIndex]) {
      this.aclaracionesPorDocumento[itemIndex] = {};
    }

    this.aclaracionesPorDocumento[itemIndex][docIndex] = aclaracion;

    // Si es documento cargado, guardar en BD
    if (esDocumentoCargado) {
      const documento = this.documentosCargados[itemIndex][docIndex];
      if (documento) {
        const reqActualizar = {
          bd: this.database,
          action: 'update',
          table: 'vtc_documentos',
          opts: {
            attributes: { aclaraciones: aclaracion },
            where: {
              id: documento.id,
            },
          },
        };

        this.apiService.postPO(reqActualizar).subscribe({
          next: () => {
            console.log('Aclaraciones actualizadas correctamente');
          },
          error: (err) => {
            console.error('Error al actualizar aclaraciones:', err);
          },
        });
      }
    }

    this.checkForChanges();
  }

  editarItem(): void {
    if (!this.selectedItem) return;

    this.guardarAclaracionesDocumentos();

    this.selectedItem.description = this.editedItem.description;
    this.selectedItem.estimatedPrice = this.editedItem.estimatedPrice;
    this.selectedItem.tipoDocumento = this.editedItem.tipoDocumento || 'Otro';
    this.selectedItem.aclaraciones = this.editedItem.aclaraciones || '';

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

    this.selectedItem.documentos =
      this.itemDocumentos[this.selectedItem.item] || [];

    if (this.isViatico) this.alCambiarComprobantes();
    this.limpiarEdicion();
    this.checkForChanges();
  }

  private guardarAclaracionesDocumentos(): void {
    if (!this.selectedItem) return;

    const itemIndex = this.selectedItem.item;

    // Guardar aclaraciones para documentos cargados
    if (this.documentosCargados[itemIndex]) {
      this.documentosCargados[itemIndex].forEach(
        (doc: any, docIndex: number) => {
          if (
            this.aclaracionesPorDocumento[itemIndex] &&
            this.aclaracionesPorDocumento[itemIndex][docIndex] !== undefined
          ) {
            const aclaracion =
              this.aclaracionesPorDocumento[itemIndex][docIndex];

            // Solo actualizar si hay cambios
            if (doc.aclaraciones !== aclaracion) {
              const reqActualizar = {
                bd: this.database,
                action: 'update',
                table: 'vtc_documentos',
                opts: {
                  attributes: { aclaraciones: aclaracion },
                  where: {
                    id: doc.id,
                  },
                },
              };

              this.apiService.postPO(reqActualizar).subscribe({
                next: () => {
                  console.log(
                    'Aclaraciones actualizadas correctamente para documento cargado',
                  );
                },
                error: (err) => {
                  console.error('Error al actualizar aclaraciones:', err);
                },
              });
            }
          }
        },
      );
    }

    // Guardar aclaraciones para documentos nuevos (en memoria)
    if (this.itemDocumentos[itemIndex]) {
      this.itemDocumentos[itemIndex].forEach((doc: any, docIndex: number) => {
        if (this.aclaracionesPorDocumento[itemIndex]) {
          const offset = this.documentosCargados[itemIndex]
            ? this.documentosCargados[itemIndex].length
            : 0;
          const aclaracion =
            this.aclaracionesPorDocumento[itemIndex][offset + docIndex];

          if (aclaracion !== undefined) {
            // Guardar en el objeto del documento en memoria
            doc.aclaraciones = aclaracion;
          }
        }
      });
    }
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
      for (const doc of this.documentosCargados[item.item] || []) { doc.deleted = 1; doc.modificado = true; }
      this.comprobantesModificados = true;
      this.items.splice(index, 1);
      this.reindexarItems();
      this.checkForChanges();
    }
  }

  onDateChange(): void {
    this.checkForChanges();
  }

  private reindexarItems(): void {
    // No cambiar números: también identifican documentos ya guardados.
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
    return this.isViatico ? this.resumen.total : this.items.reduce((sum, item) => sum + Number(item.total || 0), 0);
  }

  calcularSaldoActual(): number {
    return this.isViatico ? dinero(this.viaticoPresupuesto - this.resumen.otra - this.resumen.pendiente) : 0;
  }

  private comprobantesCapturadosValidos(): boolean {
    return Object.values(this.documentosCargados).every(docs => docs.every((doc: ComprobanteGasto) => doc.deleted || !doc.modificado || comprobanteCompleto(doc)));
  }

  formValidoParaEditar(): boolean {
    if (this.isSaving || this.leyendoXml || this.cargandoComprobantes || this.errorCargaComprobantes || !this.comprobantesCapturadosValidos() || !this.hasChanges || !this.selectedRequisicion) {
      return false;
    }

    const tieneFecha = !!this.requiredDate;
    const tieneItems = this.items.length > 0 && this.items.length <= 20;

    if (this.isViatico) {
      const personasCompletas =
        this.personasSeleccionadas.length === this.numeroPersonas &&
        this.personasSeleccionadas.every(
          (seleccion) => seleccion && seleccion.length > 0,
        );
      const viaticoValido = !!(
        this.numeroPersonas > 0 &&
        this.numeroDias > 0 &&
        Number.isFinite(Number(this.viaticoPresupuesto)) && Number(this.viaticoPresupuesto) >= 0 &&
        this.viaticoTipoProyecto &&
        this.viaticoProyectoSelected &&
        this.viaticoProyectoSelected.length > 0 &&
        this.viaticoSolicitante &&
        personasCompletas
      );

      return tieneFecha && tieneItems && viaticoValido;
    }

    return tieneFecha && tieneItems;
  }

  formValidoParaCompletar(): boolean {
    if (this.isSaving || this.leyendoXml || this.cargandoComprobantes || this.errorCargaComprobantes || !this.selectedRequisicion) {
      return false;
    }

    const commonValid = !!(
      this.requiredDate &&
      this.items.length > 0 &&
      this.items.length <= 20
    );

    if (this.isViatico) {
      const personasCompletas =
        this.personasSeleccionadas.length === this.numeroPersonas &&
        this.personasSeleccionadas.every(
          (seleccion) => seleccion && seleccion.length > 0,
        );
      return (
        commonValid &&
        !!(
          this.numeroPersonas > 0 &&
          this.numeroDias > 0 &&
          Number.isFinite(Number(this.viaticoPresupuesto)) && Number(this.viaticoPresupuesto) >= 0 &&
          this.viaticoTipoProyecto &&
          this.viaticoProyectoSelected &&
          this.viaticoProyectoSelected.length > 0 &&
          this.viaticoSolicitante &&
          personasCompletas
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
    return (
      !this.hasChanges &&
      !!(this.requisitionNumber && this.requiredDate && this.items.length > 0)
    );
  }

  getMinDate(): string {
    const today = new Date();
    const pastDate = new Date(today);
    pastDate.setDate(today.getDate() - 15);
    return pastDate.toISOString().split('T')[0];
  }

  onSubmit(): void {
    if (!this.formValidoParaEditar()) return;
    Swal.fire({
      title: '¿Guardar cambios?',
      text: '¿Estás seguro de guardar los cambios en este viático?',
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

  private async guardarViatico(completarDespues: boolean = false): Promise<void> {
    if (this.isSaving || this.leyendoXml || !this.comprobantesCapturadosValidos()) return;
    this.isSaving = true;
    Swal.fire({ title: 'Guardando viático...', allowOutsideClick: false, allowEscapeKey: false, didOpen: () => Swal.showLoading() });
    const post = async (table: string, action: string, opts: unknown) => {
      const response: any = await firstValueFrom(this.apiService.postPO({ bd: this.database, table, action, opts }));
      if (response.result !== true) throw new Error('El servidor no confirmó el guardado.');
    };
    try {
      await post('v_t_c', 'update', { where: { name: this.viaticoNumber }, attributes: {
        requireddate: this.requiredDate, numeropersonas: this.numeroPersonas, numerodias: this.numeroDias,
        solicitadopor: this.viaticoSolicitante, presupuesto: this.viaticoPresupuesto, presupuesto_final: this.calcularSaldoActual(),
        tipoproyecto: this.viaticoTipoProyecto, proyecto: this.viaticoProyectoSelected?.[0]?.id,
        total: this.calcularTotal(), modified_by_id: this.idUser, personas: JSON.stringify(this.personasViatico),
        personas_detalle: JSON.stringify(this.personasSeleccionadas.map((seleccion, index) => ({ indice: index + 1, usuario_id: seleccion[0]?.no_nomina, nombre_completo: seleccion[0]?.fullName }))),
      } });
      await post('vtc_items', 'update', { attributes: { deleted: 1 }, where: { viatico_id: this.viaticoNumber } });
      const rows: Record<string, unknown[]> = { viatico_id: [], item_number: [], description: [], total: [], aclaraciones: [] };
      for (const item of this.items) {
        rows['viatico_id'].push(this.viaticoNumber); rows['item_number'].push(item.item); rows['description'].push(item.description);
        rows['total'].push(item.total); rows['aclaraciones'].push(item.aclaraciones || '');
      }
      await post('vtc_items', 'createSeveral', { attributes: rows });
      await this.comprobantesService.guardar(this.viaticoNumber, this.documentosCargados, this.database);
      this.comprobantesModificados = false;
      if (completarDespues) await this.marcarComoCompletado();
      else this.mostrarExito();
    } catch (error) {
      Swal.fire('Guardado pendiente', (error instanceof Error ? error.message : 'No se pudo guardar.') + ' Los datos y archivos pendientes permanecen en pantalla para reintentar.', 'error');
    } finally { this.isSaving = false; }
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
      table: 'v_t_c',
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
          requisitionnumber: requisicionData.requisition_number,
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
      table: 'vtc_items',
      opts: {
        attributes: { deleted: 1 },
        where: {
          viatico_id: requisicionData.requisition_number,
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
      viatico_id: requisicionData.requisition_number,
      item_number: item.item,
      description: item.description,
      quantity: item.qty,
      unit: item.unit,
      requester: item.requester,
      project_name: item.projectName,
      estimated_price: item.estimatedPrice,
      total: item.total,
      aclaraciones: item.aclaraciones || '',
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
      table: 'vtc_items',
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
      'success',
    );
    Object.keys(this.itemDocumentos).forEach((key) => {
      this.itemDocumentos[parseInt(key)] = [];
    });
    this.checkForChanges();
    this.recargarPagina();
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
          this.mostrarExito();
        },
        error: (err) => {
          console.error('Error al cargar la plantilla Word:', err);
          Swal.fire('Error', 'No se pudo cargar la plantilla Word', 'error');
        },
      });
  }

  completarRequisicion(): void {
    if (this.isSaving || this.leyendoXml) return;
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
      title: '¿Completar viático?',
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

  verificarDocumentosPorItem(): boolean {
    if (this.isViatico) {
      return this.items.length > 0 && this.items.every(item => {
        const docs = (this.documentosCargados[item.item] || []).filter((doc: ComprobanteGasto) => !doc.deleted);
        return docs.length > 0 && docs.every(comprobanteCompleto) &&
          Math.abs(dinero(docs.reduce((sum: number, doc: ComprobanteGasto) => sum + Number(doc.total), 0)) - Number(item.total)) <= 0.01;
      });
    }
    if (this.items.length === 0) return false;

    for (const item of this.items) {
      const itemNumber = item.item;

      const documentosCargados = this.documentosCargados[itemNumber] || [];

      const documentosNuevos = this.itemDocumentos[itemNumber] || [];

      const totalDocumentos =
        documentosCargados.length + documentosNuevos.length;

      if (totalDocumentos === 0) {
        return false;
      }
    }

    return true;
  }

  private async marcarComoCompletado(): Promise<void> {
    const response: any = await firstValueFrom(this.apiService.postPO({ bd: this.database, action: 'update', table: 'v_t_c',
      opts: { attributes: { finalizado: 1, modified_by_id: this.idUser }, where: { name: this.isViatico ? this.viaticoNumber : this.requisitionNumber } } }));
    if (response.result !== true) throw new Error('No se pudo marcar el viático como completado.');
    if (this.isViatico) this.enviarCorreoCompletado();
    await Swal.fire('¡Completado!', 'El registro se guardó y quedó listo para validación.', 'success');
    window.location.reload();
  }

  private async subirDocumentosItems(
    requisicionData: any,
    completarDespues: boolean = false,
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
              viatico_id: requisicionNumber,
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

      const subidaExitosa = await this.mostrarResultadoFinal(
        resultados,
        documentosParaSubir.length,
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
        }
      }
    } catch (error) {
      console.error('Error crítico en el proceso de subida:', error);
      Swal.fire(
        'Error',
        'Ocurrió un error inesperado al subir los documentos',
        'error',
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
            doc.name,
          ),
        });

        console.log(
          `Subiendo documento ${numeroDocumento}/${totalDocumentos}: ${
            doc.name
          } (${this.formatearBytes(doc.size)})`,
        );

        await this.subirDocumentoIndividual(doc, i);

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

  itemRequiereAclaraciones(item: any): boolean {
    if (!item || !item.description) return false;

    const descripcion = item.description.toLowerCase();
    return descripcion.includes('alimentos') || descripcion.includes('otro');
  }

  private subirDocumentoIndividual(doc: any, docIndex: number): Promise<any> {
    return new Promise((resolve, reject) => {
      const formData = new FormData();
      formData.append('file', doc.file, doc.name);
      formData.append('viatico_id', doc.viatico_id);
      formData.append('item_number', doc.item_number.toString());
      formData.append('tipo', 'item');
      formData.append('tipo_documento', doc.tipo_documento);
      formData.append('file_id', doc.fileId);

      const itemNumber = doc.item_number;
      if (
        this.aclaracionesPorDocumento[itemNumber] &&
        this.aclaracionesPorDocumento[itemNumber][docIndex] !== undefined
      ) {
        formData.append(
          'aclaraciones',
          this.aclaracionesPorDocumento[itemNumber][docIndex] || '',
        );
      }

      // Añadir aclaraciones si el tipo de documento es Alimentos u Otro
      const item = this.items.find((i) => i.item === doc.item_number);
      if (item && this.itemRequiereAclaraciones(item)) {
        const itemNumber = doc.item_number;
        const docIndex = this.itemDocumentos[itemNumber]?.findIndex(
          (d) => d.fileId === doc.fileId,
        );
        if (
          docIndex !== -1 &&
          this.aclaracionesPorDocumento[itemNumber]?.[docIndex]
        ) {
          formData.append(
            'aclaraciones',
            this.aclaracionesPorDocumento[itemNumber][docIndex] || '',
          );
        }
      }

      const timeout = setTimeout(() => {
        reject(new Error('Timeout: La subida tardó demasiado'));
      }, 60000);

      this.http
        .post<any>(Global.URLViatico + this.uploadFile, formData)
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

  private async mostrarResultadoFinal(
    resultados: { exitosos: any[]; fallidos: { doc: any; error: any }[] },
    totalDocumentos: number,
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
                  `<li><small><strong>${f.doc.name}</strong>: ${f.error}</small></li>`,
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

  onTipoDocumentoChange(): void {
    const fileInput = document.querySelector('#fileInput') as HTMLInputElement;
    if (fileInput) {
      fileInput.value = '';
    }

    this.checkForChanges();
  }

  getDocumentUrl(url: string): string {
    const urlFile = url.substring(2);
    const urlDomain = window.location.host.includes('192.168.1')
      ? '192.168.1.201'
      : '26.187.160.72';
    const timestamp = new Date().getTime();
    return `http://${urlDomain}:81/viaticos/${urlFile}?t=${timestamp}`;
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
    if (this.pdfs.length > 0 && this.pdfs[0].uploaded) {
      Swal.fire(
        'Advertencia',
        'Ya existe un documento adjunto. Elimínelo primero para subir uno nuevo.',
        'warning',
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
      formData.append('viatico_id', this.requisitionNumber);
      formData.append('tipo', 'principal');

      this.http
        .post<any>(Global.URLViatico + this.uploadFile, formData)
        .subscribe({
          next: (response) => {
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
        table: 'vtc_documentos',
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
      table: 'vtc_documentos',
      opts: {
        where: {
          viatico_id: this.requisitionNumber,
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
              this.requisitionNumber,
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

  private cargarDocumentosDeTodosLosItems(): void {
    const folioConsultado = this.viaticoNumber;
    if (!this.selectedRequisicion || this.items.length === 0) {
      this.cargandoComprobantes = false;
      this.actualizarEstadoCompletado();
      return;
    }

    const requisicionId = this.isViatico
      ? this.viaticoNumber
      : this.requisitionNumber;

    this.cargandoComprobantes = true;
    this.errorCargaComprobantes = false;
    const reqDocumentos = {
      bd: this.database,
      action: 'get',
      table: 'vtc_documentos',
      opts: {
        where: {
          viatico_id: requisicionId,
          deleted: 0,
        },
      },
    };

    this.apiService.postPO(reqDocumentos).subscribe({
      next: (res: any) => {
        if (this.viaticoNumber !== folioConsultado) return;
        this.cargandoComprobantes = false;
        if (!Array.isArray(res.result)) { this.errorCargaComprobantes = true; return; }
        const todosDocumentos = res.result || [];

        this.documentosCargados = {};
        this.aclaracionesPorDocumento = {};
        this.comprobantesModificados = false;

        todosDocumentos.forEach((doc: any) => {
          const itemNumber = this.extraerNumeroItemDeDocumento(doc);

          if (itemNumber > 0) {
            if (!this.documentosCargados[itemNumber]) {
              this.documentosCargados[itemNumber] = [];
            }

            if (!this.aclaracionesPorDocumento[itemNumber]) {
              this.aclaracionesPorDocumento[itemNumber] = {};
            }

            if (this.esDocumentoPrincipal(doc)) {
              return;
            }

            const docIndex = this.documentosCargados[itemNumber].length;
            this.documentosCargados[itemNumber].push(normalizarComprobante(doc));

            // Cargar aclaraciones existentes
            if (doc.aclaraciones) {
              this.aclaracionesPorDocumento[itemNumber][docIndex] =
                doc.aclaraciones;
            }
          }
        });

        this.actualizarEstadoCompletado();
      },
      error: (err) => {
        if (this.viaticoNumber !== folioConsultado) return;
        this.cargandoComprobantes = false;
        this.errorCargaComprobantes = true;
        console.error('Error al cargar documentos de todos los ítems:', err);
        this.documentosCargados = {};
        this.aclaracionesPorDocumento = {};
        this.actualizarEstadoCompletado();
      },
    });
  }

  private extraerNumeroItemDeDocumento(doc: ComprobanteGasto): number {
    return numeroPartida(doc);
  }

  private esDocumentoPrincipal(doc: any): boolean {
    if (numeroPartida(doc) > 0) return false;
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

  private resetearSelectorTipoDocumento(): void {
    if (this.editedItem) {
      this.editedItem.tipoDocumento = '';
    }

    this.selectedDocumentType = '';

    this.checkForChanges();
  }

  private resetearFormularioParcial(): void {
    this.cargandoComprobantes = false;
    this.errorCargaComprobantes = false;
    this.selectedItem = null;
    this.viaticoNumber = '';
    this.requiredDate = '';
    this.items = [];
    this.numeroPersonas = 0;
    this.numeroDias = 0;
    this.viaticoPresupuesto = 0;
    this.viaticoTipoProyecto = '';
    this.viaticoSolicitante = '';
    this.viaticoSolicitanteSelected = [];
    this.viaticoProyectoSelected = null;
    this.originalData = null;
    this.documentosCargados = {};
    this.aclaracionesPorDocumento = {};
    this.hasChanges = false;
  }

  private extraerIdProyecto(nombreProyecto: string): string {
    if (!nombreProyecto) return '';

    const partes = nombreProyecto.trim().split(/\s+/);
    return partes.length > 0 ? partes[0] : '';
  }

  private enviarCorreoCompletado(): void {
    const proyectoNombre =
      this.viaticoProyectoSelected && this.viaticoProyectoSelected.length > 0
        ? this.viaticoProyectoSelected[0]?.name ||
          this.viaticoProyectoSelected[0]?.nombre ||
          'No especificado'
        : 'No especificado';

    const cuerpoCorreo = this.generarCuerpoCorreoCompletado(proyectoNombre);

    const mailData = {
      from: 'notificacion_sistemas@hvtest.com.mx',
      name: 'HV Notificación de Viático',
      subject: `Viático ${this.viaticoNumber} listo para validar`,
      body: cuerpoCorreo,
      correos: [
        {
          email: 'agarcia@hvtest.com.mx',
          name: 'Alvaro Moctezuma Garcia Hernandez',
        },
        {
          email: 'ggarcia@hvtest.com.mx',
          name: 'Alondra Gisell García Sánchez',
        },
      ],
    };

    console.log('Enviando correo de viático completado:', mailData);

    this.http
      .post(Global.URLViatico + 'mailCompletar.php', mailData)
      .subscribe({
        next: (response: any) => {
          console.log('Correo de viático completado enviado exitosamente');
        },
        error: (err) => {
          console.error('Error al enviar correo de viático completado:', err);
        },
      });
  }

  private generarCuerpoCorreoCompletado(proyectoNombre: string): string {
    return `
  <!DOCTYPE html>
  <html lang="es">
  <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Viático Listo para Validar</title>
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
              <h2>✅ Viático Listo para Validar</h2>
              <p>Se ha completado un viático que está listo para su validación.</p>
          </div>
          
          <div class="info-section">
              <h4>Información del Viático:</h4>
              <p><strong>Número de Viático:</strong> ${this.viaticoNumber}</p>
              <p><strong>Proyecto:</strong> ${proyectoNombre}</p>
              <p><strong>Solicitado por:</strong> ${this.viaticoSolicitante}</p>
          </div>
          
          <p>El viático ha sido completado por el solicitante y está listo para ser validado.</p>
          
          <a href="http://192.168.1.200:81/administracion/val-viaticos" class="btn-validar">
              📋 Validar Viático
          </a>
          
          <p style="margin-top: 20px; font-size: 0.9em; color: #6c757d;">
              Este es un mensaje automático, por favor no responder.
          </p>
      </div>
  </body>
  </html>
  `;
  }

  getPlaceholderAclaraciones(item: any): string {
    if (!item || !item.description) {
      return 'Ingrese aclaraciones específicas para este documento...';
    }

    const descripcion = item.description.toLowerCase();

    if (descripcion.includes('alimentos')) {
      return 'Ingrese las iniciales de las personas que comieron (ejemplo: JOH, LMZ, JD)';
    } else if (descripcion.includes('otro')) {
      return 'Ingrese aclaraciones específicas para este documento...';
    }

    return 'Ingrese aclaraciones específicas para este documento...';
  }

  redondearSaldoInicial(): void {
    if (this.viaticoPresupuesto) {
      this.viaticoPresupuesto = Math.round(this.viaticoPresupuesto * 100) / 100;
    }
  }
}
