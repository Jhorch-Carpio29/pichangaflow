import type { Ficha, FichaGuardada } from "@pichangaflow/shared";
import type { MensajeIA } from "../../domain/chatbot/chatbot";

/** Modelo de lenguaje que responde por partes (streaming). */
export interface Asistente {
  responder(mensajes: MensajeIA[]): Promise<ReadableStream<string>>;
}

/** Base de conocimiento del complejo (RF-CFG-12), con la RLS activa. */
export interface RepositorioConocimiento {
  listar(): Promise<FichaGuardada[]>;
  contar(): Promise<number>;
  crear(ficha: Ficha): Promise<FichaGuardada>;
  actualizar(id: string, ficha: Ficha): Promise<FichaGuardada | null>;
  borrar(id: string): Promise<boolean>;
}

/** "ok" si el mensaje se contó; si no, qué límite se alcanzó. */
export type ResultadoUso = "ok" | "persona" | "empresa";

export interface UsoChatbot {
  /** Suma un mensaje solo si la persona y el complejo siguen bajo su límite del día; atómico ante pedidos a la vez. */
  contar(empresaId: string, quien: string, fecha: string, limites: { porPersona: number; porEmpresa: number }): Promise<ResultadoUso>;
  usados(empresaId: string, quien: string, fecha: string): Promise<number>;
  /** Robot del panel global: suma un mensaje si la persona sigue bajo su límite; `false` si no. */
  contarGlobal(quien: string, fecha: string, limite: number): Promise<boolean>;
  usadosGlobal(quien: string, fecha: string): Promise<number>;
}
