# Research: Dashboard y reportes

## 1. ¿De dónde sale un "ingreso"?

- **Decision**: ingreso = `movimiento_caja` de tipo `reserva`, `diferencia`, `venta`, `evento`, `cochera`, `devolucion` y `anulacion` (ya vienen con su signo), sumados por `creado_en`, más los `pago` confirmados de reservas `web` (Yape, Plin o Culqi), sumados por `verificado_en`. Los movimientos `ingreso` y `egreso` son ajustes de efectivo del turno y no cuentan.
- **Rationale**: lo cobrado en mostrador ya entra a caja con su movimiento; los pagos en línea van directo a la cuenta del complejo y solo quedan en `pago`. Contar `pago` solo de reservas web evita duplicar lo cobrado en mostrador.
- **Alternatives considered**: sumar solo `pago` (no ve tienda, eventos ni cochera); crear una tabla de ingresos (duplica datos y puede desalinearse).

## 2. Origen para el desglose

- **Decision**: reservas = `reserva` + `diferencia` + pagos web; tienda = `venta` + `anulacion`; eventos = `evento`; cochera = `cochera`; devoluciones = `devolucion` (se restan y se muestran aparte).
- **Rationale**: es como lo entiende el admin y cuadra con los turnos de caja.

## 3. Agregar en la base o en el Worker

- **Decision**: agregar en PostgreSQL con `date_trunc(periodo, x at time zone 'America/Lima')` y `generate_series` para los periodos en cero. Índices por fecha en la migración 7.
- **Rationale**: el Worker recibe como mucho 366 filas; menos red y CPU. Una empresa con 100 000 ventas en un año se resume en milisegundos con índice por fecha.
- **Alternatives considered**: tablas de resumen diario o vistas materializadas (más rápidas, pero agregan escrituras en cada cobro y riesgo de desalinearse; se dejan para después si la prueba de carga lo pide); traer filas al Worker (lento y costoso).

## 4. Ocupación

- **Decision**: horas abiertas = horario de la cancha por día de la semana (tarifas) menos feriados y bloqueos; horas reservadas = intersección de reservas activas (`separada`, `por_verificar`, `pagada`, incluidas las de origen `evento`) con ese día. El cálculo de horas abiertas por día reutiliza las reglas del dominio de la 005/006 en el Worker (pocos datos: canchas × días); las horas reservadas por cancha, día y hora se agregan en la base.
- **Rationale**: las reglas de horario ya están en el dominio; no se reescriben en SQL.

## 5. Gráficos

- **Decision**: componentes propios en SVG: barras (con eje, etiquetas y `title` por barra) y mapa de calor (tabla accesible con color de fondo y valor). Cada gráfico tiene su tabla de datos al lado o debajo.
- **Rationale**: cero KB extra de librerías y accesibilidad controlada (axe).
- **Alternatives considered**: Recharts o Chart.js (≈ 50–100 KB; Canvas no es accesible).

## 6. CSV y PDF

- **Decision**: CSV en el navegador con BOM UTF-8, separador coma, comillas dobles escapadas y montos con punto decimal. Impresión con `window.print()` y estilos `@media print` que ocultan menú y botones y muestran encabezado con complejo, rango y filtros.
- **Rationale**: sin rutas extra ni carga en el servidor; Excel en español abre bien con BOM.

## 7. Dashboard en vivo

- **Decision**: React Query con `useRecargarConAvisos` para los tipos `reserva`, `pagos`, `caja`, `eventos`, `cochera`, `stock` y `disponibilidad`, con un límite de una recarga por segundo.
- **Rationale**: los avisos ya existen y no llevan datos personales; agrupar recargas evita golpear la base en horas punta.

## 8. Auditoría faltante

- **Decision**: agregar inserciones en `auditoria` para `pago.confirmar`, `pago.rechazar`, `reserva.cancelar`, `reserva.reprogramar`, `tarifa.editar`, `politica.editar`, `bloqueo.crear`, `bloqueo.eliminar` y `caja.cerrar`, dentro de la misma transacción de cada acción. Los cambios de personal viven en la base de control (`auditoria_global` o membresías) y se muestran si existen; si no, quedan para el panel global.
- **Rationale**: RF-REP-06 pide ver quién confirmó, rechazó, anuló o cambió precios. El texto de cada acción ("Confirmó un pago") sale de un diccionario en el dominio.

## 9. Clientes frecuentes

- **Decision**: agrupar reservas por `coalesce(usuario_id, cliente_mostrador_id)`; nombre y contacto de la reserva más reciente; DNI de `cliente_mostrador` cuando existe; inasistencias = estado `no_se_presento`; última visita = máximo inicio de una reserva `pagada` ya pasada. Orden y búsqueda en SQL, páginas de 50.
