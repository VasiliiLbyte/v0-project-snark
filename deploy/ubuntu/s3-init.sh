#!/bin/sh
set -eu

[ "$RUSTFS_ACCESS_KEY" != "$S3_ACCESS_KEY_ID" ] || {
  echo "Use a separate S3 identity for the portal" >&2
  exit 1
}

RC_CONFIG_DIR=$(mktemp -d)
export RC_CONFIG_DIR
trap 'rm -rf "$RC_CONFIG_DIR"' EXIT

rc alias set admin http://rustfs:9000 "$RUSTFS_ACCESS_KEY" "$RUSTFS_SECRET_KEY" \
  --region us-east-1 --bucket-lookup path >/dev/null
rc bucket create "admin/$S3_BUCKET" --ignore-existing
rc bucket public-access-block set "admin/$S3_BUCKET" - <<'JSON'
{
  "block_public_acls": true,
  "block_public_policy": true,
  "ignore_public_acls": true,
  "restrict_public_buckets": true
}
JSON

cat > "$RC_CONFIG_DIR/lifecycle.json" <<'JSON'
{
  "rules": [
    {"id":"shop-remarks-staging","status":"Enabled","prefix":"shop-remarks/staging/","expiration":{"days":1}},
    {"id":"portal-feedback-staging","status":"Enabled","prefix":"portal-feedback/staging/","expiration":{"days":1}},
    {"id":"design-tasks-staging","status":"Enabled","prefix":"design-tasks/staging/","expiration":{"days":1}}
  ]
}
JSON
rc bucket lifecycle rule import "admin/$S3_BUCKET" "$RC_CONFIG_DIR/lifecycle.json"

jq -n --arg bucket "$S3_BUCKET" '{
  Version:"2012-10-17", Statement:[
    {Effect:"Allow", Action:["s3:ListBucket","s3:GetBucketLocation"], Resource:["arn:aws:s3:::"+$bucket]},
    {Effect:"Allow", Action:["s3:GetObject","s3:PutObject","s3:DeleteObject"], Resource:["arn:aws:s3:::"+$bucket+"/*"]}
  ]
}' > "$RC_CONFIG_DIR/portal-policy.json"

policy="snark-$S3_BUCKET"
rc admin policy create admin/ "$policy" "$RC_CONFIG_DIR/portal-policy.json"
if ! rc admin user info admin/ "$S3_ACCESS_KEY_ID" >/dev/null 2>&1; then
  rc admin user add admin/ "$S3_ACCESS_KEY_ID" "$S3_SECRET_ACCESS_KEY"
fi
rc admin policy attach admin/ "$policy" --user "$S3_ACCESS_KEY_ID"

rc alias set portal http://rustfs:9000 "$S3_ACCESS_KEY_ID" "$S3_SECRET_ACCESS_KEY" \
  --region us-east-1 --bucket-lookup path >/dev/null
rc object list "portal/$S3_BUCKET" >/dev/null
