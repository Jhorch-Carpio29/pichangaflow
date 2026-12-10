"use client";

import { useDeferredValue, useState, type FormEvent } from "react";
import { CircleCheck, LayoutGrid, Minus, Package, Plus, ShoppingCart, Trash2 } from "lucide-react";
import { CATEGORIAS_PRODUCTO, formatearSoles, type CategoriaProducto, type Producto, type Venta } from "@pichangaflow/shared";
import { DEGRADADO, PASTILLA } from "@/components/graficos/paleta";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Esqueleto } from "@/components/ui/esqueleto";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { CamposCobro, useCobro } from "@/modulos/caja/cobro";
import { EmitirComprobante } from "@/modulos/caja/comprobante/emitir-comprobante";
import { ExigeTurno } from "@/modulos/caja/exige-turno";
import { productoPorCodigo, useProductos, useVender } from "./api";
import { LectorDeCodigo } from "./escaner";
import { COLOR_CATEGORIA, FotoProducto, ICONO_CATEGORIA } from "./formulario-producto";
import { categoriaDe, EstadoStock } from "./pantalla-productos";
import { cn } from "@/lib/cn";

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
      <Campo etiqueta="Buscar por nombre" type="search" placeholder="Por ejemplo: agua" value={buscar} onChange={(evento) => setBuscar(evento.target.value)} />
      <div role="group" aria-label="Categoría" className="flex flex-wrap gap-2">
        {[{ valor: "todas", nombre: "Todas" }, ...Object.entries(CATEGORIAS_PRODUCTO).map(([valor, nombre]) => ({ valor, nombre }))].map(({ valor, nombre }) => {
          const Icono = valor === "todas" ? LayoutGrid : ICONO_CATEGORIA[valor as CategoriaProducto];
          const elegida = categoria === valor;
          const color = valor === "todas" ? null : COLOR_CATEGORIA[valor as CategoriaProducto];
          return (
            <button
              key={valor}
              type="button"
              aria-pressed={elegida}
              onClick={() => setCategoria(valor)}
              className={cn(
                "inline-flex h-9 items-center gap-2 rounded-full px-3.5 text-sm font-semibold transition-all",
                elegida ? cn(color ? DEGRADADO[color] : "degradado-marca", "text-white shadow-flotante") : cn("border border-borde bg-superficie text-texto hover:border-borde-fuerte"),
              )}
            >
              <span className={cn("grid size-5 place-items-center rounded-full", elegida ? "bg-white/20" : color ? PASTILLA[color] : "bg-marca-suave text-marca-fuerte")}>
                <Icono className="size-3" aria-hidden="true" />
              </span>
              {nombre}
            </button>
          );
        })}
      </div>
      {error && <Aviso tono="error" titulo={error.message} />}
      {!productos && !error && <Esqueleto className="h-48" />}
      {productos?.length === 0 && <EstadoVacio icono={Package} titulo="No hay productos a la venta" descripcion="Prueba con otro nombre o categoría." />}
      {productos && productos.length > 0 && (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4" aria-label="Productos a la venta">
          {productos.map((producto) => (
            <li key={producto.id}>
              <button
                type="button"
                onClick={() => alAgregar(producto)}
                disabled={producto.stock === 0}
                aria-label={`Agregar ${producto.nombre}`}
                className="group relative flex h-full w-full flex-col gap-2.5 rounded-tarjeta border border-borde/70 bg-superficie p-3 text-left shadow-tarjeta transition-all hover:-translate-y-0.5 hover:shadow-flotante focus-visible:ring-2 focus-visible:ring-marca disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0"
              >
                <FotoProducto url={producto.fotoUrl} nombre={producto.nombre} categoria={producto.categoria} className="aspect-[4/3] w-full rounded-xl [&_svg]:size-10" />
                <span className={cn("absolute top-5 left-5 rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold shadow-tarjeta", "bg-superficie text-texto")}>{CATEGORIAS_PRODUCTO[producto.categoria]}</span>
                <span className="line-clamp-2 text-sm font-semibold text-texto">{producto.nombre}</span>
                <span className="flex flex-wrap items-center gap-1.5 text-xs text-texto-suave tabular-nums">
                  Stock: {producto.stock}
                  <EstadoStock producto={producto} />
                </span>
                <span className="mt-auto flex items-center justify-between gap-2">
                  <span className="font-titulo text-lg font-bold text-texto tabular-nums">{formatearSoles(producto.precio)}</span>
                  <span className={cn("grid size-8 place-items-center rounded-full text-white shadow-flotante transition-transform group-hover:scale-110", DEGRADADO[COLOR_CATEGORIA[producto.categoria]])} aria-hidden="true">
                    <Plus className="size-4" />
                  </span>
                </span>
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
      <div className="flex items-start gap-3">
        <FotoProducto url={producto.fotoUrl} nombre={producto.nombre} categoria={producto.categoria} className="size-10" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-texto">{producto.nombre}</p>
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
      <div className="degradado-violeta flex items-center justify-between gap-3 rounded-xl px-4 py-3.5 text-white shadow-flotante">
        <span className="text-sm font-medium text-white/85">
          Total · {lineas.reduce((suma, { cantidad }) => suma + cantidad, 0)} productos
        </span>
        <span className="font-titulo text-2xl font-bold tabular-nums">{formatearSoles(cobro.total)}</span>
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
        <EncabezadoTarjeta
          titulo="Carrito"
          acciones={
            <span className={cn("grid size-9 place-items-center rounded-xl", PASTILLA.violeta)} aria-hidden="true">
              <ShoppingCart className="size-4" />
            </span>
          }
        />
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
