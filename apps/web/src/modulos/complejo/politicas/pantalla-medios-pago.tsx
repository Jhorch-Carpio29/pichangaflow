"use client";

import { useState, type FormEvent } from "react";
import { CreditCard, ImageUp, QrCode } from "lucide-react";
import { esquemaDatosMedioPago, MEDIOS_DE_PAGO, type MedioPago } from "@pichangaflow/shared";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Casilla } from "@/components/ui/casilla";
import { Esqueleto } from "@/components/ui/esqueleto";
import { Etiqueta } from "@/components/ui/etiqueta";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { BotonImagen } from "../boton-imagen";
import { useGuardarMedioPago, useMediosPago, useSubirQr } from "./api";

/** Yape o Plin: QR, número y titular. Solo se activa cuando están los tres. */
function TarjetaBilletera({ medio }: { medio: MedioPago }) {
  const nombre = MEDIOS_DE_PAGO[medio.tipo];
  const guardar = useGuardarMedioPago(medio.tipo);
  const subirQr = useSubirQr(medio.tipo);
  const [activo, setActivo] = useState(medio.activo);
  const [errores, setErrores] = useState<Record<string, string | undefined>>({});
  const error = guardar.error ?? subirQr.error;

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    guardar.reset();
    const resultado = esquemaDatosMedioPago.safeParse({ ...Object.fromEntries(new FormData(evento.currentTarget)), activo });

    if (!resultado.success) {
      setErrores(Object.fromEntries(resultado.error.issues.map(({ path, message }) => [String(path[0]), message])));
      return;
    }

    setErrores({});
    guardar.mutate(resultado.data);
  }

  return (
    <Tarjeta>
      <EncabezadoTarjeta
        titulo={nombre}
        descripcion={`El cliente escanea tu QR de ${nombre}, paga y sube la captura.`}
        acciones={<Etiqueta tono={medio.activo ? "exito" : "neutro"}>{medio.activo ? "Activo" : "Inactivo"}</Etiqueta>}
      />
      <CuerpoTarjeta>
        <form onSubmit={enviar} noValidate className="grid gap-5 sm:grid-cols-[10rem_1fr]">
          <div className="flex flex-col items-center gap-3">
            <div className="grid aspect-square w-40 place-items-center overflow-hidden rounded-control border border-borde bg-white">
              {medio.qrUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={medio.qrUrl} alt={`Código QR de ${nombre}`} className="size-full object-contain" />
              ) : (
                <QrCode className="size-12 text-texto-suave" aria-hidden="true" />
              )}
            </div>
            <BotonImagen alElegir={(archivo) => subirQr.mutate(archivo)} cargando={subirQr.isPending}>
              {!subirQr.isPending && <ImageUp />}
              {medio.qrUrl ? "Cambiar QR" : "Subir QR"}
            </BotonImagen>
          </div>

          <div className="space-y-4">
            {error && <Aviso tono="error" titulo={error.message} />}
            {guardar.isSuccess && <Aviso tono="exito" titulo={`${nombre} guardado`} />}
            <Campo
              etiqueta="Número de celular"
              name="numero"
              type="tel"
              inputMode="numeric"
              maxLength={9}
              defaultValue={medio.numero ?? ""}
              error={errores.numero}
            />
            <Campo etiqueta="Titular" name="titular" defaultValue={medio.titular ?? ""} maxLength={80} ayuda="Como aparece al pagar, para que el cliente confirme." error={errores.titular} />
            <Casilla checked={activo} onChange={(evento) => setActivo(evento.currentTarget.checked)}>
              Aceptar pagos con {nombre}
            </Casilla>
            <div className="flex justify-end">
              <Boton type="submit" cargando={guardar.isPending}>
                Guardar {nombre}
              </Boton>
            </div>
          </div>
        </form>
      </CuerpoTarjeta>
    </Tarjeta>
  );
}

/** "Medios de pago" (RF-CFG-10). */
export function PantallaMediosPago() {
  const { data: medios, error } = useMediosPago();

  if (error) return <Aviso tono="error" titulo={error.message} />;

  return (
    <div className="space-y-5">
      <p className="text-texto-suave">Elige cómo te pagan tus clientes. El cajero verifica cada pago antes de confirmar la reserva.</p>
      {!medios ? (
        <Esqueleto className="h-80" />
      ) : (
        <div className="grid items-start gap-5 xl:grid-cols-2">
          {medios
            .filter((medio) => medio.tipo !== "culqi")
            .map((medio) => (
              <TarjetaBilletera key={medio.tipo} medio={medio} />
            ))}
          <Tarjeta>
            <EncabezadoTarjeta titulo={MEDIOS_DE_PAGO.culqi} descripcion="Pago con tarjeta de crédito o débito." acciones={<Etiqueta tono="info">En la demo</Etiqueta>} />
            <CuerpoTarjeta className="flex items-start gap-3 text-sm text-texto-suave">
              <CreditCard className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
              <p>El pago con tarjeta se activará en la demo final. Por ahora tus clientes pagan con Yape o Plin.</p>
            </CuerpoTarjeta>
          </Tarjeta>
        </div>
      )}
    </div>
  );
}
