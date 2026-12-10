"use client";

import { describirClima, type TipoClima } from "@pichangaflow/shared";
import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, Snowflake, Sun, type LucideIcon } from "lucide-react";
import { useClima } from "./api";

const ICONOS: Record<TipoClima, LucideIcon> = {
  despejado: Sun,
  nublado: Cloud,
  neblina: CloudFog,
  llovizna: CloudDrizzle,
  lluvia: CloudRain,
  tormenta: CloudLightning,
  nieve: Snowflake,
};

/** Clima a la hora del turno en canchas al aire libre (RF-RES-08). Si no hay pronóstico, no muestra nada. */
export function ClimaDelTurno({ fecha, hora }: { fecha: string; hora: string }) {
  const { data } = useClima(fecha, true);
  const pronostico = data?.horas.find((actual) => actual.hora === `${hora.slice(0, 2)}:00`);
  if (!pronostico) return null;

  const { tipo, texto } = describirClima(pronostico.codigo);
  const Icono = ICONOS[tipo];

  return (
    <p className="flex items-center gap-1.5 text-xs text-texto-suave">
      <Icono className="size-4 text-marca" aria-hidden="true" />
      <span>
        {texto} · {pronostico.temperatura} °C{pronostico.lluvia !== null && ` · lluvia ${pronostico.lluvia} %`}
      </span>
    </p>
  );
}
