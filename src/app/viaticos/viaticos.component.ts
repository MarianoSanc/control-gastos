import { HttpClient } from '@angular/common/http';
import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import Swal from 'sweetalert2';
import { ApiService } from '../api.service';
import { IDropdownSettings } from 'ng-multiselect-dropdown';
import { forkJoin } from 'rxjs';

@Component({
  selector: 'app-viaticos',
  templateUrl: './viaticos.component.html',
  styleUrls: ['./viaticos.component.scss'],
})
export class ViaticosComponent implements OnInit {
  idUser: any;

  isTesting: boolean = false;
  database: string = this.isTesting ? 'prueba' : 'hvtest2';

  // Datos generales
  viaticoNumber: string = '';
  requiredDate: string = '';

  // Campos específicos para viáticos
  numeroPersonas: number = 0;
  numeroDias: number = 0;
  viaticoSolicitante: string = '';
  viaticoPresupuesto: number = 0;
  viaticoTipoProyecto: string = '';
  viaticoProyectoSelected: any = null;

  // Saldo actual del usuario seleccionado
  saldoActualUsuario: number = 0;

  // Items del viático
  items: any[] = [];
  description: string = '';
  estimatedPrice: number = 0;
  usuarios: any[] = [];

  // Item seleccionado para edición
  selectedItem: any;
  editedItem: any = {};

  // Proyectos asociados
  proyectosPH: any[] = [];
  proyectosPC: any[] = [];
  proyectosPO: any[] = [];

  viaticoSolicitanteSelected: any[] = [];

  gastosViaticos: any[] = [];
  otroGastoSeleccionado: boolean = false;
  otroGastoDescripcion: string = '';
  otroGastoSeleccionadoEdit: boolean = false;
  otroGastoDescripcionEdit: string = '';

  isSubmitting: boolean = false;
  isLoading: boolean = false;

  personasViatico: any[] = [];
  personasSeleccionadas: any[][] = [];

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
    private http: HttpClient,
  ) {}

  ngOnInit(): void {
    this.cargarUsuarios();
    this.cargarProyectos();
    this.cargarGastosViaticos();
    this.generarNumeroViatico();
    this.personasSeleccionadas = [];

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

  // --- Nuevo método para obtener saldo actual del usuario ---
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
        const anioActual = new Date().getFullYear();
        let saldo = 30000; // saldo inicial por año

        // Filtrar movimientos del año actual y calcular saldo acumulado
        const movimientosAnioActual = movimientos.filter((m: any) => {
          const fecha = new Date(m.fecha);
          return fecha.getFullYear() === anioActual;
        });

        for (const mov of movimientosAnioActual) {
          saldo += (mov.monto_deposito || 0) - (mov.monto_retiro || 0);
        }

        this.saldoActualUsuario = saldo;
        this.viaticoPresupuesto = saldo;
        this.redondearSaldoInicial();
      },
      error: (err) => {
        console.error('Error al cargar saldo del usuario:', err);
        this.saldoActualUsuario = 30000; // valor por defecto en caso de error
      },
    });
  }

  // Modificado: ahora carga el saldo al seleccionar solicitante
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
      this.viaticoPresupuesto = 0;
    }
  }

  private generarNumeroViatico(): void {
    const currentYear = new Date().getFullYear();
    const yearPrefix = `-${currentYear}`;

    const req = {
      bd: this.database,
      action: 'get',
      table: 'v_t_c',
      opts: { deleted: 0 },
    };

    const reqd = {
      bd: this.database,
      action: 'get',
      table: 'v_t_c',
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
          const reqNum = r.name || '';
          return reqNum.startsWith('VTC') && reqNum.endsWith(yearPrefix);
        });

        if (currentYearReqs.length > 0) {
          const maxNum = currentYearReqs
            .map((r: any) => {
              const reqNum = r.name || '';
              const numPart = reqNum.split('-')[0].replace('VTC', '');
              return parseInt(numPart);
            })
            .filter((n: number) => !isNaN(n))
            .reduce((max: number, n: number) => (n > max ? n : max), 0);

          this.viaticoNumber = `VTC${(maxNum + 1)
            .toString()
            .padStart(3, '0')}${yearPrefix}`;
        } else {
          this.viaticoNumber = `VTC001${yearPrefix}`;
        }
      } else {
        this.viaticoNumber = `VTC001${yearPrefix}`;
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
        id: proyecto.id,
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
        id: proyecto.id,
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
        id: proyecto.id,
      }));
    });
  }

  onNumeroPersonasChange(): void {
    const nuevoNumero = this.numeroPersonas;
    const actualNumero = this.personasSeleccionadas.length;

    if (nuevoNumero > actualNumero) {
      // Agregar nuevos selectores vacíos
      for (let i = actualNumero; i < nuevoNumero; i++) {
        this.personasSeleccionadas.push([]);
      }
    } else {
      // Reducir el array
      this.personasSeleccionadas = this.personasSeleccionadas.slice(
        0,
        nuevoNumero,
      );
    }

    // Actualizar el array de personas
    this.actualizarPersonasViatico();
  }

  actualizarPersonasViatico(): void {
    this.personasViatico = this.personasSeleccionadas
      .filter((seleccion) => seleccion && seleccion.length > 0)
      .map((seleccion) => seleccion[0].fullName);
  }

  onChangePersona(index: number): void {
    this.actualizarPersonasViatico();
  }

  agregarItem(event: Event): void {
    event.preventDefault();

    if (this.items.length >= 20) {
      Swal.fire(
        'Límite alcanzado',
        'No se pueden agregar más de 20 items',
        'warning',
      );
      return;
    }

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
    this.limpiarForm();
  }

  editarItem(): void {
    if (!this.selectedItem) return;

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

    if (item.description.startsWith('Otro/')) {
      this.editedItem.description = 'Otro';
      this.otroGastoSeleccionadoEdit = true;
      this.otroGastoDescripcionEdit = item.description.replace('Otro/', '');
    } else {
      this.otroGastoSeleccionadoEdit = false;
      this.otroGastoDescripcionEdit = '';
    }
  }

  limpiarForm(): void {
    this.description = '';
    this.estimatedPrice = 0;
    this.otroGastoSeleccionado = false;
    this.otroGastoDescripcion = '';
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

  private limpiarEdicion(): void {
    this.editedItem = {};
    this.selectedItem = null;
    this.otroGastoSeleccionadoEdit = false;
    this.otroGastoDescripcionEdit = '';
  }

  calcularTotal(): number {
    return this.items.reduce((sum, item) => sum + (item.total || 0), 0);
  }

  calcularSaldoActual(): number {
    const total = this.calcularTotal();
    return this.viaticoPresupuesto - total;
  }

  formValido(): boolean {
    const currentYear = new Date().getFullYear();
    const viaticoYear = parseInt(this.viaticoNumber.split('-')[1]);
    const personasCompletas =
      this.personasSeleccionadas.length === this.numeroPersonas &&
      this.personasSeleccionadas.every(
        (seleccion) => seleccion && seleccion.length > 0,
      );

    return !!(
      this.requiredDate &&
      this.items.length > 0 &&
      this.items.length <= 20 &&
      viaticoYear === currentYear &&
      this.viaticoSolicitante &&
      this.numeroPersonas > 0 &&
      this.numeroDias > 0 &&
      this.viaticoPresupuesto &&
      this.viaticoPresupuesto <= this.saldoActualUsuario && // Validar que no exceda el saldo disponible
      this.viaticoTipoProyecto &&
      this.viaticoProyectoSelected &&
      personasCompletas
    );
  }

  onSubmit(): void {
    Swal.fire({
      title: '¿Confirmar viático?',
      text: '¿Estás seguro de enviar este viático?',
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Sí, enviar',
      cancelButtonText: 'Cancelar',
    }).then((result) => {
      if (result.isConfirmed) {
        this.verificarYEnviarViatico();
      }
    });
  }

  private verificarYEnviarViatico(intentos: number = 0): void {
    const verificarReq = {
      bd: this.database,
      action: 'get',
      table: 'v_t_c',
      opts: {
        where: {
          name: this.viaticoNumber,
        },
      },
    };

    this.apiService.postPO(verificarReq).subscribe({
      next: (res: any) => {
        if (res.result && res.result.length > 0) {
          const current = this.viaticoNumber;
          const [prefix, year] = current.split('-');
          const numPart = prefix.replace('VTC', '');
          const nextNum = (parseInt(numPart, 10) + 1)
            .toString()
            .padStart(3, '0');
          const sugerido = `VTC${nextNum}-${year}`;

          Swal.fire({
            title: 'Advertencia',
            text: `Número ${current} ya existe, generando nuevo número como ${sugerido}...`,
            icon: 'warning',
            timer: 5500,
            timerProgressBar: true,
            showConfirmButton: false,
            allowOutsideClick: false,
          });
          this.generarNumeroViatico();
          setTimeout(() => {
            this.verificarYEnviarViatico(intentos + 1);
          }, 5500);
        } else {
          this.enviarViatico();
        }
      },
      error: (err) => {
        console.error('Error al verificar número:', err);
        Swal.fire({
          title: 'Advertencia',
          text: 'No se pudo verificar la disponibilidad del número. Se procederá con el guardado.',
          icon: 'warning',
          showCancelButton: true,
          confirmButtonText: 'Continuar',
          cancelButtonText: 'Cancelar',
        }).then((result) => {
          if (result.isConfirmed) {
            this.enviarViatico();
          }
        });
      },
    });
  }

  private async enviarViatico(): Promise<void> {
    Swal.fire({
      title: 'Guardando viático...',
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
      table: 'v_t_c',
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

      const saldoActual = this.calcularSaldoActual();

      if (
        !this.viaticoProyectoSelected ||
        this.viaticoProyectoSelected.length === 0
      ) {
        Swal.fire('Error', 'Debe seleccionar un proyecto', 'error');
        return;
      }

      const viaticoData = {
        created_by_id: this.idUser,
        viatico_number: this.viaticoNumber,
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
        numero_personas: this.numeroPersonas,
        numero_dias: this.numeroDias,
        solicitado_por: this.viaticoSolicitante,
        presupuesto: this.viaticoPresupuesto,
        presupuesto_final: saldoActual,
        tipo_proyecto: this.viaticoTipoProyecto,
        proyecto: this.viaticoProyectoSelected[0]?.id,
        total: this.calcularTotal(),
        items: this.items,
        id: nuevoId,
        personas: this.personasViatico,
        personas_detalle: this.personasSeleccionadas.map(
          (seleccion, index) => ({
            indice: index + 1,
            usuario_id: seleccion[0]?.no_nomina,
            nombre_completo: seleccion[0]?.fullName,
          }),
        ),
      };

      const reqPrincipal = {
        bd: this.database,
        action: 'create',
        table: 'v_t_c',
        opts: {
          attributes: {
            id: viaticoData.id,
            name: viaticoData.viatico_number,
            requireddate: viaticoData.required_date,
            created_at: viaticoData.register_date,
            numeropersonas: viaticoData.numero_personas,
            numerodias: viaticoData.numero_dias,
            solicitadopor: viaticoData.solicitado_por,
            presupuesto: viaticoData.presupuesto,
            presupuesto_final: viaticoData.presupuesto_final,
            tipoproyecto: viaticoData.tipo_proyecto,
            proyecto: viaticoData.proyecto,
            total: viaticoData.total,
            created_by_id: viaticoData.created_by_id,
            personas: JSON.stringify(viaticoData.personas),
            personas_detalle: JSON.stringify(viaticoData.personas_detalle),
          },
        },
      };

      this.apiService.postPO(reqPrincipal).subscribe({
        next: (res: any) => {
          console.log('Viático guardado:', res);
          this.guardarItemsViatico(viaticoData);
        },
        error: (err) => {
          console.error('Error al guardar el viático:', err);
          Swal.fire('Error', 'No se pudo guardar el viático', 'error');
        },
      });
    });
  }

  private guardarItemsViatico(viaticoData: any): void {
    const itemsData = viaticoData.items.map((item: any) => ({
      viatico_id: viaticoData.viatico_number,
      item_number: item.item,
      description: item.description,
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
      table: 'vtc_items',
      opts: {
        attributes,
      },
    };

    this.apiService.postPO(reqItems).subscribe({
      next: (res: any) => {
        this.mostrarExito();
      },
      error: (err) => {
        console.error('Error al guardar los items:', err);
        Swal.fire(
          'Error',
          'No se pudieron guardar los items del viático',
          'error',
        );
      },
    });
  }

  private mostrarExito(): void {
    Swal.fire(
      '¡Enviado!',
      'El viático ha sido enviado correctamente.',
      'success',
    ).then(() => {
      window.location.reload();
    });

    this.resetearFormulario();
  }

  private resetearFormulario(): void {
    this.requiredDate = '';
    this.items = [];
    this.generarNumeroViatico();
    this.limpiarForm();
    this.viaticoPresupuesto = 0;
    this.viaticoTipoProyecto = '';
    this.viaticoProyectoSelected = null;
    this.numeroDias = 0;
    this.numeroPersonas = 0;
    this.viaticoSolicitante = '';
    this.viaticoSolicitanteSelected = [];
    this.saldoActualUsuario = 0;
  }

  redondearSaldoInicial(): void {
  if (this.viaticoPresupuesto) {
    this.viaticoPresupuesto = Math.round(this.viaticoPresupuesto * 100) / 100;
  }
}
}
