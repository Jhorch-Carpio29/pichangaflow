import type { Contribuyente, HoraClima, PersonaConsultada } from "@pichangaflow/shared";

/** Consulta de DNI y RUC en APIs externas (RF-EXT-01/02). Devuelve `null` si nadie lo conoce o no respondieron a tiempo. */
export interface ConsultaDocumentos {
  /** Con `completo`, prioriza la API que da la ficha completa (dirección, nacimiento, sexo). */
  dni(numero: string, completo?: boolean): Promise<PersonaConsultada | null>;
  ruc(numero: string): Promise<Contribuyente | null>;
}

/** Pronóstico por hora de un día en una ubicación (RF-EXT-04). */
export interface FuenteClima {
  porHora(latitud: number, longitud: number, fecha: string): Promise<HoraClima[]>;
}

/** Caché de respuestas externas con vencimiento (Workers KV). */
export interface CacheExterna {
  leer(clave: string): Promise<unknown>;
  guardar(clave: string, valor: unknown, segundos: number): Promise<void>;
}

/** Contador diario por persona. `true` si aún puede consultar. */
export interface LimiteConsultas {
  contar(clave: string, limite: number, segundos: number): Promise<boolean>;
}
