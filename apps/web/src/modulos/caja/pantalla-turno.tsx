"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, Clock, Lock, LockOpen, Wallet } from "lucide-react";
import {
  esquemaAperturaTurno,
  esquemaCierreTurno,
  esquemaNuevoMovimiento,
  formatearSoles,
  leerSoles,
  MEDIOS_CAJA,
  TIPOS_MOVIMIENTO,
  type MedioCaja,
  type TurnoCaja,
} from "@pichangaflow/shared";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Dialogo } from "@/components/ui/dialogo";
import { Esqueleto } from "@/components/ui/esqueleto";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { Etiqueta } from "@/components/ui/etiqueta";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { cn } from "@/lib/cn";
import { useAbrirTurno, useCerrarTurno, useMovimientosDelTurno, useRegistrarMovimiento, useTurnoActual } from "./api";
import { fechaYHora, MontoConSigno, textoDiferencia, total } from "./montos";

const MEDIOS = Object.keys(MEDIOS_CAJA) as MedioCaja[];
const MONTO_INVALIDO = "Escribe un monto válido, por ejemplo 25 o 25.50.";

/** Abrir el turno con el efectivo con el que se empieza (RF-CAJ-01). */
function AbrirTurno() {
  const abrir = useAbrirTurno();
  const [error, setError] = useState<string>();

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const inicial = leerSoles(String(new FormData(evento.currentTarget).get("inicial") ?? ""));
    const datos = esquemaAperturaTurno.safeParse({ inicial });
    if (inicial === null || !datos.success) return setError(inicial === null ? MONTO_INVALIDO : datos.error?.issues[0]?.message);
    setError(undefined);
    abrir.mutate(datos.data.inicial);
  }

  return (
    <Tarjeta className="mx-auto max-w-lg">
      <EstadoVacio icono={LockOpen} titulo="Abre tu turno de caja" descripcion="Cuenta el efectivo con el que empiezas. Todo lo que cobres o anotes quedará en este turno." />
      <CuerpoTarjeta className="pt-0">
        <form onSubmit={enviar} noValidate className="space-y-4">
          {abrir.error && <Aviso tono="error" titulo={abrir.error.message} />}
          <Campo etiqueta="Efectivo inicial (S/)" name="inicial" inputMode="decimal" autoComplete="off" placeholder="0.00" error={error} />
          <Boton type="submit" className="w-full" cargando={abrir.isPending}>
            <LockOpen />
            Abrir turno
          </Boton>
        </form>
      </CuerpoTarjeta>
    </Tarjeta>
  );
}

/** Ingreso o egreso de efectivo con motivo (RF-CAJ-08). Un egreso no saca más de lo que hay. */
function AnotarMovimiento({ efectivo }: { efectivo: number }) {
  const registrar = useRegistrarMovimiento();
  const [abierto, setAbierto] = useState(false);
  const [tipo, setTipo] = useState<"ingreso" | "egreso">("ingreso");
  const [error, setError] = useState<string>();

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const formulario = new FormData(evento.currentTarget);
    const monto = leerSoles(String(formulario.get("monto") ?? ""));
    if (monto === null) return setError(MONTO_INVALIDO);
    const datos = esquemaNuevoMovimiento.safeParse({ tipo, monto, motivo: formulario.get("motivo") });
    if (!datos.success) return setError(datos.error.issues[0]?.message);
    if (tipo === "egreso" && monto > efectivo) return setError(`En caja hay ${formatearSoles(efectivo)} en efectivo.`);
    setError(undefined);
    registrar.mutate(datos.data, { onSuccess: () => setAbierto(false) });
  }

  return (
    <Dialogo
      titulo="Anotar movimiento de efectivo"
      descripcion="Para el sencillo que entra o lo que se paga desde la caja. Queda en el registro con tu nombre."
      abierto={abierto}
      alCambiarAbierto={(valor) => (setAbierto(valor), setError(undefined), registrar.reset())}
      disparador={
        <Boton variante="secundario">
          <ArrowUpRight />
          Anotar movimiento
        </Boton>
      }
    >
      <form onSubmit={enviar} noValidate className="space-y-4">
        {(error ?? registrar.error?.message) && <Aviso tono="error" titulo={error ?? registrar.error?.message ?? ""} />}
        <fieldset className="grid grid-cols-2 gap-2">
          <legend className="mb-1.5 text-sm font-medium text-texto">¿Entra o sale dinero?</legend>
          {(["ingreso", "egreso"] as const).map((opcion) => (
            <label
              key={opcion}
              className={cn(
                "flex cursor-pointer items-center justify-center gap-2 rounded-control border px-3 py-2 text-sm font-medium transition-colors has-focus-visible:ring-2 has-focus-visible:ring-marca",
                tipo === opcion ? "border-marca bg-marca-suave text-marca-fuerte" : "border-borde-fuerte text-texto hover:bg-superficie-suave",
              )}
            >
              <input type="radio" name="tipo" value={opcion} checked={tipo === opcion} onChange={() => setTipo(opcion)} className="sr-only" />
              {opcion === "ingreso" ? <ArrowDownLeft className="size-4" aria-hidden="true" /> : <ArrowUpRight className="size-4" aria-hidden="true" />}
              {TIPOS_MOVIMIENTO[opcion]}
            </label>
          ))}
        </fieldset>
        <Campo etiqueta="Monto (S/)" name="monto" inputMode="decimal" autoComplete="off" placeholder="0.00" ayuda={tipo === "egreso" ? `Efectivo en caja: ${formatearSoles(efectivo)}` : undefined} />
        <Campo etiqueta="Motivo" name="motivo" maxLength={120} placeholder={tipo === "egreso" ? "Por ejemplo: compra de hielo" : "Por ejemplo: sencillo para vueltos"} />
        <Boton type="submit" className="w-full" cargando={registrar.isPending}>
          Anotar {TIPOS_MOVIMIENTO[tipo].toLowerCase()}
        </Boton>
      </form>
    </Dialogo>
  );
}

/** Cerrar: el cajero cuenta lo que tiene por medio y queda la diferencia con lo esperado (RF-CAJ-07). */
function CerrarTurno({ turno, alCerrar }: { turno: TurnoCaja; alCerrar: (cerrado: TurnoCaja) => void }) {
  const cerrar = useCerrarTurno();
  const [abierto, setAbierto] = useState(false);
  const [contado, setContado] = useState<Record<MedioCaja, string>>({ efectivo: "", yape: "", plin: "" });
  const [error, setError] = useState<string>();

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const montos = Object.fromEntries(MEDIOS.map((medio) => [medio, leerSoles(contado[medio] || "0")]));
    const datos = esquemaCierreTurno.safeParse({ contado: montos });
    if (!datos.success) return setError(Object.values(montos).includes(null) ? MONTO_INVALIDO : datos.error.issues[0]?.message);
    setError(undefined);
    cerrar.mutate(datos.data, { onSuccess: (cerrado) => (setAbierto(false), alCerrar(cerrado)) });
  }

  return (
    <Dialogo
      titulo="Cerrar turno de caja"
      descripcion="Cuenta lo que tienes y escríbelo. Al cerrar ya no se puede cambiar nada del turno."
      ancho="lg"
      abierto={abierto}
      alCambiarAbierto={(valor) => (setAbierto(valor), setError(undefined), cerrar.reset())}
      disparador={
        <Boton>
          <Lock />
          Cerrar turno
        </Boton>
      }
    >
      <form onSubmit={enviar} noValidate className="space-y-4">
        {(error ?? cerrar.error?.message) && <Aviso tono="error" titulo={error ?? cerrar.error?.message ?? ""} />}
        <div className="grid gap-4 sm:grid-cols-3">
          {MEDIOS.map((medio) => {
            const leido = leerSoles(contado[medio] || "0");
            const diferencia = leido === null ? null : leido - turno.esperado[medio];
            return (
              <div key={medio} className="space-y-1.5">
                <Campo
                  etiqueta={`${MEDIOS_CAJA[medio]} contado (S/)`}
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="0.00"
                  value={contado[medio]}
                  onChange={(evento) => setContado((anterior) => ({ ...anterior, [medio]: evento.target.value }))}
                  ayuda={`Esperado: ${formatearSoles(turno.esperado[medio])}`}
                />
                {diferencia !== null && contado[medio] !== "" && (
                  <p className={cn("text-xs font-medium", diferencia === 0 ? "text-exito" : "text-aviso")}>{textoDiferencia(diferencia)}</p>
                )}
              </div>
            );
          })}
        </div>
        <Boton type="submit" className="w-full" cargando={cerrar.isPending}>
          <Lock />
          Cerrar turno
        </Boton>
      </form>
    </Dialogo>
  );
}

function ResumenPorMedio({ turno }: { turno: TurnoCaja }) {
  return (
    <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {MEDIOS.map((medio) => (
        <div key={medio} className="rounded-tarjeta border border-borde bg-superficie p-4">
          <dt className="text-sm text-texto-suave">{medio === "efectivo" ? "Efectivo en caja" : `Recibido por ${MEDIOS_CAJA[medio]}`}</dt>
          <dd className="mt-1 text-2xl font-semibold text-texto tabular-nums">{formatearSoles(turno.esperado[medio])}</dd>
          {medio === "efectivo" && <dd className="mt-0.5 text-xs text-texto-suave">Inicial {formatearSoles(turno.inicial)}</dd>}
        </div>
      ))}
      <div className="rounded-tarjeta border border-marca/30 bg-marca-suave p-4">
        <dt className="text-sm text-marca-fuerte">Total esperado</dt>
        <dd className="mt-1 text-2xl font-semibold text-marca-fuerte tabular-nums">{formatearSoles(total(turno.esperado))}</dd>
        <dd className="mt-0.5 text-xs text-marca-fuerte">
          {turno.movimientos} {turno.movimientos === 1 ? "movimiento" : "movimientos"}
        </dd>
      </div>
    </dl>
  );
}

function UltimosMovimientos() {
  const { data, error } = useMovimientosDelTurno(true);
  const ultimos = data?.slice(-5).reverse();

  return (
    <Tarjeta>
      <EncabezadoTarjeta
        titulo="Últimos movimientos"
        acciones={
          <Boton comoHijo variante="fantasma" tamano="sm">
            <Link href="/panel/movimientos">Ver todos</Link>
          </Boton>
        }
      />
      <CuerpoTarjeta>
        {error && <Aviso tono="error" titulo={error.message} />}
        {!data && !error && <Esqueleto className="h-32" />}
        {ultimos?.length === 0 && <p className="py-6 text-center text-sm text-texto-suave">Aún no hay movimientos en este turno.</p>}
        {ultimos && ultimos.length > 0 && (
          <ul className="divide-y divide-borde">
            {ultimos.map((movimiento) => (
              <li key={movimiento.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="font-medium text-texto">
                    {TIPOS_MOVIMIENTO[movimiento.tipo]} · {MEDIOS_CAJA[movimiento.medio]}
                  </p>
                  <p className="truncate text-sm text-texto-suave">{movimiento.motivo ?? fechaYHora(movimiento.creadoEn)}</p>
                </div>
                <MontoConSigno centimos={movimiento.monto} />
              </li>
            ))}
          </ul>
        )}
      </CuerpoTarjeta>
    </Tarjeta>
  );
}

/** Lo que dejó el cierre: lo esperado, lo contado y la diferencia por medio. */
function ResultadoCierre({ turno, alSeguir }: { turno: TurnoCaja; alSeguir: () => void }) {
  const diferencia = turno.diferencia ?? { efectivo: 0, yape: 0, plin: 0 };
  const cuadra = MEDIOS.every((medio) => diferencia[medio] === 0);

  return (
    <Tarjeta className="mx-auto max-w-2xl">
      <EncabezadoTarjeta titulo="Turno cerrado" descripcion={`Abierto ${fechaYHora(turno.abiertoEn)} · cerrado ${turno.cerradoEn ? fechaYHora(turno.cerradoEn) : ""}`} />
      <CuerpoTarjeta className="space-y-4">
        <Aviso tono={cuadra ? "exito" : "aviso"} titulo={cuadra ? "La caja cuadra" : "La caja tiene diferencias"}>
          {!cuadra && "Quedó registrado para que el administrador lo revise."}
        </Aviso>
        <dl className="grid gap-3 sm:grid-cols-3">
          {MEDIOS.map((medio) => (
            <div key={medio} className="rounded-tarjeta border border-borde p-4">
              <dt className="text-sm font-medium text-texto">{MEDIOS_CAJA[medio]}</dt>
              <dd className="mt-2 space-y-0.5 text-sm text-texto-suave tabular-nums">
                <p>Esperado {formatearSoles(turno.esperado[medio])}</p>
                <p>Contado {formatearSoles(turno.contado?.[medio] ?? 0)}</p>
              </dd>
              <dd className={cn("mt-2 font-semibold", diferencia[medio] === 0 ? "text-exito" : "text-aviso")}>{textoDiferencia(diferencia[medio])}</dd>
            </div>
          ))}
        </dl>
        <Boton variante="secundario" onClick={alSeguir}>
          Listo
        </Boton>
      </CuerpoTarjeta>
    </Tarjeta>
  );
}

/** Turno de caja: abrir, ver lo esperado por medio, anotar movimientos y cerrar. */
export function PantallaTurno() {
  const { data: turno, error, isPending } = useTurnoActual();
  const [cerrado, setCerrado] = useState<TurnoCaja | null>(null);

  if (cerrado) return <ResultadoCierre turno={cerrado} alSeguir={() => setCerrado(null)} />;
  if (error) return <Aviso tono="error" titulo={error.message} />;
  if (isPending) return <Esqueleto className="h-64" />;
  if (!turno) return <AbrirTurno />;

  return (
    <div className="space-y-6">
      <Tarjeta>
        <EncabezadoTarjeta
          titulo="Mi turno de caja"
          descripcion={`Abierto desde el ${fechaYHora(turno.abiertoEn)}. Se actualiza solo con cada cobro.`}
          acciones={
            <div className="flex flex-wrap gap-2">
              <AnotarMovimiento efectivo={turno.esperado.efectivo} />
              <CerrarTurno turno={turno} alCerrar={setCerrado} />
            </div>
          }
        />
        <CuerpoTarjeta className="space-y-4">
          {turno.largo && (
            <Aviso tono="aviso" titulo="Este turno lleva abierto mucho tiempo">
              Ciérralo al terminar tu jornada para que el cuadre sea claro.
            </Aviso>
          )}
          <ResumenPorMedio turno={turno} />
          <div className="flex flex-wrap gap-2 text-sm text-texto-suave">
            <Etiqueta tono="exito">
              <Clock className="size-3.5" aria-hidden="true" />
              Turno abierto
            </Etiqueta>
            <Etiqueta>
              <Wallet className="size-3.5" aria-hidden="true" />
              {turno.usuarioNombre}
            </Etiqueta>
          </div>
        </CuerpoTarjeta>
      </Tarjeta>
      <UltimosMovimientos />
    </div>
  );
}
