# Mabaje & Co Command Center

Private family finance dashboard. Tracks net worth, bank accounts, transactions, investments, debt, and savings goals via the Plaid API.

## Stack

- **Backend**: Python, FastAPI, SQLAlchemy, SQLite
- **Frontend**: React, TypeScript, Tailwind CSS, Recharts
- **Data**: Plaid API for bank connections

## Prerequisites

- Python 3.9+
- Node.js 18+
- Plaid account with sandbox credentials

## Backend Setup

```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# Fill in your Plaid credentials in .env
```

## Run Backend Server

```bash
cd backend
source venv/bin/activate
uvicorn app.main:app --reload --port 8101
```

- API: http://localhost:8101
- Swagger docs: http://localhost:8101/docs
- Health check: http://localhost:8101/health

## Frontend Setup & Run

```bash
cd frontend
npm install
npm start -- --port 8100
```

- Dashboard: http://localhost:8100

## Ports

| Service  | Port |
|----------|------|
| Frontend | 8100 |
| Backend  | 8101 |

> Do **not** use port 3000 or anything in the 3000s — other projects use those.
