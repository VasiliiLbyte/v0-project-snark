#!/bin/sh
set -eu

psql --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  --set ON_ERROR_STOP=1 --set app_password="$POSTGRES_APP_PASSWORD" <<'SQL'
CREATE ROLE snark_portal LOGIN PASSWORD :'app_password';
ALTER DATABASE snark_portal OWNER TO snark_portal;
SQL
