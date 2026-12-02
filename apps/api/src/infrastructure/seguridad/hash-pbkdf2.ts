import type { HashContrasenas } from "../../application/puertos/acceso";

/** Es el máximo que permiten los Workers (RNF-SEG-02). */
const ITERACIONES = 100_000;
const BYTES_SAL = 16;
const BITS_HASH = 256;

const aHex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

const desdeHex = (texto: string) => Uint8Array.from(texto.match(/.{2}/g) ?? [], (par) => Number.parseInt(par, 16));

async function derivar(clave: string, sal: Uint8Array<ArrayBuffer>, iteraciones: number) {
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(clave), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: sal, iterations: iteraciones }, material, BITS_HASH);
  return new Uint8Array(bits);
}

function sonIguales(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false;
  return a.reduce((diferencia, byte, indice) => diferencia | (byte ^ (b[indice] ?? 0)), 0) === 0;
}

export class HashPbkdf2 implements HashContrasenas {
  async generar(clave: string): Promise<string> {
    const sal = crypto.getRandomValues(new Uint8Array(BYTES_SAL));
    return `pbkdf2$${ITERACIONES}$${aHex(sal)}$${aHex(await derivar(clave, sal, ITERACIONES))}`;
  }

  async verificar(clave: string, hash: string): Promise<boolean> {
    const [, iteraciones, sal, esperado] = hash.split("$");
    if (!iteraciones || !sal || !esperado) return false;

    return sonIguales(await derivar(clave, desdeHex(sal), Number(iteraciones)), desdeHex(esperado));
  }
}
