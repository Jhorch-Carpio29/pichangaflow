#!/usr/bin/env bash
# Respaldo diario (feature 017). Copia la base de control y la de cada empresa en ./respaldo/,
# restaura cada copia en una base pfprueba_ del Postgres temporal y comprueba que quedó igual.
# Neon solo se lee. Variables: DATABASE_URL (Neon) y PRUEBA_URL (Postgres temporal, sin base).
set -euo pipefail

# Herramientas de Postgres 17 (la versión de Neon) sin instalar nada en el equipo.
pg() { docker run --rm --network host -v "$PWD/respaldo:/respaldo" postgres:17 "$@"; }

# La cadena de cada base es la misma de la de control, cambiando solo el nombre de la base.
sin_parametros="${DATABASE_URL%%\?*}"
parametros="${DATABASE_URL#"$sin_parametros"}"
servidor="${sin_parametros%/*}"
control="${sin_parametros##*/}"
cadena_de() { echo "$servidor/$1$parametros"; }

# Número de tablas y filas de la tabla principal, para comparar el original con la copia.
huella() { pg psql "$1" -At -c "select (select count(*) from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE') || ' ' || (select count(*) from $2)"; }

mkdir -p respaldo
pg psql "$PRUEBA_URL/postgres" -qc "create role pf_empresa nologin" 2> /dev/null || true

mapfile -t empresas < <(pg psql "$DATABASE_URL" -At -c "select nombre_base from empresa where estado in ('activa', 'suspendida') order by nombre_base")

for base in "$control" "${empresas[@]}"; do
  tabla=$([ "$base" = "$control" ] && echo empresa || echo reserva)
  read -r tablas filas < <(huella "$(cadena_de "$base")" "$tabla")

  pg pg_dump "$(cadena_de "$base")" --format=custom --no-owner --no-acl --file "/respaldo/$base.dump"

  prueba="pfprueba_$base"
  pg psql "$PRUEBA_URL/postgres" -qc "drop database if exists $prueba" -c "create database $prueba"
  pg pg_restore --no-owner --no-acl --exit-on-error --dbname "$PRUEBA_URL/$prueba" "/respaldo/$base.dump"
  read -r tablas_copia filas_copia < <(huella "$PRUEBA_URL/$prueba" "$tabla")

  # Las filas pueden crecer entre el conteo y la copia, nunca bajar.
  if [ "$tablas_copia" != "$tablas" ] || [ "$filas_copia" -lt "$filas" ]; then
    echo "::error::$base no se restauró igual: $tablas_copia/$tablas tablas, $filas_copia/$filas filas en $tabla"
    exit 1
  fi
  echo "$base: $tablas tablas y $filas_copia filas en $tabla, restaurada bien"
done
