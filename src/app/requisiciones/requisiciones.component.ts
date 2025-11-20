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
import { forkJoin } from 'rxjs';

@Component({
  selector: 'app-requisiciones',
  templateUrl: './requisiciones.component.html',
  styleUrls: ['./requisiciones.component.scss'],
})
export class RequisicionesComponent implements OnInit {
  idUser: any;

  isTesting: boolean = false;
  database: string = this.isTesting ? 'prueba' : 'hvtest2';

  // Datos generales
  requisitionNumber: string = '';
  requiredDate: string = '';

  // Items de la requisición
  items: any[] = [];
  qty: number = 0;
  unit: string = '';
  description: string = '';
  estimatedPrice: number = 0;
  itemRequester: string = '';
  itemProject: string = '';
  usuarios: any[] = [];

  // Control de formulario
  formInvalido: boolean = true;
  qtyError: boolean = false;
  priceError: boolean = false;

  // Item seleccionado para edición
  selectedItem: any;
  editedItem: any = {};

  // Proyectos asociados
  proyectosPH: any[] = [];
  proyectosPC: any[] = [];
  proyectosPO: any[] = [];
  itemTipoProyecto: string = '';
  itemProyectoPHSeleccionado: any = null;
  itemProyectoPCSeleccionado: any = null;
  itemProyectoPOSeleccionado: any = null;

  itemRequesterSelected: any[] = []; // Para el binding del dropdown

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
    private route: ActivatedRoute,
    private apiService: ApiService,
    private http: HttpClient
  ) {}

  ngOnInit(): void {
    this.cargarUsuarios();
    this.cargarProyectos();
    this.generarNumeroRequisicion();

    this.route.queryParams.subscribe((params: any) => {
      this.idUser = params['id'];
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

  private generarNumeroRequisicion(): void {
    const currentYear = new Date().getFullYear();
    const yearPrefix = `-${currentYear}`;

    const req = {
      bd: this.database,
      action: 'get',
      table: 'requisition',
      opts: { deleted: 0 },
    };

    const reqd = {
      bd: this.database,
      action: 'get',
      table: 'requisition',
      opts: { deleted: 1 },
    };

    forkJoin([
      this.apiService.postPO(req),
      this.apiService.postPO(reqd),
    ]).subscribe(([resActive, resDeleted]: [any, any]) => {
      const allRequisitions = [
        ...(resActive.result || []),
        ...(resDeleted.result || []),
      ];

      if (allRequisitions.length > 0) {
        const currentYearReqs = allRequisitions.filter((r: any) => {
          const reqNum = r.requisitionnumber || '';
          return reqNum.startsWith('RQ') && reqNum.endsWith(yearPrefix);
        });

        if (currentYearReqs.length > 0) {
          const maxNum = currentYearReqs
            .map((r: any) => {
              const reqNum = r.requisitionnumber || '';
              const numPart = reqNum.split('-')[0].replace('RQ', '');
              return parseInt(numPart);
            })
            .filter((n: number) => !isNaN(n))
            .reduce((max: number, n: number) => (n > max ? n : max), 0);

          this.requisitionNumber = `RQ${(maxNum + 1)
            .toString()
            .padStart(3, '0')}${yearPrefix}`;
        } else {
          this.requisitionNumber = `RQ001${yearPrefix}`;
        }
      } else {
        this.requisitionNumber = `RQ001${yearPrefix}`;
      }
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
      this.proyectosPH = (res.result || []).map((proyecto: any) => ({
        ...proyecto,
        name: proyecto.name || proyecto.nombre || 'Sin nombre',
        id: proyecto.id || proyecto.name || proyecto.nombre,
      }));
    });

    // PC
    const reqPC = {
      bd: this.database,
      action: 'get',
      table: 'opportunity_calpro',
      opts: {},
    };
    this.apiService.postPO(reqPC).subscribe((res: any) => {
      this.proyectosPC = (res.result || []).map((proyecto: any) => ({
        ...proyecto,
        name: proyecto.name || proyecto.nombre || 'Sin nombre',
        id: proyecto.id || proyecto.name || proyecto.nombre,
      }));
    });

    // PO
    const reqPO = {
      bd: this.database,
      action: 'get',
      table: 'purchase_order',
      opts: {},
    };
    this.apiService.postPO(reqPO).subscribe((res: any) => {
      this.proyectosPO = (res.result || []).map((proyecto: any) => ({
        ...proyecto,
        name: proyecto.name || proyecto.nombre || 'Sin nombre',
        id: proyecto.id || proyecto.name || proyecto.nombre,
      }));
    });
  }

  agregarItem(event: Event): void {
    event.preventDefault();

    if (this.items.length >= 20) {
      Swal.fire(
        'Límite alcanzado',
        'No se pueden agregar más de 20 items',
        'warning'
      );
      return;
    }

    if (!this.validarItemAntesDeAgregar()) {
      return;
    }

    const itemProject = this.obtenerNombreProyecto();
    const newItem = this.crearNuevoItem(itemProject);
    this.items.push(newItem);

    this.limpiarForm();
  }

  private validarItemAntesDeAgregar(): boolean {
    return !(
      this.qty <= 0 ||
      !this.unit ||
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
          this.itemProyectoPHSeleccionado[0]?.name ||
          this.itemProyectoPHSeleccionado[0]?.nombre ||
          ''
        );
      case 'PC':
        return (
          this.itemProyectoPCSeleccionado[0]?.name ||
          this.itemProyectoPCSeleccionado[0]?.nombre ||
          ''
        );
      case 'PO':
        return (
          this.itemProyectoPOSeleccionado[0]?.name ||
          this.itemProyectoPOSeleccionado[0]?.nombre ||
          ''
        );
      default:
        return '';
    }
  }

  private crearNuevoItem(projectName: string): any {
    return {
      item: this.items.length + 1,
      description: this.description,
      qty: this.qty,
      unit: this.unit,
      requester: this.itemRequester,
      tipoProyecto: this.itemTipoProyecto,
      projectName: projectName,
      estimatedPrice: this.estimatedPrice,
      total: this.qty * this.estimatedPrice,
    };
  }

  editarItem(): void {
    if (!this.selectedItem) return;

    // Actualizar datos básicos
    this.selectedItem.description = this.editedItem.description;
    this.selectedItem.estimatedPrice = this.editedItem.estimatedPrice;
    this.selectedItem.qty = this.editedItem.qty;
    this.selectedItem.unit = this.editedItem.unit;

    // Actualizar solicitante
    if (this.itemRequesterSelected && this.itemRequesterSelected.length > 0) {
      this.selectedItem.requester = this.itemRequesterSelected[0].fullName;
    }

    // Actualizar proyecto
    this.selectedItem.tipoProyecto = this.itemTipoProyecto;
    this.selectedItem.projectName = this.obtenerNombreProyecto();

    // Recalcular total
    this.selectedItem.total =
      this.selectedItem.qty * this.selectedItem.estimatedPrice;

    this.limpiarEdicion();
  }

  eliminarItem(item: any): void {
    const index = this.items.indexOf(item);
    if (index > -1) {
      this.items.splice(index, 1);
      this.reindexarItems();
    }
  }

  private reindexarItems(): void {
    this.items.forEach((item, i) => {
      item.item = i + 1;
    });
  }

  seleccionarItem(item: any): void {
    this.selectedItem = item;
    this.editedItem = { ...item };

    // Establecer el solicitante seleccionado
    this.itemRequesterSelected = this.usuarios.filter(
      (u) => u.fullName === item.requester
    );

    // Establecer el tipo de proyecto y proyecto seleccionado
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

  limpiarForm(): void {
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
  }

  private limpiarEdicion(): void {
    this.editedItem = {};
    this.selectedItem = null;
  }

  calcularTotal(): number {
    return this.items.reduce((sum, item) => sum + (item.total || 0), 0);
  }

  formValido(): boolean {
    const currentYear = new Date().getFullYear();
    const reqYear = parseInt(this.requisitionNumber.split('-')[1]);

    return !!(
      this.requiredDate &&
      this.items.length > 0 &&
      this.items.length <= 20 &&
      reqYear === currentYear
    );
  }

  onSubmit(): void {
    Swal.fire({
      title: '¿Confirmar requisición?',
      text: '¿Estás seguro de enviar esta requisición?',
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Sí, enviar',
      cancelButtonText: 'Cancelar',
    }).then((result) => {
      if (result.isConfirmed) {
        this.enviarRequisicion();
      }
    });
  }

  private enviarRequisicion(): void {
    Swal.fire({
      title: 'Guardando requisición...',
      text: 'Por favor espere',
      icon: 'info',
      timer: 3500,
      timerProgressBar: true,
      showConfirmButton: false,
      allowOutsideClick: false,
    });

    const reqUltimoId = {
      bd: this.database,
      action: 'get',
      table: 'requisition',
      opts: {
        attributes: ['id'],
      },
    };

    this.apiService.postPO(reqUltimoId).subscribe((res: any) => {
      let nuevoId = 1;
      if (res.result && res.result.length > 0) {
        const maxId = res.result
          .map((r: any) => parseInt(r.id, 10))
          .filter((n: number) => !isNaN(n))
          .reduce((max: number, n: number) => (n > max ? n : max), 0);
        nuevoId = maxId + 1;
      }

      const currentDate = new Date().toISOString().split('T')[0];
      let date = new Date();
      let month = date.getMonth() + 1;

      const requisicionData = {
        created_by_id: this.idUser,
        requisition_number: this.requisitionNumber,
        required_date: this.requiredDate,
        register_date:
          date.getUTCFullYear() +
          '-' +
          month +
          '-' +
          date.getUTCDate() +
          ' ' +
          date.getUTCHours() +
          ':' +
          date.getUTCMinutes() +
          ':' +
          date.getUTCSeconds(),
        total: this.calcularTotal(),
        items: this.items,
        id: nuevoId,
      };

      const reqPrincipal = {
        bd: this.database,
        action: 'create',
        table: 'requisition',
        opts: {
          attributes: {
            id: requisicionData.id,
            name: requisicionData.requisition_number,
            requisitionnumber: requisicionData.requisition_number,
            requireddate: requisicionData.required_date,
            created_at: requisicionData.register_date,
            total: requisicionData.total,
            created_by_id: requisicionData.created_by_id,
          },
        },
      };

      this.apiService.postPO(reqPrincipal).subscribe({
        next: (res: any) => {
          console.log('Requisición guardada:', res);
          this.guardarItemsRequisicion(requisicionData);
        },
        error: (err) => {
          console.error('Error al guardar la requisición:', err);
          Swal.fire('Error', 'No se pudo guardar la requisición', 'error');
        },
      });
    });
  }

  private guardarItemsRequisicion(requisicionData: any): void {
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
      next: (res: any) => {
        // this.generarDocumentoWord();
        this.mostrarExito();
      },
      error: (err) => {
        console.error('Error al guardar los items:', err);
        Swal.fire(
          'Error',
          'No se pudieron guardar los items de la requisición',
          'error'
        );
      },
    });
  }

  private mostrarExito(): void {
    Swal.fire(
      '¡Enviado!',
      'La requisición ha sido enviada correctamente.',
      'success'
    ).then(() => {
      window.location.reload();
    });

    this.resetearFormulario();
  }

  private resetearFormulario(): void {
    this.requiredDate = '';
    this.items = [];
    this.generarNumeroRequisicion();
    this.limpiarForm();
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
}
