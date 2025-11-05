import { Component } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Router, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs/operators';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.scss'],
})
export class AppComponent {
  constructor(private titleService: Title, private router: Router) {
    this.router.events
      .pipe(filter((event) => event instanceof NavigationEnd))
      .subscribe(() => {
        this.setTitleByRoute();
      });
  }

  setTitleByRoute() {
    const url = this.router.url;
    if (url.includes('requisiciones')) {
      this.titleService.setTitle('Requisiciones');
    } else if (url.includes('val-requisicion')) {
      this.titleService.setTitle('Requisiciones');
    } else if (url.includes('edit-requisicion')) {
      this.titleService.setTitle('Requisiciones');
    } else if (url.includes('editPO')) {
      this.titleService.setTitle('Validar PO');
    } else if (url.includes('mypo')) {
      this.titleService.setTitle('Mis PO');
    } else if (url.includes('fijospo')) {
      this.titleService.setTitle('Gastos fijos PO');
    } else if (url.includes('viaticos')) {
      this.titleService.setTitle('Viáticos');
    } else if (url.includes('edit-viaticos')) {
      this.titleService.setTitle('Viáticos');
    } else if (url.includes('val-viaticos')) {
      this.titleService.setTitle('Viáticos');
    } else {
      this.titleService.setTitle('Crear Orden de Compra');
    }
  }
}
