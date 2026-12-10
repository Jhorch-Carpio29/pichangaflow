"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Bike, Car, Clock, Gift, LogOut, ParkingSquare, Settings, Truck } from "lucide-react";
import { esquemaConfiguracionCochera, esquemaNuevoIngreso, formatearSoles, leerSoles, TIPOS_VEHICULO, type Cochera, type Estadia, type TipoVehiculo } from "@pichangaflow/shared";
import { Anillo } from "@/components/graficos/anillo";
import { BORDE, PASTILLA, type Color } from "@/components/graficos/paleta";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Casilla } from "@/components/ui/casilla";
import { Dialogo } from "@/components/ui/dialogo";
import { Esqueleto } from "@/components/ui/esqueleto";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { Etiqueta } from "@/components/ui/etiqueta";
import { Indicador } from "@/components/ui/indicador";
import { Segmentado } from "@/components/ui/segmentado";
import { Selector } from "@/components/ui/selector";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { cn } from "@/lib/cn";
import { useSesion } from "@/modulos/acceso/api";
import { CamposCobro, useCobro } from "@/modulos/caja/cobro";
import { ExigeTurno } from "@/modulos/caja/exige-turno";
import { hoyEnLima } from "@/modulos/complejo/calendario/fechas";
import { useAgenda } from "@/modulos/reservas/caja/api";
import { useCochera, useConfigurarCochera, useCuentaDeSalida, useDarSalida, useIngresarVehiculo } from "./api";

const TIPOS = (Object.keys(TIPOS_VEHICULO) as TipoVehiculo[]).map((valor) => ({ valor, nombre: TIPOS_VEHICULO[valor] }));
const SIN_RESERVA = "ninguna";
/** Cada tipo de vehículo con su color e ícono, igual que en el inicio del garitero. */
const ESTILO_VEHICULO: Record<TipoVehiculo, { color: Color; icono: typeof Car }> = {
  auto: { color: "azul", icono: Car },
  moto: { color: "ambar", icono: Bike },
  otro: { color: "violeta", icono: Truck },
};
const formatoHora = new Intl.DateTimeFormat("es-PE", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Lima" });

export const duracion = (minutos: number) => (minutos < 60 ? `${minutos} min` : `${Math.floor(minutos / 60)} h ${minutos % 60} min`);
const placaVisible = (placa: string) => (placa.length === 6 ? `${placa.slice(0, 3)}-${placa.slice(3)}` : placa);

/** La hora actual, refrescada cada 30 segundos para el tiempo que lleva cada vehículo. */
function useAhora() {
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    const reloj = setInterval(() => setAhora(Date.now()), 30_000);
    return () => clearInterval(reloj);
  }, []);
  return ahora;
}

/** El admin fija espacios, tarifa por hora y horas gratis con reserva (RF-CFG-11). */
function Configuracion({ cochera }: { cochera: Cochera }) {
  const { configuracion } = cochera;
  const [valores, setValores] = useState({
    espacios: String(configuracion.espacios),
    tarifa: (configuracion.tarifaHora / 100).toFixed(2),
    horasGratis: String(configuracion.horasGratis),
    activa: configuracion.activa,
  });
  const [errores, setErrores] = useState<Record<string, string>>({});
  const configurar = useConfigurarCochera();

  function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const entero = (texto: string) => (/^\d+$/.test(texto.trim()) ? Number(texto) : Number.NaN);
    const resultado = esquemaConfiguracionCochera.safeParse({ espacios: entero(valores.espacios), tarifaHora: leerSoles(valores.tarifa) ?? -1, horasGratis: entero(valores.horasGratis), activa: valores.activa });
    if (!resultado.success) {
      setErrores(Object.fromEntries(resultado.error.issues.map(({ path, message }) => [path.join("."), message])));
      return;
    }
    setErrores({});
    configurar.mutate(resultado.data);
  }

  return (
    <Tarjeta>
      <EncabezadoTarjeta titulo="Configuración" descripcion="Lo que ve y cobra el garitero en la entrada. Cada hora iniciada se cobra completa." />
      <CuerpoTarjeta>
        <form noValidate onSubmit={guardar} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Campo etiqueta="Espacios" name="espacios" inputMode="numeric" value={valores.espacios} onChange={(e) => setValores({ ...valores, espacios: e.currentTarget.value })} error={errores.espacios} />
            <Campo etiqueta="Tarifa por hora (S/)" name="tarifa" inputMode="decimal" value={valores.tarifa} onChange={(e) => setValores({ ...valores, tarifa: e.currentTarget.value })} error={errores.tarifaHora} />
            <Campo
              etiqueta="Horas gratis con reserva"
              name="horasGratis"
              inputMode="numeric"
              value={valores.horasGratis}
              onChange={(e) => setValores({ ...valores, horasGratis: e.currentTarget.value })}
              ayuda="Para quien tiene una reserva pagada hoy."
              error={errores.horasGratis}
            />
          </div>
          <Casilla checked={valores.activa} onChange={(e) => setValores({ ...valores, activa: e.currentTarget.checked })}>
            Cochera abierta: el garitero registra ingresos
          </Casilla>
          {configurar.error && <Aviso tono="error" titulo={configurar.error.message} />}
          {configurar.isSuccess && <Aviso tono="exito" titulo="Configuración guardada." />}
          <div className="flex justify-end">
            <Boton type="submit" cargando={configurar.isPending}>
              <Settings />
              Guardar configuración
            </Boton>
          </div>
        </form>
      </CuerpoTarjeta>
    </Tarjeta>
  );
}

/** Ingreso con placa y tipo; si el cliente tiene reserva hoy, se elige para sus horas gratis (RF-GAR-05). */
function Ingreso({ cochera }: { cochera: Cochera }) {
  const [placa, setPlaca] = useState("");
  const [tipo, setTipo] = useState<TipoVehiculo>("auto");
  const [reservaId, setReservaId] = useState(SIN_RESERVA);
  const [id, setId] = useState(() => crypto.randomUUID());
  const [error, setError] = useState<string>();
  const ingresar = useIngresarVehiculo();
  const { data: agenda } = useAgenda(hoyEnLima());
  const deHoy = (agenda?.reservas ?? []).filter(({ estado }) => estado === "separada" || estado === "por_verificar" || estado === "pagada");
  const llena = cochera.libres === 0;

  function registrar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const resultado = esquemaNuevoIngreso.safeParse({ id, placa, tipo, reservaId: reservaId === SIN_RESERVA ? null : reservaId });
    if (!resultado.success) {
      setError(resultado.error.issues[0]?.message);
      return;
    }
    setError(undefined);
    ingresar.mutate(resultado.data, {
      onSuccess: () => {
        setPlaca("");
        setReservaId(SIN_RESERVA);
        setId(crypto.randomUUID());
      },
    });
  }

  return (
    <Tarjeta>
      <EncabezadoTarjeta titulo="Registrar ingreso" />
      <CuerpoTarjeta>
        <form noValidate onSubmit={registrar} className="space-y-4">
          <Campo etiqueta="Placa" name="placa" autoComplete="off" autoCapitalize="characters" placeholder="ABC-123" value={placa} onChange={(e) => setPlaca(e.currentTarget.value)} error={error} />
          <Segmentado etiqueta="Tipo de vehículo" nombre="tipo-vehiculo" opciones={TIPOS} valor={tipo} alCambiar={setTipo} />
          <Selector
            etiqueta="Cliente con reserva hoy (opcional)"
            valor={reservaId}
            alCambiar={setReservaId}
            opciones={[
              { valor: SIN_RESERVA, nombre: "Sin reserva" },
              ...deHoy.map((reserva) => ({ valor: reserva.id, nombre: `${reserva.cliente?.nombre ?? "Cliente"} · ${formatoHora.format(new Date(reserva.inicio))} · ${reserva.canchaNombre}` })),
            ]}
          />
          {cochera.configuracion.horasGratis > 0 && <p className="text-sm text-texto-suave">Con reserva pagada no paga sus primeras {cochera.configuracion.horasGratis} horas.</p>}
          {ingresar.error && <Aviso tono="error" titulo={ingresar.error.message} />}
          {ingresar.isSuccess && !ingresar.isPending && <Aviso tono="exito" titulo={`Ingresó ${placaVisible(ingresar.data.placa)}.`} />}
          <Boton type="submit" className="w-full" cargando={ingresar.isPending} disabled={llena}>
            <Car />
            {llena ? "Cochera llena" : "Registrar ingreso"}
          </Boton>
        </form>
      </CuerpoTarjeta>
    </Tarjeta>
  );
}

function Cobro({ estadia, monto, alTerminar }: { estadia: Estadia; monto: number; alTerminar: (vuelto: number | null) => void }) {
  const cobro = useCobro(monto);
  const salir = useDarSalida(estadia.id);
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (cobro.problema) return;
        salir.mutate({ medio: cobro.medio, recibido: cobro.pago.recibido ?? undefined, operacion: cobro.pago.operacion || undefined }, { onSuccess: (datos) => alTerminar(datos.vuelto) });
      }}
    >
      <CamposCobro cobro={cobro} />
      {(cobro.problema ?? salir.error?.message) && <Aviso tono="error" titulo={cobro.problema ?? salir.error?.message ?? ""} />}
      <Boton type="submit" className="w-full" cargando={salir.isPending}>
        Cobrar {formatearSoles(monto)} y dar salida
      </Boton>
    </form>
  );
}

/** Salida: el sistema calcula el tiempo y el monto; si hay que cobrar, entra al turno de quien la registra (RF-GAR-06). */
// Se abre desde la lista pero vive fuera de ella: al salir, el vehículo deja la lista y el diálogo sigue abierto.
function Salida({ estadia, alCerrar }: { estadia: Estadia; alCerrar: () => void }) {
  const [vuelto, setVuelto] = useState<number | null | undefined>();
  const cuenta = useCuentaDeSalida(estadia.id, vuelto === undefined);
  const gratis = useDarSalida(estadia.id);

  return (
    <Dialogo
      titulo={`Salida de ${placaVisible(estadia.placa)}`}
      descripcion={`${TIPOS_VEHICULO[estadia.tipo]}${estadia.reserva ? ` · Reserva de ${estadia.reserva}` : ""}`}
      abierto
      alCambiarAbierto={(valor) => !valor && alCerrar()}
    >
      {vuelto !== undefined ? (
        <div className="space-y-4">
          <Aviso tono="exito" titulo={`Salió ${placaVisible(estadia.placa)}.`}>{vuelto ? `Vuelto: ${formatearSoles(vuelto)}.` : null}</Aviso>
          <Boton className="w-full" onClick={alCerrar}>
            Listo
          </Boton>
        </div>
      ) : (
        <div className="space-y-4">
          {cuenta.error && <Aviso tono="error" titulo={cuenta.error.message} />}
          {!cuenta.data && !cuenta.error && <Esqueleto className="h-24" />}
          {cuenta.data && (
            <>
              <dl className="grid grid-cols-3 gap-2 rounded-control border border-borde p-3 text-sm">
                <div>
                  <dt className="text-texto-suave">Tiempo</dt>
                  <dd className="font-semibold">{duracion(cuenta.data.minutos)}</dd>
                </div>
                <div>
                  <dt className="text-texto-suave">Horas a cobrar</dt>
                  <dd className="font-semibold tabular-nums">
                    {cuenta.data.horas - cuenta.data.horasGratis}
                    {cuenta.data.horasGratis > 0 && <span className="font-normal text-texto-suave"> ({cuenta.data.horasGratis} gratis)</span>}
                  </dd>
                </div>
                <div>
                  <dt className="text-texto-suave">Total</dt>
                  <dd className="text-lg font-semibold tabular-nums">{formatearSoles(cuenta.data.monto)}</dd>
                </div>
              </dl>
              {cuenta.data.monto > 0 ? (
                <ExigeTurno>{() => <Cobro estadia={estadia} monto={cuenta.data.monto} alTerminar={setVuelto} />}</ExigeTurno>
              ) : (
                <>
                  {gratis.error && <Aviso tono="error" titulo={gratis.error.message} />}
                  <Boton className="w-full" cargando={gratis.isPending} onClick={() => gratis.mutate({}, { onSuccess: () => setVuelto(null) })}>
                    Dar salida sin cobro
                  </Boton>
                </>
              )}
            </>
          )}
        </div>
      )}
    </Dialogo>
  );
}

function Adentro({ cochera }: { cochera: Cochera }) {
  const ahora = useAhora();
  const [buscar, setBuscar] = useState("");
  const [saliendo, setSaliendo] = useState<Estadia | null>(null);
  const texto = buscar.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const lista = cochera.adentro.filter(({ placa }) => placa.includes(texto));

  return (
    <Tarjeta>
      <EncabezadoTarjeta titulo="Vehículos adentro" descripcion={`${cochera.ocupados} de ${cochera.configuracion.espacios} espacios ocupados.`} />
      <CuerpoTarjeta className="space-y-3">
        {cochera.adentro.length > 5 && <Campo etiqueta="Buscar placa" name="buscar-placa" autoComplete="off" value={buscar} onChange={(e) => setBuscar(e.currentTarget.value)} />}
        {cochera.adentro.length === 0 ? (
          <EstadoVacio icono={Car} titulo="No hay vehículos adentro" descripcion="Los que registres aparecen aquí con el tiempo que llevan." />
        ) : (
          <ul className="space-y-2.5">
            {lista.map((estadia) => {
              const { color, icono: Icono } = ESTILO_VEHICULO[estadia.tipo];
              return (
              <li key={estadia.id} className={cn("flex flex-wrap items-center gap-3 rounded-xl border border-l-4 border-borde/70 p-3", BORDE[color])}>
                <span className={cn("grid size-11 shrink-0 place-items-center rounded-xl", PASTILLA[color])} aria-hidden="true">
                  <Icono className="size-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-lg font-semibold tracking-wider">{placaVisible(estadia.placa)}</p>
                  <p className="text-sm text-texto-suave">
                    {TIPOS_VEHICULO[estadia.tipo]} · entró {formatoHora.format(new Date(estadia.ingreso))} · {duracion(Math.max(0, Math.floor((ahora - new Date(estadia.ingreso).getTime()) / 60_000)))}
                  </p>
                  {estadia.reserva && <Etiqueta tono="info">Reserva: {estadia.reserva}</Etiqueta>}
                </div>
                <Boton variante="secundario" tamano="sm" onClick={() => setSaliendo(estadia)}>
                  <LogOut />
                  Dar salida
                </Boton>
              </li>
              );
            })}
          </ul>
        )}
        {saliendo && <Salida key={saliendo.id} estadia={saliendo} alCerrar={() => setSaliendo(null)} />}
      </CuerpoTarjeta>
    </Tarjeta>
  );
}

/** Cochera: el admin la configura; el garitero (y el admin) registran ingresos y salidas, en vivo. */
export function PantallaCochera() {
  const { data: cochera, error } = useCochera();
  const { data: sesion } = useSesion();
  const esAdmin = sesion?.rol === "admin_empresa";

  if (error) return <Aviso tono="error" titulo={error.message} />;
  if (!cochera) return <Esqueleto className="h-64" />;
  const { configuracion } = cochera;

  return (
    <div className="space-y-5">
      <section aria-label="Resumen de la cochera" className="grid gap-4 sm:grid-cols-3">
        <Indicador
          variante="destacado"
          color={cochera.libres === 0 ? "coral" : "verde"}
          icono={<ParkingSquare />}
          titulo="Espacios libres"
          valor={<span aria-live="polite">{cochera.libres}</span>}
          detalle={`de ${configuracion.espacios} · ${cochera.ocupados} ocupados`}
          grafico={
            <Anillo
              porcentaje={configuracion.espacios > 0 ? Math.round((cochera.ocupados / configuracion.espacios) * 100) : 0}
              color="blanco"
              etiqueta="Ocupación de la cochera"
              tamano={56}
            />
          }
        />
        <Indicador variante="destacado" color="azul" icono={<Clock />} titulo="Tarifa por hora" valor={formatearSoles(configuracion.tarifaHora)} detalle="Cada hora iniciada se cobra completa." />
        <Indicador variante="destacado" color="violeta" icono={<Gift />} titulo="Con reserva pagada hoy" valor={`${configuracion.horasGratis} h gratis`} detalle="Los cobros entran a tu turno de caja." />
      </section>

      {!configuracion.activa && (
        <Aviso tono="aviso" titulo="La cochera está cerrada.">
          {esAdmin ? "Fija los espacios y la tarifa, marca «Cochera abierta» y guarda." : "El administrador debe abrirla en Cochera antes de registrar ingresos."}
        </Aviso>
      )}
      {esAdmin && <Configuracion key={JSON.stringify(configuracion)} cochera={cochera} />}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        {configuracion.activa && <Ingreso cochera={cochera} />}
        <Adentro cochera={cochera} />
      </div>
    </div>
  );
}
