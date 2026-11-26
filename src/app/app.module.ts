import { ComprobantesPartidaComponent } from './shared/viaticos/comprobantes-partida.component';
import { NgModule } from '@angular/core';
import { BrowserModule } from '@angular/platform-browser';

import { AppRoutingModule } from './app-routing.module';
import { AppComponent } from './app.component';

import { HttpClientModule } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { BrowserAnimationsModule } from '@angular/platform-browser/animations';
import { RouterLink, RouterModule, RouterOutlet } from '@angular/router';
import { AutocompleteLibModule } from 'angular-ng-autocomplete';
import { NgMultiSelectDropDownModule } from 'ng-multiselect-dropdown';
import { NgxSpinnerModule } from 'ngx-spinner';
import { ApiService } from './api.service';
import { NavbarComponent } from './navbar/navbar.component';

import { RequisicionesComponent } from './requisiciones/requisiciones.component';
import { EditRequisicionComponent } from './edit-requisicion/edit-requisicion.component';
import { ValRequisicionComponent } from './val-requisicion/val-requisicion.component';
import { ViaticosComponent } from './viaticos/viaticos.component';
import { EditViaticosComponent } from './edit-viaticos/edit-viaticos.component';
import { ValViaticosComponent } from './val-viaticos/val-viaticos.component';
import { AuthRequisicionComponent } from './auth-requisicion/auth-requisicion.component';

@NgModule({
  declarations: [
    AppComponent,
    NavbarComponent,
    RequisicionesComponent,
    EditRequisicionComponent,
    ValRequisicionComponent,
    ViaticosComponent,
    EditViaticosComponent,
    ValViaticosComponent,
    AuthRequisicionComponent,
  ],
  imports: [
    ComprobantesPartidaComponent,
    BrowserModule,
    RouterModule,
    AppRoutingModule,
    HttpClientModule,
    FormsModule,
    RouterOutlet,
    RouterLink,
    NgMultiSelectDropDownModule.forRoot(),
    NgxSpinnerModule,
    BrowserAnimationsModule,
    AutocompleteLibModule,
  ],
  providers: [ApiService],
  bootstrap: [AppComponent],
})
export class AppModule {}
