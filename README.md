# Mabaje & Co Command Center

Private family finance dashboard. Tracks net worth, bank accounts, transactions, investments, debt, and savings goals via the Plaid API.

## Stack

- **Backend**: Python, FastAPI, SQLAlchemy, SQLite
- **Frontend**: React, TypeScript, Tailwind CSS, Recharts
- **Data**: Plaid API for bank connections

## Setup

### Backend

```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# Fill in your Plaid credentials in .env
```

### Frontend

```bash
cd frontend
npm install
```

## Run

```bash
# Backend (port 8101)
cd backend && source venv/bin/activate
uvicorn app.main:app --reload --port 8101

# Frontend (port 8100)
cd frontend
npm start -- --port 8100
```

## Access

- Dashboard: http://localhost:8100
- API docs: http://localhost:8101/docs
