import { useId, type ComponentProps, type ReactNode } from "react";

type CasillaProps = Omit<ComponentProps<"input">, "type"> & {
  children: ReactNode;
  error?: string;
};

/** Casilla de verificación con su texto y mensaje de error. */
export function Casilla({ children, error, id, ...props }: CasillaProps) {
  const idGenerado = useId();
  const idCasilla = id ?? idGenerado;

  return (
    <div>
      <div className="flex items-start gap-2.5">
        <input
          id={idCasilla}
          type="checkbox"
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={error ? `${idCasilla}-error` : undefined}
          className="mt-0.5 size-4 shrink-0 accent-(--marca)"
          {...props}
        />
        <label htmlFor={idCasilla} className="text-sm text-texto">
          {children}
        </label>
      </div>
      {error && (
        <p id={`${idCasilla}-error`} className="mt-1.5 text-xs text-error">
          {error}
        </p>
      )}
    </div>
  );
}
