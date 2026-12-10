"use client";

import { useState, type FormEvent } from "react";
import { CreditCard, Pencil, Plus, Wallet } from "lucide-react";
import {
  esquemaDatosPlan,
  esquemaNuevoPagoSuscripcion,
  formatearSoles,
  leerSoles,
  MEDIOS_SUSCRIPCION,
  type EstadoSuscripcion,
  type PlanResumen,
  type Suscripcion,
} from "@pichangaflow/shared";
import { FONDO, PASTILLA } from "@/components/graficos/paleta";
import { Avatar, colorDeNombre } from "@/components/ui/avatar";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Dialogo } from "@/components/ui/dialogo";
import { Esqueleto } from "@/components/ui/esqueleto";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { Etiqueta } from "@/components/ui/etiqueta";
import { Selector } from "@/components/ui/selector";
import { Celda, Fila, FilaTitulos, Tabla, Titulo } from "@/components/ui/tabla";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { useGuardarPlan, usePagos, usePlanesCompletos, useRegistrarPago, useSuscripciones } from "./api";

type Errores = Record<string, string | undefined>;

const formatoFecha = new Intl.DateTimeFormat("es-PE", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const fecha = (valor: string) => formatoFecha.format(new Date(`${valor}T00:00:00Z`));
const soles = (centimos: number) => (centimos / 100).toFixed(2);

const ESTADOS: Record<EstadoSuscripcion, { texto: string; tono: "exito" | "aviso" | "error" | "neutro" }> = {
  al_dia: { texto: "Al día", tono: "exito" },
  por_vencer: { texto: "Por vencer", tono: "aviso" },
  vencida: { texto: "Vencida", tono: "error" },
  sin_pagos: { texto: "Sin pagos", tono: "neutro" },
};

const MEDIOS: Record<(typeof MEDIOS_SUSCRIPCION)[number], string> = { transferencia: "Transferencia", yape: "Yape", plin: "Plin", efectivo: "Efectivo", otro: "Otro" };

function FormularioPlan({ plan, alTerminar }: { plan?: PlanResumen; alTerminar: () => void }) {
  const guardar = useGuardarPlan();
  const [errores, setErrores] = useState<Errores>({});

  function alEnviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const datos = new FormData(evento.currentTarget);
    const precio = leerSoles(String(datos.get("precio") ?? ""));
    const resultado = esquemaDatosPlan.safeParse({
      nombre: datos.get("nombre"),
      precioMensual: precio ?? -1,
      maxCanchas: Number(datos.get("maxCanchas")),
      maxPersonal: Number(datos.get("maxPersonal")),
    });
    if (!resultado.success) {
      setErrores(Object.fromEntries(resultado.error.issues.map(({ path, message }) => [String(path[0]), message])));
      if (precio === null) setErrores((previos) => ({ ...previos, precioMensual: "Escribe el precio en soles, por ejemplo 99 o 99.90." }));
      return;
    }
    setErrores({});
    guardar.mutate({ id: plan?.id, datos: resultado.data }, { onSuccess: alTerminar });
  }

  return (
    <form onSubmit={alEnviar} noValidate className="space-y-4">
      <Campo name="nombre" etiqueta="Nombre" defaultValue={plan?.nombre} maxLength={40} error={errores.nombre} />
      <Campo name="precio" etiqueta="Precio mensual (S/)" inputMode="decimal" defaultValue={plan ? soles(plan.precioMensual) : ""} placeholder="99.00" error={errores.precioMensual} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo name="maxCanchas" etiqueta="Máximo de canchas" type="number" min={1} max={100} defaultValue={plan?.maxCanchas ?? 3} error={errores.maxCanchas} />
        <Campo name="maxPersonal" etiqueta="Máximo de personal activo" type="number" min={1} max={100} defaultValue={plan?.maxPersonal ?? 5} error={errores.maxPersonal} />
      </div>
      {guardar.error && <Aviso tono="error" titulo={guardar.error.message} />}
      <div className="flex justify-end">
        <Boton type="submit" cargando={guardar.isPending}>
          Guardar
        </Boton>
      </div>
    </form>
  );
}

function DialogoPlan({ plan }: { plan?: PlanResumen }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <Dialogo
      titulo={plan ? `Editar plan ${plan.nombre}` : "Nuevo plan"}
      descripcion="Si bajas los límites, las empresas que ya los pasan conservan lo que tienen pero no pueden agregar más."
      abierto={abierto}
      alCambiarAbierto={setAbierto}
      disparador={
        plan ? (
          <Boton variante="fantasma" tamano="icono" aria-label={`Editar el plan ${plan.nombre}`}>
            <Pencil />
          </Boton>
        ) : (
          <Boton tamano="sm">
            <Plus />
            Nuevo plan
          </Boton>
        )
      }
    >
      <FormularioPlan plan={plan} alTerminar={() => setAbierto(false)} />
    </Dialogo>
  );
}

function Planes() {
  const planes = usePlanesCompletos();
  return (
    <Tarjeta>
      <EncabezadoTarjeta titulo="Planes" descripcion="Precio y límites de cada plan. El plan de una empresa se cambia al editarla." acciones={<DialogoPlan />} />
      <CuerpoTarjeta>
        {planes.error && <Aviso tono="error" titulo={planes.error.message} />}
        {planes.isPending && <Esqueleto className="h-32" />}
        {planes.data && (
          <Tabla etiqueta="Planes">
            <thead>
              <FilaTitulos>
                <Titulo>Plan</Titulo>
                <Titulo className="text-right">Precio mensual</Titulo>
                <Titulo className="text-right">Canchas</Titulo>
                <Titulo className="text-right">Personal</Titulo>
                <Titulo>
                  <span className="sr-only">Acciones</span>
                </Titulo>
              </FilaTitulos>
            </thead>
            <tbody>
              {planes.data.map((plan) => (
                <Fila key={plan.id}>
                  <Celda className="font-medium text-texto">
                    <span className="flex items-center gap-2">
                      <span className={`size-2.5 rounded-full ${FONDO[colorDeNombre(plan.nombre)]}`} aria-hidden="true" />
                      {plan.nombre}
                    </span>
                  </Celda>
                  <Celda className="text-right tabular-nums">{formatearSoles(plan.precioMensual)}</Celda>
                  <Celda className="text-right tabular-nums">{plan.maxCanchas}</Celda>
                  <Celda className="text-right tabular-nums">{plan.maxPersonal}</Celda>
                  <Celda className="text-right">
                    <DialogoPlan plan={plan} />
                  </Celda>
                </Fila>
              ))}
            </tbody>
          </Tabla>
        )}
      </CuerpoTarjeta>
    </Tarjeta>
  );
}

function RegistrarPago({ suscripcion }: { suscripcion: Suscripcion }) {
  const [abierto, setAbierto] = useState(false);
  const [meses, setMeses] = useState("1");
  const [medio, setMedio] = useState<string>("transferencia");
  const [monto, setMonto] = useState(soles(suscripcion.precioMensual));
  const [errores, setErrores] = useState<Errores>({});
  const registrar = useRegistrarPago(suscripcion.empresaId);
  const pagos = usePagos(suscripcion.empresaId, abierto);

  function cambiarMeses(valor: string) {
    setMeses(valor);
    setMonto(soles(suscripcion.precioMensual * Number(valor)));
  }

  function alEnviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const nota = String(new FormData(evento.currentTarget).get("nota") ?? "");
    const centimos = leerSoles(monto);
    const resultado = esquemaNuevoPagoSuscripcion.safeParse({ monto: centimos ?? -1, meses: Number(meses), medio, nota: nota || undefined });
    if (!resultado.success || centimos === null) {
      setErrores(centimos === null ? { monto: "Escribe el monto en soles, por ejemplo 99 o 99.90." } : Object.fromEntries((resultado.error?.issues ?? []).map(({ path, message }) => [String(path[0]), message])));
      return;
    }
    setErrores({});
    registrar.mutate(resultado.data, { onSuccess: () => setAbierto(false) });
  }

  return (
    <Dialogo
      titulo={`Pagos de ${suscripcion.nombre}`}
      descripcion={suscripcion.pagadaHasta ? `Pagada hasta el ${fecha(suscripcion.pagadaHasta)}. Los meses nuevos se suman desde ese día si sigue vigente.` : "Aún no tiene pagos. Los meses se cuentan desde hoy."}
      ancho="lg"
      abierto={abierto}
      alCambiarAbierto={setAbierto}
      disparador={
        <Boton variante="secundario" tamano="sm" aria-label={`Registrar pago de ${suscripcion.nombre}`}>
          <Wallet />
          Registrar pago
        </Boton>
      }
    >
      <form onSubmit={alEnviar} noValidate className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <Selector etiqueta="Meses" opciones={Array.from({ length: 12 }, (_, indice) => ({ valor: String(indice + 1), nombre: `${indice + 1} ${indice === 0 ? "mes" : "meses"}` }))} valor={meses} alCambiar={cambiarMeses} />
          <Campo etiqueta="Monto (S/)" inputMode="decimal" value={monto} onChange={(evento) => setMonto(evento.target.value)} error={errores.monto} />
          <Selector etiqueta="Medio" opciones={MEDIOS_SUSCRIPCION.map((valor) => ({ valor, nombre: MEDIOS[valor] }))} valor={medio} alCambiar={setMedio} />
        </div>
        <Campo name="nota" etiqueta="Nota (opcional)" maxLength={200} placeholder="N.° de operación o factura" error={errores.nota} />
        {registrar.error && <Aviso tono="error" titulo={registrar.error.message} />}
        <div className="flex justify-end">
          <Boton type="submit" cargando={registrar.isPending}>
            Registrar pago
          </Boton>
        </div>
      </form>

      <section className="mt-6" aria-label="Pagos anteriores">
        <h3 className="text-sm font-semibold text-texto">Pagos anteriores</h3>
        {pagos.isPending ? (
          <Esqueleto className="mt-2 h-12" />
        ) : pagos.data?.length ? (
          <ul className="mt-2 divide-y divide-borde text-sm">
            {pagos.data.map((pago) => (
              <li key={pago.id} className="flex flex-wrap justify-between gap-2 py-2">
                <span>
                  {formatearSoles(pago.monto)} · {pago.meses} {pago.meses === 1 ? "mes" : "meses"} · {MEDIOS[pago.medio]}
                  {pago.nota && <span className="text-texto-suave"> · {pago.nota}</span>}
                </span>
                <span className="text-texto-suave tabular-nums">
                  {fecha(pago.desde)} al {fecha(pago.hasta)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-texto-suave">Sin pagos registrados.</p>
        )}
      </section>
    </Dialogo>
  );
}

function Suscripciones() {
  const suscripciones = useSuscripciones();
  return (
    <Tarjeta>
      <EncabezadoTarjeta titulo="Suscripciones" descripcion="Hasta cuándo está pagada cada empresa. Siete días antes del vencimiento avisamos por correo a su admin." />
      <CuerpoTarjeta>
        {suscripciones.error && <Aviso tono="error" titulo={suscripciones.error.message} />}
        {suscripciones.isPending && <Esqueleto className="h-32" />}
        {suscripciones.data?.length === 0 && <EstadoVacio icono={CreditCard} titulo="Aún no hay empresas" descripcion="Cuando crees una empresa, aquí verás su suscripción." />}
        {suscripciones.data && suscripciones.data.length > 0 && (
          <Tabla etiqueta="Suscripciones">
            <thead>
              <FilaTitulos>
                <Titulo>Empresa</Titulo>
                <Titulo>Plan</Titulo>
                <Titulo>Pagada hasta</Titulo>
                <Titulo>Estado</Titulo>
                <Titulo>
                  <span className="sr-only">Acciones</span>
                </Titulo>
              </FilaTitulos>
            </thead>
            <tbody>
              {suscripciones.data.map((suscripcion) => (
                <Fila key={suscripcion.empresaId}>
                  <Celda className="font-medium text-texto">
                    <span className="flex items-center gap-3">
                      <Avatar nombre={suscripcion.nombre} className="rounded-xl" />
                      {suscripcion.nombre}
                    </span>
                  </Celda>
                  <Celda>
                    <span className={`mr-1 inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${PASTILLA[colorDeNombre(suscripcion.plan)]}`}>{suscripcion.plan}</span>
                    {formatearSoles(suscripcion.precioMensual)}
                  </Celda>
                  <Celda className="tabular-nums">{suscripcion.pagadaHasta ? fecha(suscripcion.pagadaHasta) : "—"}</Celda>
                  <Celda>
                    <Etiqueta tono={ESTADOS[suscripcion.estado].tono}>{ESTADOS[suscripcion.estado].texto}</Etiqueta>
                  </Celda>
                  <Celda className="text-right">
                    <RegistrarPago suscripcion={suscripcion} />
                  </Celda>
                </Fila>
              ))}
            </tbody>
          </Tabla>
        )}
      </CuerpoTarjeta>
    </Tarjeta>
  );
}

/** Planes y suscripciones (RF-AG-08, RF-AG-09). */
export function PlanesYSuscripciones() {
  return (
    <div className="space-y-6">
      <Suscripciones />
      <Planes />
    </div>
  );
}
