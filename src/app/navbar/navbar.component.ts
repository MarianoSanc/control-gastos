import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { Global } from '../global';

@Component({
  selector: 'app-navbar',
  templateUrl: './navbar.component.html',
  styleUrls: ['./navbar.component.css'],
})
export class NavbarComponent {
  public url: any = '';
  constructor(private router: Router) {
    this.url = Global.URL;
   }

  goToPage(pageName: string): void {
    this.router.navigate([`${pageName}`]);
  }
}
