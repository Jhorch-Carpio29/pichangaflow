"use client";

import Link from "next/link";
import { useState } from "react";
import { Bell, BellOff, CheckCheck } from "lucide-react";
import { Popover } from "radix-ui";
import { MAXIMO_SIN_LEER, type Aviso } from "@pichangaflow/shared";
import { Boton } from "@/components/ui/boton";
import { Esqueleto } from "@/components/ui/esqueleto";
import { cn } from "@/lib/cn";
import { useAvisos, useMarcarLeido, useMarcarTodo, useSinLeer } from "./api";

const hace = new Intl.RelativeTimeFormat("es-PE", { numeric: "auto" });

/** "hace 5 minutos", "ayer"… */
function cuandoFue(fecha: string): string {
  const minutos = Math.round((new Date(fecha).getTime() - Date.now()) / 60_000);
  if (minutos > -60) return hace.format(minutos, "minute");
  if (minutos > -60 * 24) return hace.format(Math.round(minutos / 60), "hour");
  return hace.format(Math.round(minutos / (60 * 24)), "day");
}

function FilaAviso({ aviso, alAbrir }: { aviso: Aviso; alAbrir: () => void }) {
  const marcar = useMarcarLeido();
  return (
    <li>
      <Link
        href={aviso.enlace}
        onClick={() => {
          if (!aviso.leido) marcar.mutate(aviso.id);
          alAbrir();
        }}
        className={cn("flex gap-3 rounded-md px-3 py-2.5 text-sm outline-none hover:bg-marca-suave focus-visible:bg-marca-suave", !aviso.leido && "bg-marca-suave/40")}
      >
        <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", aviso.leido ? "bg-transparent" : "bg-marca")} aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className={cn("block text-texto", !aviso.leido && "font-medium")}>{aviso.texto}</span>
          <span className="mt-0.5 block text-xs text-texto-suave">
            {cuandoFue(aviso.creadoEn)}
            {!aviso.leido && <span className="sr-only"> · sin leer</span>}
          </span>
        </span>
      </Link>
    </li>
  );
}

/** La campana de la barra superior (RF-NOT-03): contador en vivo y la lista al abrirla. */
export function Campana() {
  const [abierta, setAbierta] = useState(false);
  const { data: contador } = useSinLeer();
  const avisos = useAvisos(abierta);
  const marcarTodo = useMarcarTodo();
  const total = contador?.total ?? 0;
  const lista = avisos.data?.pages.flatMap(({ avisos }) => avisos) ?? [];
  const etiqueta = total >= MAXIMO_SIN_LEER ? "99+" : String(total);

  return (
    <Popover.Root open={abierta} onOpenChange={setAbierta}>
      <Popover.Trigger asChild>
        <Boton variante="fantasma" tamano="icono" className="relative" aria-label={total > 0 ? `Avisos: ${etiqueta} sin leer` : "Avisos"} title="Avisos">
          <Bell />
          {total > 0 && (
            <span className="absolute -top-0.5 -right-0.5 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-error px-1 text-[0.65rem] leading-none font-semibold text-white" aria-hidden="true">
              {etiqueta}
            </span>
          )}
        </Boton>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={8} className="z-50 flex max-h-[min(32rem,80dvh)] w-[min(24rem,calc(100vw-1rem))] flex-col rounded-control border border-borde bg-superficie shadow-elevada">
          <header className="flex items-center justify-between gap-2 border-b border-borde px-4 py-3">
            <h2 className="text-sm font-semibold text-texto">Avisos</h2>
            <Boton variante="fantasma" tamano="sm" disabled={total === 0} cargando={marcarTodo.isPending} onClick={() => marcarTodo.mutate()}>
              {!marcarTodo.isPending && <CheckCheck />}
              Marcar todo como leído
            </Boton>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
            {avisos.isPending ? (
              <div className="space-y-2 p-2">
                <Esqueleto className="h-12" />
                <Esqueleto className="h-12" />
              </div>
            ) : avisos.error ? (
              <p className="p-4 text-sm text-error">{avisos.error.message}</p>
            ) : lista.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-6 py-10 text-center text-sm text-texto-suave">
                <BellOff className="size-6" aria-hidden="true" />
                No tienes avisos por ahora.
              </div>
            ) : (
              <ul className="space-y-0.5">
                {lista.map((aviso) => (
                  <FilaAviso key={aviso.id} aviso={aviso} alAbrir={() => setAbierta(false)} />
                ))}
              </ul>
            )}
          </div>
          {avisos.hasNextPage && (
            <footer className="border-t border-borde p-2">
              <Boton variante="fantasma" className="w-full" cargando={avisos.isFetchingNextPage} onClick={() => void avisos.fetchNextPage()}>
                Ver más
              </Boton>
            </footer>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
