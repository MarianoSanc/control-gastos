/// <reference types="jasmine" />

import { HttpClient } from '@angular/common/http';
import { ActivatedRoute } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import Swal from 'sweetalert2';
import { ViaticosComponent } from '../../viaticos/viaticos.component';
import { ApiService } from '../../api.service';
import { ComprobantesService } from './comprobantes.service';
import { ViaticosPendingChangesGuard } from '../../viaticos/viaticos-pending-changes.guard';

describe('Flujo unificado de viáticos', () => {
  let component: ViaticosComponent;
  let api: jasmine.SpyObj<ApiService>;
  let comprobantes: jasmine.SpyObj<ComprobantesService>;
  let http: jasmine.SpyObj<HttpClient>;
  const persona = { no_nomina: '10', fullName: 'Persona de prueba' };
  const partida = (item = 1, total = 300) => ({ item, description: 'Hospedaje', estimatedPrice: total, total });
  const llenar = () => {
    component.idUser = 'usuario'; component.requiredDate = '2026-11-26'; component.numeroPersonas = 1; component.numeroDias = 2;
    component.personasSeleccionadas = [[persona]]; component.viaticoSolicitante = persona.fullName; component.viaticoSolicitanteSelected = [persona];
    component.viaticoPresupuesto = 500; component.viaticoTipoProyecto = 'PH'; component.viaticoProyectoSelected = [{ id: 'p1', name: 'Proyecto' }]; component.items = [partida()];
  };

  beforeEach(() => {
    api = jasmine.createSpyObj<ApiService>('ApiService', ['postPO']);
    api.postPO.and.callFake((request: any) => of({ result: request.action === 'get' ? [] : true }));
    comprobantes = jasmine.createSpyObj<ComprobantesService>('ComprobantesService', ['guardar']); comprobantes.guardar.and.resolveTo();
    http = jasmine.createSpyObj<HttpClient>('HttpClient', ['post']); http.post.and.returnValue(of({ result: true }));
    component = new ViaticosComponent({} as ActivatedRoute, api, http, comprobantes);
    (component as any).reiniciarCaptura();
    spyOn(Swal, 'fire').and.resolveTo({ isConfirmed: true, isDenied: false, isDismissed: false });
    spyOn(Swal, 'close');
  });

  it('descuenta Otra y pendientes; negocios permite saldo inicial cero', () => {
    llenar(); component.items = [partida(1, 316)];
    component.documentosCargados = { 1: [{ tarjeta: 'negocios', total: 116 }, { tarjeta: 'otra', total: 200 }] };
    expect(component.calcularTotal()).toBe(316); expect(component.calcularSaldoActual()).toBe(300);
    component.items = [partida(1, 116)]; component.documentosCargados = { 1: [{ tarjeta: 'negocios', total: 116 }] }; component.viaticoPresupuesto = 0;
    expect(component.calcularSaldoActual()).toBe(0);
    component.items = [partida()]; component.documentosCargados = {}; component.viaticoPresupuesto = 500;
    expect(component.calcularSaldoActual()).toBe(200);
  });

  it('cancela una edición y conserva importe y archivos originales', async () => {
    llenar(); const file = new File(['original'], 'original.pdf', { type: 'application/pdf' });
    component.documentosCargados = { 1: [{ id: 9, file, tarjeta: 'otra', total: 300, concepto_documento: 'Hospedaje' }] };
    await component.seleccionarItem(component.items[0]);
    component.documentosEdicion[0].total = 900; component.documentosEdicion[0].deleted = 1;
    await component.cancelarPartida();
    expect(component.items[0].total).toBe(300); expect(component.documentosCargados[1][0].total).toBe(300);
    expect(component.documentosCargados[1][0].deleted).toBeUndefined(); expect(component.documentosCargados[1][0].file).toBe(file);
  });

  it('aplica el total de comprobantes a la partida sin cambiar su identidad', async () => {
    llenar(); await component.seleccionarItem(component.items[0]);
    component.documentosEdicion = [{ id: 2, tarjeta: 'negocios', total: 116, concepto_documento: 'Factura' }, { id: 3, tarjeta: 'otra', total: 200, concepto_documento: 'Ticket' }];
    component.alCambiarComprobantes(); component.aplicarPartida();
    expect(component.items[0].total).toBe(316); expect(component.items[0].item).toBe(1); expect(component.calcularSaldoActual()).toBe(300);
    expect(component.hasChanges).toBeTrue(); expect(component.editorAbierto).toBeFalse();
  });

  it('conserva la identidad y elimina lógicamente comprobantes al quitar una partida', () => {
    llenar(); const first = component.items[0], second = partida(4, 200); component.items.push(second);
    component.documentosCargados = { 1: [{ id: 9, total: 300 }], 4: [{ id: 12, total: 200 }] };
    component.eliminarItem(first);
    expect(component.items[0].item).toBe(4); expect(component.documentosCargados[1][0].deleted).toBe(1); expect(component.documentosCargados[4][0].id).toBe(12);
  });

  it('crea y continúa en el mismo viático sin recargar ni duplicar la cabecera', async () => {
    llenar(); await component.guardar();
    expect(component.modo).toBe('existente'); expect(component.viaticoNumber).toMatch(/^VTC001-\d{4}$/);
    expect(component.viaticoSeleccionado.name).toBe(component.viaticoNumber); expect(component.hasChanges).toBeFalse();
    component.numeroDias = 4; await component.guardar();
    const creates = api.postPO.calls.allArgs().filter(([r]) => r.table === 'v_t_c' && r.action === 'create');
    expect(creates.length).toBe(1); expect(comprobantes.guardar).toHaveBeenCalledTimes(2);
  });

  it('no duplica una creación parcial cuando falla un comprobante y se reintenta', async () => {
    llenar(); comprobantes.guardar.and.rejectWith(new Error('No se pudo subir el archivo'));
    await component.guardar(); const folio = component.viaticoNumber;
    expect(component.hasChanges).toBeTrue(); expect(component.items.length).toBe(1); expect(component.mensaje).toContain('reintentar');
    comprobantes.guardar.and.resolveTo(); await component.guardar();
    expect(component.viaticoNumber).toBe(folio); expect(component.hasChanges).toBeFalse();
    expect(api.postPO.calls.allArgs().filter(([r]) => r.table === 'v_t_c' && r.action === 'create').length).toBe(1);
  });

  it('bloquea guardado y completar durante lectura XML o con editor abierto', async () => {
    llenar(); expect(component.puedeGuardar).toBeTrue(); component.leyendoXml = true;
    expect(component.puedeGuardar).toBeFalse(); await component.guardar(); expect(api.postPO).not.toHaveBeenCalled();
    component.leyendoXml = false; await component.seleccionarItem(component.items[0]); expect(component.puedeGuardar).toBeFalse();
  });

  it('exige aclaraciones de Alimentos y Otro para completar, permitiendo guardar antes', () => {
    llenar(); component.modo = 'existente'; component.viaticoSeleccionado = { name: 'VTC001-2026' }; component.items[0].description = 'Alimentos';
    component.documentosCargados = { 1: [{ id: 1, tarjeta: 'otra', total: 300, concepto_documento: 'Comida' }] };
    expect(component.puedeGuardar).toBeTrue(); expect(component.puedeCompletar).toBeFalse(); expect(component.partidasSinAclaraciones).toBe(1);
    component.documentosCargados[1][0].aclaraciones = 'Persona de prueba'; expect(component.puedeCompletar).toBeTrue();
  });

  it('mantiene el presupuesto guardado y carga personas con identificadores numéricos', async () => {
    component.usuarios = [persona]; component.proyectosPH = [{ id: 'p1', name: 'Proyecto' }];
    const registro = { name: 'VTC001-2026', requireddate: '2026-11-26', numeropersonas: '1', numerodias: '2', presupuesto: 250, solicitadopor: persona.fullName, tipoproyecto: 'PH', proyecto: 'p1 Proyecto', personas_detalle: JSON.stringify([{ usuario_id: 10 }]) };
    component.viaticosDisponibles = [registro]; component.modo = 'existente';
    api.postPO.and.callFake((r: any) => of({ result: r.table === 'vtc_items' ? [{ item_number: '1', description: 'Hospedaje', total: '100' }] : [] }));
    await component.seleccionarViatico(registro.name);
    expect(component.viaticoPresupuesto).toBe(250); expect(component.personasSeleccionadas[0][0]).toBe(persona); expect(component.hasChanges).toBeFalse(); expect(component.viaticoProyectoSelected[0].id).toBe('p1');
    expect(api.postPO.calls.allArgs().some(([r]) => r.table === 'viaticos_saldo')).toBeFalse();
  });

  it('no permite guardar cuando falla la carga completa del registro', async () => {
    component.modo = 'existente'; component.viaticosDisponibles = [{ name: 'VTC001-2026' }];
    api.postPO.and.returnValue(throwError(() => new Error('sin conexión')));
    await component.seleccionarViatico('VTC001-2026');
    expect(component.errorCarga).toBeTruthy(); expect(component.isLoading).toBeFalse(); expect(component.puedeGuardar).toBeFalse(); expect(component.puedeCompletar).toBeFalse();
  });

  it('no pierde la captura al rechazar un cambio de modo', async () => {
    llenar(); (Swal.fire as jasmine.Spy).and.resolveTo({ isConfirmed: false });
    await component.cambiarModo('existente'); expect(component.modo).toBe('nuevo'); expect(component.items.length).toBe(1);
  });

  it('protege la salida y la recarga con cambios pendientes', async () => {
    llenar(); const guard = new ViaticosPendingChangesGuard();
    (Swal.fire as jasmine.Spy).and.resolveTo({ isConfirmed: false }); expect(await guard.canDeactivate(component)).toBeFalse();
    const event = { preventDefault: jasmine.createSpy('preventDefault'), returnValue: undefined } as unknown as BeforeUnloadEvent;
    component.antesDeSalir(event); expect(event.preventDefault).toHaveBeenCalled(); expect(event.returnValue).toBe('');
  });

  it('no completa el registro si falla el guardado de un comprobante', async () => {
    llenar(); await component.guardar(); component.documentosCargados = { 1: [{ id: 1, tarjeta: 'otra', total: 300, concepto_documento: 'Hotel' }] };
    comprobantes.guardar.and.rejectWith(new Error('Archivo pendiente')); await component.guardar(true);
    expect(api.postPO.calls.allArgs().some(([r]) => r.opts?.attributes?.finalizado === 1)).toBeFalse(); expect(component.completado).toBeFalse();
  });

  it('guarda antes de completar y conserva la notificación existente', async () => {
    llenar(); await component.guardar();
    component.documentosCargados = { 1: [{ id: 1, tarjeta: 'otra', total: 300, concepto_documento: 'Hotel' }] };
    await component.completarViatico();
    expect(component.completado).toBeTrue(); expect(component.puedeCompletar).toBeFalse(); expect(component.puedeGuardar).toBeFalse();
    expect(api.postPO.calls.mostRecent().args[0].opts.attributes.finalizado).toBe(1);
    expect(http.post).toHaveBeenCalledTimes(1); expect(component.mensaje).toContain('listo para validación');
  });

  it('permite reintentar la finalización si el servidor rechaza ese último paso', async () => {
    llenar(); await component.guardar();
    component.documentosCargados = { 1: [{ id: 1, tarjeta: 'otra', total: 300, concepto_documento: 'Hotel' }] };
    api.postPO.and.callFake((r: any) => of({ result: r.opts?.attributes?.finalizado === 1 ? false : true }));
    await component.guardar(true);
    expect(component.completado).toBeFalse(); expect(component.puedeCompletar).toBeTrue(); expect(http.post).not.toHaveBeenCalled();
    api.postPO.and.returnValue(of({ result: true })); await component.guardar(true);
    expect(component.completado).toBeTrue(); expect(http.post).toHaveBeenCalledTimes(1);
  });

  it('preserva el filtro de acceso a viáticos abiertos', async () => {
    component.idUser = 'usuario'; api.postPO.and.returnValue(of({ result: [{ name: 'VTC001-2026', created_by_id: 'usuario' }, { name: 'VTC002-2026', created_by_id: 'otro' }, { name: 'RQ001-2026', created_by_id: 'usuario' }] }));
    await component.cargarViaticosDisponibles(); expect(component.viaticosDisponibles.map(r => r.name)).toEqual(['VTC001-2026']);
  });

  it('ignora respuestas de carga que llegan después de destruir el componente', async () => {
    const pending = new Subject<any>(); component.modo = 'existente'; component.viaticosDisponibles = [{ name: 'VTC001-2026' }]; api.postPO.and.returnValue(pending);
    const loading = component.seleccionarViatico('VTC001-2026'); await Promise.resolve(); component.ngOnDestroy(); pending.next({ result: [] }); pending.complete(); await loading;
    expect(component.items).toEqual([]); expect(component.requiredDate).toBe('');
  });
});
