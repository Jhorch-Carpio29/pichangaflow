import type { FeriadoNacional, FuenteFeriados } from "../../application/puertos/complejo";
import { pedirPorRed } from "../red/pedir-por-red";

const API = "https://date.nager.at/api/v3/PublicHolidays";

type FeriadoNager = { date: string; localName: string; global?: boolean };

/** Feriados del Perú desde Nager.Date (gratis y sin clave). Lanza un error si el servicio no responde. */
export class FeriadosNagerDate implements FuenteFeriados {
  constructor(private readonly pedir: typeof fetch = pedirPorRed) {}

  async delAnio(anio: number): Promise<FeriadoNacional[]> {
    const respuesta = await this.pedir(`${API}/${anio}/PE`, { headers: { accept: "application/json" } });

    if (!respuesta.ok) throw new Error(`Nager.Date respondió ${respuesta.status}`);

    const feriados = (await respuesta.json()) as FeriadoNager[];

    // Solo los nacionales: los regionales no aplican a todo el país.
    return feriados.filter((feriado) => feriado.global !== false).map((feriado) => ({ fecha: feriado.date, nombre: feriado.localName }));
  }
}
