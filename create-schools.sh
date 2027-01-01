#!/data/data/com.termux/files/usr/bin/bash
set -e

API="https://api.supabase.com/v1/projects/$PROJECT_REF/database/query"
AUTH="Authorization: Bearer $SUPABASE_ACCESS_TOKEN"
CT="Content-Type: application/json"

echo "=== 1. Kuunda shule 2 ==="
curl -s -X POST "$API" -H "$AUTH" -H "$CT" -d '{"query": "INSERT INTO schools (id, name, slug, status, registration_type, owner_user_id, created_at, updated_at) VALUES ('\''aaaaaaaa-0001-0000-0000-000000000001'\'', '\''JITENGENI-SECONDARY SECONDARY'\'', '\''jitengeni-secondary'\'', '\''trial'\'', '\''group'\'', '\''b86f0150-6327-4a8a-83de-fd74455fdb89'\'', now(), now()), ('\''aaaaaaaa-0002-0000-0000-000000000002'\'', '\''JITENGENI-ADVANCED ADVANCED'\'', '\''jitengeni-advanced'\'', '\''trial'\'', '\''group'\'', '\''b86f0150-6327-4a8a-83de-fd74455fdb89'\'', now(), now()) RETURNING id, name, slug;"}'
echo ""

echo "=== 2. Kuunda branches 2 ==="
curl -s -X POST "$API" -H "$AUTH" -H "$CT" -d '{"query": "INSERT INTO branches (id, school_id, name, created_at, updated_at) VALUES ('\''bbbbbbbb-0001-0000-0000-000000000001'\'', '\''aaaaaaaa-0001-0000-0000-000000000001'\'', '\''Jitengeni-secondary Secondary'\'', now(), now()), ('\''bbbbbbbb-0002-0000-0000-000000000002'\'', '\''aaaaaaaa-0002-0000-0000-000000000002'\'', '\''Jitengeni-advanced Advanced'\'', now(), now()) RETURNING id, name, school_id;"}'
echo ""

echo "=== 3. Angalia ==="
curl -s -X POST "$API" -H "$AUTH" -H "$CT" -d '{"query": "SELECT id, name, slug, status FROM schools ORDER BY created_at;"}'
echo ""
curl -s -X POST "$API" -H "$AUTH" -H "$CT" -d '{"query": "SELECT id, school_id, name FROM branches ORDER BY created_at;"}'
echo ""
