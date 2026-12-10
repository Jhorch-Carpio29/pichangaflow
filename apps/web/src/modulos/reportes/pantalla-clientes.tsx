"use client";

import { useDeferredValue, useState } from "react";
import { ChevronLeft, ChevronRight, Download, Search, Users } from "lucide-react";
import { esquemaPaginaClientes, formatearSoles, ORDENES_CLIENTES, TAMANO_PAGINA, type ClienteFrecuente, type OrdenClientes } from "@pichangaflow/shared";
import { Avatar } from "@/components/ui/avatar";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Esqueleto } from "@/components/ui/esqueleto";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { Etiqueta } from "@/components/ui/etiqueta";
import { Selector } from "@/components/ui/selector";
import { Celda, Fila, FilaTitulos, Tabla, Titulo } from "@/components/ui/tabla";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { pedirApi } from "@/lib/api";
import { crearCsv, descargarCsv, solesCsv } from "@/lib/csv";
import { consulta, useClientes } from "./api";

const formatoFecha = new Intl.DateTimeFormat("es-PE", { day: "numeric", month: "short", year: "numeric", timeZone: "America/Lima" });

const COLUMNAS_CSV = [
  { titulo: "Cliente", valor: (fila: ClienteFrecuente) => fila.nombre },
  { titulo: "DNI", valor: (fila: ClienteFrecuente) => fila.dni },
  { titulo: "Correo", valor: (fila: ClienteFrecuente) => fila.correo },
  { titulo: "Celular", valor: (fila: ClienteFrecuente) => fila.celular },
  { titulo: "Reservas", valor: (fila: ClienteFrecuente) => fila.reservas },
  { titulo: "Gasto (S/)", valor: (fila: ClienteFrecuente) => solesCsv(fila.gasto) },
  { titulo: "Última visita", valor: (fila: ClienteFrecuente) => (fila.ultimaVisita ? fila.ultimaVisita.slice(0, 10) : null) },
  { titulo: "Inasistencias", valor: (fila: ClienteFrecuente) => fila.inasistencias },
];

/** Clientes frecuentes del complejo (RF-REP-07): para premiar a los fieles y ver quién suele faltar. */
export function PantallaClientes() {
  const [buscar, setBuscar] = useState("");
  const [orden, setOrden] = useState<OrdenClientes>("reservas");
  const [pagina, setPagina] = useState(1);
  const [descargando, setDescargando] = useState(false);
  const busqueda = useDeferredValue(buscar.trim());
  const { data, isPending, isError, isPlaceholderData } = useClientes({ buscar: busqueda || undefined, orden, pagina });
  const paginas = data ? Math.max(1, Math.ceil(data.total / TAMANO_PAGINA)) : 1;

  // El CSV lleva todos los clientes del filtro, no solo la página que se ve.
  const descargar = async () => {
    setDescargando(true);
    try {
      const filas: ClienteFrecuente[] = [];
      for (let actual = 1; actual <= paginas; actual++) {
        const respuesta = await pedirApi(`/api/reportes/clientes?${consulta({ buscar: busqueda || undefined, orden, pagina: actual })}`, { esquema: esquemaPaginaClientes });
        filas.push(...respuesta.filas);
      }
      descargarCsv("clientes", crearCsv(COLUMNAS_CSV, filas));
    } finally {
      setDescargando(false);
    }
  };

  return (
    <Tarjeta>
      <EncabezadoTarjeta
        titulo="Clientes frecuentes"
        descripcion={data ? `${data.total} ${data.total === 1 ? "cliente" : "clientes"} con reservas pagadas` : undefined}
        acciones={
          <Boton variante="secundario" tamano="sm" onClick={descargar} cargando={descargando} disabled={!data || data.total === 0}>
            <Download />
            CSV
          </Boton>
        }
      />
      <CuerpoTarjeta className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_14rem] sm:items-end">
          <div className="relative">
            <Campo
              etiqueta="Buscar por nombre, DNI o correo"
              type="search"
              value={buscar}
              onChange={(evento) => {
                setBuscar(evento.target.value);
                setPagina(1);
              }}
              placeholder="Ana, 4567… o @gmail"
            />
            <Search className="pointer-events-none absolute right-3 bottom-3 size-4 text-texto-suave" aria-hidden="true" />
          </div>
          <Selector
            etiqueta="Ordenar por"
            opciones={(Object.keys(ORDENES_CLIENTES) as OrdenClientes[]).map((valor) => ({ valor, nombre: ORDENES_CLIENTES[valor] }))}
            valor={orden}
            alCambiar={(valor) => {
              setOrden(valor as OrdenClientes);
              setPagina(1);
            }}
          />
        </div>

        {isError ? (
          <Aviso tono="error" titulo="No pudimos cargar los clientes.">Vuelve a intentarlo.</Aviso>
        ) : isPending ? (
          <Esqueleto className="h-64" />
        ) : data.filas.length === 0 ? (
          <EstadoVacio icono={Users} titulo={busqueda ? "Nadie coincide con la búsqueda" : "Aún no hay clientes"} descripcion="Aquí aparece cada cliente desde su primera reserva pagada." />
        ) : (
          <div className={isPlaceholderData ? "opacity-60" : undefined}>
            <Tabla etiqueta="Clientes frecuentes">
              <thead>
                <FilaTitulos>
                  <Titulo>Cliente</Titulo>
                  <Titulo>Contacto</Titulo>
                  <Titulo className="text-right">Reservas</Titulo>
                  <Titulo className="text-right">Gasto</Titulo>
                  <Titulo>Última visita</Titulo>
                  <Titulo className="text-right">Inasistencias</Titulo>
                </FilaTitulos>
              </thead>
              <tbody>
                {data.filas.map((cliente) => (
                  <Fila key={cliente.clave}>
                    <Celda>
                      <div className="flex items-center gap-3">
                        <Avatar nombre={cliente.nombre} />
                        <div className="min-w-0">
                          <span className="font-medium">{cliente.nombre}</span>
                          {cliente.dni && <span className="block text-xs text-texto-suave">DNI {cliente.dni}</span>}
                        </div>
                      </div>
                    </Celda>
                    <Celda className="text-texto-suave">
                      {cliente.celular ?? "—"}
                      {cliente.correo && <span className="block text-xs">{cliente.correo}</span>}
                    </Celda>
                    <Celda className="text-right tabular-nums">{cliente.reservas}</Celda>
                    <Celda className="text-right tabular-nums">{formatearSoles(cliente.gasto)}</Celda>
                    <Celda>{cliente.ultimaVisita ? formatoFecha.format(new Date(cliente.ultimaVisita)) : "—"}</Celda>
                    <Celda className="text-right">{cliente.inasistencias > 0 ? <Etiqueta tono="aviso">{cliente.inasistencias}</Etiqueta> : <span className="tabular-nums">0</span>}</Celda>
                  </Fila>
                ))}
              </tbody>
            </Tabla>
          </div>
        )}

        {data && paginas > 1 && (
          <nav aria-label="Páginas de clientes" className="flex items-center justify-between gap-3 text-sm">
            <Boton variante="secundario" tamano="sm" disabled={pagina === 1} onClick={() => setPagina(pagina - 1)}>
              <ChevronLeft />
              Anterior
            </Boton>
            <span className="text-texto-suave">
              Página {pagina} de {paginas}
            </span>
            <Boton variante="secundario" tamano="sm" disabled={pagina >= paginas} onClick={() => setPagina(pagina + 1)}>
              Siguiente
              <ChevronRight />
            </Boton>
          </nav>
        )}
      </CuerpoTarjeta>
    </Tarjeta>
  );
}
