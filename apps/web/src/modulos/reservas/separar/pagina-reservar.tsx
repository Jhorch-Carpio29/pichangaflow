"use client";

import { Suspense, useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { esquemaNuevaReserva } from "@pichangaflow/shared";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Esqueleto } from "@/components/ui/esqueleto";
import { ErrorApi } from "@/lib/api";
import { useSesion } from "@/modulos/acceso/api";
import { AccesoDelComplejo } from "@/modulos/complejo/acceso-del-complejo";
import { useSepararReserva } from "../api";

/**
 * El pedido que llega desde la disponibilidad: `?cancha=&inicio=&turnos=`. Se lee con Next y no con
 * `window.location`: al volver de ingresar, la página se arma antes de que cambie la dirección.
 */
function usePedidoDeLaDireccion() {
  const parametros = useSearchParams();
  return useMemo(() => {
    const pedido = esquemaNuevaReserva.safeParse({ canchaId: parametros.get("cancha"), inicio: parametros.get("inicio"), turnos: parametros.get("turnos") });
    return pedido.success ? pedido.data : null;
  }, [parametros]);
}

function VolverALaDisponibilidad({ texto = "Elegir otro turno" }: { texto?: string }) {
  return (
    <Boton comoHijo variante="secundario" className="mt-3">
      <Link href="/">{texto}</Link>
    </Boton>
  );
}

/**
 * Separa el turno elegido (RF-RES-04). Sin sesión, manda a ingresar y vuelve aquí mismo;
 * con todo en orden, separa una sola vez y lleva a la página de pago.
 */
function Separando() {
  const router = useRouter();
  const sesion = useSesion();
  const separar = useSepararReserva();
  const yaPidio = useRef(false);
  const pedido = usePedidoDeLaDireccion();

  const sinSesion = sesion.error instanceof ErrorApi && sesion.error.estado === 401;
  const usuario = sesion.data;
  const puedeSeparar = Boolean(pedido && usuario?.rol === "cliente" && usuario.correoConfirmado);

  useEffect(() => {
    if (sinSesion) router.replace(`/ingresar?volver=${encodeURIComponent(window.location.pathname + window.location.search)}`);
  }, [sinSesion, router]);

  useEffect(() => {
    if (!puedeSeparar || !pedido || yaPidio.current) return;
    yaPidio.current = true;
    separar.mutate(pedido, { onSuccess: (reserva) => router.replace(`/cuenta/reservas/${reserva.id}`) });
  }, [puedeSeparar, pedido, separar, router]);

  if (!pedido) {
    return (
      <Aviso tono="error" titulo="No encontramos el turno elegido">
        Vuelve a la disponibilidad y elige uno.
        <VolverALaDisponibilidad />
      </Aviso>
    );
  }

  if (sesion.error && !sinSesion) return <Aviso tono="error" titulo={sesion.error.message} />;

  if (usuario && usuario.rol !== "cliente") {
    return (
      <Aviso tono="info" titulo="Las reservas en línea son para clientes">
        Ingresaste como parte del equipo del complejo. Para separar un turno, usa una cuenta de cliente.
        <VolverALaDisponibilidad texto="Volver al complejo" />
      </Aviso>
    );
  }

  if (usuario && !usuario.correoConfirmado) {
    return (
      <Aviso tono="aviso" titulo="Confirma tu correo para reservar">
        Te enviamos un enlace al registrarte. Ábrelo y vuelve a elegir tu turno.
        <VolverALaDisponibilidad texto="Volver al complejo" />
      </Aviso>
    );
  }

  if (separar.error) {
    return (
      <Aviso tono="error" titulo={separar.error.message}>
        <VolverALaDisponibilidad />
      </Aviso>
    );
  }

  return (
    <div className="space-y-3" aria-busy="true">
      <p className="text-sm text-texto-suave">Estamos apartando el turno para ti…</p>
      <Esqueleto className="h-10" />
    </div>
  );
}

export function PaginaReservar() {
  return (
    <AccesoDelComplejo titulo="Separando tu turno" descripcion="Un momento: lo guardamos a tu nombre en {complejo}.">
      <Suspense fallback={<Esqueleto className="h-10" />}>
        <Separando />
      </Suspense>
    </AccesoDelComplejo>
  );
}
