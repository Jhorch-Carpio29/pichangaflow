import type { HoraClima } from "@pichangaflow/shared";
import type { FuenteClima } from "../../application/puertos/externos";
import { pedirPorRed } from "../red/pedir-por-red";

const API = "https://api.open-meteo.com/v1/forecast";

type RespuestaOpenMeteo = { hourly?: { time?: string[]; temperature_2m?: (number | null)[]; precipitation_probability?: (number | null)[]; weather_code?: (number | null)[] } };

/** Pronóstico por hora de Open-Meteo (gratis y sin clave). Lanza un error si no responde en 2 s. */
export class ClimaOpenMeteo implements FuenteClima {
  constructor(private readonly pedir: typeof fetch = pedirPorRed) {}

  async porHora(latitud: number, longitud: number, fecha: string): Promise<HoraClima[]> {
    const parametros = new URLSearchParams({
      latitude: latitud.toFixed(4),
      longitude: longitud.toFixed(4),
      hourly: "temperature_2m,precipitation_probability,weather_code",
      timezone: "America/Lima",
      start_date: fecha,
      end_date: fecha,
    });
    const respuesta = await this.pedir(`${API}?${parametros}`, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(2000) });
    if (!respuesta.ok) throw new Error(`Open-Meteo respondió ${respuesta.status}`);

    const { hourly } = (await respuesta.json()) as RespuestaOpenMeteo;
    const horas = hourly?.time ?? [];
    return horas.flatMap((hora, indice) => {
      const temperatura = hourly?.temperature_2m?.[indice];
      const codigo = hourly?.weather_code?.[indice];
      if (typeof temperatura !== "number" || typeof codigo !== "number") return [];
      return [{ hora: hora.slice(11, 16), temperatura: Math.round(temperatura), lluvia: hourly?.precipitation_probability?.[indice] ?? null, codigo }];
    });
  }
}
