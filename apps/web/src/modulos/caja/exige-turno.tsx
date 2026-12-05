"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { LockOpen } from "lucide-react";
import type { TurnoCaja } from "@pichangaflow/shared";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Esqueleto } from "@/components/ui/esqueleto";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { Tarjeta } from "@/components/ui/tarjeta";
import { useTurnoActual } from "./api";

/** Cobrar, vender o anotar movimientos pide un turno de caja abierto: si no hay, lleva a abrirlo. */
export function ExigeTurno({ children }: { children: (turno: TurnoCaja) => ReactNode }) {
  const { data: turno, error, isPending } = useTurnoActual();

  if (error) return <Aviso tono="error" titulo={error.message} />;
  if (isPending) return <Esqueleto className="h-64" />;
  if (!turno) {
    return (
      <Tarjeta>
        <EstadoVacio
          icono={LockOpen}
          titulo="Primero abre tu turno de caja"
          descripcion="Todo lo que cobres o anotes queda en tu turno. Ábrelo con el efectivo con el que empiezas."
          accion={
            <Boton comoHijo>
              <Link href="/panel/turno">Abrir turno de caja</Link>
            </Boton>
          }
        />
      </Tarjeta>
    );
  }
  return children(turno);
}
