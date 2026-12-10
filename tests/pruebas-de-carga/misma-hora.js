// RNF-CAR-02: muchos clientes separan el mismo turno a la vez → exactamente 1 reserva.
import http from "k6/http";
import { fail, sleep } from "k6";
import { Counter } from "k6/metrics";
import { BASE, cabeceras, cancelarSeparadas, fechaDePrueba, ingresar, turnosLibres } from "./comun.js";

const CLIENTES = Number(__ENV.CLIENTES || 100);

const creadas = new Counter("reservas_creadas");
const ocupadas = new Counter("turno_ocupado");
const inesperadas = new Counter("respuestas_inesperadas");

export const options = {
  setupTimeout: "10m",
  teardownTimeout: "10m",
  scenarios: { misma_hora: { executor: "per-vu-iterations", vus: CLIENTES, iterations: 1, maxDuration: "2m" } },
  thresholds: {
    reservas_creadas: ["count==1"],
    turno_ocupado: [`count==${CLIENTES - 1}`],
    respuestas_inesperadas: ["count==0"],
  },
};

export function setup() {
  const sesiones = [];
  for (let numero = 1; numero <= CLIENTES; numero++) {
    const sesion = ingresar(numero);
    cancelarSeparadas(sesion);
    sesiones.push(sesion);
  }

  const [turno] = turnosLibres(fechaDePrueba());
  if (!turno) fail("No hay turnos libres ese día: usa otra fecha con FECHA=AAAA-MM-DD.");
  console.log(`Turno elegido: ${turno.inicio} en la cancha ${turno.canchaId}`);

  // Se crean en 0 para que los umbrales se evalúen aunque nadie responda.
  creadas.add(0);
  ocupadas.add(0);
  inesperadas.add(0);

  // Todos esperan el mismo instante para pedir a la vez.
  return { sesiones, turno, arranque: Date.now() + 5000 };
}

export default function cliente({ sesiones, turno, arranque }) {
  const espera = arranque - Date.now();
  if (espera > 0) sleep(espera / 1000);

  const respuesta = http.post(`${BASE}/api/reservas`, JSON.stringify({ canchaId: turno.canchaId, inicio: turno.inicio, turnos: 1 }), {
    headers: cabeceras(sesiones[__VU - 1]),
    tags: { tipo: "escritura" },
    responseCallback: http.expectedStatuses(201, 409),
  });

  if (respuesta.status === 201) creadas.add(1);
  else if (respuesta.status === 409 && respuesta.json("codigo") === "turno_ocupado") ocupadas.add(1);
  else {
    inesperadas.add(1);
    console.warn(`Respuesta inesperada ${respuesta.status}: ${respuesta.body}`);
  }
}

export function teardown({ sesiones }) {
  let canceladas = 0;
  for (const sesion of sesiones) canceladas += cancelarSeparadas(sesion);
  console.log(`Limpieza: ${canceladas} separaciones canceladas.`);
}
