"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ReceiptText } from "lucide-react";
import { esquemaDocumentoComprobante } from "@pichangaflow/shared";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { CampoDni, CampoRuc } from "@/modulos/externos/campos-documento";
import { Segmentado } from "@/components/ui/segmentado";
import { useEmitirComprobante } from "../mostrador/api";

type EmitirComprobanteProps = {
  /** El cobro que se comprueba: una reserva, una venta o un pago de evento. */
  cobro: { reservaId: string } | { ventaId: string } | { pagoEventoId: string };
  /** Para llenar el DNI si el cliente ya se conoce. */
  dni?: string;
  nombre?: string;
  textoSeguir: string;
  alSeguir: () => void;
};

/** Emite el comprobante interno (FR-009), con DNI o RUC si el cliente lo pide, y abre su hoja. */
export function EmitirComprobante({ cobro, dni = "", nombre = "", textoSeguir, alSeguir }: EmitirComprobanteProps) {
  const router = useRouter();
  const emitir = useEmitirComprobante();
  const [tipo, setTipo] = useState<"ninguno" | "dni" | "ruc">("ninguno");
  const [error, setError] = useState<string>();

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const formulario = new FormData(evento.currentTarget);
    const documento = tipo === "ninguno" ? null : esquemaDocumentoComprobante.safeParse({ tipo, numero: formulario.get("numero"), nombre: formulario.get("nombre") });
    if (documento && !documento.success) return setError(documento.error.issues[0]?.message);
    setError(undefined);
    emitir.mutate({ ...cobro, documento: documento?.data ?? null }, { onSuccess: ({ numero }) => router.push(`/panel/turno/comprobantes/${numero}`) });
  }

  return (
    <form onSubmit={enviar} noValidate className="space-y-3 border-t border-borde pt-4">
      <Segmentado
        etiqueta="Comprobante interno: ¿con documento?"
        nombre="documento"
        valor={tipo}
        alCambiar={setTipo}
        opciones={[
          { valor: "ninguno", nombre: "Sin documento" },
          { valor: "dni", nombre: "DNI" },
          { valor: "ruc", nombre: "RUC" },
        ]}
      />
      {tipo !== "ninguno" && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {tipo === "dni" ? <CampoDni key="dni" name="numero" defaultValue={dni} rellenar={(persona) => ({ nombre: persona.nombreCompleto })} /> : <CampoRuc key="ruc" name="numero" rellenar={(empresa) => ({ nombre: empresa.razonSocial })} />}
          <Campo key={tipo} etiqueta={tipo === "dni" ? "Nombre" : "Razón social"} name="nombre" defaultValue={tipo === "dni" ? nombre : ""} />
        </div>
      )}
      {(error ?? emitir.error?.message) && <Aviso tono="error" titulo={error ?? emitir.error?.message ?? ""} />}
      <div className="flex flex-wrap gap-2">
        <Boton type="submit" cargando={emitir.isPending}>
          <ReceiptText />
          Emitir comprobante
        </Boton>
        <Boton type="button" variante="secundario" onClick={alSeguir}>
          {textoSeguir}
        </Boton>
      </div>
    </form>
  );
}
