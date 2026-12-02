# Research: Personal, clientes y roles

## 1 · Dónde vale una sesión

- **Decision**: La sesión guarda el subdominio donde nació (`ambito`). Solo sirve en esa misma dirección.
- **Rationale**: La cookie ya es exclusiva de cada dirección. Guardarlo en la base impide reutilizar un token copiado en otro complejo.
- **Alternatives considered**: Cookie compartida en todo el dominio, descartada por ahora: se evaluará con el dominio real si se quiere un solo ingreso para todos los complejos.

## 2 · Cómo se calcula el rol

- **Decision**: En cada petición: Admin Global solo en `admin`. En un complejo, la membresía activa da el rol. Sin membresía, es cliente.
- **Rationale**: Desactivar una membresía tiene efecto inmediato, sin esperar a que venza la sesión.

## 3 · Enlaces de un solo uso

- **Decision**: Una tabla `token_acceso` con el hash del token, el tipo, la empresa, el vencimiento y la fecha de uso. Crear uno nuevo invalida los pendientes del mismo usuario y tipo.
- **Rationale**: Un solo mecanismo para invitación (7 días), confirmación (24 h) y recuperación (30 min).

## 4 · Correo

- **Decision**: Puerto `EnviadorCorreos`. En local, el adaptador escribe el enlace en la consola del back. Resend se conecta en el despliegue.
- **Rationale**: Resend necesita un dominio verificado para enviar a cualquier persona.

## 5 · Respuesta a correos inexistentes

- **Decision**: Registro y recuperación siempre responden igual. Si el correo ya existe en el registro, se le envía un aviso en vez de crear otra cuenta.
- **Rationale**: Evita descubrir qué correos tienen cuenta (FR-015).
