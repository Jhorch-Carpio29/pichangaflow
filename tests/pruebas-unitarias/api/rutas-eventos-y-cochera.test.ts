import { NADIE, probarMatriz, type Caso, type Rol } from "./matriz-rutas";

/** Cada rol contra cada ruta nueva de eventos, entradas, puerta y cochera (T032, SC-006). */

const TODOS: Rol[] = ["cliente", "garitero", "cajero", "admin"];
const ADMIN: Rol[] = ["admin"];
const CLIENTE: Rol[] = ["cliente"];
const VEN_EVENTOS: Rol[] = ["cajero", "admin"];
const PUERTA: Rol[] = ["garitero", "admin"];
const ENTRADAS: Rol[] = ["cliente", "admin"];

const SOLICITUD = { tipo: "campeonato", primerDia: "2030-02-10", ultimoDia: "2030-02-10", canchas: "complejo", asistentes: 50, contacto: { nombre: "Ana Torres", celular: "987111222" } };

const CASOS: Caso[] = [
  // Eventos
  { metodo: "PUT", ruta: `/api/canchas/${NADIE}/tarifa-dia`, cuerpo: { tarifaDia: 40_000 }, permitidos: ADMIN },
  { metodo: "PUT", ruta: "/api/eventos/tarifa-complejo", cuerpo: { tarifaDia: null }, permitidos: ADMIN },
  { metodo: "POST", ruta: "/api/eventos/solicitudes", cuerpo: SOLICITUD, permitidos: CLIENTE },
  { metodo: "POST", ruta: "/api/eventos/choques", cuerpo: { primerDia: "2030-02-10", ultimoDia: "2030-02-10", canchas: "complejo" }, permitidos: TODOS },
  { metodo: "POST", ruta: "/api/eventos", cuerpo: { ...SOLICITUD, cliente: { tipo: "cuenta", correo: "nadie@ejemplo.pe" } }, permitidos: ADMIN },
  { metodo: "GET", ruta: "/api/eventos", permitidos: VEN_EVENTOS },
  { metodo: "GET", ruta: `/api/eventos/${NADIE}`, permitidos: VEN_EVENTOS },
  { metodo: "PUT", ruta: `/api/eventos/${NADIE}/total`, cuerpo: { total: 10_000, motivo: "Precio acordado" }, permitidos: ADMIN },
  { metodo: "POST", ruta: `/api/eventos/${NADIE}/aprobar`, permitidos: ADMIN },
  { metodo: "POST", ruta: `/api/eventos/${NADIE}/rechazar`, cuerpo: { motivo: "Hay torneo" }, permitidos: ADMIN },
  { metodo: "POST", ruta: `/api/eventos/${NADIE}/pagos`, cuerpo: { id: crypto.randomUUID(), monto: 1_000, medio: "yape", operacion: "000123" }, permitidos: VEN_EVENTOS },
  { metodo: "POST", ruta: `/api/eventos/${NADIE}/cancelar`, cuerpo: { motivo: "Lluvias" }, permitidos: ADMIN },
  { metodo: "GET", ruta: "/api/mis-eventos", permitidos: CLIENTE },
  // Entradas y puerta
  { metodo: "POST", ruta: `/api/eventos/${NADIE}/entradas`, cuerpo: { id: crypto.randomUUID(), tipos: [{ nombre: "General", cantidad: 10 }] }, permitidos: ADMIN },
  { metodo: "GET", ruta: `/api/eventos/${NADIE}/entradas`, permitidos: ENTRADAS },
  { metodo: "POST", ruta: `/api/entradas/${NADIE}/anular`, cuerpo: { motivo: "Se perdió" }, permitidos: ADMIN },
  { metodo: "GET", ruta: `/api/eventos/${NADIE}/aforo`, permitidos: PUERTA },
  { metodo: "GET", ruta: "/api/puerta", permitidos: PUERTA },
  { metodo: "POST", ruta: "/api/puerta/validar", cuerpo: { codigo: "0A1B2C3D4E5F6G7H" }, permitidos: PUERTA },
  // Cochera
  { metodo: "GET", ruta: "/api/cochera", permitidos: PUERTA },
  { metodo: "PUT", ruta: "/api/cochera", cuerpo: { espacios: 10, tarifaHora: 300, horasGratis: 2, activa: true }, permitidos: ADMIN },
  { metodo: "POST", ruta: "/api/cochera/ingresos", cuerpo: { id: crypto.randomUUID(), placa: "ABC123", tipo: "auto" }, permitidos: PUERTA },
  { metodo: "GET", ruta: `/api/cochera/estadias/${NADIE}/salida`, permitidos: PUERTA },
  { metodo: "POST", ruta: `/api/cochera/estadias/${NADIE}/salida`, cuerpo: { medio: "efectivo" }, permitidos: PUERTA },
];

probarMatriz("cada rol contra cada ruta de eventos, entradas, puerta y cochera (T032, SC-006)", CASOS);
