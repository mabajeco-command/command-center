#!/bin/bash
# First-time setup for Mabaje & Co Command Center

set -e

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"

echo "=================================="
echo "  Mabaje & Co Command Center"
echo "  First-Time Setup"
echo "=================================="
echo ""

# Check prerequisites
echo "Checking prerequisites..."

if ! command -v python3 &>/dev/null; then
  echo "ERROR: python3 is required but not installed."
  exit 1
fi

if ! command -v node &>/dev/null; then
  echo "ERROR: node is required but not installed."
  exit 1
fi

PYTHON_VERSION=$(python3 --version | grep -oE '[0-9]+\.[0-9]+')
NODE_VERSION=$(node --version | grep -oE '[0-9]+' | head -1)
echo "  Python: $(python3 --version)"
echo "  Node:   $(node --version)"
echo ""

# Backend setup
echo "Setting up backend..."
cd "$ROOT_DIR/backend"

if [ ! -d "venv" ]; then
  echo "  Creating Python virtual environment..."
  python3 -m venv venv
else
  echo "  Virtual environment already exists."
fi

source venv/bin/activate
echo "  Installing Python dependencies..."
pip install -r requirements.txt --quiet

if [ ! -f ".env" ]; then
  cp .env.example .env
  echo "  Created .env from .env.example"
else
  echo "  .env already exists, skipping."
fi

echo ""

# Frontend setup
echo "Setting up frontend..."
cd "$ROOT_DIR/frontend"
echo "  Installing Node dependencies..."
npm install --silent

echo ""
echo "=================================="
echo "  Setup complete!"
echo "=================================="
echo ""
echo "Next steps:"
echo "  1. Edit backend/.env and add your Plaid credentials:"
echo "     PLAID_CLIENT_ID=your_client_id"
echo "     PLAID_SANDBOX_SECRET=your_sandbox_secret"
echo ""
echo "  2. Start the app:"
echo "     ./start.sh"
echo ""
echo "  3. Open http://localhost:8100 in your browser"
echo ""
