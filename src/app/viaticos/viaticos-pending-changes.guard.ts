import { Injectable } from '@angular/core';
import { CanDeactivate } from '@angular/router';
import { ViaticosComponent } from './viaticos.component';

@Injectable({ providedIn: 'root' })
export class ViaticosPendingChangesGuard implements CanDeactivate<ViaticosComponent> {
  canDeactivate(component: ViaticosComponent): Promise<boolean> {
    return component.puedeSalir();
  }
}
