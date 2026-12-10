import type { Contribuyente, PersonaConsultada } from "@pichangaflow/shared";
import type { ConsultaDocumentos } from "../../application/puertos/externos";
import { conMayusculaInicial, dniOculto, nombreCompleto } from "../../domain/externos/documentos";
import { pedirPorRed } from "../red/pedir-por-red";

/** Tiempo total para toda la cadena (RNF-REN-06). */
const PLAZO_MS = 2000;
/** Si queda menos que esto, no vale la pena probar otra API. */
const MINIMO_MS = 250;

type Pedido = { url: string; metodo?: "GET" | "POST"; cuerpo?: object };

/** Una API de DNI y RUC: arma el pedido y traduce su respuesta al formato común. */
export type Proveedor = {
  nombre: string;
  dni: (numero: string) => Pedido;
  ruc: (numero: string) => Pedido;
  leerDni: (json: unknown, numero: string) => PersonaConsultada | null;
  leerRuc: (json: unknown, numero: string) => Contribuyente | null;
};

type Campos = Record<string, unknown>;

const texto = (valor: unknown) => (typeof valor === "string" && valor.trim() ? valor.trim() : null);
const datosDe = (json: unknown): Campos | null => {
  if (!json || typeof json !== "object") return null;
  const datos = (json as Campos).data ?? json;
  return datos && typeof datos === "object" ? (datos as Campos) : null;
};

function persona(numero: string, nombres: unknown, paterno: unknown, materno: unknown): PersonaConsultada | null {
  const [n, p, m] = [texto(nombres), texto(paterno) ?? "", texto(materno) ?? ""];
  if (!n) return null;
  return { numero, nombres: conMayusculaInicial(n), apellidoPaterno: conMayusculaInicial(p), apellidoMaterno: conMayusculaInicial(m), nombreCompleto: nombreCompleto(n, p, m) };
}

function contribuyente(numero: string, razonSocial: unknown, direccion: unknown, estado: unknown, condicion: unknown): Contribuyente | null {
  const razon = texto(razonSocial);
  if (!razon) return null;
  const lugar = texto(direccion);
  return { numero, razonSocial: razon, direccion: lugar && lugar !== "-" ? lugar : null, estado: texto(estado), condicion: texto(condicion) };
}

/** Decolecta (antes apis.net.pe). */
export const DECOLECTA: Proveedor = {
  nombre: "Decolecta",
  dni: (numero) => ({ url: `https://api.decolecta.com/v1/reniec/dni?numero=${numero}` }),
  ruc: (numero) => ({ url: `https://api.decolecta.com/v1/sunat/ruc?numero=${numero}` }),
  leerDni: (json, numero) => {
    const d = datosDe(json);
    return d && persona(numero, d.first_name, d.first_last_name, d.second_last_name);
  },
  leerRuc: (json, numero) => {
    const d = datosDe(json);
    return d && contribuyente(numero, d.razon_social, d.direccion, d.estado, d.condicion);
  },
};

/** apiperu.dev. */
export const APIPERU: Proveedor = {
  nombre: "apiperu.dev",
  dni: (numero) => ({ url: "https://api.apiperu.dev/dni", metodo: "POST", cuerpo: { dni: numero } }),
  ruc: (numero) => ({ url: "https://api.apiperu.dev/ruc", metodo: "POST", cuerpo: { ruc: numero } }),
  leerDni: (json, numero) => {
    const d = datosDe(json);
    return d && persona(numero, d.nombres, d.apellido_paterno, d.apellido_materno);
  },
  leerRuc: (json, numero) => {
    const d = datosDe(json);
    return d && contribuyente(numero, d.nombre_o_razon_social, d.direccion_completa ?? d.direccion, d.estado, d.condicion);
  },
};

/** Factiliza. */
export const FACTILIZA: Proveedor = {
  nombre: "Factiliza",
  dni: (numero) => ({ url: `https://api.factiliza.com/v1/dni/info/${numero}` }),
  ruc: (numero) => ({ url: `https://api.factiliza.com/v1/ruc/info/${numero}` }),
  leerDni: (json, numero) => {
    const d = datosDe(json);
    return d && persona(numero, d.nombres, d.apellido_paterno, d.apellido_materno);
  },
  leerRuc: (json, numero) => {
    const d = datosDe(json);
    return d && contribuyente(numero, d.nombre_o_razon_social, d.direccion_completa ?? d.direccion, d.estado, d.condicion);
  },
};

/** Las APIs que tienen clave, en orden: sin claves la cadena queda vacía y todo se escribe a mano. */
export function proveedoresConClave(claves: { decolecta?: string; apiperu?: string; factiliza?: string }): { proveedor: Proveedor; clave: string }[] {
  return [
    { proveedor: DECOLECTA, clave: claves.decolecta },
    { proveedor: APIPERU, clave: claves.apiperu },
    { proveedor: FACTILIZA, clave: claves.factiliza },
  ].filter((item): item is { proveedor: Proveedor; clave: string } => Boolean(item.clave));
}

/**
 * Prueba las APIs una tras otra (RF-EXT-01): si una falla, no lo conoce o tarda, pasa a la siguiente.
 * Entre todas nunca pasan de 2 s; al vencer, responde `null` y el usuario escribe a mano (RNF-DIS-04).
 */
export class DocumentosEnCadena implements ConsultaDocumentos {
  constructor(
    private readonly cadena: { proveedor: Proveedor; clave: string }[],
    private readonly pedir: typeof fetch = pedirPorRed,
    private readonly plazoMs = PLAZO_MS,
  ) {}

  dni(numero: string): Promise<PersonaConsultada | null> {
    return this.consultar((proveedor) => proveedor.dni(numero), (proveedor, json) => proveedor.leerDni(json, numero), dniOculto(numero));
  }

  ruc(numero: string): Promise<Contribuyente | null> {
    return this.consultar((proveedor) => proveedor.ruc(numero), (proveedor, json) => proveedor.leerRuc(json, numero), numero);
  }

  private async consultar<T>(armar: (proveedor: Proveedor) => Pedido, leer: (proveedor: Proveedor, json: unknown) => T | null, paraLog: string): Promise<T | null> {
    const fin = Date.now() + this.plazoMs;

    for (const { proveedor, clave } of this.cadena) {
      const restante = fin - Date.now();
      if (restante < MINIMO_MS) break;

      const { url, metodo = "GET", cuerpo } = armar(proveedor);
      try {
        const respuesta = await this.pedir(url, {
          method: metodo,
          headers: { authorization: `Bearer ${clave}`, accept: "application/json", "content-type": "application/json" },
          body: cuerpo ? JSON.stringify(cuerpo) : undefined,
          signal: AbortSignal.timeout(restante),
        });
        if (respuesta.ok) {
          const leido = leer(proveedor, await respuesta.json());
          if (leido) return leido;
        } else if (respuesta.status !== 404) {
          console.warn(`${proveedor.nombre} respondió ${respuesta.status} para ${paraLog}`);
        }
      } catch (error) {
        console.warn(`${proveedor.nombre} no respondió a tiempo para ${paraLog}`, error instanceof Error ? error.name : error);
      }
    }

    return null;
  }
}
