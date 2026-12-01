#!/usr/bin/env bash
set -u
KEY="sk-oFFp4yBj6nMkeqrVuDAS411vmFZq6ogILIa2Tsi6oTMiB5L2"
TID="task_KjI4hopLfnvw6WM8WVDxvYoHLsiPYAQ5"
BASE="/home/guava/Projects/h3video"
LOG="$BASE/poll_shotA.log"
: > "$LOG"

for i in $(seq 1 60); do
  RESP=$(curl -sS "https://token01.net/v1/video/generations/$TID" -H "Authorization: Bearer $KEY" --max-time 30)
  STATUS=$(printf '%s' "$RESP" | jq -r '.data.status // empty' 2>/dev/null)
  PROG=$(printf '%s' "$RESP" | jq -r '.data.progress // empty' 2>/dev/null)
  echo "[$(date +%H:%M:%S)] $i status=$STATUS progress=$PROG" >> "$LOG"
  case "$STATUS" in
    SUCCESS)
      URL=$(printf '%s' "$RESP" | jq -r '.data.data.url // .data.result_url // empty')
      [ -n "$URL" ] && curl -sSL "$URL" -o "$BASE/shotA.mp4" --max-time 300
      echo "OK shotA" >> "$LOG"; exit 0 ;;
    FAILURE|FAILED|failed)
      echo "FAIL: $(printf '%s' "$RESP" | jq -r '.data.fail_reason // "unknown"')" >> "$LOG"; exit 1 ;;
  esac
  sleep 8
done
echo TIMEOUT >> "$LOG"; exit 3
