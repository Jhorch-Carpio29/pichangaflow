"use client";

import { useState, type FormEvent } from "react";
import { Boxes, History, PackagePlus, SlidersHorizontal } from "lucide-react";
import { esquemaNuevoMovimientoInventario, formatearSoles, TIPOS_MOVIMIENTO_INVENTARIO, type Inventario, type Producto } from "@pichangaflow/shared";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Dialogo } from "@/components/ui/dialogo";
import { Esqueleto } from "@/components/ui/esqueleto";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { Segmentado } from "@/components/ui/segmentado";
import { Selector } from "@/components/ui/selector";
import { Celda, Fila, FilaTitulos, Tabla, Titulo } from "@/components/ui/tabla";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { cn } from "@/lib/cn";
import { fechaYHora } from "@/modulos/caja/montos";
import { useHistorialInventario, useInventario, useMoverInventario } from "./api";
import { FotoProducto } from "./formulario-producto";
import { categoriaDe, EstadoStock, FILTRO_CATEGORIA } from "./pantalla-productos";

type TipoMovimiento = "entrada" | "ajuste";

const TIPOS = [
  { valor: "entrada", nombre: "Entrada", icono: <PackagePlus /> },
  { valor: "ajuste", nombre: "Ajuste", icono: <SlidersHorizontal /> },
] as const;

const conSigno = (cantidad: number) => (cantidad > 0 ? `+${cantidad}` : `−${-cantidad}`);

/** Entrada de mercadería (suma) o ajuste (suma o resta), siempre con motivo (FR-016). */
function MoverStock({ producto }: { producto: Producto }) {
  const [abierto, setAbierto] = useState(false);
  const [tipo, setTipo] = useState<TipoMovimiento>("entrada");
  const [cantidad, setCantidad] = useState("");
  const [error, setError] = useState<string>();
  const mover = useMoverInventario(producto.id);
  const numero = Number(cantidad);
  const quedan = cantidad.trim() !== "" && Number.isInteger(numero) ? producto.stock + numero : null;

  function alCambiarAbierto(valor: boolean) {
    setAbierto(valor);
    setTipo("entrada");
    setCantidad("");
    setError(undefined);
    mover.reset();
  }

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const datos = esquemaNuevoMovimientoInventario.safeParse({
      tipo,
      cantidad: cantidad.trim() === "" ? undefined : numero,
      motivo: new FormData(evento.currentTarget).get("motivo"),
    });
    if (!datos.success) return setError(datos.error.issues[0]?.message);
    if (quedan !== null && quedan < 0) return setError(`Solo hay ${producto.stock} unidades: el ajuste no puede quitar ${-numero}.`);
    setError(undefined);
    mover.mutate(datos.data, { onSuccess: () => alCambiarAbierto(false) });
  }

  return (
    <Dialogo
      titulo={`Mover stock de ${producto.nombre}`}
      descripcion={`Hay ${producto.stock} unidades.`}
      abierto={abierto}
      alCambiarAbierto={alCambiarAbierto}
      disparador={
        <Boton variante="fantasma" tamano="sm" aria-label={`Mover stock de ${producto.nombre}`}>
          <PackagePlus />
          Mover stock
        </Boton>
      }
    >
      <form onSubmit={enviar} noValidate className="space-y-4">
        {(error ?? mover.error?.message) && <Aviso tono="error" titulo={error ?? mover.error?.message ?? ""} />}
        <Segmentado etiqueta="Tipo" nombre={`tipo-${producto.id}`} opciones={TIPOS} valor={tipo} alCambiar={setTipo} />
        <Campo
          etiqueta="Cantidad"
          name="cantidad"
          type="number"
          inputMode="numeric"
          min={tipo === "entrada" ? 1 : undefined}
          value={cantidad}
          onChange={(evento) => setCantidad(evento.target.value)}
          ayuda={tipo === "entrada" ? "Unidades que llegaron." : "Positiva para sumar, negativa para quitar (por ejemplo, −1)."}
          required
        />
        <Campo
          etiqueta="Motivo"
          name="motivo"
          placeholder={tipo === "entrada" ? "Por ejemplo: compra al distribuidor" : "Por ejemplo: botella rota"}
          maxLength={120}
          autoComplete="off"
          required
        />
        {quedan !== null && numero !== 0 && (
          <p className={cn("text-sm", quedan < 0 ? "text-error" : "text-texto-suave")}>
            {quedan < 0 ? (
              "No alcanza: el stock no puede quedar en negativo."
            ) : (
              <>
                Quedarán <span className="font-semibold text-texto tabular-nums">{quedan}</span> unidades.
              </>
            )}
          </p>
        )}
        <Boton type="submit" className="w-full" cargando={mover.isPending}>
          Guardar movimiento
        </Boton>
      </form>
    </Dialogo>
  );
}

/** Cada cambio de stock con quién, cuándo, el motivo y lo que quedó (FR-016). */
function Historial({ producto }: { producto: Producto }) {
  const [abierto, setAbierto] = useState(false);
  const { data: movimientos, error } = useHistorialInventario(abierto ? producto.id : null);

  return (
    <Dialogo
      titulo={`Historial de ${producto.nombre}`}
      descripcion="Del más reciente al más antiguo."
      ancho="lg"
      abierto={abierto}
      alCambiarAbierto={setAbierto}
      disparador={
        <Boton variante="fantasma" tamano="sm" aria-label={`Historial de ${producto.nombre}`}>
          <History />
          Historial
        </Boton>
      }
    >
      {error && <Aviso tono="error" titulo={error.message} />}
      {!movimientos && !error && <Esqueleto className="h-32" />}
      {movimientos?.length === 0 && <p className="text-center text-sm text-texto-suave">Sin movimientos de stock.</p>}
      {movimientos && movimientos.length > 0 && (
        <ul className="max-h-80 divide-y divide-borde overflow-y-auto rounded-control border border-borde">
          {movimientos.map((movimiento, indice) => (
            <li key={indice} className="flex items-start justify-between gap-3 px-3 py-2.5 text-sm">
              <div className="min-w-0">
                <p className="font-medium text-texto">
                  {TIPOS_MOVIMIENTO_INVENTARIO[movimiento.tipo]}
                  {movimiento.motivo && <span className="font-normal text-texto-suave"> · {movimiento.motivo}</span>}
                </p>
                <p className="text-xs text-texto-suave">
                  {fechaYHora(movimiento.creadoEn)} · {movimiento.usuarioNombre}
                </p>
              </div>
              <div className="shrink-0 text-right tabular-nums">
                <p className={cn("font-semibold", movimiento.cantidad > 0 ? "text-exito" : "text-error")}>{conSigno(movimiento.cantidad)}</p>
                <p className="text-xs text-texto-suave">Quedó en {movimiento.stockDespues}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Dialogo>
  );
}

function Resumen({ inventario }: { inventario: Inventario }) {
  const datos = [
    { nombre: "Valor del inventario", valor: formatearSoles(inventario.valorTotal), detalle: "Stock × costo", tono: "text-texto" },
    { nombre: "Agotados", valor: String(inventario.agotados), detalle: "Sin unidades", tono: inventario.agotados > 0 ? "text-error" : "text-texto" },
    { nombre: "Stock bajo", valor: String(inventario.stockBajo), detalle: "En su mínimo o menos", tono: inventario.stockBajo > 0 ? "text-aviso" : "text-texto" },
  ];
  return (
    <dl className="grid gap-4 sm:grid-cols-3">
      {datos.map(({ nombre, valor, detalle, tono }) => (
        <div key={nombre} className="rounded-tarjeta border border-borde bg-superficie p-5 shadow-tarjeta">
          <dt className="text-sm text-texto-suave">{nombre}</dt>
          <dd className={cn("mt-1 text-2xl font-semibold tabular-nums", tono)}>{valor}</dd>
          <dd className="text-xs text-texto-suave">{detalle}</dd>
        </div>
      ))}
    </dl>
  );
}

/** "Inventario" (FR-015, FR-016, FR-019): stock, valor y movimientos de cada producto. */
export function PantallaInventario() {
  const [categoria, setCategoria] = useState("todas");
  const { data: inventario, error } = useInventario(categoriaDe(categoria));

  return (
    <div className="space-y-5">
      {inventario ? <Resumen inventario={inventario} /> : !error && <Esqueleto className="h-28" />}
      <Tarjeta>
        <EncabezadoTarjeta
          titulo="Inventario"
          descripcion="Registra lo que llega y corrige el stock con su motivo. Se actualiza solo con cada venta."
          acciones={<Selector etiqueta="Categoría" valor={categoria} alCambiar={setCategoria} opciones={FILTRO_CATEGORIA} etiquetaOculta className="w-56" />}
        />
        {error && (
          <CuerpoTarjeta>
            <Aviso tono="error" titulo={error.message} />
          </CuerpoTarjeta>
        )}
        {inventario?.productos.length === 0 && <EstadoVacio icono={Boxes} titulo="No hay productos aquí" descripcion="Crea productos en la sección Productos para llevar su stock." />}
        {inventario && inventario.productos.length > 0 && (
          <Tabla etiqueta="Inventario">
            <thead>
              <FilaTitulos>
                <Titulo>Producto</Titulo>
                <Titulo className="text-right">Stock</Titulo>
                <Titulo className="text-right">Mínimo</Titulo>
                <Titulo className="text-right">Costo</Titulo>
                <Titulo className="text-right">Valor</Titulo>
                <Titulo>
                  <span className="sr-only">Acciones</span>
                </Titulo>
              </FilaTitulos>
            </thead>
            <tbody>
              {inventario.productos.map((producto) => (
                <Fila key={producto.id}>
                  <Celda>
                    <div className="flex items-center gap-3">
                      <FotoProducto url={producto.fotoUrl} nombre={producto.nombre} categoria={producto.categoria} />
                      <div>
                        <p className="font-medium">{producto.nombre}</p>
                        {!producto.activo && <p className="text-xs text-texto-suave">Desactivado</p>}
                      </div>
                    </div>
                  </Celda>
                  <Celda className="text-right">
                    <div className="flex items-center justify-end gap-2">
                      <EstadoStock producto={producto} />
                      <span className="font-semibold tabular-nums">{producto.stock}</span>
                    </div>
                  </Celda>
                  <Celda className="text-right tabular-nums">{producto.stockMinimo}</Celda>
                  <Celda className="text-right tabular-nums">{formatearSoles(producto.costo)}</Celda>
                  <Celda className="text-right tabular-nums">{formatearSoles(producto.valor)}</Celda>
                  <Celda>
                    <div className="flex justify-end gap-1">
                      <MoverStock producto={producto} />
                      <Historial producto={producto} />
                    </div>
                  </Celda>
                </Fila>
              ))}
            </tbody>
          </Tabla>
        )}
      </Tarjeta>
    </div>
  );
}
