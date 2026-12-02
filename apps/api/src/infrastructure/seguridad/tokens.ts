import type { GeneradorTokens } from "../../application/puertos/acceso";

const BYTES_TOKEN = 32;

const aHex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

export class TokensSeguros implements GeneradorTokens {
  nuevo(): string {
    return aHex(crypto.getRandomValues(new Uint8Array(BYTES_TOKEN)));
  }

  async huella(token: string): Promise<string> {
    return aHex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token))));
  }
}
