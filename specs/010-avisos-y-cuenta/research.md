# Research: Avisos y cuenta del cliente

## 1. Dónde guardar los avisos

- **Decisión**: en la base de cada empresa. El caso de uso crea el aviso justo después de que el hecho quedó guardado (pago subido, cancelación, solicitud, stock), en su propia escritura, y luego avisa en vivo. Si falla, se registra el error y la operación sigue (FR-013), igual que los correos.
- **Por qué**: queda aislado por RLS; borrar 90 días es local a cada empresa; ningún repositorio de dinero se toca para avisar.
- **Alternativas**:
  - En la misma transacción del hecho: obliga a que cada repositorio arme textos, y un aviso fallido deshace un cobro.
  - En la base de control: mezclaría datos de empresas.
  - Solo en vivo, sin guardar: se pierde lo que llega con la pantalla cerrada.

## 2. A quién va cada aviso y cómo se cuenta lo leído

- **Decisión**: `para_usuario` (una persona) o `para_rol` (`caja` lo ven cajero y admin; `admin` solo el admin). Lectura por persona: `aviso_marca.leido_hasta` para "marcar todo" y `aviso_lectura` para cada aviso abierto.
- **Por qué**: un aviso de rol no se copia por persona (no crece con el personal), y "marcar todo" es una sola fila. El contador se corta en 100 ("99+").
- **Alternativa**: una fila por destinatario. Se descartó porque crece con el personal y obliga a saber quién es cajero en el momento del hecho.

## 3. Aviso en vivo sin inundar la sala

- **Decisión**: el mensaje en vivo `{ tipo: "avisos", para: "caja" | "admin" | <usuarioId> }` llega a la sala de la empresa. Cada navegador compara `para` con su rol o su id y solo entonces pide el contador.
- **Por qué**: con mil clientes conectados, un aviso para caja solo dispara pedidos en las pantallas de caja. El id del usuario no es un dato personal, y el mensaje no lleva texto.
- **Alternativa**: etiquetar conexiones en el Durable Object. Es más eficiente en envíos, pero obliga a autenticar la conexión WebSocket. Se deja para la prueba de carga si hace falta.

## 4. Historial sin consultar todas las empresas

- **Decisión**: la tabla `cliente_empresa (usuario_id, empresa_id, reservo_en, favorito)` en la base de control.
  - Se registra con `on conflict do nothing` al separar una reserva web o pedir un evento. Un candado en Redis de 1 día evita repetir la escritura.
  - El historial pide a cada empresa de la lista (en paralelo, máximo 5 a la vez) hasta 20 filas antes del cursor (`inicio`, `id`), las mezcla y devuelve 20.
- **Llenado inicial**: `scripts/migrar.ts`, después de migrar cada empresa, inserta los `usuario_id` de sus reservas y eventos que existan en `usuario`. Es idempotente.
- **Por qué**: cada pedido toca solo las empresas del cliente (normalmente 1 a 3).
- **Alternativa**: una copia del historial en la base de control. Se descartó porque duplica datos de dinero y hay que mantenerlos sincronizados.

## 5. Recordatorio una sola vez

- **Decisión**:

  ```sql
  update reserva
  set recordatorio_para = lower(rango)
  where estado = 'pagada'
    and cliente_correo is not null
    and lower(rango) between now() + 15 min and now() + 2 h
    and recordatorio_para is distinct from lower(rango)
  returning ...
  ```

  Correr esa sentencia por empresa en la tarea de cada minuto, y enviar el correo y crear el aviso con lo devuelto.
- **Por qué**: la marca y la selección son atómicas: dos ejecuciones a la vez no duplican. Si la reserva se reprograma, `lower(rango)` cambia y vuelve a recordarse.
- **Riesgo**: si el correo falla después de marcar, no se reintenta. Se acepta: queda el aviso en la campana y el error en el registro.

## 6. Eliminar la cuenta

- **Decisión**: inmediata.
  1. Validar la contraseña, que no tenga membresías activas y que no tenga reservas (separada, por verificar o pagada) ni eventos (solicitado, aprobado o confirmado) a futuro.
  2. En cada empresa de `cliente_empresa`: reemplazar en `reserva`, `evento` y `comprobante` el nombre por "Cliente eliminado" y borrar correo, celular y documento; borrar sus avisos personales.
  3. Al final, en la base de control: correo `eliminado-<id>@pichangaflow.invalid`, nombre "Cliente eliminado", sin DNI, celular ni clave, y `eliminado_en`. Borrar sesiones, tokens y `cliente_empresa`.
- **Por qué**: si una empresa falla, la cuenta sigue viva y se puede reintentar; los montos y estados no cambian (SC-005).
- **Alternativa**: marcar y borrar en 30 días. Es más complejo y no aporta.

## 7. Cambio de correo

- **Decisión**: un `token_acceso` de tipo `cambio_correo` con `dato` = correo nuevo, que vence en 24 horas. Al pedir uno nuevo se anulan los anteriores. Al confirmarlo, se vuelve a comprobar que el correo siga libre, se cambia, queda confirmado y se cierran las demás sesiones.

## 8. Stock bajo

- **Decisión**: avisar solo cuando una venta o un ajuste cruza el mínimo hacia abajo (`antes > minimo` y `despues <= minimo`), dentro de la misma transacción.
