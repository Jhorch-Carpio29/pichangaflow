"use client";

import { useState } from "react";
import { Download, ScrollText } from "lucide-react";
import { CATEGORIAS_AUDITORIA, type CategoriaAuditoria, type RegistroAuditoria } from "@pichangaflow/shared";
import { Avatar } from "@/components/ui/avatar";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Esqueleto } from "@/components/ui/esqueleto";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { Selector } from "@/components/ui/selector";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { crearCsv, descargarCsv } from "@/lib/csv";
import { useAuditoria } from "./api";

const TODOS = "todos";
const formatoFechaHora = new Intl.DateTimeFormat("es-PE", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Lima" });

/** El detalle del cambio en una línea legible: "precio: 60 → 70", "motivo: No coincide". */
function detalle({ antes, despues }: Pick<RegistroAuditoria, "antes" | "despues">): string[] {
  const valor = (dato: unknown) => (typeof dato === "object" && dato !== null ? JSON.stringify(dato) : String(dato));
  const objeto = (dato: unknown) => (typeof dato === "object" && dato !== null && !Array.isArray(dato) ? (dato as Record<string, unknown>) : null);
  const previo = objeto(antes);
  const nuevo = objeto(despues);
  if (!previo && !nuevo) return [antes, despues].filter((dato) => dato !== null && dato !== undefined).map(valor);
  const claves = [...new Set([...Object.keys(previo ?? {}), ...Object.keys(nuevo ?? {})])];
  return claves
    .filter((clave) => valor(previo?.[clave]) !== valor(nuevo?.[clave]))
    .map((clave) => (previo && clave in previo && nuevo && clave in nuevo ? `${clave}: ${valor(previo[clave])} → ${valor(nuevo[clave])}` : `${clave}: ${valor((nuevo ?? previo)?.[clave])}`));
}

/** Quién hizo qué y cuándo (RF-REP-06). Nadie puede editar ni borrar estos registros. */
export function PantallaAuditoria() {
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [usuarioId, setUsuarioId] = useState(TODOS);
  const [categoria, setCategoria] = useState(TODOS);
  const fechasValidas = !desde || !hasta || desde <= hasta;
  const consulta = useAuditoria({
    desde: fechasValidas ? desde || undefined : undefined,
    hasta: fechasValidas ? hasta || undefined : undefined,
    usuarioId: usuarioId === TODOS ? undefined : usuarioId,
    categoria: categoria === TODOS ? undefined : (categoria as CategoriaAuditoria),
  });
  const registros = consulta.data?.pages.flatMap((pagina) => pagina.filas) ?? [];
  const personas = consulta.data?.pages[0]?.personas ?? [];

  const descargar = () =>
    descargarCsv(
      "auditoria",
      crearCsv(
        [
          { titulo: "Fecha y hora", valor: (fila: RegistroAuditoria) => formatoFechaHora.format(new Date(fila.creadoEn)) },
          { titulo: "Persona", valor: (fila: RegistroAuditoria) => fila.usuarioNombre },
          { titulo: "Acción", valor: (fila: RegistroAuditoria) => fila.texto },
          { titulo: "Detalle", valor: (fila: RegistroAuditoria) => detalle(fila).join(" · ") },
        ],
        registros,
      ),
    );

  return (
    <Tarjeta>
      <EncabezadoTarjeta
        titulo="Auditoría"
        descripcion="Cada acción importante queda registrada con su autor y su hora. No se puede editar ni borrar."
        acciones={
          <Boton variante="secundario" tamano="sm" onClick={descargar} disabled={registros.length === 0}>
            <Download />
            CSV
          </Boton>
        }
      />
      <CuerpoTarjeta className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4 xl:items-end">
          <Campo etiqueta="Desde" type="date" value={desde} onChange={(evento) => setDesde(evento.target.value)} error={fechasValidas ? undefined : "El inicio no puede pasar del fin."} />
          <Campo etiqueta="Hasta" type="date" value={hasta} onChange={(evento) => setHasta(evento.target.value)} />
          <Selector etiqueta="Persona" opciones={[{ valor: TODOS, nombre: "Todas" }, ...personas.map(({ id, nombre }) => ({ valor: id, nombre }))]} valor={usuarioId} alCambiar={setUsuarioId} />
          <Selector
            etiqueta="Tipo de acción"
            opciones={[{ valor: TODOS, nombre: "Todas" }, ...(Object.keys(CATEGORIAS_AUDITORIA) as CategoriaAuditoria[]).map((valor) => ({ valor, nombre: CATEGORIAS_AUDITORIA[valor].nombre }))]}
            valor={categoria}
            alCambiar={setCategoria}
          />
        </div>

        {consulta.isError ? (
          <Aviso tono="error" titulo="No pudimos cargar la auditoría.">Vuelve a intentarlo.</Aviso>
        ) : consulta.isPending ? (
          <Esqueleto className="h-64" />
        ) : registros.length === 0 ? (
          <EstadoVacio icono={ScrollText} titulo="Sin registros" descripcion="No hay acciones con estos filtros." />
        ) : (
          <ol className="divide-y divide-borde rounded-control border border-borde" aria-label="Registros de auditoría">
            {registros.map((registro) => {
              const lineas = detalle(registro);
              return (
                <li key={registro.id} className="grid gap-1 px-4 py-3 text-sm sm:grid-cols-[11rem_minmax(0,1fr)]">
                  <time dateTime={registro.creadoEn} className="text-texto-suave tabular-nums">
                    {formatoFechaHora.format(new Date(registro.creadoEn))}
                  </time>
                  <div className="flex min-w-0 gap-3">
                    <Avatar nombre={registro.usuarioNombre} className="size-8" />
                    <div className="min-w-0">
                    <p>
                      <span className="font-medium">{registro.usuarioNombre}</span> · {registro.texto}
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
