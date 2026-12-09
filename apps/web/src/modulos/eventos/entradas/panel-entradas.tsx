"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Ban, Download, List, Plus, Printer, Ticket, Trash2 } from "lucide-react";
import { ESTADOS_ENTRADA, esquemaAnulacionEntrada, esquemaNuevasEntradas, nombreDelConcierto, type Entrada, type EstadoEntrada, type Evento } from "@pichangaflow/shared";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Dialogo } from "@/components/ui/dialogo";
import { Esqueleto } from "@/components/ui/esqueleto";
import { Etiqueta } from "@/components/ui/etiqueta";
import { Celda, Fila, FilaTitulos, Tabla, Titulo } from "@/components/ui/tabla";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { useAforo, useAnularEntrada, useEntradas, useGenerarEntradas } from "./api";

/** Cómo se nombra el concierto en los archivos y en cada entrada impresa (igual que en la puerta). */
export const nombreConcierto = (evento: Pick<Evento, "cliente" | "primerDia">) => nombreDelConcierto(evento.cliente.nombre, evento.primerDia);

/** Lo que el admin digita: igual que en la puerta, sin espacios ni guiones y con las letras que se confunden corregidas. */
const normalizar = (texto: string) => texto.toUpperCase().replace(/[\s-]/g, "").replace(/[IL]/g, "1").replace(/O/g, "0");

/** Un CSV que Excel abre con tildes (BOM) y con el código, el tipo, el estado y el concierto. */
function descargarCsv(entradas: Entrada[], evento: Evento) {
  const celda = (texto: string) => `"${texto.replaceAll('"', '""')}"`;
  const filas = [["Código", "Tipo", "Estado", "Concierto"], ...entradas.map(({ codigo, tipo, estado }) => [codigo, tipo, estado, nombreConcierto(evento)])];
  const archivo = new Blob([`﻿${filas.map((fila) => fila.map(celda).join(",")).join("\r\n")}`], { type: "text/csv;charset=utf-8" });
  const enlace = Object.assign(document.createElement("a"), { href: URL.createObjectURL(archivo), download: `entradas-${evento.primerDia}.csv` });
  enlace.click();
  URL.revokeObjectURL(enlace.href);
}

type FilaTipo = { nombre: string; cantidad: string };

function Generar({ eventoId, porGenerar }: { eventoId: string; porGenerar: number }) {
  const [abierto, setAbierto] = useState(false);
  const [tipos, setTipos] = useState<FilaTipo[]>([{ nombre: "General", cantidad: "" }]);
  const [error, setError] = useState<string>();
  const [solicitud, setSolicitud] = useState(() => crypto.randomUUID());
  const generar = useGenerarEntradas(eventoId);
  const cambiar = (indice: number, cambio: Partial<FilaTipo>) => setTipos((actuales) => actuales.map((tipo, i) => (i === indice ? { ...tipo, ...cambio } : tipo)));

  function alGenerar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const datos = esquemaNuevasEntradas.safeParse({ id: solicitud, tipos: tipos.map(({ nombre, cantidad }) => ({ nombre, cantidad: Number(cantidad) })) });
    if (!datos.success) return setError(datos.error.issues[0]?.message);
    setError(undefined);
    generar.mutate(datos.data, {
      onSuccess: () => {
        setAbierto(false);
        setTipos([{ nombre: "General", cantidad: "" }]);
        setSolicitud(crypto.randomUUID());
      },
    });
  }

  return (
    <Dialogo
      titulo="Generar entradas"
      descripcion={`Puedes generar hasta ${porGenerar} entradas más. Se suman a las del mismo tipo.`}
      abierto={abierto}
      alCambiarAbierto={(valor) => (setAbierto(valor), setError(undefined), generar.reset())}
      disparador={
        <Boton disabled={porGenerar === 0}>
          <Ticket />
          Generar entradas
        </Boton>
      }
    >
      <form className="space-y-4" onSubmit={alGenerar} noValidate>
        {tipos.map((tipo, indice) => (
          <div key={indice} className="flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <Campo etiqueta="Tipo" name={`tipo-${indice}`} value={tipo.nombre} onChange={(e) => cambiar(indice, { nombre: e.currentTarget.value })} />
            </div>
            <div className="w-28">
              <Campo etiqueta="Cantidad" name={`cantidad-${indice}`} inputMode="numeric" value={tipo.cantidad} onChange={(e) => cambiar(indice, { cantidad: e.currentTarget.value })} />
            </div>
            {tipos.length > 1 && (
              <Boton type="button" variante="fantasma" tamano="icono" aria-label={`Quitar ${tipo.nombre || "tipo"}`} onClick={() => setTipos((actuales) => actuales.filter((_, i) => i !== indice))}>
                <Trash2 />
              </Boton>
            )}
          </div>
        ))}
        <Boton type="button" variante="secundario" tamano="sm" onClick={() => setTipos((actuales) => [...actuales, { nombre: "", cantidad: "" }])}>
          <Plus />
          Otro tipo
        </Boton>
        {(error || generar.error) && <Aviso tono="error" titulo={error ?? generar.error?.message ?? ""} />}
        <Boton type="submit" className="w-full" cargando={generar.isPending}>
          Generar
        </Boton>
      </form>
    </Dialogo>
  );
}

function Anular({ eventoId }: { eventoId: string }) {
  const [abierto, setAbierto] = useState(false);
  const [codigo, setCodigo] = useState("");
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState<string>();
  const { data: entradas } = useEntradas(eventoId, abierto);
  const anular = useAnularEntrada();

  function alAnular(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const entrada = entradas?.find((actual) => actual.codigo === normalizar(codigo));
    if (!entrada) return setError("No hay una entrada con ese código en este concierto.");
    const datos = esquemaAnulacionEntrada.safeParse({ motivo });
    if (!datos.success) return setError(datos.error.issues[0]?.message);
    setError(undefined);
    anular.mutate({ id: entrada.id, ...datos.data }, { onSuccess: () => (setAbierto(false), setCodigo(""), setMotivo("")) });
  }

  return (
    <Dialogo
      titulo="Anular entrada"
      descripcion="Desde ese momento se rechaza en la puerta."
      abierto={abierto}
      alCambiarAbierto={(valor) => (setAbierto(valor), setError(undefined), anular.reset())}
      disparador={
        <Boton variante="secundario">
          <Ban />
          Anular
        </Boton>
      }
    >
      <form className="space-y-4" onSubmit={alAnular} noValidate>
        <Campo etiqueta="Código de la entrada" name="codigo" autoComplete="off" value={codigo} onChange={(e) => setCodigo(e.currentTarget.value)} />
        <Campo etiqueta="Motivo" name="motivo" value={motivo} onChange={(e) => setMotivo(e.currentTarget.value)} ayuda="Por ejemplo: se perdió o está duplicada." />
        {(error || anular.error) && <Aviso tono="error" titulo={error ?? anular.error?.message ?? ""} />}
        <Boton type="submit" variante="peligro" className="w-full" cargando={anular.isPending} disabled={!entradas}>
          Anular entrada
        </Boton>
      </form>
    </Dialogo>
  );
}

function Descargar({ evento }: { evento: Evento }) {
  // Solo se piden al descargar: un concierto grande tiene miles de códigos.
  const { isFetching, error, refetch } = useEntradas(evento.id, false);

  return (
    <Boton
      variante="secundario"
      cargando={isFetching}
      title={error?.message}
      onClick={async () => {
        const { data } = await refetch();
        if (data) descargarCsv(data, evento);
      }}
    >
      <Download />
      CSV
    </Boton>
  );
}

const TONO: Record<EstadoEntrada, "exito" | "info" | "error"> = { valida: "info", usada: "exito", anulada: "error" };
const formatoHora = new Intl.DateTimeFormat("es-PE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Lima" });
const MOSTRAR = 100;

/** Las entradas guardadas en el sistema, con su código y estado al día (cambian en vivo al pasar por la puerta). */
function ListaEntradas({ eventoId }: { eventoId: string }) {
  const [abierta, setAbierta] = useState(false);
  const [buscar, setBuscar] = useState("");
  const { data: entradas, error } = useEntradas(eventoId, abierta);

  if (!abierta) {
    return (
      <Boton variante="secundario" onClick={() => setAbierta(true)}>
        <List />
        Ver las entradas
      </Boton>
    );
  }
  const texto = normalizar(buscar);
  const filtradas = (entradas ?? []).filter((entrada) => !texto || entrada.codigo.includes(texto) || normalizar(entrada.tipo).includes(texto));

  return (
    <div className="w-full space-y-3">
      <Campo etiqueta="Buscar por código o tipo" name="buscar-entrada" autoComplete="off" value={buscar} onChange={(e) => setBuscar(e.currentTarget.value)} />
      {error && <Aviso tono="error" titulo={error.message} />}
      {!entradas && !error && <Esqueleto className="h-32" />}
      {entradas && (
        <Tabla etiqueta="Entradas del concierto">
          <thead>
            <FilaTitulos>
              <Titulo>Código</Titulo>
              <Titulo>Tipo</Titulo>
              <Titulo>Estado</Titulo>
              <Titulo>Detalle</Titulo>
            </FilaTitulos>
          </thead>
          <tbody>
            {filtradas.slice(0, MOSTRAR).map((entrada) => (
              <Fila key={entrada.id}>
                <Celda className="font-mono tracking-wider">{entrada.codigo.replace(/(.{4})(?=.)/g, "$1-")}</Celda>
                <Celda>{entrada.tipo}</Celda>
                <Celda>
                  <Etiqueta tono={TONO[entrada.estado]}>{ESTADOS_ENTRADA[entrada.estado]}</Etiqueta>
                </Celda>
                <Celda className="text-texto-suave">{entrada.usadaEn ? `Entró el ${formatoHora.format(new Date(entrada.usadaEn))}` : (entrada.motivoAnulacion ?? "")}</Celda>
              </Fila>
            ))}
          </tbody>
        </Tabla>
      )}
      {entradas && <p className="text-xs text-texto-suave">{filtradas.length > MOSTRAR ? `Se muestran ${MOSTRAR} de ${filtradas.length}: busca por código para encontrar una.` : `${filtradas.length} entradas.`}</p>}
    </div>
  );
}

/** Entradas del concierto: generar por tipo, descargar, imprimir con QR, anular y ver el aforo en vivo (RF-EVE-12 a RF-EVE-14). */
export function PanelEntradas({ evento }: { evento: Evento }) {
  const { data: aforo, error } = useAforo(evento.id);
  const confirmado = evento.estado === "confirmado";

  return (
    <Tarjeta>
      <EncabezadoTarjeta titulo="Entradas" descripcion={aforo ? `Aforo de ${aforo.aforo}: ${aforo.total.generadas} generadas, ${aforo.total.usadas} ya entraron.` : undefined} />
      <CuerpoTarjeta className="space-y-4">
        {error && <Aviso tono="error" titulo={error.message} />}
        {!aforo && !error && <Esqueleto className="h-24" />}
        {!confirmado && <Aviso tono="info" titulo="Las entradas se generan cuando el concierto está confirmado (con el adelanto pagado)." />}
        <ol className="list-decimal space-y-1 pl-5 text-sm text-texto-suave">
          <li>Genera las entradas por tipo. Cada una se guarda aquí, en el sistema, con un código único imposible de adivinar.</li>
          <li>Entrégalas al organizador: en CSV o impresas con su QR (el QR solo lleva ese código).</li>
          <li>El día del concierto el garitero las valida en &quot;Escáner de entradas&quot;; cada una sirve una sola vez y este aforo cambia en vivo.</li>
        </ol>
        {aforo && aforo.tipos.length > 0 && (
          <Tabla etiqueta="Aforo por tipo de entrada">
            <thead>
              <FilaTitulos>
                <Titulo>Tipo</Titulo>
                <Titulo className="text-right">Generadas</Titulo>
                <Titulo className="text-right">Usadas</Titulo>
                <Titulo className="text-right">Anuladas</Titulo>
                <Titulo className="text-right">Disponibles</Titulo>
              </FilaTitulos>
            </thead>
            <tbody>
              {[...aforo.tipos, { nombre: "Total", ...aforo.total }].map((tipo) => (
                <Fila key={tipo.nombre} className={tipo.nombre === "Total" ? "font-semibold" : undefined}>
                  <Celda>{tipo.nombre}</Celda>
                  <Celda className="text-right tabular-nums">{tipo.generadas}</Celda>
                  <Celda className="text-right tabular-nums">{tipo.usadas}</Celda>
                  <Celda className="text-right tabular-nums">{tipo.anuladas}</Celda>
                  <Celda className="text-right tabular-nums">{tipo.disponibles}</Celda>
                </Fila>
              ))}
            </tbody>
          </Tabla>
        )}
        {aforo && aforo.total.generadas > 0 && <ListaEntradas eventoId={evento.id} />}
        {aforo && (
          <div className="flex flex-wrap justify-end gap-2 border-t border-borde pt-4">
            {aforo.total.generadas > 0 && (
              <>
                <Anular eventoId={evento.id} />
                <Descargar evento={evento} />
                <Boton comoHijo variante="secundario">
                  <Link href={`/panel/eventos/${evento.id}/entradas`}>
                    <Printer />
                    Imprimir con QR
                  </Link>
                </Boton>
              </>
            )}
            {confirmado && <Generar eventoId={evento.id} porGenerar={aforo.porGenerar} />}
          </div>
        )}
      </CuerpoTarjeta>
    </Tarjeta>
  );
}
