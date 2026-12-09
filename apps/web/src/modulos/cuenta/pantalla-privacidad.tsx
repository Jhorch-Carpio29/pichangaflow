"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Download, ShieldCheck, Trash2 } from "lucide-react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Dialogo } from "@/components/ui/dialogo";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { ErrorConPendientes, useEliminarCuenta } from "./api";

const fecha = new Intl.DateTimeFormat("es-PE", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Lima" });

function EliminarCuenta() {
  const router = useRouter();
  const eliminar = useEliminarCuenta();
  const [abierto, setAbierto] = useState(false);

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const clave = String(new FormData(evento.currentTarget).get("clave") ?? "");
    eliminar.mutate(clave, { onSuccess: () => router.replace("/ingresar?cuenta=eliminada") });
  }

  const pendientes = eliminar.error instanceof ErrorConPendientes ? eliminar.error.pendientes : null;

  return (
    <Dialogo
      abierto={abierto}
      alCambiarAbierto={(valor) => {
        setAbierto(valor);
        if (!valor) eliminar.reset();
      }}
      titulo="Eliminar mi cuenta"
      descripcion="Borramos tus datos personales. Tus reservas pasadas quedan en los complejos como “Cliente eliminado”. No se puede deshacer."
      disparador={
        <Boton variante="peligro">
          <Trash2 />
          Eliminar mi cuenta
        </Boton>
      }
    >
      <form onSubmit={enviar} noValidate className="space-y-4">
        {pendientes ? (
          <Aviso tono="aviso" titulo={eliminar.error?.message ?? ""}>
            <ul className="mt-2 list-disc space-y-1 pl-4">
              {pendientes.map(({ complejo, detalle, inicio }) => (
                <li key={`${complejo}-${inicio}-${detalle}`}>
                  {detalle} · {complejo} · {fecha.format(new Date(inicio))}
                </li>
              ))}
            </ul>
          </Aviso>
        ) : (
          eliminar.error && <Aviso tono="error" titulo={eliminar.error.message} />
        )}
        <Campo etiqueta="Escribe tu contraseña para confirmar" name="clave" type="password" autoComplete="current-password" />
        <div className="flex justify-end gap-2">
          <Boton type="button" variante="secundario" onClick={() => setAbierto(false)}>
            Cancelar
          </Boton>
          <Boton type="submit" variante="peligro" cargando={eliminar.isPending}>
            Eliminar definitivamente
          </Boton>
        </div>
      </form>
    </Dialogo>
  );
}

/** "Privacidad" (RF-CLI-03, Ley 29733): descargar mis datos y eliminar mi cuenta. */
export function PantallaPrivacidad() {
  return (
    <div className="grid items-start gap-5 xl:grid-cols-2">
      <Tarjeta>
        <EncabezadoTarjeta titulo="Descargar mis datos" descripcion="Tu perfil y lo tuyo en cada complejo: reservas, pagos, eventos y avisos." />
        <CuerpoTarjeta className="space-y-4">
          <p className="flex items-start gap-2 text-sm text-texto-suave">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-marca" aria-hidden="true" />
            Es tu derecho de acceso según la Ley 29733 de Protección de Datos Personales.
          </p>
          <Boton comoHijo variante="secundario">
            <a href="/api/cuenta/mis-datos" download>
              <Download />
              Descargar (JSON)
            </a>
          </Boton>
        </CuerpoTarjeta>
      </Tarjeta>
      <Tarjeta>
        <EncabezadoTarjeta titulo="Eliminar mi cuenta" descripcion="Primero cancela tus reservas y eventos pendientes." />
        <CuerpoTarjeta>
          <EliminarCuenta />
        </CuerpoTarjeta>
      </Tarjeta>
    </div>
  );
}
