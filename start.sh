#!/bin/bash
# Start Mabaje & Co Command Center

set -e

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"

echo "Starting Mabaje & Co Command Center..."
echo ""

# Start backend
echo "Starting backend on port 8101..."
cd "$ROOT_DIR/backend"
source venv/bin/activate
uvicorn app.main:app --reload --port 8101 &
BACKEND_PID=$!

# Start frontend
echo "Starting frontend on port 8100..."
cd "$ROOT_DIR/frontend"
npm start &
FRONTEND_PID=$!

echo ""
echo "=================================="
echo "  Mabaje & Co Command Center"
echo "=================================="
echo "  Frontend:  http://localhost:8100"
echo "  Backend:   http://localhost:8101"
echo "  API Docs:  http://localhost:8101/docs"
echo "=================================="
echo ""
echo "Press Ctrl+C to stop both servers."

# Trap Ctrl+C to kill both processes
trap "echo ''; echo 'Shutting down...'; kill $BACKEND_PID $FRONTEND_PID 2>/dev/null; exit 0" INT TERM

wait
