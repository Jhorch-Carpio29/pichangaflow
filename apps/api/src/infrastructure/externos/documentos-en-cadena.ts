import type { Contribuyente, FuenteDocumentos, PersonaConsultada } from "@pichangaflow/shared";
import type { ConsultaDocumentos } from "../../application/puertos/externos";
import { conMayusculaInicial, dniOculto, fechaIso, nombreCompleto, sexoDe } from "../../domain/externos/documentos";
import { pedirPorRed } from "../red/pedir-por-red";

/** Tiempo total para toda la cadena (RNF-REN-06). */
const PLAZO_MS = 2000;
/** Si queda menos que esto, no vale la pena probar otra API. */
const MINIMO_MS = 250;

type Pedido = { url: string; metodo?: "GET" | "POST"; cuerpo?: object };

/** Una API de DNI y RUC: arma el pedido y traduce su respuesta al formato común. */
export type Proveedor = {
  nombre: FuenteDocumentos;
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

const lugar = (valor: unknown) => {
  const limpio = texto(valor);
  return limpio && limpio !== "-" ? limpio : null;
};

type Extras = { direccion?: unknown; distrito?: unknown; provincia?: unknown; departamento?: unknown; fechaNacimiento?: unknown; sexo?: unknown };

function persona(fuente: FuenteDocumentos, numero: string, nombres: unknown, paterno: unknown, materno: unknown, extras: Extras = {}): PersonaConsultada | null {
  const [n, p, m] = [texto(nombres), texto(paterno) ?? "", texto(materno) ?? ""];
  if (!n) return null;
  const conNombre = (valor: unknown) => {
    const limpio = lugar(valor);
    return limpio && conMayusculaInicial(limpio);
  };
  return {
    numero,
    nombres: conMayusculaInicial(n),
    apellidoPaterno: conMayusculaInicial(p),
    apellidoMaterno: conMayusculaInicial(m),
    nombreCompleto: nombreCompleto(n, p, m),
    direccion: lugar(extras.direccion),
    distrito: conNombre(extras.distrito),
    provincia: conNombre(extras.provincia),
    departamento: conNombre(extras.departamento),
    fechaNacimiento: fechaIso(texto(extras.fechaNacimiento)),
    sexo: sexoDe(texto(extras.sexo)),
    fuente,
  };
}

function contribuyente(fuente: FuenteDocumentos, numero: string, razonSocial: unknown, direccion: unknown, estado: unknown, condicion: unknown): Contribuyente | null {
  const razon = texto(razonSocial);
  if (!razon) return null;
  return { numero, razonSocial: razon, direccion: lugar(direccion), estado: texto(estado), condicion: texto(condicion), fuente };
}

/** Decolecta (antes apis.net.pe). */
export const DECOLECTA: Proveedor = {
  nombre: "Decolecta",
  dni: (numero) => ({ url: `https://api.decolecta.com/v1/reniec/dni?numero=${numero}` }),
  ruc: (numero) => ({ url: `https://api.decolecta.com/v1/sunat/ruc?numero=${numero}` }),
  leerDni: (json, numero) => {
    const d = datosDe(json);
    return d && persona("Decolecta", numero, d.first_name, d.first_last_name, d.second_last_name);
  },
  leerRuc: (json, numero) => {
    const d = datosDe(json);
    return d && contribuyente("Decolecta", numero, d.razon_social, d.direccion, d.estado, d.condicion);
  },
};

/** apiperu.dev. */
export const APIPERU: Proveedor = {
  nombre: "apiperu.dev",
  dni: (numero) => ({ url: "https://api.apiperu.dev/dni", metodo: "POST", cuerpo: { dni: numero } }),
  ruc: (numero) => ({ url: "https://api.apiperu.dev/ruc", metodo: "POST", cuerpo: { ruc: numero } }),
  leerDni: (json, numero) => {
    const d = datosDe(json);
    return d && persona("apiperu.dev", numero, d.nombres, d.apellido_paterno, d.apellido_materno);
  },
  leerRuc: (json, numero) => {
    const d = datosDe(json);
    return d && contribuyente("apiperu.dev", numero, d.nombre_o_razon_social, d.direccion_completa ?? d.direccion, d.estado, d.condicion);
  },
};

/** Factiliza: la única que da dirección, ubigeo, fecha de nacimiento y sexo. */
export const FACTILIZA: Proveedor = {
  nombre: "Factiliza",
  dni: (numero) => ({ url: `https://api.factiliza.com/v1/dni/info/${numero}` }),
  ruc: (numero) => ({ url: `https://api.factiliza.com/v1/ruc/info/${numero}` }),
  leerDni: (json, numero) => {
    const d = datosDe(json);
    return (
      d &&
      persona("Factiliza", numero, d.nombres, d.apellido_paterno, d.apellido_materno, {
        direccion: d.direccion,
        distrito: d.distrito,
        provincia: d.provincia,
        departamento: d.departamento,
        fechaNacimiento: d.fecha_nacimiento,
        sexo: d.sexo,
      })
    );
  },
  leerRuc: (json, numero) => {
    const d = datosDe(json);
    return d && contribuyente("Factiliza", numero, d.nombre_o_razon_social, d.direccion_completa ?? d.direccion, d.estado, d.condicion);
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

  /** Con `completo`, Factiliza va primero: es la única que da la ficha completa (para el personal). */
  dni(numero: string, completo = false): Promise<PersonaConsultada | null> {
    const orden = completo ? [...this.cadena].sort((a, b) => Number(b.proveedor === FACTILIZA) - Number(a.proveedor === FACTILIZA)) : this.cadena;
    return this.consultar(orden, (proveedor) => proveedor.dni(numero), (proveedor, json) => proveedor.leerDni(json, numero), dniOculto(numero));
  }

  ruc(numero: string): Promise<Contribuyente | null> {
    return this.consultar(this.cadena, (proveedor) => proveedor.ruc(numero), (proveedor, json) => proveedor.leerRuc(json, numero), numero);
  }

  private async consultar<T>(cadena: { proveedor: Proveedor; clave: string }[], armar: (proveedor: Proveedor) => Pedido, leer: (proveedor: Proveedor, json: unknown) => T | null, paraLog: string): Promise<T | null> {
    const fin = Date.now() + this.plazoMs;

    for (const { proveedor, clave } of cadena) {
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
