"use client";

import { useState, type FormEvent } from "react";
import { Mail, MessageCircle, Printer } from "lucide-react";
import { esquemaComprobante, esquemaEnvioComprobante, formatearSoles, LEYENDA_COMPROBANTE, MEDIOS_CAJA, type Comprobante } from "@pichangaflow/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Dialogo } from "@/components/ui/dialogo";
import { Esqueleto } from "@/components/ui/esqueleto";
import { Tarjeta } from "@/components/ui/tarjeta";
import { pedirApi } from "@/lib/api";
import { cn } from "@/lib/cn";
import { fechaYHora } from "../montos";

type Formato = "ticket" | "a4";

const numeroImpreso = (numero: number) => String(numero).padStart(6, "0");

/** El mensaje que el cajero manda por WhatsApp con su propio teléfono (RF-NOT-05). */
function mensajeWhatsApp(comprobante: Comprobante) {
  const lineas = comprobante.detalle.map(({ descripcion, cantidad, precio }) => `• ${cantidad} × ${descripcion}: ${formatearSoles(cantidad * precio)}`).join("\n");
  return [
    `Hola${comprobante.clienteNombre ? `, ${comprobante.clienteNombre}` : ""}. Tu comprobante N.° ${numeroImpreso(comprobante.numero)} de ${comprobante.complejo.nombre}:`,
    lineas,
    `Total: ${formatearSoles(comprobante.total)} (${MEDIOS_CAJA[comprobante.medio]}).`,
    `${LEYENDA_COMPROBANTE}.`,
  ].join("\n");
}

function EnviarPorCorreo({ numero }: { numero: number }) {
  const [abierto, setAbierto] = useState(false);
  const [error, setError] = useState<string>();
  const enviar = useMutation({ mutationFn: (correo: string) => pedirApi(`/api/comprobantes/${numero}/enviar`, { metodo: "POST", cuerpo: { correo } }) });

  function alEnviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const datos = esquemaEnvioComprobante.safeParse({ correo: new FormData(evento.currentTarget).get("correo") });
    if (!datos.success) return setError(datos.error.issues[0]?.message);
    setError(undefined);
    enviar.mutate(datos.data.correo);
  }

  return (
    <Dialogo
      titulo="Enviar por correo"
      abierto={abierto}
      alCambiarAbierto={(valor) => (setAbierto(valor), setError(undefined), enviar.reset())}
      disparador={
        <Boton variante="secundario">
          <Mail />
          Correo
        </Boton>
      }
    >
      {enviar.isSuccess ? (
        <Aviso tono="exito" titulo="Comprobante enviado" />
      ) : (
        <form onSubmit={alEnviar} noValidate className="space-y-4">
          {(error ?? enviar.error?.message) && <Aviso tono="error" titulo={error ?? enviar.error?.message ?? ""} />}
          <Campo etiqueta="Correo del cliente" name="correo" type="email" autoComplete="off" />
          <Boton type="submit" className="w-full" cargando={enviar.isPending}>
            Enviar
          </Boton>
        </form>
      )}
    </Dialogo>
  );
}

/** El comprobante como se imprime: datos del complejo, cliente, detalle, total, medio, fecha y quién cobró (FR-009). */
function Hoja({ comprobante, formato }: { comprobante: Comprobante; formato: Formato }) {
  const { complejo } = comprobante;
  return (
    <Tarjeta
      className={cn("zona-impresion mx-auto space-y-4 p-6 text-sm text-texto", formato === "ticket" ? "max-w-sm font-mono" : "max-w-2xl")}
      data-formato={formato}
      aria-label={`Comprobante N.° ${numeroImpreso(comprobante.numero)}`}
    >
      <header className="space-y-0.5 text-center">
        <p className="text-base font-semibold">{complejo.nombre}</p>
        {complejo.direccion && <p className="text-texto-suave">{complejo.direccion}</p>}
        {complejo.telefono && <p className="text-texto-suave">Tel. {complejo.telefono}</p>}
      </header>
      <div className="border-y border-dashed border-borde-fuerte py-2 text-center">
        <p className="font-semibold">COMPROBANTE INTERNO</p>
        <p className="tabular-nums">N.° {numeroImpreso(comprobante.numero)}</p>
      </div>
      <dl className="space-y-0.5">
        <div className="flex justify-between gap-3">
          <dt className="text-texto-suave">Fecha</dt>
          <dd className="tabular-nums">{fechaYHora(comprobante.emitidoEn)}</dd>
        </div>
        {comprobante.clienteNombre && (
          <div className="flex justify-between gap-3">
            <dt className="text-texto-suave">Cliente</dt>
            <dd className="text-right">{comprobante.clienteNombre}</dd>
          </div>
        )}
        {comprobante.documento && (
          <div className="flex justify-between gap-3">
            <dt className="text-texto-suave">{comprobante.documento.tipo.toUpperCase()}</dt>
            <dd className="tabular-nums">{comprobante.documento.numero}</dd>
          </div>
        )}
      </dl>
      <table className="w-full border-y border-dashed border-borde-fuerte">
        <caption className="sr-only">Detalle</caption>
        <thead>
          <tr className="text-left text-texto-suave">
            <th scope="col" className="py-1 font-medium">
              Detalle
            </th>
            <th scope="col" className="py-1 text-right font-medium">
              Importe
            </th>
          </tr>
        </thead>
        <tbody>
          {comprobante.detalle.map((linea, indice) => (
            <tr key={indice} className="align-top">
              <td className="py-1 pr-3">
                {linea.cantidad} × {linea.descripcion}
              </td>
              <td className="py-1 text-right tabular-nums">{formatearSoles(linea.cantidad * linea.precio)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl className="space-y-0.5">
        <div className="flex justify-between gap-3 text-base font-semibold">
          <dt>Total</dt>
          <dd className="tabular-nums">{formatearSoles(comprobante.total)}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-texto-suave">Pagado con</dt>
          <dd>{MEDIOS_CAJA[comprobante.medio]}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-texto-suave">Atendió</dt>
          <dd>{comprobante.emitidoPor}</dd>
        </div>
      </dl>
      <p className="border-t border-dashed border-borde-fuerte pt-2 text-center text-xs font-medium">{LEYENDA_COMPROBANTE}</p>
    </Tarjeta>
  );
}

/** El comprobante para imprimir (ticket o A4), enviar por correo o compartir por WhatsApp (FR-010). */
export function PantallaComprobante({ numero }: { numero: number }) {
  const [formato, setFormato] = useState<Formato>("ticket");
  const { data: comprobante, error } = useQuery({
    queryKey: ["comprobante", numero],
    queryFn: () => pedirApi(`/api/comprobantes/${numero}`, { esquema: esquemaComprobante }),
  });

  function imprimir(elegido: Formato) {
    setFormato(elegido);
    // Espera a que se pinte el formato elegido antes de abrir la impresión.
    requestAnimationFrame(() => requestAnimationFrame(() => window.print()));
  }

  if (error) return <Aviso tono="error" titulo={error.message} />;
  if (!comprobante) return <Esqueleto className="mx-auto h-96 max-w-sm" />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-center gap-2">
        <Boton onClick={() => imprimir("ticket")}>
          <Printer />
          Imprimir ticket
        </Boton>
        <Boton variante="secundario" onClick={() => imprimir("a4")}>
          <Printer />
          Imprimir A4
        </Boton>
        <EnviarPorCorreo numero={numero} />
        {comprobante.clienteCelular && (
          <Boton comoHijo variante="secundario">
            <a href={`https://wa.me/51${comprobante.clienteCelular}?text=${encodeURIComponent(mensajeWhatsApp(comprobante))}`} target="_blank" rel="noreferrer">
              <MessageCircle />
              WhatsApp
            </a>
          </Boton>
        )}
      </div>
      <Hoja comprobante={comprobante} formato={formato} />
    </div>
  );
}
