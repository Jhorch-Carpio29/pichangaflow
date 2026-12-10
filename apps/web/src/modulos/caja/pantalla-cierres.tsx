"use client";

import { useState } from "react";
import { Landmark } from "lucide-react";
import { formatearHora, formatearSoles, MEDIOS_CAJA, TIPOS_MOVIMIENTO, type MedioCaja, type TurnoCaja } from "@pichangaflow/shared";
import { PASTILLA, type Color } from "@/components/graficos/paleta";
import { Avatar } from "@/components/ui/avatar";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Dialogo } from "@/components/ui/dialogo";
import { Esqueleto } from "@/components/ui/esqueleto";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { Etiqueta } from "@/components/ui/etiqueta";
import { Celda, Fila, FilaTitulos, Tabla, Titulo } from "@/components/ui/tabla";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { cn } from "@/lib/cn";
import { hoyEnLima, sumarDias } from "@/modulos/complejo/calendario/fechas";
import { useDetalleTurno, useTurnos } from "./api";
import { fechaYHora, MontoConSigno, textoDiferencia, total } from "./montos";
import { VentasDelTurno } from "./ventas-del-turno";


/** Cuántos turnos cuadran y cuántos dejaron diferencia, en el rango elegido. */
function ResumenCierres({ turnos }: { turnos: TurnoCaja[] }) {
  const cerrados = turnos.filter((turno) => turno.diferencia);
  const conDiferencia = cerrados.filter((turno) => turno.diferencia && total(turno.diferencia) !== 0).length;
  const cifras: { titulo: string; valor: number; color: Color }[] = [
    { titulo: "Turnos", valor: turnos.length, color: "azul" },
    { titulo: "Cuadran", valor: cerrados.length - conDiferencia, color: "verde" },
    { titulo: "Con diferencia", valor: conDiferencia, color: "coral" },
    { titulo: "Abiertos", valor: turnos.length - cerrados.length, color: "ambar" },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 px-5 py-4 sm:grid-cols-4 sm:px-6">
      {cifras.map(({ titulo, valor, color }) => (
        <div key={titulo} className="flex items-center gap-3 rounded-xl border border-borde/70 p-3">
          <span className={cn("grid size-9 place-items-center rounded-lg font-titulo text-sm font-bold tabular-nums", PASTILLA[color])}>{valor}</span>
          <span className="text-sm text-texto-suave">{titulo}</span>
        </div>
      ))}
    </div>
  );
}
const MEDIOS = Object.keys(MEDIOS_CAJA) as MedioCaja[];

function EstadoTurno({ turno }: { turno: TurnoCaja }) {
  if (turno.largo) return <Etiqueta tono="error">Abierto hace más de 16 h</Etiqueta>;
  if (turno.estado === "abierto") return <Etiqueta tono="info">Abierto</Etiqueta>;
  const diferencia = turno.diferencia ? total(turno.diferencia) : 0;
  const cuadra = turno.diferencia ? MEDIOS.every((medio) => turno.diferencia?.[medio] === 0) : true;
  return <Etiqueta tono={cuadra ? "exito" : "aviso"}>{cuadra ? "Cuadra" : textoDiferencia(diferencia)}</Etiqueta>;
}

/** El detalle de un turno: lo esperado y lo contado por medio, cada movimiento y sus ventas. */
function DetalleTurno({ turno }: { turno: TurnoCaja }) {
  const [abierto, setAbierto] = useState(false);
  const { data, error } = useDetalleTurno(abierto ? turno.id : null);

  return (
    <Dialogo
      titulo={`Turno de ${turno.usuarioNombre}`}
      descripcion={`Abierto ${fechaYHora(turno.abiertoEn)}${turno.cerradoEn ? ` · cerrado ${fechaYHora(turno.cerradoEn)}` : ""}`}
      ancho="lg"
      abierto={abierto}
      alCambiarAbierto={setAbierto}
      disparador={
        <Boton variante="fantasma" tamano="sm">
          Ver detalle
        </Boton>
      }
    >
      <div className="space-y-4">
        <dl className="grid gap-3 sm:grid-cols-3">
          {MEDIOS.map((medio) => (
            <div key={medio} className="rounded-control border border-borde p-3 text-sm">
              <dt className="font-medium text-texto">{MEDIOS_CAJA[medio]}</dt>
              <dd className="text-texto-suave tabular-nums">Esperado {formatearSoles(turno.esperado[medio])}</dd>
              {turno.contado && <dd className="text-texto-suave tabular-nums">Contado {formatearSoles(turno.contado[medio])}</dd>}
              {turno.diferencia && (
                <dd className={cn("mt-1 font-semibold", turno.diferencia[medio] === 0 ? "text-exito" : "text-aviso")}>{textoDiferencia(turno.diferencia[medio])}</dd>
              )}
            </div>
          ))}
        </dl>
        {error && <Aviso tono="error" titulo={error.message} />}
        {!data && !error && <Esqueleto className="h-32" />}
        {data?.movimientos.length === 0 && <p className="text-center text-sm text-texto-suave">Sin movimientos.</p>}
        {data && data.movimientos.length > 0 && (
          <ul className="max-h-72 divide-y divide-borde overflow-y-auto rounded-control border border-borde">
            {data.movimientos.map((movimiento) => (
              <li key={movimiento.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                <span className="min-w-0 truncate">
                  <span className="text-texto-suave tabular-nums">{formatearHora(new Date(movimiento.creadoEn))}</span> · {TIPOS_MOVIMIENTO[movimiento.tipo]} ·{" "}
                  {MEDIOS_CAJA[movimiento.medio]}
                  {movimiento.motivo && <span className="text-texto-suave"> · {movimiento.motivo}</span>}
                </span>
                <MontoConSigno centimos={movimiento.monto} />
              </li>
            ))}
          </ul>
        )}
        <VentasDelTurno turno={turno} />
      </div>
    </Dialogo>
  );
}

/** Cierres de caja (RF-CAJ-07): el admin ve todos los turnos; los abiertos de más salen resaltados. */
export function PantallaCierres() {
  const hoy = hoyEnLima();
  const [desde, setDesde] = useState(sumarDias(hoy, -7));
  const [hasta, setHasta] = useState(hoy);
  const { data, error, isPending } = useTurnos(desde, hasta);
  const largos = data?.filter((turno) => turno.largo).length ?? 0;

  return (
    <Tarjeta>
      <EncabezadoTarjeta
        titulo="Cierres de caja"
        descripcion="Cada turno con lo esperado, lo contado y la diferencia. Se actualiza solo."
        acciones={
          <div className="flex flex-wrap items-end gap-3">
            <Campo etiqueta="Desde" type="date" value={desde} max={hasta} onChange={(evento) => evento.target.value && setDesde(evento.target.value)} />
            <Campo etiqueta="Hasta" type="date" value={hasta} min={desde} onChange={(evento) => evento.target.value && setHasta(evento.target.value)} />
          </div>
        }
      />
      {(error || largos > 0) && (
        <CuerpoTarjeta className="space-y-3">
          {error && <Aviso tono="error" titulo={error.message} />}
          {largos > 0 && (
            <Aviso tono="aviso" titulo={largos === 1 ? "Un turno sigue abierto hace más de 16 horas" : `${largos} turnos siguen abiertos hace más de 16 horas`}>
              Pide a quien lo tiene que cuente la caja y lo cierre.
            </Aviso>
          )}
        </CuerpoTarjeta>
      )}
      {isPending && (
        <CuerpoTarjeta>
          <Esqueleto className="h-48" />
        </CuerpoTarjeta>
      )}
      {data?.length === 0 && <EstadoVacio icono={Landmark} titulo="No hay turnos en estas fechas" descripcion="Cuando el personal abra y cierre su caja, sus turnos aparecerán aquí." />}
      {data && data.length > 0 && <ResumenCierres turnos={data} />}
      {data && data.length > 0 && (
        <Tabla etiqueta="Turnos de caja">
          <thead>
            <FilaTitulos>
              <Titulo>Cajero</Titulo>
              <Titulo>Apertura</Titulo>
              <Titulo>Cierre</Titulo>
              <Titulo className="text-right">Esperado</Titulo>
              <Titulo className="text-right">Contado</Titulo>
              <Titulo className="text-right">Diferencia</Titulo>
              <Titulo>Estado</Titulo>
              <Titulo>
                <span className="sr-only">Acciones</span>
              </Titulo>
            </FilaTitulos>
          </thead>
          <tbody>
            {data.map((turno) => (
              <Fila key={turno.id} className={cn(turno.largo && "bg-error-suave/40")}>
                <Celda className="font-medium">
                  <div className="flex items-center gap-3">
                    <Avatar nombre={turno.usuarioNombre} />
                    {turno.usuarioNombre}
                  </div>
                </Celda>
                <Celda className="tabular-nums">{fechaYHora(turno.abiertoEn)}</Celda>
                <Celda className="tabular-nums">{turno.cerradoEn ? fechaYHora(turno.cerradoEn) : "—"}</Celda>
                <Celda className="text-right tabular-nums">{formatearSoles(total(turno.esperado))}</Celda>
                <Celda className="text-right tabular-nums">{turno.contado ? formatearSoles(total(turno.contado)) : "—"}</Celda>
                <Celda className="text-right">{turno.diferencia ? <MontoConSigno centimos={total(turno.diferencia)} /> : "—"}</Celda>
                <Celda>
                  <EstadoTurno turno={turno} />
                </Celda>
                <Celda className="text-right">
                  <DetalleTurno turno={turno} />
                </Celda>
              </Fila>
            ))}
          </tbody>
        </Tabla>
      )}
    </Tarjeta>
  );
}
