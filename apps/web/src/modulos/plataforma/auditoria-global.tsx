"use client";

import { useState } from "react";
import { ScrollText } from "lucide-react";
import { ACCIONES_AUDITORIA_GLOBAL, type GrupoAuditoriaGlobal, type RegistroGlobal } from "@pichangaflow/shared";
import { Avatar } from "@/components/ui/avatar";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Esqueleto } from "@/components/ui/esqueleto";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { Selector } from "@/components/ui/selector";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { useAuditoriaGlobal } from "./api";

const TODOS = "todos";
const formatoFechaHora = new Intl.DateTimeFormat("es-PE", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Lima" });

const GRUPOS: Record<GrupoAuditoriaGlobal, string> = {
  altas: "Altas de empresas",
  ediciones: "Ediciones y cambios de plan",
  suspensiones: "Suspensiones y reactivaciones",
  invitaciones: "Invitaciones de admins",
  planes: "Planes",
  pagos: "Pagos de suscripción",
  conocimiento: "Base de conocimiento",
  ingresos: "Ingresos al panel global",
};

const ACCIONES: Record<string, string> = {
  "empresa.alta": "creó una empresa",
  "empresa.alta_fallida": "intentó crear una empresa (falló)",
  "empresa.reintento_alta": "reintentó el alta de una empresa",
  "empresa.edicion": "editó una empresa",
  "empresa.suspension": "suspendió una empresa",
  "empresa.reactivacion": "reactivó una empresa",
  "empresa.invitacion_admin": "invitó al admin de una empresa",
  "plan.crear": "creó un plan",
  "plan.editar": "editó un plan",
  "suscripcion.pago": "registró un pago de suscripción",
  "conocimiento_global.crear": "agregó una ficha general",
  "conocimiento_global.editar": "editó una ficha general",
  "conocimiento_global.borrar": "borró una ficha general",
  ingreso: "ingresó al panel global",
};

/** Lo que cambió, en líneas cortas: "precioMensual: 9900 → 5900". */
function detalle({ antes, despues }: Pick<RegistroGlobal, "antes" | "despues">): string[] {
  const valor = (dato: unknown) => (typeof dato === "object" && dato !== null ? JSON.stringify(dato) : String(dato));
  const objeto = (dato: unknown) => (typeof dato === "object" && dato !== null && !Array.isArray(dato) ? (dato as Record<string, unknown>) : null);
  const previo = objeto(antes);
  const nuevo = objeto(despues);
  const claves = [...new Set([...Object.keys(previo ?? {}), ...Object.keys(nuevo ?? {})])];
  return claves
    .filter((clave) => valor(previo?.[clave]) !== valor(nuevo?.[clave]))
    .map((clave) => (previo && clave in previo && nuevo && clave in nuevo ? `${clave}: ${valor(previo[clave])} → ${valor(nuevo[clave])}` : `${clave}: ${valor((nuevo ?? previo)?.[clave])}`));
}

/** Auditoría global (RF-AG-07): quién hizo qué en la plataforma. Nadie puede editarla ni borrarla. */
export function AuditoriaGlobal() {
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [grupo, setGrupo] = useState(TODOS);
  const fechasValidas = !desde || !hasta || desde <= hasta;
  const consulta = useAuditoriaGlobal({
    desde: fechasValidas ? desde || undefined : undefined,
    hasta: fechasValidas ? hasta || undefined : undefined,
    grupo: grupo === TODOS ? undefined : (grupo as GrupoAuditoriaGlobal),
  });
  const registros = consulta.data?.pages.flatMap((pagina) => pagina.registros) ?? [];

  return (
    <Tarjeta>
      <EncabezadoTarjeta titulo="Auditoría global" descripcion="Altas, suspensiones, planes, pagos y accesos del Admin Global. No se puede editar ni borrar." />
      <CuerpoTarjeta className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3 sm:items-end">
          <Campo etiqueta="Desde" type="date" value={desde} onChange={(evento) => setDesde(evento.target.value)} error={fechasValidas ? undefined : "El inicio no puede pasar del fin."} />
          <Campo etiqueta="Hasta" type="date" value={hasta} onChange={(evento) => setHasta(evento.target.value)} />
          <Selector
            etiqueta="Tipo de acción"
            opciones={[{ valor: TODOS, nombre: "Todas" }, ...(Object.keys(ACCIONES_AUDITORIA_GLOBAL) as GrupoAuditoriaGlobal[]).map((valor) => ({ valor, nombre: GRUPOS[valor] }))]}
            valor={grupo}
            alCambiar={setGrupo}
          />
        </div>

        {consulta.isError ? (
          <Aviso tono="error" titulo="No pudimos cargar la auditoría.">Vuelve a intentarlo.</Aviso>
        ) : consulta.isPending ? (
          <Esqueleto className="h-64" />
        ) : registros.length === 0 ? (
          <EstadoVacio icono={ScrollText} titulo="Sin registros" descripcion="No hay acciones con estos filtros." />
        ) : (
          <ol className="divide-y divide-borde rounded-control border border-borde" aria-label="Registros de auditoría global">
            {registros.map((registro) => {
              const lineas = detalle(registro);
              return (
                <li key={registro.id} className="grid gap-1 px-4 py-3 text-sm sm:grid-cols-[11rem_minmax(0,1fr)]">
                  <time dateTime={registro.creadoEn} className="text-texto-suave tabular-nums">
                    {formatoFechaHora.format(new Date(registro.creadoEn))}
                  </time>
                  <div className="flex min-w-0 gap-3">
                    <Avatar nombre={registro.usuario ?? "Sistema"} className="size-8" />
                    <div className="min-w-0">
                    <p>
                      <span className="font-medium">{registro.usuario ?? "Sistema"}</span> {ACCIONES[registro.accion] ?? registro.accion}
                      {registro.ip && <span className="text-texto-suave"> · IP {registro.ip}</span>}
                    </p>
                    {lineas.length > 0 && (
                      <details className="mt-1 text-texto-suave">
                        <summary className="cursor-pointer text-xs">Ver detalle</summary>
                        <ul className="mt-1 space-y-0.5 text-xs break-words">
                          {lineas.map((linea) => (
                            <li key={linea}>{linea}</li>
                          ))}
                        </ul>
                      </details>
                    )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}

        {consulta.hasNextPage && (
          <Boton variante="secundario" className="w-full" cargando={consulta.isFetchingNextPage} onClick={() => void consulta.fetchNextPage()}>
            Ver más
          </Boton>
        )}
      </CuerpoTarjeta>
    </Tarjeta>
  );
}
