import type { EstadoEvento, TipoEvento } from "@pichangaflow/shared";
import { ErrorDeNegocio } from "../errores";

/** Base32 de Crockford: sin I, L, O ni U para que no se confundan al digitarlos. */
const ALFABETO = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/** Código de 16 caracteres con 80 bits al azar: imposible de adivinar (research.md §5). */
export function generarCodigoEntrada(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  let bits = 0n;
  for (const byte of bytes) bits = (bits << 8n) | BigInt(byte);
  let codigo = "";
  for (let i = 0; i < 16; i++) {
    codigo = ALFABETO[Number(bits & 31n)] + codigo;
    bits >>= 5n;
  }
  return codigo;
}

/** Lo que el garitero digita: sin espacios ni guiones, en mayúsculas y con las letras que se confunden corregidas. */
export function normalizarCodigo(texto: string): string {
  return texto.toUpperCase().replace(/[\s-]/g, "").replace(/[IL]/g, "1").replace(/O/g, "0");
}

/** Solo los conciertos confirmados tienen entradas, y la suma de los tipos nunca pasa el aforo (FR-015). */
export function validarEntradas(evento: { tipo: TipoEvento; estado: EstadoEvento; aforo: number | null }, yaGeneradas: number, nuevas: number): void {
  if (evento.tipo !== "concierto" || evento.aforo === null) throw new ErrorDeNegocio("accion_no_permitida", "Solo los conciertos tienen entradas.");
  if (evento.estado !== "confirmado") throw new ErrorDeNegocio("accion_no_permitida", "Las entradas se generan cuando el concierto está confirmado.");
  const libres = evento.aforo - yaGeneradas;
  if (nuevas > libres) throw new ErrorDeNegocio("accion_no_permitida", `Pasa el aforo: solo puedes generar ${libres} entradas más.`);
}
