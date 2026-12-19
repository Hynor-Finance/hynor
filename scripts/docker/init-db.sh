#!/bin/sh
# Roda uma vez, quando o volume do banco é criado. A API recusa conectar como
# superusuário (o RLS não valeria): ela usa o papel `app`, dono do banco.
set -eu
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" <<SQL
CREATE ROLE app LOGIN PASSWORD '${APP_DB_PASSWORD}' NOSUPERUSER NOBYPASSRLS;
CREATE DATABASE hynor OWNER app;
SQL
