#!/usr/bin/env bash
set -u
TASK_ID="task_lQussRvq41xdaOqlxtivDRGjNvfWuY1c"
KEY="sk-oFFp4yBj6nMkeqrVuDAS411vmFZq6ogILIa2Tsi6oTMiB5L2"
OUT="/home/guava/Projects/h3video/status.log"
: > "$OUT"

for i in $(seq 1 90); do
  RESP=$(curl -sS "https://token01.net/v1/video/generations/$TASK_ID" \
    -H "Authorization: Bearer $KEY" --max-time 30)
  echo "[$(date +%H:%M:%S)] attempt $i: $RESP" >> "$OUT"

  STATUS=$(printf '%s' "$RESP" | jq -r '.data.status // .status // empty' 2>/dev/null)
  case "$STATUS" in
    SUCCESS|success|SUCCEED|succeeded)
      URL=$(printf '%s' "$RESP" | jq -r '.. | .url? // empty' 2>/dev/null | head -n1)
      if [ -n "$URL" ]; then
        curl -sSL "$URL" -o /home/guava/Projects/h3video/output.mp4 --max-time 300
        echo "DOWNLOADED: $URL" >> "$OUT"
        ls -lh /home/guava/Projects/h3video/output.mp4 >> "$OUT"
        exit 0
      fi
      echo "SUCCESS_BUT_NO_URL" >> "$OUT"
      exit 2
      ;;
    FAILURE|failure|FAIL|failed|FAILED)
      echo "FAILED" >> "$OUT"
      exit 1
      ;;
  esac
  sleep 10
done
echo "TIMEOUT" >> "$OUT"
exit 3
