import { HttpClient } from '@angular/common/http';
import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import Swal from 'sweetalert2';
import { ApiService } from '../api.service';
import { Global } from '../global';
import { IDropdownSettings } from 'ng-multiselect-dropdown';
import { forkJoin, of } from 'rxjs';
import { NgxSpinnerService } from 'ngx-spinner';
import { catchError } from 'rxjs/operators';

@Component({
  selector: 'app-auth-requisicion',
  templateUrl: './auth-requisicion.component.html',
  styleUrls: ['./auth-requisicion.component.scss'],
})
export class AuthRequisicionComponent implements OnInit {
  idUser: any;
  userDB: any[] = [];
  teamUserDB: any[] = [];
  isAuthorized: boolean = false;

  isTesting: boolean = false;
  database: string = this.isTesting ? 'prueba' : 'hvtest2';

  private usuariosAutorizados = [
    '5f3817473a254d2d2',
    '5f2dac78d04e1cb80',
    '61c2518e44d7dedff',
    '6123b8216f22f3877',
    '683dd82ec9cc4f102',
    '63c704bfb9c9d8482',
  ];

  private destinatariosCorreo = [
    {
      email: 'fmartinez@hvtest.com.mx',
      id: '655552ca6bb9b4c0b',
      nombre: 'Fabiola Martinez Reyes',
    },
    {
      email: 'iesquivel@hvtest.com.mx',
      id: '65e8ff88e7e09826d',
      nombre: 'Itzel Esquivel',
    },
    {
      email: 'rjimenez@hvtest.com.mx',
      id: '695ec5a682b1f8b4f',
      nombre: 'Rubén Eduardo Jiménez Serna',
    },
    // {
    //   email: 'abeltran@hvtest.com.mx',
    //   id: '683dd82ec9cc4f102',
    //   nombre: 'Alberto Beltrán',
    // },
  ];

  // Datos de la requisición
  requisitionNumber: string = '';
  requisitionName: string = '';
  requiredDate: string = '';
  observaciones: string = '';
  fechaAutorizacion: string = '';
  autorizadoPor: string = '';
  autorizadoPorNombre: string = '';
  // Listas
  requisicionesDisponibles: any[] = [];
  selectedRequisicion: any = null;
  items: any[] = [];

  // Variables para autorización
  comentarioAutorizacion: string = '';

  // Variables para rechazo
  motivoRechazo: string = '';

  constructor(
    private apiService: ApiService,
    private http: HttpClient,
    private route: ActivatedRoute,
    private spinner: NgxSpinnerService,
  ) {}

  ngOnInit(): void {
    this.route.queryParams.subscribe((params: any) => {
      if (!params['id']) {
        alert('Acceso Denegado: ID de usuario no proporcionado.');
        window.location.href = URL + 'CRM/#';
        return;
      }

      this.idUser = params['id'];

      // Verificar si el usuario está en la lista de autorizados
      if (!this.usuariosAutorizados.includes(this.idUser)) {
        alert('Acceso Denegado: No tienes permiso para acceder a esta página.');
        window.location.href = URL + 'CRM/#';
        return;
      }

      // Cargar datos del usuario
      this.cargarDatosUsuario();
    });
  }

  private cargarDatosUsuario(): void {
    this.spinner.show();

    const userCall = {
      bd: 'hvtest2',
      table: 'user',
      action: 'get',
      opts: { where: { is_active: '1', id: this.idUser } },
    };

    this.apiService
      .postPO(userCall)
      .pipe(catchError(() => of({ result: [] })))
      .subscribe((response: any) => {
        this.userDB = response.result || [];

        if (this.userDB.length > 0) {
          const usuario = this.userDB[0];
          this.autorizadoPor = this.idUser;
          this.autorizadoPorNombre = `${usuario.first_name} ${usuario.last_name}`;
          this.fechaAutorizacion = new Date().toISOString().split('T')[0];
        }

        this.isAuthorized = true;
        this.cargarRequisicionesDisponibles();
        this.spinner.hide();
      });
  }

  private cargarRequisicionesDisponibles(): void {
    // Primero, obtener las autorizaciones pendientes para este usuario
    const autorizacionesReq = {
      bd: this.database,
      action: 'get',
      table: 'requisicion_autorizaciones',
      opts: {
        where: {
          autorizador_id: this.idUser,
          autorizado: 0,
          deleted: 0,
        },
      },
    };

    this.apiService.postPO(autorizacionesReq).subscribe({
      next: (authRes: any) => {
        const autorizaciones = authRes.result || [];

        if (autorizaciones.length === 0) {
          this.requisicionesDisponibles = [];
          return;
        }

        // Obtener los números de requisición de las autorizaciones
        const requisicionIds = autorizaciones.map(
          (auth: any) => auth.requisicion_id,
        );

        if (requisicionIds.length === 0) {
          this.requisicionesDisponibles = [];
          return;
        }

        // Consultar todas las requisiciones y filtrar en el frontend
        const req = {
          bd: this.database,
          action: 'get',
          table: 'requisition',
          opts: {
            where: {
              finalizado: 1,
              autorizado: 0,
              validated: 0,
              deleted: 0, // Excluir eliminadas
            },
            order: { date_entered: 'DESC' },
          },
        };

        this.apiService.postPO(req).subscribe({
          next: (res: any) => {
            let requisiciones = res.result || [];

            requisiciones = requisiciones.filter((reqItem: any) => {
              const number = reqItem.requisitionnumber || '';
              return number.startsWith('RQ') && requisicionIds.includes(number);
            });

            requisiciones = requisiciones.map((reqItem: any) => {
              const authInfo = autorizaciones.find(
                (auth: any) =>
                  auth.requisicion_id === reqItem.requisitionnumber,
              );
              return {
                ...reqItem,
                autorizacionInfo: authInfo,
              };
            });

            this.requisicionesDisponibles =
              this.ordenarRequisicionesPorFecha(requisiciones);
          },
          error: (err) => {
            console.error('Error al cargar requisiciones:', err);
            // Si falla, intentar método alternativo
            this.cargarRequisicionesAlternativo(autorizaciones);
          },
        });
      },
      error: (err) => {
        console.error('Error al cargar autorizaciones:', err);
        this.requisicionesDisponibles = [];
        Swal.fire('Error', 'No se pudieron cargar las autorizaciones', 'error');
      },
    });
  }

  // Método alternativo para cargar requisiciones
  private cargarRequisicionesAlternativo(autorizaciones: any[]): void {
    const requisicionIds = autorizaciones.map(
      (auth: any) => auth.requisicion_id,
    );

    // Cargar todas las requisiciones y filtrar en el cliente
    const req = {
      bd: this.database,
      action: 'get',
      table: 'requisition',
      opts: {
        where: {
          finalizado: 1,
          autorizado: 0,
          validated: 0,
          deleted: 0, // Excluir eliminadas
        },
        order: { date_entered: 'DESC' },
      },
    };

    this.apiService.postPO(req).subscribe({
      next: (res: any) => {
        let requisiciones = res.result || [];

        // Filtrar en el cliente
        requisiciones = requisiciones.filter((reqItem: any) => {
          const number = reqItem.requisitionnumber || '';
          return number.startsWith('RQ') && requisicionIds.includes(number);
        });

        // Enriquecer las requisiciones con información de autorización
        requisiciones = requisiciones.map((reqItem: any) => {
          const authInfo = autorizaciones.find(
            (auth: any) => auth.requisicion_id === reqItem.requisitionnumber,
          );
          return {
            ...reqItem,
            autorizacionInfo: authInfo,
          };
        });

        this.requisicionesDisponibles =
          this.ordenarRequisicionesPorFecha(requisiciones);
      },
      error: (err) => {
        console.error('Error en método alternativo:', err);
        this.requisicionesDisponibles = [];
      },
    });
  }

  private ordenarRequisicionesPorFecha(requisiciones: any[]): any[] {
    return requisiciones.sort((a, b) => {
      const fechaA = this.getFechaRequisicion(a);
      const fechaB = this.getFechaRequisicion(b);
      return fechaB.getTime() - fechaA.getTime();
    });
  }

  private getFechaRequisicion(requisicion: any): Date {
    if (requisicion.date_entered) return new Date(requisicion.date_entered);
    if (requisicion.date_modified) return new Date(requisicion.date_modified);
    if (requisicion.requireddate) return new Date(requisicion.requireddate);
    return new Date(0);
  }

  onRequisicionSeleccionada(): void {
    if (!this.selectedRequisicion) {
      this.resetearFormulario();
      return;
    }

    this.requisitionNumber = this.selectedRequisicion.requisitionnumber;
    this.requisitionName = this.selectedRequisicion.requisitionname;
    this.requiredDate = this.selectedRequisicion.requireddate;
    this.observaciones = this.selectedRequisicion.observations || '';
    // this.autorizadoPorNombre = this.selectedRequisicion.approved_by_name || '';

    this.cargarItems();
  }

  private cargarItems(): void {
    const reqItems = {
      bd: this.database,
      action: 'get',
      table: 'requisicion_items',
      opts: {
        where: {
          requisicion_id: this.requisitionNumber,
          deleted: 0,
        },
        order: { item_number: 'ASC' },
      },
    };

    this.apiService.postPO(reqItems).subscribe({
      next: (res: any) => {
        this.items = (res.result || []).map((item: any) => {
          return {
            item: Number(item.item_number),
            description: item.description,
            qty: Number(item.quantity),
            unit: item.unit,
            requester: item.requester,
            projectName: item.project_name,
            estimatedPrice: Number(item.estimated_price),
            total: Number(item.total),
          };
        });
      },
      error: (err) => {
        console.error('Error al cargar items:', err);
        Swal.fire('Error', 'No se pudieron cargar los items', 'error');
      },
    });
  }

  calcularTotal(): number {
    return this.items.reduce((sum, item) => sum + (item.total || 0), 0);
  }

  autorizarRequisicion(): void {
    if (!this.selectedRequisicion) {
      Swal.fire('Error', 'No hay una requisición seleccionada', 'error');
      return;
    }

    Swal.fire({
      title: '¿Autorizar requisición?',
      text: '¿Estás seguro de autorizar esta requisición?',
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Sí, autorizar',
      cancelButtonText: 'Cancelar',
    }).then((result) => {
      if (result.isConfirmed) {
        this.ejecutarAutorizacion();
      }
    });
  }

  private ejecutarAutorizacion(): void {
    this.spinner.show();

    const observacionesCompletas = this.comentarioAutorizacion
      ? `${this.observaciones}\n\n--- AUTORIZACIÓN ---\nAutorizado por: ${this.autorizadoPorNombre}\nFecha: ${this.fechaAutorizacion}\nComentario: ${this.comentarioAutorizacion}`
      : `${this.observaciones}\n\n--- AUTORIZACIÓN ---\nAutorizado por: ${this.autorizadoPorNombre}\nFecha: ${this.fechaAutorizacion}`;

    // 1. Actualizar la requisición principal
    const req = {
      bd: this.database,
      action: 'update',
      table: 'requisition',
      opts: {
        attributes: {
          autorizado: 1,
          approved_by_id: this.autorizadoPor,
          approvedby: this.autorizadoPor,
          approveddate: this.fechaAutorizacion,
        },
        where: {
          requisitionnumber: this.requisitionNumber,
        },
      },
    };

    // 2. Actualizar la tabla de autorizaciones
    const authUpdate = {
      bd: this.database,
      action: 'update',
      table: 'requisicion_autorizaciones',
      opts: {
        attributes: {
          autorizado: 1,
          fecha_autorizacion: this.fechaAutorizacion,
        },
        where: {
          requisicion_id: this.requisitionNumber,
          autorizador_id: this.idUser,
        },
      },
    };

    // Ejecutar ambas actualizaciones secuencialmente
    this.apiService.postPO(req).subscribe({
      next: (response) => {
        // Si la actualización de requisición fue exitosa, actualizar la tabla de autorizaciones
        this.apiService.postPO(authUpdate).subscribe({
          next: (authResponse) => {
            this.spinner.hide();

            // Enviar correo de notificación
            this.enviarCorreoAutorizacion();

            Swal.fire({
              title: '¡Autorizada!',
              text: 'La requisición ha sido autorizada correctamente.',
              icon: 'success',
              confirmButtonText: 'OK',
            }).then(() => {
              // Recargar la lista de requisiciones
              this.cargarRequisicionesDisponibles();
              this.resetearFormulario();
            });
          },
          error: (err) => {
            console.error('Error al actualizar autorización:', err);
            this.spinner.hide();
            Swal.fire(
              'Error',
              'No se pudo actualizar el registro de autorización',
              'error',
            );
          },
        });
      },
      error: (err) => {
        console.error('Error al autorizar requisición:', err);
        this.spinner.hide();
        Swal.fire('Error', 'No se pudo autorizar la requisición', 'error');
      },
    });
  }

  private enviarCorreoAutorizacion(): void {
    // Buscar el solicitante principal (primer item)
    const solicitante = this.items.length > 0 ? this.items[0].requester : '';

    if (!solicitante) {
      console.warn('No se pudo enviar correo: solicitante no encontrado');
      return;
    }

    // Enviar correo a cada destinatario
    this.destinatariosCorreo.forEach((destinatario) => {
      const cuerpoCorreo = this.generarCuerpoCorreoAutorizacion(
        destinatario.id,
        destinatario.nombre,
      );

      const mailData = {
        from: 'notificacion_sistemas@hvtest.com.mx',
        name: 'HV Notificación de Autorización',
        subject: `Requisición ${this.requisitionNumber} - Autorizada`,
        body: cuerpoCorreo,
        correos: [
          {
            email: destinatario.email,
            name: destinatario.nombre,
          },
        ],
      };

      this.http
        .post(Global.URLRequisicion + 'mailAutorizar.php', mailData)
        .subscribe({
          next: (response: any) => {
            console.log(
              `Correo de autorización enviado exitosamente a ${destinatario.email}`,
            );
          },
          error: (err) => {
            console.error(
              `Error al enviar correo de autorización a ${destinatario.email}:`,
              err,
            );
          },
        });
    });
  }

  private generarCuerpoCorreoAutorizacion(
    idDestinatario: string,
    nombreDestinatario: string,
  ): string {
    const enlaceValidacion = `http://192.168.1.200:81/control-gastos/val-requisicion?id=${idDestinatario}`;

    return `
    <!DOCTYPE html>
    <html lang="es">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Requisición Autorizada</title>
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
                background-color: #e8f5e9;
                color: black;
                padding: 15px;
                border-radius: 5px;
                margin-bottom: 20px;
            }
            .details-section {
                background-color: #f8f9fa;
                padding: 15px;
                border-radius: 5px;
                margin: 15px 0;
                border: 1px solid #dee2e6;
            }
            .badge {
                display: inline-block;
                padding: 5px 10px;
                border-radius: 4px;
                font-weight: bold;
                margin-right: 10px;
            }
            .badge-success {
                color: black;
            }
            table {
                width: 100%;
                border-collapse: collapse;
                margin: 15px 0;
            }
            th, td {
                border: 1px solid #ddd;
                padding: 8px;
                text-align: left;
            }
            th {
                background-color: #f2f2f2;
            }
            .button {
                display: inline-block;
                padding: 10px 20px;
                background-color: #198754;
                color: white;
                text-decoration: none;
                border-radius: 5px;
                margin-top: 10px;
            }
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <h2>✅ Requisición Autorizada - ${this.requisitionNumber}</h2>
                <p><strong>Fecha de autorización:</strong> ${this.fechaAutorizacion}</p>
                <p><strong>Autorizado por:</strong> ${this.autorizadoPorNombre}</p>
            </div>
            
            <div class="details-section">
                <h4>Detalles de la requisición:</h4>
                <p><strong>Número:</strong> ${this.requisitionNumber}</p>
                <p><strong>Fecha requerida:</strong> ${this.requiredDate}</p>
                <p><strong>Total:</strong> ${this.calcularTotal().toLocaleString(
                  'es-MX',
                  {
                    style: 'currency',
                    currency: 'MXN',
                  },
                )}</p>
                <p><strong>Cantidad de ítems:</strong> ${this.items.length}</p>
                <p><strong>Estado:</strong> <span class="badge badge-success">AUTORIZADA</span></p>
            </div>

            <p><a href="${enlaceValidacion}" class="button">Ir a Validación</a></p>
            
            <p style="margin-top: 20px; font-size: 0.9em; color: #6c757d;">
                Este es un mensaje automático, por favor no responder.
            </p>
        </div>
    </body>
    </html>
    `;
  }

  // ======================== MÉTODOS DE RECHAZO ========================

  rechazarRequisicion(): void {
    if (!this.selectedRequisicion) {
      Swal.fire('Error', 'No hay una requisición seleccionada', 'error');
      return;
    }

    Swal.fire({
      title: '¿Rechazar requisición?',
      text: 'Esta acción marcará la requisición como rechazada y la eliminará lógicamente del sistema. ¿Estás seguro?',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Sí, rechazar',
      cancelButtonText: 'Cancelar',
      input: 'textarea',
      inputPlaceholder: 'Motivo del rechazo (obligatorio)',
      inputValidator: (value) => {
        if (!value) {
          return 'Debes especificar un motivo de rechazo';
        }
        return null;
      },
    }).then((result) => {
      if (result.isConfirmed) {
        this.motivoRechazo = result.value;
        this.ejecutarRechazo();
      }
    });
  }

  private ejecutarRechazo(): void {
    this.spinner.show();

    // 1. Marcar la requisición como eliminada (deleted = 1)
    const req = {
      bd: this.database,
      action: 'update',
      table: 'requisition',
      opts: {
        attributes: {
          autorizador_id: null,
        },
        where: {
          requisitionnumber: this.requisitionNumber,
        },
      },
    };

    // 2. Actualizar la tabla de autorizaciones (marcar como rechazada)
    const authUpdate = {
      bd: this.database,
      action: 'update',
      table: 'requisicion_autorizaciones',
      opts: {
        attributes: {
          deleted: 1,
          fecha_autorizacion: this.fechaAutorizacion,
        },
        where: {
          requisicion_id: this.requisitionNumber,
          autorizador_id: this.idUser,
        },
      },
    };

    // Ejecutar ambas actualizaciones
    this.apiService.postPO(req).subscribe({
      next: () => {
        this.apiService.postPO(authUpdate).subscribe({
          next: () => {
            this.spinner.hide();
            this.enviarCorreoRechazo();
            Swal.fire({
              title: 'Rechazada',
              text: 'La requisición ha sido rechazada y eliminada del sistema.',
              icon: 'success',
              confirmButtonText: 'OK',
            }).then(() => {
              this.cargarRequisicionesDisponibles();
              this.resetearFormulario();
            });
          },
          error: (err) => {
            console.error('Error al actualizar autorización:', err);
            this.spinner.hide();
            Swal.fire(
              'Error',
              'No se pudo registrar el rechazo en la tabla de autorizaciones',
              'error',
            );
          },
        });
      },
      error: (err) => {
        console.error('Error al rechazar requisición:', err);
        this.spinner.hide();
        Swal.fire('Error', 'No se pudo rechazar la requisición', 'error');
      },
    });
  }

  private enviarCorreoRechazo(): void {
    const solicitante = this.items.length > 0 ? this.items[0].requester : '';
    if (!solicitante) {
      console.warn('No se pudo enviar correo: solicitante no encontrado');
      return;
    }

    this.destinatariosCorreo.forEach((destinatario) => {
      const cuerpoCorreo = this.generarCuerpoCorreoRechazo(
        destinatario.id,
        destinatario.nombre,
      );

      const mailData = {
        from: 'notificacion_sistemas@hvtest.com.mx',
        name: 'HV Notificación de Rechazo',
        subject: `Requisición ${this.requisitionNumber} - Rechazada`,
        body: cuerpoCorreo,
        correos: [
          {
            email: destinatario.email,
            name: destinatario.nombre,
          },
        ],
      };

      this.http
        .post(Global.URLRequisicion + 'mailAutorizar.php', mailData)
        .subscribe({
          error: (err) =>
            console.error(`Error al enviar correo de rechazo:`, err),
        });
    });
  }

  private generarCuerpoCorreoRechazo(
    idDestinatario: string,
    nombreDestinatario: string,
  ): string {
    return `
    <!DOCTYPE html>
    <html lang="es">
    <head>
        <meta charset="UTF-8">
        <title>Requisición Rechazada</title>
        <style>
            body { font-family: Arial, sans-serif; background-color: #ffffff; margin: 0; padding: 0; }
            .container { max-width: 600px; margin: 20px auto; padding: 20px; border: 1px solid #ddd; border-radius: 8px; background-color: #ffffff; }
            .header { background-color: #f8d7da; color: #721c24; padding: 15px; border-radius: 5px; margin-bottom: 20px; }
            .details-section { background-color: #f8f9fa; padding: 15px; border-radius: 5px; margin: 15px 0; border: 1px solid #dee2e6; }
            .badge { display: inline-block; padding: 5px 10px; border-radius: 4px; background-color: #dc3545; color: white; font-weight: bold; }
            table { width: 100%; border-collapse: collapse; margin: 15px 0; }
            th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
            th { background-color: #f2f2f2; }
            .button { display: inline-block; padding: 10px 20px; background-color: #dc3545; color: white; text-decoration: none; border-radius: 5px; margin-top: 10px; }
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <h2>❌ Requisición Rechazada - ${this.requisitionNumber}</h2>
                <p><strong>Fecha de rechazo:</strong> ${this.fechaAutorizacion}</p>
                <p><strong>Rechazado por:</strong> ${this.autorizadoPorNombre}</p>
                <p><strong>Motivo:</strong> ${this.motivoRechazo}</p>
            </div>
            <div class="details-section">
                <h4>Detalles de la requisición:</h4>
                <p><strong>Número:</strong> ${this.requisitionNumber}</p>
                <p><strong>Fecha requerida:</strong> ${this.requiredDate}</p>
                <p><strong>Total:</strong> ${this.calcularTotal().toLocaleString(
                  'es-MX',
                  {
                    style: 'currency',
                    currency: 'MXN',
                  },
                )}</p>
                <p><strong>Cantidad de ítems:</strong> ${this.items.length}</p>
                <p><strong>Estado:</strong> <span class="badge">RECHAZADA</span></p>
            </div>
            <p style="margin-top: 20px; font-size: 0.9em; color: #6c757d;">
                Este es un mensaje automático, por favor no responder.
            </p>
        </div>
    </body>
    </html>
    `;
  }

  // ======================== FIN MÉTODOS DE RECHAZO ========================

  private resetearFormulario(): void {
    this.selectedRequisicion = null;
    this.requisitionNumber = '';
    this.requisitionName = '';
    this.requiredDate = '';
    this.observaciones = '';
    this.items = [];
    this.comentarioAutorizacion = '';
    this.motivoRechazo = '';
  }

  formValido(): boolean {
    return !!(
      this.selectedRequisicion &&
      this.autorizadoPor &&
      this.fechaAutorizacion
    );
  }
}
