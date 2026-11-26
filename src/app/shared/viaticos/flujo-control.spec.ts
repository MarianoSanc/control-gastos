import { HttpClient } from '@angular/common/http';
import { ActivatedRoute } from '@angular/router';
import { ViaticosComponent } from '../../viaticos/viaticos.component';
import { EditViaticosComponent } from '../../edit-viaticos/edit-viaticos.component';
import { ApiService } from '../../api.service';
import { ComprobantesService } from './comprobantes.service';

describe('Totales de captura y edición de viáticos', () => {
  const alta = () => new ViaticosComponent({} as ActivatedRoute, {} as ApiService, {} as HttpClient, {} as ComprobantesService);
  const edicion = () => new EditViaticosComponent({} as ApiService, {} as HttpClient, {} as ActivatedRoute, {} as ComprobantesService);
  it('captura descuenta sólo Otra y permite gastos exclusivamente de negocios con saldo inicial cero', () => {
    const component = alta();
    component.items = [{ item: 1, total: 316 }]; component.viaticoPresupuesto = 500;
    component.documentosCargados = { 1: [{ tarjeta: 'negocios', total: 116 }, { tarjeta: 'otra', total: 200 }] };
    expect(component.calcularTotal()).toBe(316); expect(component.calcularSaldoActual()).toBe(300);
    component.items = [{ item: 1, total: 116 }]; component.documentosCargados = { 1: [{ tarjeta: 'negocios', total: 116 }] };
    component.viaticoPresupuesto = 0; expect(component.calcularSaldoActual()).toBe(0);
  });
  it('sin comprobantes mantiene el descuento provisional y lo reemplaza al clasificar', () => {
    const component = alta(); component.items = [{ item: 1, total: 300 }]; component.viaticoPresupuesto = 500;
    expect(component.calcularSaldoActual()).toBe(200);
    component.documentosCargados = { 1: [{ tarjeta: 'negocios', total: 100 }, { tarjeta: 'otra', total: 200 }] };
    expect(component.calcularSaldoActual()).toBe(300);
  });
  it('edición actualiza el total de la partida desde sus comprobantes', () => {
    const component = edicion(); const item = { item: 3, total: 50, estimatedPrice: 50 };
    component.items = [item]; component.selectedItem = item; component.selectedRequisicion = { name: 'VTC001-2026' };
    component.viaticoPresupuesto = 500; component.documentosCargados = { 3: [{ tarjeta: 'negocios', total: 116 }, { tarjeta: 'otra', total: 200 }] };
    component.alCambiarComprobantes();
    expect(item.total).toBe(316); expect(component.calcularSaldoActual()).toBe(300); expect(component.hasChanges).toBeTrue();
  });
  it('conserva la identidad de otras partidas al quitar una y marca sus documentos para eliminación lógica', () => {
    const component = edicion(); const first = { item: 1, total: 100 }, second = { item: 4, total: 200 };
    component.items = [first, second]; component.documentosCargados = { 1: [{ id: 9, tarjeta: 'otra', total: 100 }], 4: [{ id: 12, tarjeta: 'negocios', total: 200 }] };
    component.eliminarItem(first);
    expect(component.items[0].item).toBe(4); expect(component.documentosCargados[1][0].deleted).toBe(1);
    expect(component.documentosCargados[4][0].id).toBe(12);
  });
});
