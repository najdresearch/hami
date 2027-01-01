#!/usr/bin/env bash
set -euo pipefail
[[ "$ITEM_ID" =~ ^[a-p]{32}$ && "$PUBLISHER_ID" =~ ^[a-zA-Z0-9_-]+$ ]]
version=$(unzip -p "$1" manifest.json | jq -er .version)
token=$(curl -fsS https://oauth2.googleapis.com/token --data-urlencode "client_id=$CLIENT_ID" \
  --data-urlencode "client_secret=$CLIENT_SECRET" --data-urlencode "refresh_token=$REFRESH_TOKEN" \
  -d grant_type=refresh_token | jq -er .access_token)
echo "::add-mask::$token"
api=https://chromewebstore.googleapis.com
item="publishers/$PUBLISHER_ID/items/$ITEM_ID"
auth="Authorization: Bearer $token"
curl -fsS "$api/upload/v2/$item:upload" -H "$auth" -H 'Content-Type: application/zip' --data-binary "@$1" |
  jq -e --arg v "$version" '.uploadState=="SUCCEEDED" and .crxVersion==$v'
curl -fsS "$api/v2/$item:publish" -H "$auth" -H 'Content-Type: application/json' -d '{}' |
  jq -e '.state | select(.=="PENDING_REVIEW" or .=="PUBLISHED" or .=="STAGED")'
