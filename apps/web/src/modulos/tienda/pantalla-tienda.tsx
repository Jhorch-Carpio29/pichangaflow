"use client";

import { useDeferredValue, useState, type FormEvent } from "react";
import { CircleCheck, Minus, Package, Plus, ShoppingCart, Trash2 } from "lucide-react";
import { formatearSoles, type Producto, type Venta } from "@pichangaflow/shared";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Esqueleto } from "@/components/ui/esqueleto";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { Selector } from "@/components/ui/selector";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { CamposCobro, useCobro } from "@/modulos/caja/cobro";
import { EmitirComprobante } from "@/modulos/caja/comprobante/emitir-comprobante";
import { ExigeTurno } from "@/modulos/caja/exige-turno";
import { productoPorCodigo, useProductos, useVender } from "./api";
import { LectorDeCodigo } from "./escaner";
import { FotoProducto } from "./formulario-producto";
import { categoriaDe, EstadoStock, FILTRO_CATEGORIA } from "./pantalla-productos";

type Linea = { producto: Producto; cantidad: number };

/** El mismo texto que da el back cuando no alcanza (RF-POS-05). */
const sinStock = ({ nombre, stock }: Producto) => (stock === 0 ? `${nombre} se agotó.` : `De ${nombre} solo quedan ${stock}.`);

function Catalogo({ alAgregar }: { alAgregar: (producto: Producto) => void }) {
  const [categoria, setCategoria] = useState("todas");
  const [buscar, setBuscar] = useState("");
  const busqueda = useDeferredValue(buscar.trim());
  const { data: productos, error } = useProductos(categoriaDe(categoria), busqueda || undefined);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_14rem]">
        <Campo etiqueta="Buscar por nombre" type="search" placeholder="Por ejemplo: agua" value={buscar} onChange={(evento) => setBuscar(evento.target.value)} />
        <Selector etiqueta="Categoría" valor={categoria} alCambiar={setCategoria} opciones={FILTRO_CATEGORIA} />
      </div>
      {error && <Aviso tono="error" titulo={error.message} />}
      {!productos && !error && <Esqueleto className="h-48" />}
      {productos?.length === 0 && <EstadoVacio icono={Package} titulo="No hay productos a la venta" descripcion="Prueba con otro nombre o categoría." />}
      {productos && productos.length > 0 && (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4" aria-label="Productos a la venta">
          {productos.map((producto) => (
            <li key={producto.id}>
              <button
                type="button"
                onClick={() => alAgregar(producto)}
                disabled={producto.stock === 0}
                aria-label={`Agregar ${producto.nombre}`}
                className="flex h-full w-full flex-col gap-2 rounded-control border border-borde bg-superficie p-3 text-left transition-colors hover:border-marca hover:bg-marca-suave focus-visible:ring-2 focus-visible:ring-marca disabled:cursor-not-allowed disabled:opacity-60"
              >
                <FotoProducto url={producto.fotoUrl} nombre={producto.nombre} className="aspect-square w-full" />
                <span className="line-clamp-2 text-sm font-medium text-texto">{producto.nombre}</span>
                <span className="mt-auto flex flex-wrap items-center justify-between gap-1">
                  <span className="font-semibold text-texto tabular-nums">{formatearSoles(producto.precio)}</span>
                  <EstadoStock producto={producto} />
                </span>
                <span className="text-xs text-texto-suave tabular-nums">Stock: {producto.stock}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function LineaCarrito({ linea, alCambiar, alQuitar }: { linea: Linea; alCambiar: (cantidad: number) => void; alQuitar: () => void }) {
  const { producto, cantidad } = linea;
  return (
    <li className="space-y-2 py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-texto">{producto.nombre}</p>
          <p className="text-xs text-texto-suave tabular-nums">
            {formatearSoles(producto.precio)} c/u · quedan {producto.stock}
          </p>
        </div>
        <p className="shrink-0 font-semibold text-texto tabular-nums">{formatearSoles(producto.precio * cantidad)}</p>
      </div>
      <div className="flex items-center gap-2">
        <Boton type="button" variante="secundario" tamano="sm" className="px-2" aria-label={`Quitar una unidad de ${producto.nombre}`} disabled={cantidad <= 1} onClick={() => alCambiar(cantidad - 1)}>
          <Minus />
        </Boton>
        <input
          type="number"
          inputMode="numeric"
          min={1}
          max={producto.stock}
          value={cantidad}
          aria-label={`Cantidad de ${producto.nombre}`}
          onChange={(evento) => alCambiar(Number(evento.target.value))}
          className="h-8 w-16 rounded-control border border-borde-fuerte bg-superficie text-center text-sm text-texto tabular-nums"
        />
        <Boton
          type="button"
          variante="secundario"
          tamano="sm"
          className="px-2"
          aria-label={`Agregar una unidad de ${producto.nombre}`}
          disabled={cantidad >= producto.stock}
          onClick={() => alCambiar(cantidad + 1)}
        >
          <Plus />
        </Boton>
        <Boton type="button" variante="fantasma" tamano="sm" className="ml-auto px-2" aria-label={`Quitar ${producto.nombre} del carrito`} onClick={alQuitar}>
          <Trash2 />
        </Boton>
      </div>
    </li>
  );
}

function Carrito({ lineas, alCambiar, alQuitar, alCobrar }: { lineas: Linea[]; alCambiar: (id: string, cantidad: number) => void; alQuitar: (id: string) => void; alCobrar: (venta: Venta) => void }) {
  const vender = useVender();
  const cobro = useCobro(lineas.reduce((total, { producto, cantidad }) => total + producto.precio * cantidad, 0));
  const [error, setError] = useState<string>();

  function cobrar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (cobro.problema) return setError(cobro.problema);
    setError(undefined);
    vender.mutate({ id: cobro.id, lineas: lineas.map(({ producto, cantidad }) => ({ productoId: producto.id, cantidad })), ...cobro.pago }, { onSuccess: alCobrar });
  }

  if (lineas.length === 0) return <EstadoVacio icono={ShoppingCart} titulo="El carrito está vacío" descripcion="Escanea un código o toca un producto para agregarlo." />;

  return (
    <form onSubmit={cobrar} noValidate className="space-y-4">
      <ul className="divide-y divide-borde" aria-label="Carrito">
        {lineas.map((linea) => (
          <LineaCarrito key={linea.producto.id} linea={linea} alCambiar={(cantidad) => alCambiar(linea.producto.id, cantidad)} alQuitar={() => alQuitar(linea.producto.id)} />
        ))}
      </ul>
      <div className="flex items-baseline justify-between gap-3 border-t border-borde pt-3">
        <span className="font-medium text-texto">Total</span>
        <span className="text-2xl font-semibold text-texto tabular-nums">{formatearSoles(cobro.total)}</span>
      </div>
      <CamposCobro cobro={cobro} />
      {(error ?? vender.error?.message) && <Aviso tono="error" titulo={error ?? vender.error?.message ?? ""} />}
      <Boton type="submit" className="w-full" tamano="lg" cargando={vender.isPending}>
        Cobrar {formatearSoles(cobro.total)}
      </Boton>
    </form>
  );
}

function VentaHecha({ venta, alSeguir }: { venta: Venta; alSeguir: () => void }) {
  return (
    <Tarjeta className="mx-auto max-w-xl">
      <CuerpoTarjeta className="space-y-5">
        <div className="flex flex-col items-center gap-2 text-center">
          <span className="grid size-12 place-items-center rounded-full bg-exito-suave text-exito">
            <CircleCheck className="size-6" aria-hidden="true" />
          </span>
          <h2 className="text-lg font-semibold text-texto">Venta cobrada</h2>
          <p className="text-sm text-texto-suave">
            {venta.lineas.reduce((total, { cantidad }) => total + cantidad, 0)} productos · {formatearSoles(venta.total)}
          </p>
          {venta.vuelto !== null && venta.vuelto > 0 && <p className="text-2xl font-semibold text-exito tabular-nums">Vuelto {formatearSoles(venta.vuelto)}</p>}
        </div>
        <EmitirComprobante cobro={{ ventaId: venta.id }} textoSeguir="Nueva venta" alSeguir={alSeguir} />
      </CuerpoTarjeta>
    </Tarjeta>
  );
}

function Tienda() {
  const [carrito, setCarrito] = useState<Linea[]>([]);
  const [aviso, setAviso] = useState<string>();
  const [buscando, setBuscando] = useState(false);
  const [hecha, setHecha] = useState<Venta | null>(null);
  const [intento, setIntento] = useState(0);
  // El stock y el precio del carrito se ponen al día con lo que llega en vivo.
  const { data: vigentes } = useProductos();
  const lineas = carrito.map((linea) => ({ ...linea, producto: vigentes?.find(({ id }) => id === linea.producto.id) ?? linea.producto }));

  function agregar(producto: Producto) {
    const actual = lineas.find((linea) => linea.producto.id === producto.id);
    const cantidad = (actual?.cantidad ?? 0) + 1;
    if (cantidad > producto.stock) return setAviso(sinStock(producto));
    setAviso(undefined);
    setCarrito(actual ? carrito.map((linea) => (linea.producto.id === producto.id ? { ...linea, cantidad } : linea)) : [...carrito, { producto, cantidad }]);
  }

  async function leerCodigo(codigo: string) {
    setBuscando(true);
    try {
      agregar(await productoPorCodigo(codigo));
    } catch (error) {
      setAviso(error instanceof Error ? error.message : "No pudimos buscar ese código.");
    } finally {
      setBuscando(false);
    }
  }

  function cambiar(id: string, cantidad: number) {
    const linea = lineas.find(({ producto }) => producto.id === id);
    if (!linea || !Number.isInteger(cantidad) || cantidad < 1) return;
    if (cantidad > linea.producto.stock) setAviso(sinStock(linea.producto));
    else setAviso(undefined);
    setCarrito(carrito.map((actual) => (actual.producto.id === id ? { ...actual, cantidad: Math.min(cantidad, linea.producto.stock) } : actual)));
  }

  if (hecha) {
    return (
      <VentaHecha
        venta={hecha}
        alSeguir={() => {
          setHecha(null);
          setCarrito([]);
          setIntento((actual) => actual + 1);
        }}
      />
    );
  }

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
      <Tarjeta>
        <EncabezadoTarjeta titulo="Productos" descripcion="Escanea con el lector o la cámara, escribe el código o toca un producto." />
        <CuerpoTarjeta className="space-y-4">
          <LectorDeCodigo alLeer={(codigo) => void leerCodigo(codigo)} ocupado={buscando} />
          {aviso && <Aviso tono="aviso" titulo={aviso} />}
          <Catalogo alAgregar={agregar} />
        </CuerpoTarjeta>
      </Tarjeta>
      <Tarjeta className="lg:sticky lg:top-6">
        <EncabezadoTarjeta titulo="Carrito" />
        <CuerpoTarjeta>
          <Carrito
            key={intento}
            lineas={lineas}
            alCambiar={cambiar}
            alQuitar={(id) => setCarrito(carrito.filter(({ producto }) => producto.id !== id))}
            alCobrar={setHecha}
          />
        </CuerpoTarjeta>
      </Tarjeta>
    </div>
  );
}

/** "Tienda" (FR-017 a FR-019): carrito con escáner, cobro en el turno y comprobante. */
export function PantallaTienda() {
  return <ExigeTurno>{() => <Tienda />}</ExigeTurno>;
}
