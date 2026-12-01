#!/usr/bin/env bash
set -u
KEY="sk-oFFp4yBj6nMkeqrVuDAS411vmFZq6ogILIa2Tsi6oTMiB5L2"
BASE="/home/guava/Projects/h3video"
LOG="$BASE/poll_all.log"
: > "$LOG"

declare -A TASKS=(
  [shot1]="task_9N8ImlE2Z9I6Woe0S7kGVIrD9FM1IPCZ"
  [shot2]="task_LgM7Jpu2dnj46hRBJGQzWYPR2kqtPise"
  [shot3]="task_l0jBj9hoAGMI3BjpAeeKuwKl3aofh4q0"
)
declare -A DONE=( [shot1]=0 [shot2]=0 [shot3]=0 )

for attempt in $(seq 1 90); do
  remaining=0
  for name in shot1 shot2 shot3; do
    [ "${DONE[$name]}" = "1" ] && continue
    tid="${TASKS[$name]}"
    RESP=$(curl -sS "https://token01.net/v1/video/generations/$tid" \
      -H "Authorization: Bearer $KEY" --max-time 30)
    STATUS=$(printf '%s' "$RESP" | jq -r '.data.status // empty' 2>/dev/null)
    PROG=$(printf '%s' "$RESP" | jq -r '.data.progress // empty' 2>/dev/null)
    echo "[$(date +%H:%M:%S)] $name attempt=$attempt status=$STATUS progress=$PROG" >> "$LOG"

    case "$STATUS" in
      SUCCESS)
        URL=$(printf '%s' "$RESP" | jq -r '.data.data.url // .data.result_url // empty')
        if [ -n "$URL" ]; then
          curl -sSL "$URL" -o "$BASE/$name.mp4" --max-time 300
          echo "OK $name -> $name.mp4" >> "$LOG"
          DONE[$name]=1
        fi
        ;;
      FAILURE|FAILED|failed)
        echo "FAIL $name: $(printf '%s' "$RESP" | jq -r '.data.fail_reason // "unknown"')" >> "$LOG"
        DONE[$name]=1
        ;;
      *)
        remaining=1
        ;;
    esac
  done
  [ "$remaining" = "0" ] && { echo "ALL_DONE" >> "$LOG"; break; }
  sleep 8
done

for name in shot1 shot2 shot3; do
  [ -f "$BASE/$name.mp4" ] && ls -lh "$BASE/$name.mp4" >> "$LOG"
done
echo "FINISHED" >> "$LOG"
