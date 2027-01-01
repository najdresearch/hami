#!/usr/bin/env bash
set -euo pipefail
[[ "$ITEM_ID" =~ ^[a-p]{32}$ && "$PUBLISHER_ID" =~ ^[a-zA-Z0-9_-]+$ ]]
version=$(unzip -p "$1" manifest.json | jq -er .version)
token=${ACCESS_TOKEN:?Missing short-lived Chrome access token}
echo "::add-mask::$token"
api=https://chromewebstore.googleapis.com
item="publishers/$PUBLISHER_ID/items/$ITEM_ID"
auth="Authorization: Bearer $token"
curl -fsS "$api/upload/v2/$item:upload" -H "$auth" -H 'Content-Type: application/zip' --data-binary "@$1" |
  jq -e --arg v "$version" '.uploadState=="SUCCEEDED" and .crxVersion==$v'
curl -fsS "$api/v2/$item:publish" -H "$auth" -H 'Content-Type: application/json' -d '{}' |
  jq -e '.state | select(.=="PENDING_REVIEW" or .=="PUBLISHED" or .=="STAGED")'
