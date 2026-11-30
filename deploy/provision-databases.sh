#!/bin/sh
set -eu
export PGHOST=postgres PGUSER=postgres PGPASSWORD="$POSTGRES_PASSWORD"
for service in AUTH CATALOG INVENTORY MEDIA NOTIFICATION PAYMENT RECOMMENDATION RENTAL REVIEW ANALYTICS INTEGRITY; do
    # Names are from a fixed allowlist, and values enter SQL through psql quoting.
    user=$(printf '%s' "$service" | tr '[:upper:]' '[:lower:]')
    password=$(printenv "${service}_DB_PASSWORD")
    psql --no-psqlrc --set=ON_ERROR_STOP=1 --dbname=postgres --set=db_user="$user" --set=db_password="$password" <<'SQL'
SELECT format('CREATE ROLE %I LOGIN PASSWORD %L', :'db_user', :'db_password')
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = :'db_user') \gexec
SELECT format('CREATE DATABASE %I OWNER %I', :'db_user', :'db_user')
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = :'db_user') \gexec
SELECT format('REVOKE ALL ON DATABASE %I FROM PUBLIC', :'db_user') \gexec
SQL
done
