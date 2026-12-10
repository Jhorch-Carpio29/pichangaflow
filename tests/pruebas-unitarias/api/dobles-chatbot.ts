import type { Ficha, FichaGuardada } from "@pichangaflow/shared";
import type { Asistente, RepositorioConocimiento, UsoChatbot } from "../../../apps/api/src/application/puertos/chatbot";
import type { MensajeIA } from "../../../apps/api/src/domain/chatbot/chatbot";

/** Asistente falso: guarda lo que recibe y responde por partes. */
export function asistenteFalso() {
  const estado = { recibidos: [] as MensajeIA[][], respuesta: ["Hola, ", "soy el asistente."], falla: false };
  const asistente: Asistente = {
    responder: async (mensajes) => {
      estado.recibidos.push(mensajes);
      if (estado.falla) throw new Error("Workers AI no responde");
      const partes = [...estado.respuesta];
      return new ReadableStream<string>({
        pull(salida) {
          const parte = partes.shift();
          if (parte === undefined) salida.close();
          else salida.enqueue(parte);
        },
      });
    },
  };
  return { asistente, estado };
}

/** Uso diario en memoria, con la misma regla que la base: no suma si ya llegó al límite. */
export function usoEnMemoria() {
  const filas = new Map<string, number>();
  const clave = (empresaId: string, quien: string, fecha: string) => `${empresaId}|${quien}|${fecha}`;
  const repositorio: UsoChatbot = {
    contar: async (empresaId, quien, fecha, { porPersona, porEmpresa }) => {
      const persona = filas.get(clave(empresaId, quien, fecha)) ?? 0;
      const empresa = filas.get(clave(empresaId, "*", fecha)) ?? 0;
      if (persona >= porPersona) return "persona";
      if (empresa >= porEmpresa) return "empresa";
      filas.set(clave(empresaId, quien, fecha), persona + 1);
      filas.set(clave(empresaId, "*", fecha), empresa + 1);
      return "ok";
    },
    usados: async (empresaId, quien, fecha) => filas.get(clave(empresaId, quien, fecha)) ?? 0,
    contarGlobal: async (quien, fecha, limite) => {
      const usados = filas.get(clave("global", quien, fecha)) ?? 0;
      if (usados >= limite) return false;
      filas.set(clave("global", quien, fecha), usados + 1);
      return true;
    },
    usadosGlobal: async (quien, fecha) => filas.get(clave("global", quien, fecha)) ?? 0,
  };
  return { repositorio, filas };
}

export function conocimientoEnMemoria() {
  const fichas: FichaGuardada[] = [];
  const repositorio: RepositorioConocimiento = {
    listar: async () => [...fichas],
    contar: async () => fichas.length,
    crear: async (ficha: Ficha) => {
      const guardada = { ...ficha, id: crypto.randomUUID(), actualizadoEn: new Date().toISOString() };
      fichas.push(guardada);
      return guardada;
    },
    actualizar: async (id, ficha) => {
      const indice = fichas.findIndex((guardada) => guardada.id === id);
      if (indice < 0) return null;
      fichas[indice] = { ...ficha, id, actualizadoEn: new Date().toISOString() };
      return fichas[indice];
    },
    borrar: async (id) => {
      const indice = fichas.findIndex((guardada) => guardada.id === id);
      if (indice < 0) return false;
      fichas.splice(indice, 1);
      return true;
    },
  };
  return { repositorio, fichas };
}
