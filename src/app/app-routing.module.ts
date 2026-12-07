import { NgModule } from '@angular/core';
import { Routes, RouterModule } from '@angular/router';
import { HomeComponent } from './home/home.component';
import { RequisicionesComponent } from './requisiciones/requisiciones.component';
import { EditRequisicionComponent } from './edit-requisicion/edit-requisicion.component';
import { ValRequisicionComponent } from './val-requisicion/val-requisicion.component';
import { ViaticosComponent } from './viaticos/viaticos.component';
import { ViaticosPendingChangesGuard } from './viaticos/viaticos-pending-changes.guard';
import { ValViaticosComponent } from './val-viaticos/val-viaticos.component';
import { AuthRequisicionComponent } from './auth-requisicion/auth-requisicion.component';

const routes: Routes = [
  { path: '', redirectTo: 'registerPO', pathMatch: 'full' },
  { path: 'home', component: HomeComponent },
  { path: 'requisiciones', component: RequisicionesComponent },
  { path: 'edit-requisicion', component: EditRequisicionComponent },
  { path: 'val-requisicion', component: ValRequisicionComponent },
  { path: 'viaticos', component: ViaticosComponent, canDeactivate: [ViaticosPendingChangesGuard] },
  { path: 'edit-viaticos', component: ViaticosComponent, data: { modo: 'existente' }, canDeactivate: [ViaticosPendingChangesGuard] },
  { path: 'val-viaticos', component: ValViaticosComponent },
  { path: 'auth-requisicion', component: AuthRequisicionComponent },
];

@NgModule({
  imports: [RouterModule.forRoot(routes)],
  exports: [RouterModule],
})
export class AppRoutingModule {}
