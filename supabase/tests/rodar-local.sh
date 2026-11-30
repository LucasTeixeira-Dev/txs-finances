#!/usr/bin/env bash
# Roda a migration e o teste de cálculos num PostgreSQL local (15+), sem Supabase.
# Uso: PGURL=postgresql://postgres@localhost:5432/postgres npm run test:db
set -euo pipefail
PGURL="${PGURL:-postgresql://postgres@localhost:5432/postgres}"
DB="txs_teste_$$"
psql "$PGURL" -q -c "create database $DB" >/dev/null
trap 'psql "$PGURL" -q -c "drop database if exists $DB" >/dev/null' EXIT
URL_TESTE="${PGURL%/*}/$DB"
psql "$URL_TESTE" -q -v ON_ERROR_STOP=1 -f supabase/tests/stub_supabase_local.sql
for m in supabase/migrations/*.sql; do psql "$URL_TESTE" -q -v ON_ERROR_STOP=1 -f "$m"; done
SAIDA=$(psql "$URL_TESTE" -At -f supabase/tests/0001_calculos.sql 2>&1 || true)
echo "$SAIDA"
if echo "$SAIDA" | grep -q "FALHOU"; then echo "❌ Algum cálculo falhou"; exit 1; fi
echo "✅ $(echo "$SAIDA" | grep -c '^ok ') verificações de cálculo passaram"
