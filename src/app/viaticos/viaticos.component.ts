import { Component, HostListener, OnDestroy, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute } from '@angular/router';
import { firstValueFrom, Subscription } from 'rxjs';
import { IDropdownSettings } from 'ng-multiselect-dropdown';
import Swal from 'sweetalert2';
import { ApiService } from '../api.service';
import { Global } from '../global';
import { ComprobantesService } from '../shared/viaticos/comprobantes.service';
import {
  ComprobanteGasto,
  comprobanteCompleto,
  dinero,
  efectoMovimientoSaldo,
  facturaSinXml,
  importePendienteRh,
  normalizarComprobante,
  numeroPartida,
  pendienteRevisionRh,
  requiereAclaraciones,
  resumenGastos,
  tipoComprobante,
} from '../shared/viaticos/viaticos-comprobantes';

interface PartidaViatico {
  item: number;
  description: string;
  estimatedPrice: number;
  total: number;
  aclaraciones?: string;
}

@Component({
  selector: 'app-viaticos',
  templateUrl: './viaticos.component.html',
  styleUrls: ['./viaticos.component.scss'],
})
export class ViaticosComponent implements OnInit, OnDestroy {
  idUser = '';
  readonly database = 'hvtest2';
  modo: 'nuevo' | 'existente' = 'nuevo';
  seccion: 'datos' | 'partidas' = 'datos';
  viaticoNumber = '';
  requiredDate = '';
  numeroPersonas = 0;
  numeroDias = 0;
  viaticoSolicitante = '';
  viaticoPresupuesto = 0;
  viaticoTipoProyecto = '';
  viaticoProyectoSelected: any[] = [];
  viaticoSolicitanteSelected: any[] = [];
  saldoActualUsuario = 0;
  personasSeleccionadas: any[][] = [];
  usuarios: any[] = [];
  proyectosPH: any[] = [];
  proyectosPC: any[] = [];
  proyectosPO: any[] = [];
  gastosViaticos: any[] = [];
  viaticosDisponibles: any[] = [];
  viaticoSeleccionado: any = null;
  folioSeleccionado = '';
  items: PartidaViatico[] = [];
  documentosCargados: Record<number, ComprobanteGasto[]> = {};
  isSaving = false;
  isLoading = false;
  cargandoCatalogos = false;
  cargandoLista = false;
  cargandoSaldo = false;
  leyendoXml = false;
  errorCarga = '';
  errorCatalogos = '';
  errorLista = '';
  completado = false;
  mensaje = '';
  editorAbierto = false;
  selectedItem: PartidaViatico | null = null;
  editedItem = { description: '', estimatedPrice: 0 };
  otroGastoDescripcionEdit = '';
  documentosEdicion: ComprobanteGasto[] = [];
  errorPartida = '';
  private cabeceraGuardada = false;
  private original = '';
  private originalEditor = '';
  private cargaVersion = 0;
  private saldoVersion = 0;
  private destroyed = false;
  private routeSubscription?: Subscription;

  readonly dropdownSettingsUsuario: IDropdownSettings = {
    singleSelection: true,
    idField: 'no_nomina',
    textField: 'fullName',
    allowSearchFilter: true,
    enableCheckAll: false,
    closeDropDownOnSelection: true,
  };
  readonly dropdownSettings: IDropdownSettings = {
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
    private comprobantesService: ComprobantesService,
  ) {}

  get resumen() {
    return resumenGastos(this.items, this.documentosCargados);
  }
  get personasViatico(): string[] {
    return this.personasSeleccionadas
      .filter((p) => p.length)
      .map((p) => p[0].fullName);
  }
  get proyectosDisponibles(): any[] {
    return this.viaticoTipoProyecto === 'PH'
      ? this.proyectosPH
      : this.viaticoTipoProyecto === 'PC'
        ? this.proyectosPC
        : this.viaticoTipoProyecto === 'PO'
          ? this.proyectosPO
          : [];
  }
  get bloqueado(): boolean {
    return (
      this.isSaving ||
      this.isLoading ||
      this.cargandoCatalogos ||
      this.cargandoSaldo ||
      this.leyendoXml
    );
  }
  get capturaDisponible(): boolean {
    return (
      !this.completado &&
      (this.modo === 'nuevo' || !!this.viaticoSeleccionado) &&
      !this.errorCarga &&
      !this.errorCatalogos
    );
  }
  get hasChanges(): boolean {
    return !!this.original && this.capturaSerializada() !== this.original;
  }
  get cambiosEditor(): boolean {
    return (
      this.editorAbierto && this.editorSerializado() !== this.originalEditor
    );
  }
  get partidasSinComprobar(): number {
    return this.items.filter((item) => !this.partidaListaParaValidacion(item)).length;
  }
  get comprobantesPendientesRh(): number {
    return this.items.reduce((sum, item) => sum +
      this.documentosActivos(item).filter(pendienteRevisionRh).length, 0);
  }
  get importesPendientesRh(): number {
    return this.items.reduce((sum, item) => sum +
      this.documentosActivos(item).filter(importePendienteRh).length, 0);
  }
  get partidasSinAclaraciones(): number {
    return this.items.filter(item => this.itemRequiereAclaraciones(item)).length;
  }
  get importePartidaOpcional(): boolean {
    const docs = this.documentosEdicion.filter(doc => !doc.deleted);
    return docs.length > 0 && docs.every(doc => tipoComprobante(doc) === 'Otro');
  }
  get editorRequiereAclaraciones(): boolean {
    return this.documentosEdicion.some(doc => !doc.deleted &&
      requiereAclaraciones(this.editedItem.description, doc));
  }
  get comprobantesEdicionConImporte(): boolean {
    const docs = this.documentosEdicion.filter(doc => !doc.deleted);
    return !this.facturaSinXmlEdicion && docs.length > 0 &&
      docs.every(doc => Number(doc.total) > 0);
  }
  get facturaSinXmlEdicion(): ComprobanteGasto | null {
    const facturas = this.documentosEdicion.filter(doc => !doc.deleted && facturaSinXml(doc));
    // Los documentos históricos con importes propios conservan su distribución.
    return facturas.length === 1 ? facturas[0] : null;
  }
  get puedeGuardar(): boolean {
    return (
      this.capturaDisponible &&
      !this.bloqueado &&
      !this.editorAbierto &&
      this.hasChanges &&
      this.datosGeneralesValidos() &&
      this.items.length > 0 &&
      this.items.length <= 20 &&
      this.comprobantesValidos()
    );
  }
  get puedeCompletar(): boolean {
    return (
      this.capturaDisponible &&
      this.modo === 'existente' &&
      !this.bloqueado &&
      !this.editorAbierto &&
      this.datosGeneralesValidos() &&
      this.items.length > 0 &&
      this.items.length <= 20 &&
      !this.partidasSinComprobar &&
      !this.partidasSinAclaraciones
    );
  }

  ngOnInit(): void {
    this.modo =
      this.route.snapshot.data['modo'] === 'existente' ? 'existente' : 'nuevo';
    this.routeSubscription = this.route.queryParams.subscribe((params) => {
      this.idUser = params['id'] || '';
    });
    this.reiniciarCaptura();
    void this.cargarCatalogos();
    void this.cargarViaticosDisponibles();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.cargaVersion++;
    this.saldoVersion++;
    this.routeSubscription?.unsubscribe();
  }

  @HostListener('window:beforeunload', ['$event'])
  antesDeSalir(event: BeforeUnloadEvent): void {
    if (this.isSaving || this.hasChanges || this.cambiosEditor) {
      event.preventDefault();
      event.returnValue = '';
    }
  }

  async puedeSalir(): Promise<boolean> {
    if (this.isSaving || this.leyendoXml) return false;
    if (!this.hasChanges && !this.cambiosEditor) return true;
    const result = await Swal.fire({
      title: 'Hay cambios sin guardar',
      text: 'Si sales, se perderán los cambios y archivos pendientes de esta captura.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Descartar y continuar',
      cancelButtonText: 'Seguir editando',
    });
    return result.isConfirmed;
  }

  async cambiarModo(modo: 'nuevo' | 'existente'): Promise<void> {
    if (this.modo === modo || this.bloqueado || !(await this.puedeSalir()))
      return;
    this.modo = modo;
    this.reiniciarCaptura();
    if (modo === 'existente') void this.cargarViaticosDisponibles();
  }

  private reiniciarCaptura(): void {
    this.cargaVersion++;
    this.saldoVersion++;
    this.viaticoNumber = '';
    this.viaticoSeleccionado = null;
    this.folioSeleccionado = '';
    this.requiredDate = '';
    this.numeroPersonas =
      this.numeroDias =
      this.viaticoPresupuesto =
      this.saldoActualUsuario =
        0;
    this.viaticoSolicitante = this.viaticoTipoProyecto = '';
    this.viaticoSolicitanteSelected = [];
    this.viaticoProyectoSelected = [];
    this.personasSeleccionadas = [];
    this.items = [];
    this.documentosCargados = {};
    this.cabeceraGuardada =
      this.completado =
      this.isLoading =
      this.cargandoSaldo =
        false;
    this.errorCarga = this.mensaje = '';
    this.cerrarEditor();
    this.seccion = 'datos';
    this.recordarCaptura();
  }

  private async consultar(
    table: string,
    opts: any = {},
    bd = this.database,
  ): Promise<any[]> {
    const response: any = await firstValueFrom(
      this.apiService.postPO({ bd, action: 'get', table, opts }),
    );
    if (!Array.isArray(response.result))
      throw new Error('El servidor no devolvió los datos esperados.');
    return response.result;
  }

  private async modificar(
    table: string,
    action: string,
    opts: any,
  ): Promise<void> {
    const response: any = await firstValueFrom(
      this.apiService.postPO({ bd: this.database, table, action, opts }),
    );
    if (response.result !== true)
      throw new Error('El servidor no confirmó el guardado.');
  }

  async cargarCatalogos(): Promise<void> {
    this.cargandoCatalogos = true;
    this.errorCatalogos = '';
    try {
      const [users, ph, pc, po, gastos] = await Promise.all([
        this.consultar(
          'user',
          { where: { organizacion: 0 } },
          'administracion',
        ),
        this.consultar('opportunity'),
        this.consultar('opportunity_calpro'),
        this.consultar('purchase_order'),
        this.consultar('requisicion_gastos'),
      ]);
      if (this.destroyed) return;
      this.usuarios = users.map((u) => ({
        ...u,
        fullName: `${u.first_name} ${u.last_name}`,
      }));
      const project = (p: any) => ({
        ...p,
        name: p.name || p.nombre || 'Sin nombre',
      });
      this.proyectosPH = ph.map(project);
      this.proyectosPC = pc.map(project);
      this.proyectosPO = po.map(project);
      this.gastosViaticos = gastos;
    } catch (error) {
      this.errorCatalogos =
        'No se pudieron cargar los catálogos. Reintenta antes de continuar.';
    } finally {
      this.cargandoCatalogos = false;
    }
  }

  async cargarViaticosDisponibles(): Promise<void> {
    this.cargandoLista = true;
    this.errorLista = '';
    try {
      const rows = await this.consultar('v_t_c', {
        where: { validated: 0, finalizado: 0, deleted: 0 },
      });
      if (this.destroyed) return;
      const autorizados = [
        '63c704bfb9c9d8482',
        '67ec0e276c5faa696',
        '683dd82ec9cc4f102',
        '660b28b7d4b177532',
        '662fb9d89d7d74053',
      ];
      this.viaticosDisponibles = rows.filter(
        (row) =>
          (row.name || row.requisitionnumber || '').startsWith('VTC') &&
          (row.created_by_id === this.idUser ||
            autorizados.includes(this.idUser)),
      );
    } catch (error) {
      this.errorLista = 'No se pudieron consultar los viáticos disponibles.';
    } finally {
      this.cargandoLista = false;
    }
  }

  async seleccionarViatico(folio: string): Promise<void> {
    if (this.bloqueado || folio === this.viaticoNumber) return;
    if (!(await this.puedeSalir())) {
      this.folioSeleccionado = this.viaticoNumber;
      return;
    }
    const registro = this.viaticosDisponibles.find(
      (row) => (row.name || row.requisitionnumber) === folio,
    );
    if (!registro) {
      this.reiniciarCaptura();
      return;
    }
    this.reiniciarCaptura();
    this.modo = 'existente';
    this.viaticoSeleccionado = registro;
    this.folioSeleccionado = this.viaticoNumber = folio;
    this.cabeceraGuardada = true;
    await this.cargarRegistro(registro);
  }

  async reintentarCarga(): Promise<void> {
    if (this.viaticoSeleccionado && !this.bloqueado)
      await this.cargarRegistro(this.viaticoSeleccionado);
  }

  private async cargarRegistro(registro: any): Promise<void> {
    const version = ++this.cargaVersion;
    this.isLoading = true;
    this.errorCarga = '';
    try {
      const [rows, docs] = await Promise.all([
        this.consultar('vtc_items', {
          where: { viatico_id: this.viaticoNumber, deleted: 0 },
        }),
        this.consultar('vtc_documentos', {
          where: { viatico_id: this.viaticoNumber, deleted: 0 },
        }),
      ]);
      if (this.destroyed || version !== this.cargaVersion) return;
      this.requiredDate = (
        registro.requireddate ||
        registro.required_date ||
        ''
      ).split('T')[0];
      this.numeroPersonas = Number(
        registro.numeropersonas ?? registro.numero_personas ?? 0,
      );
      this.numeroDias = Number(
        registro.numerodias ?? registro.numero_dias ?? registro.dias ?? 0,
      );
      this.viaticoPresupuesto = dinero(
        registro.presupuesto ?? registro.presupuesto_inicial ?? registro.budget,
      );
      this.viaticoTipoProyecto =
        registro.tipoproyecto ||
        registro.tipo_proyecto ||
        registro.project_type ||
        '';
      this.viaticoSolicitante =
        registro.solicitadopor ||
        registro.solicitado_por ||
        registro.requested_by ||
        '';
      this.viaticoSolicitanteSelected = this.usuarios.filter(
        (u) => u.fullName === this.viaticoSolicitante,
      );
      const proyecto = String(registro.proyecto || registro.project_name || '');
      const proyectoId = proyecto.trim().split(/\s+/)[0];
      this.viaticoProyectoSelected = this.proyectosDisponibles.filter(
        (p) =>
          String(p.id) === proyecto ||
          String(p.id) === proyectoId ||
          p.name === proyecto,
      );
      const personas = this.leerArray(
        registro.personas_detalle || registro.personas,
      );
      this.personasSeleccionadas = Array.from(
        { length: Math.max(0, Math.floor(this.numeroPersonas)) },
        (_, i) => {
          const persona = personas[i];
          const user = this.usuarios.find((u) =>
            typeof persona === 'string'
              ? u.fullName === persona
              : persona &&
                (String(u.no_nomina) === String(persona.usuario_id) ||
                  u.fullName === persona.nombre_completo),
          );
          return user ? [user] : [];
        },
      );
      this.items = rows.map((item) => ({
        item: Number(item.item_number),
        description: item.description || '',
        estimatedPrice: dinero(item.total ?? item.estimated_price),
        total: dinero(item.total ?? item.estimated_price),
        aclaraciones: item.aclaraciones || '',
      }));
      this.documentosCargados = {};
      for (const raw of docs) {
        const partida = numeroPartida(raw);
        if (partida > 0 && !String(raw.file_id || '').startsWith('Principal'))
          (this.documentosCargados[partida] ||= []).push(
            normalizarComprobante(raw),
          );
      }
      // El presupuesto guardado pertenece al viático; no se reemplaza al abrirlo.
      this.recordarCaptura();
      this.seccion = 'partidas';
    } catch (error) {
      if (version === this.cargaVersion && !this.destroyed)
        this.errorCarga =
          'No se pudieron cargar todas las partidas y comprobantes. Reintenta antes de editar o guardar.';
    } finally {
      if (version === this.cargaVersion) this.isLoading = false;
    }
  }

  private leerArray(value: any): any[] {
    try {
      const result = typeof value === 'string' ? JSON.parse(value) : value;
      return Array.isArray(result) ? result : [];
    } catch {
      return [];
    }
  }

  async onChangeViaticoSolicitante(): Promise<void> {
    const usuario = this.viaticoSolicitanteSelected[0];
    this.viaticoSolicitante = usuario?.fullName || '';
    const version = ++this.saldoVersion;
    this.saldoActualUsuario = 0;
    if (!usuario) {
      this.viaticoPresupuesto = 0;
      return;
    }
    this.cargandoSaldo = true;
    try {
      const rows = await this.consultar('viaticos_saldo', {
        where: { usuario_id: usuario.no_nomina, deleted: 0 },
        order: { fecha: 'ASC' },
      });
      if (version !== this.saldoVersion || this.destroyed) return;
      this.saldoActualUsuario = dinero(
        rows.reduce((sum, row) => sum + efectoMovimientoSaldo(row), 0),
      );
      this.viaticoPresupuesto = this.saldoActualUsuario;
    } catch {
      if (version === this.saldoVersion)
        this.mensaje =
          'No se pudo consultar el saldo del solicitante. Verifica el saldo inicial antes de guardar.';
    } finally {
      if (version === this.saldoVersion) this.cargandoSaldo = false;
    }
  }

  onTipoProyectoChange(): void {
    this.viaticoProyectoSelected = [];
  }
  onNumeroPersonasChange(): void {
    if (!Number.isSafeInteger(this.numeroPersonas) || this.numeroPersonas < 0)
      return;
    this.personasSeleccionadas = Array.from(
      { length: this.numeroPersonas },
      (_, i) => this.personasSeleccionadas[i] || [],
    );
  }
  redondearSaldoInicial(): void {
    this.viaticoPresupuesto = dinero(this.viaticoPresupuesto);
  }
  calcularTotal(): number {
    return this.resumen.total;
  }
  calcularSaldoActual(): number {
    return dinero(
      this.viaticoPresupuesto - this.resumen.otra - this.resumen.pendiente,
    );
  }

  datosGeneralesValidos(): boolean {
    return !!(
      this.idUser &&
      this.requiredDate &&
      Number.isSafeInteger(this.numeroPersonas) &&
      this.numeroPersonas > 0 &&
      this.personasSeleccionadas.length === this.numeroPersonas &&
      this.personasSeleccionadas.every((p) => p.length) &&
      Number.isFinite(this.numeroDias) &&
      this.numeroDias > 0 &&
      this.viaticoSolicitante &&
      Number.isFinite(this.viaticoPresupuesto) &&
      this.viaticoPresupuesto >= 0 &&
      this.viaticoTipoProyecto &&
      this.viaticoProyectoSelected.length
    );
  }
  documentosActivos(item: PartidaViatico): ComprobanteGasto[] {
    return (this.documentosCargados[item.item] || []).filter(
      (doc) => !doc.deleted,
    );
  }
  itemRequiereAclaraciones(item: PartidaViatico): boolean {
    return this.documentosActivos(item).some(doc =>
      requiereAclaraciones(item.description, doc) && !doc.aclaraciones?.trim());
  }
  partidaComprobada(item: PartidaViatico): boolean {
    const docs = this.documentosActivos(item);
    return (
      docs.length > 0 &&
      docs.every(comprobanteCompleto) &&
      !docs.some(pendienteRevisionRh) &&
      Math.abs(
        dinero(docs.reduce((sum, doc) => sum + Number(doc.total), 0)) -
          item.total,
      ) <= 0.01
    );
  }
  partidaListaParaValidacion(item: PartidaViatico): boolean {
    const docs = this.documentosActivos(item);
    if (!docs.length || !docs.every(comprobanteCompleto)) return false;
    const total = dinero(docs.reduce((sum, doc) => sum + Number(doc.total || 0), 0));
    return docs.some(importePendienteRh)
      ? total <= item.total + 0.01
      : Math.abs(total - item.total) <= 0.01;
  }
  private comprobantesValidos(): boolean {
    return Object.values(this.documentosCargados).every((docs) =>
      docs.every((doc) => !!doc.deleted || comprobanteCompleto(doc)),
    );
  }

  async seleccionarItem(item: PartidaViatico | null): Promise<void> {
    if (this.bloqueado || !this.capturaDisponible) return;
    if (this.cambiosEditor && !(await this.confirmarCancelarPartida())) return;
    this.selectedItem = item;
    this.editedItem = {
      description: item?.description || '',
      estimatedPrice: item?.estimatedPrice || 0,
    };
    const parts = this.editedItem.description.split('/');
    this.otroGastoDescripcionEdit =
      parts[0] === 'Otro' ? parts.slice(1).join('/') : '';
    if (parts[0] === 'Otro') this.editedItem.description = 'Otro';
    this.documentosEdicion = item
      ? (this.documentosCargados[item.item] || []).map((doc) => ({ ...doc }))
      : [];
    this.errorPartida = '';
    this.editorAbierto = true;
    this.seccion = 'partidas';
    this.originalEditor = this.editorSerializado();
  }

  alCambiarComprobantes(): void {
    if (this.facturaSinXmlEdicion) {
      this.actualizarImporteFacturaSinXml();
      return;
    }
    const docs = this.documentosEdicion.filter((doc) => !doc.deleted);
    if (docs.length && docs.every((doc) => Number(doc.total) > 0))
      this.editedItem.estimatedPrice = dinero(
        docs.reduce((sum, doc) => sum + Number(doc.total), 0),
      );
  }

  actualizarImporteFacturaSinXml(): void {
    const factura = this.facturaSinXmlEdicion;
    if (!factura) return;
    const otrosImportes = this.documentosEdicion
      .filter(doc => !doc.deleted && doc !== factura)
      .reduce((sum, doc) => sum + Math.max(0, dinero(doc.total)), 0);
    const importe = dinero(Number(this.editedItem.estimatedPrice) - otrosImportes);
    const total = importe > 0 ? importe : null;
    const concepto = this.editedItem.description === 'Otro'
      ? `Otro/${this.otroGastoDescripcionEdit.trim()}` : this.editedItem.description;
    if (factura.total !== total || factura.concepto_documento !== concepto) {
      factura.total = total;
      factura.concepto_documento = concepto;
      factura.modificado = true;
    }
  }

  aplicarPartida(): void {
    if (this.bloqueado || !this.editorAbierto) return;
    this.actualizarImporteFacturaSinXml();
    const amount = Number(this.editedItem.estimatedPrice);
    if (
      !this.editedItem.description ||
      (this.editedItem.description === 'Otro' &&
        !this.otroGastoDescripcionEdit.trim())
    ) {
      this.errorPartida =
        'Selecciona la descripción del gasto; si eliges Otro, especifica a qué corresponde.';
      return;
    }
    if (!Number.isFinite(amount) || amount < 0 || (!this.importePartidaOpcional && amount === 0)) {
      this.errorPartida = this.importePartidaOpcional
        ? 'Si capturas un importe de la partida, debe ser cero o mayor.'
        : 'Indica un importe mayor a cero para la partida.';
      return;
    }
    if (
      this.facturaSinXmlEdicion && Number(this.facturaSinXmlEdicion.total) <= 0
    ) {
      this.errorPartida = 'El importe de la partida debe incluir un importe mayor a cero para la factura sin XML, además de los demás comprobantes.';
      return;
    }
    if (
      this.documentosEdicion.some(
        (doc) => !doc.deleted && !comprobanteCompleto(doc),
      )
    ) {
      this.errorPartida =
        'Completa el medio de pago y los datos de cada comprobante. Las facturas requieren XML o PDF/imagen; los otros comprobantes requieren PDF o imagen.';
      return;
    }
    if (!this.selectedItem && this.items.length >= 20) {
      this.errorPartida = 'El viático admite hasta 20 partidas.';
      return;
    }
    const item = this.selectedItem || {
      item:
        Math.max(
          0,
          ...this.items.map((i) => i.item),
          ...Object.keys(this.documentosCargados).map(Number),
        ) + 1,
      description: '',
      estimatedPrice: 0,
      total: 0,
    };
    item.description =
      this.editedItem.description === 'Otro'
        ? `Otro/${this.otroGastoDescripcionEdit.trim()}`
        : this.editedItem.description;
    item.total = item.estimatedPrice = dinero(amount);
    this.documentosCargados[item.item] = this.documentosEdicion;
    if (!this.selectedItem) this.items.push(item);
    this.cerrarEditor();
  }

  private async confirmarCancelarPartida(): Promise<boolean> {
    const result = await Swal.fire({
      title: '¿Descartar cambios de la partida?',
      text: 'Los archivos y cambios de esta edición aún no se han aplicado a la captura.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Descartar',
      cancelButtonText: 'Seguir editando',
    });
    return result.isConfirmed;
  }
  async cancelarPartida(): Promise<void> {
    if (
      this.leyendoXml ||
      (this.cambiosEditor && !(await this.confirmarCancelarPartida()))
    )
      return;
    this.cerrarEditor();
  }
  private cerrarEditor(): void {
    this.editorAbierto = false;
    this.selectedItem = null;
    this.documentosEdicion = [];
    this.editedItem = { description: '', estimatedPrice: 0 };
    this.otroGastoDescripcionEdit = '';
    this.errorPartida = '';
  }
  async solicitarEliminarItem(item: PartidaViatico): Promise<void> {
    if (this.bloqueado || this.editorAbierto) return;
    const result = await Swal.fire({
      title: '¿Eliminar partida?',
      text: 'También se quitarán sus comprobantes al guardar el viático.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Eliminar partida',
      cancelButtonText: 'Cancelar',
    });
    if (result.isConfirmed) this.eliminarItem(item);
  }
  eliminarItem(item: PartidaViatico): void {
    if (!this.items.includes(item)) return;
    for (const doc of this.documentosCargados[item.item] || []) {
      doc.deleted = 1;
      doc.modificado = true;
    }
    this.items = this.items.filter((i) => i !== item);
  }

  async guardar(completar = false): Promise<void> {
    if (completar ? !this.puedeCompletar : !this.puedeGuardar) return;
    this.isSaving = true;
    this.mensaje = '';
    const nuevo = !this.cabeceraGuardada;
    Swal.fire({
      title: 'Guardando viático...',
      allowOutsideClick: false,
      allowEscapeKey: false,
      didOpen: () => Swal.showLoading(),
    });
    try {
      let nuevoId = '';
      if (nuevo) {
        const [activos, eliminados] = await Promise.all([
          this.consultar('v_t_c', { deleted: 0 }),
          this.consultar('v_t_c', { deleted: 1 }),
        ]);
        const rows = [...activos, ...eliminados];
        const year = new Date().getFullYear();
        const folios = rows
          .map((row) => new RegExp(`^VTC(\\d+)-${year}$`).exec(row.name || ''))
          .filter(Boolean);
        this.viaticoNumber = `VTC${String(Math.max(0, ...folios.map((match) => Number(match![1]))) + 1).padStart(3, '0')}-${year}`;
        nuevoId = String(
          Math.max(0, ...rows.map((row) => Number(row.id) || 0)) + 1,
        );
      }
      const attributes = {
        requireddate: this.requiredDate,
        numeropersonas: this.numeroPersonas,
        numerodias: this.numeroDias,
        solicitadopor: this.viaticoSolicitante,
        presupuesto: this.viaticoPresupuesto,
        presupuesto_final: this.calcularSaldoActual(),
        tipoproyecto: this.viaticoTipoProyecto,
        proyecto: this.viaticoProyectoSelected[0]?.id,
        total: this.calcularTotal(),
        personas: JSON.stringify(this.personasViatico),
        personas_detalle: JSON.stringify(
          this.personasSeleccionadas.map((p, i) => ({
            indice: i + 1,
            usuario_id: p[0]?.no_nomina,
            nombre_completo: p[0]?.fullName,
          })),
        ),
      };
      if (nuevo) {
        const registro = {
          ...attributes,
          id: nuevoId,
          name: this.viaticoNumber,
          created_by_id: this.idUser,
          created_at: new Date().toISOString().slice(0, 19).replace('T', ' '),
        };
        await this.modificar('v_t_c', 'create', { attributes: registro });
        this.cabeceraGuardada = true;
        this.viaticoSeleccionado = registro;
      } else
        await this.modificar('v_t_c', 'update', {
          attributes: { ...attributes, modified_by_id: this.idUser },
          where: { name: this.viaticoNumber },
        });
      await this.modificar('vtc_items', 'update', {
        attributes: { deleted: 1 },
        where: { viatico_id: this.viaticoNumber },
      });
      const rows: Record<string, unknown[]> = {
        viatico_id: [],
        item_number: [],
        description: [],
        estimated_price: [],
        total: [],
        aclaraciones: [],
      };
      for (const item of this.items) {
        rows['viatico_id'].push(this.viaticoNumber);
        rows['item_number'].push(item.item);
        rows['description'].push(item.description);
        rows['estimated_price'].push(item.estimatedPrice);
        rows['total'].push(item.total);
        rows['aclaraciones'].push(item.aclaraciones || '');
      }
      await this.modificar('vtc_items', 'createSeveral', { attributes: rows });
      await this.comprobantesService.guardar(
        this.viaticoNumber,
        this.documentosCargados,
        this.database,
      );
      this.modo = 'existente';
      this.folioSeleccionado = this.viaticoNumber;
      Object.assign(this.viaticoSeleccionado, attributes);
      if (
        !this.viaticosDisponibles.some((row) => row.name === this.viaticoNumber)
      )
        this.viaticosDisponibles.unshift(this.viaticoSeleccionado);
      this.recordarCaptura();
      if (completar) {
        await this.modificar('v_t_c', 'update', {
          attributes: { finalizado: 1, modified_by_id: this.idUser },
          where: { name: this.viaticoNumber },
        });
        this.completado = true;
        this.enviarCorreoCompletado();
        this.mensaje = 'El viático quedó completado y listo para validación.';
      } else
        this.mensaje = nuevo
          ? 'Viático creado. Puedes continuar aquí para adjuntar comprobantes y completarlo.'
          : 'Cambios guardados correctamente.';
      Swal.close();
    } catch (error) {
      Swal.close();
      this.mensaje =
        (error instanceof Error
          ? error.message
          : 'No se pudo guardar el viático.') +
        ' Los datos y archivos pendientes permanecen en pantalla para reintentar.';
    } finally {
      this.isSaving = false;
    }
  }

  async completarViatico(): Promise<void> {
    if (!this.puedeCompletar) return;
    const result = await Swal.fire({
      title: '¿Completar viático?',
      text: 'Se guardarán los cambios y el viático quedará listo para validación. Esta acción no se puede deshacer.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Guardar y completar',
      cancelButtonText: 'Seguir revisando',
    });
    if (result.isConfirmed) await this.guardar(true);
  }

  private documentosSerializados(
    docs: Record<number, ComprobanteGasto[]> | ComprobanteGasto[],
  ): string {
    return JSON.stringify(docs, (key, value) =>
      key === 'file' && value
        ? {
            name: value.name,
            size: value.size,
            lastModified: value.lastModified,
          }
        : value,
    );
  }
  private capturaSerializada(): string {
    return JSON.stringify([
      this.requiredDate,
      this.numeroPersonas,
      this.numeroDias,
      this.viaticoSolicitante,
      this.viaticoPresupuesto,
      this.viaticoTipoProyecto,
      this.viaticoProyectoSelected.map((p) => p.id),
      this.personasSeleccionadas.map((p) => p[0]?.no_nomina),
      this.items,
      this.documentosSerializados(this.documentosCargados),
    ]);
  }
  private editorSerializado(): string {
    return JSON.stringify([
      this.editedItem,
      this.otroGastoDescripcionEdit,
      this.documentosSerializados(this.documentosEdicion),
    ]);
  }
  private recordarCaptura(): void {
    this.original = this.capturaSerializada();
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
}
