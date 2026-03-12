#!/bin/bash
# Stop Mabaje & Co Command Center

echo "Stopping Mabaje & Co Command Center..."

KILLED=0

for PORT in 8100 8101; do
  PIDS=$(lsof -ti:$PORT 2>/dev/null)
  if [ -n "$PIDS" ]; then
    echo "$PIDS" | xargs kill -9 2>/dev/null
    echo "  Killed process(es) on port $PORT"
    KILLED=1
  fi
done

if [ "$KILLED" -eq 0 ]; then
  echo "  No processes found on ports 8100 or 8101."
else
  echo "Done."
fi
