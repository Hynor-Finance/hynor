-- Só desenvolvimento. Roda uma vez, quando o volume é criado.
CREATE ROLE app LOGIN PASSWORD 'app-dev' NOSUPERUSER NOBYPASSRLS;
CREATE DATABASE hynor OWNER app;
