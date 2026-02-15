#!/bin/bash
set -e

FEATURES_FILE="MARATHON-FEATURES.json"
PROGRESS_FILE="MARATHON-PROGRESS.json"

if [ ! -f "$FEATURES_FILE" ]; then
  echo "NO_MARATHON"
  exit 0
fi

TOTAL=$(python3 -c "
import json, sys
d = json.load(open('$FEATURES_FILE'))
print(len(d['features']))
" 2>/dev/null || echo "?")

DONE=$(python3 -c "
import json
d = json.load(open('$FEATURES_FILE'))
print(sum(1 for f in d['features'] if f.get('passes')))
" 2>/dev/null || echo "?")

BLOCKED=$(python3 -c "
import json
d = json.load(open('$FEATURES_FILE'))
print(sum(1 for f in d['features'] if f.get('blocked')))
" 2>/dev/null || echo "?")

REMAINING=$((TOTAL - DONE - BLOCKED))

echo "=== MARATHON STATUS ==="
echo "Features: $DONE/$TOTAL complete | $BLOCKED blocked | $REMAINING remaining"

if [ "$DONE" = "$TOTAL" ] || [ "$REMAINING" = "0" ]; then
  echo "State: COMPLETE"
else
  echo "State: IN_PROGRESS"
fi

if [ -f "$PROGRESS_FILE" ]; then
  HEALTH=$(python3 -c "
import json
d = json.load(open('$PROGRESS_FILE'))
print(d.get('project_status', {}).get('health', 'unknown'))
" 2>/dev/null || echo "unknown")

  ACTIVE=$(python3 -c "
import json
d = json.load(open('$PROGRESS_FILE'))
af = d.get('current_work', {}).get('active_feature')
print(af if af else 'none')
" 2>/dev/null || echo "none")

  LAST_SESSION=$(python3 -c "
import json
d = json.load(open('$PROGRESS_FILE'))
sessions = d.get('sessions', [])
if sessions:
    last = sessions[-1]
    print(f\"Session {last.get('session_number', '?')}: {', '.join(last.get('features_completed', ['none']))}\")
else:
    print('no sessions recorded')
" 2>/dev/null || echo "unknown")

  echo "Health: $HEALTH"
  echo "Active feature: $ACTIVE"
  echo "Last session: $LAST_SESSION"
fi

NEXT=$(python3 -c "
import json
d = json.load(open('$FEATURES_FILE'))
features = d['features']
done_ids = {f['id'] for f in features if f.get('passes') or f.get('blocked')}
for f in features:
    if not f.get('passes') and not f.get('blocked'):
        deps = set(f.get('dependencies', []))
        if deps.issubset(done_ids):
            print(f\"{f['id']}: {f['title']} [{f.get('priority', '?')}]\")
            break
else:
    print('none')
" 2>/dev/null || echo "unknown")

echo "Next feature: $NEXT"
echo "======================"
