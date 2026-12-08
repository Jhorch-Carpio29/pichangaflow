"use client";

import { useState } from "react";
import { Ban, Wallet } from "lucide-react";
import { formatearSoles, leerSoles, type Evento } from "@pichangaflow/shared";
import { AreaTexto } from "@/components/ui/area-texto";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Casilla } from "@/components/ui/casilla";
import { Dialogo } from "@/components/ui/dialogo";
import { CamposCobro, useCobro } from "@/modulos/caja/cobro";
import { EmitirComprobante } from "@/modulos/caja/comprobante/emitir-comprobante";
import { ExigeTurno } from "@/modulos/caja/exige-turno";
import { useCancelarEvento, useCobrarEvento } from "./api";

/** Lo que conviene cobrar ahora: lo que falta del adelanto si aún no se confirma; si no, el saldo. */
const sugerido = (evento: Evento) => (evento.estado === "aprobado" ? Math.max(0, (evento.adelanto ?? 0) - evento.pagado) || evento.saldo : evento.saldo);

function FormularioCobro({ evento, alTerminar }: { evento: Evento; alTerminar: () => void }) {
  const [monto, setMonto] = useState((sugerido(evento) / 100).toFixed(2));
  const leido = leerSoles(monto);
  const cobro = useCobro(leido ?? 0);
  const cobrar = useCobrarEvento(evento.id);

  if (cobrar.data) {
    return (
      <div className="space-y-4">
        <Aviso tono="exito" titulo={`Cobrado ${formatearSoles(cobrar.data.pago.monto)}`}>
          {cobrar.data.evento.saldo === 0 ? "El evento quedó pagado." : `Saldo: ${formatearSoles(cobrar.data.evento.saldo)}.`}
          {cobrar.data.vuelto ? ` Vuelto: ${formatearSoles(cobrar.data.vuelto)}.` : ""}
        </Aviso>
        <EmitirComprobante cobro={{ pagoEventoId: cobrar.data.pago.id }} nombre={evento.cliente.nombre} textoSeguir="Listo" alSeguir={alTerminar} />
      </div>
    );
  }

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (leido === null || leido <= 0 || cobro.problema) return;
        cobrar.mutate({ id: cobro.id, monto: leido, ...cobro.pago, recibido: cobro.pago.recibido ?? undefined, operacion: cobro.pago.operacion || undefined });
      }}
    >
      <Campo
        etiqueta="Monto a cobrar (S/)"
        name="monto"
        inputMode="decimal"
        value={monto}
        onChange={(e) => setMonto(e.currentTarget.value)}
        ayuda={`Saldo: ${formatearSoles(evento.saldo)}${evento.estado === "aprobado" ? ` · Adelanto: ${formatearSoles(evento.adelanto ?? 0)}` : ""}`}
        error={leido === null || leido <= 0 ? "Escribe un monto mayor a cero." : undefined}
      />
      <CamposCobro cobro={cobro} />
      {(cobro.problema ?? cobrar.error?.message) && <Aviso tono="error" titulo={cobro.problema ?? cobrar.error?.message ?? ""} />}
      <Boton type="submit" className="w-full" cargando={cobrar.isPending} disabled={leido === null || leido <= 0}>
        Cobrar {leido ? formatearSoles(leido) : ""}
      </Boton>
    </form>
  );
}

/** Cobro del adelanto o del saldo en el turno de caja de quien cobra (RF-EVE-07). */
export function CobrarEvento({ evento }: { evento: Evento }) {
  const [abierto, setAbierto] = useState(false);
  const [intento, setIntento] = useState(0);

  return (
    <Dialogo
      titulo="Cobrar evento"
      descripcion="Entra a tu turno de caja con su medio."
      abierto={abierto}
      alCambiarAbierto={(valor) => (setAbierto(valor), valor && setIntento((n) => n + 1))}
      disparador={
        <Boton>
          <Wallet />
          Cobrar
        </Boton>
      }
    >
      <ExigeTurno>{() => <FormularioCobro key={intento} evento={evento} alTerminar={() => setAbierto(false)} />}</ExigeTurno>
    </Dialogo>
  );
}

/** Cancelar libera los días y deja la devolución de la política pendiente en caja (RF-EVE-10). */
export function CancelarEvento({ evento }: { evento: Evento }) {
  const [abierto, setAbierto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [devolverTodo, setDevolverTodo] = useState(false);
  const cancelar = useCancelarEvento(evento.id);

  return (
    <Dialogo
      titulo="Cancelar evento"
      descripcion="Los días quedan libres y el cliente recibe un correo."
      abierto={abierto}
      alCambiarAbierto={(valor) => (setAbierto(valor), cancelar.reset())}
      disparador={
        <Boton variante="secundario">
          <Ban />
          Cancelar evento
        </Boton>
      }
    >
      {cancelar.data ? (
        <Aviso tono="info" titulo={cancelar.data.devolucion > 0 ? `Queda por devolver ${formatearSoles(cancelar.data.devolucion)}` : "Evento cancelado, sin devolución"}>
          {cancelar.data.devolucion > 0 ? "Caja la verá en sus devoluciones pendientes." : null}
        </Aviso>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            cancelar.mutate({ motivo, devolverTodo });
          }}
        >
          {evento.pagado > 0 && (
            <Aviso tono="info" titulo={`Pagado: ${formatearSoles(evento.pagado)}`}>
              Se devuelve todo si se cancela con la anticipación de la política; si no, solo lo pagado sobre el adelanto.
            </Aviso>
          )}
          <AreaTexto etiqueta="Motivo" name="motivo" rows={3} value={motivo} onChange={(e) => setMotivo(e.currentTarget.value)} />
          {evento.pagado > 0 && (
            <Casilla checked={devolverTodo} onChange={(e) => setDevolverTodo(e.currentTarget.checked)}>
              Devolver todo lo pagado
            </Casilla>
          )}
          {cancelar.error && <Aviso tono="error" titulo={cancelar.error.message} />}
          <Boton type="submit" variante="peligro" className="w-full" cargando={cancelar.isPending}>
            Sí, cancelar evento
          </Boton>
        </form>
      )}
    </Dialogo>
  );
}
