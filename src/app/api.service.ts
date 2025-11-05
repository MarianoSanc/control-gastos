import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Global } from './global';

@Injectable({
  providedIn: 'root',
})
export class ApiService {

  constructor(protected http: HttpClient) { }

  getData() {
    return this.http.get(`${Global.URL}apiPO/Nuevos/getdata.php`);
  }

  getPo() {
    return this.http.get(`${Global.URL}apiPO/Nuevos/getpo.php`);
  }

  postPO(data: any) {
    return this.http.post(`${Global.URL}apiPO/Nuevos/post.php`, data);
  }
}
