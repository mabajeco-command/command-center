import datetime as _dt
import json
import logging

import anthropic
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.account import Account, personal_transactions_only
from app.models.budget import Budget
from app.models.goal import Goal
from app.models.transaction import Transaction
from app.services.networth_service import calculate_current_networth, ASSET_TYPES, LIABILITY_TYPES
from app.services.recurring_service import detect_recurring, build_recurring_summary, _monthly_equivalent

logger = logging.getLogger(__name__)

client = anthropic.Anthropic(api_key=settings.ANTHROPIC_API_KEY)

MODEL = "claude-sonnet-4-6"


def build_financial_context(db: Session) -> dict:
    """Pull all financial data needed for the AI prompt."""

    # Net worth
    nw = calculate_current_networth(db)

    # 30-day net worth change
    thirty_days_ago = _dt.date.today() - _dt.timedelta(days=30)
    from app.models.net_worth_snapshot import NetWorthSnapshot

    old_snapshot = (
        db.query(NetWorthSnapshot)
        .filter(NetWorthSnapshot.date <= thirty_days_ago)
        .order_by(NetWorthSnapshot.date.desc())
        .first()
    )
    nw_change = 0.0
    nw_change_pct = 0.0
    if old_snapshot and old_snapshot.net_worth:
        nw_change = nw["net_worth"] - float(old_snapshot.net_worth)
        if float(old_snapshot.net_worth) != 0:
            nw_change_pct = (nw_change / float(old_snapshot.net_worth)) * 100

    # Accounts
    accounts = db.query(Account).all()
    accounts_list = []
    for a in accounts:
        accounts_list.append({
            "name": a.name,
            "type": a.type,
            "balance": float(a.current_balance or 0),
        })

    # Transaction summary for last 30 days
    start = _dt.date.today() - _dt.timedelta(days=30)
    end = _dt.date.today()

    txn_query = db.query(Transaction).filter(
        Transaction.date >= start,
        Transaction.date <= end,
        Transaction.pending == False,  # noqa: E712
        # Homewick business activity has its own P&L — keep personal stats personal
        personal_transactions_only(),
    )

    # Exclude internal transfers from income/spending totals
    non_transfer = func.coalesce(Transaction.category, "") != "TRANSFER"

    total_spending = float(
        txn_query.filter(Transaction.amount > 0, non_transfer)
        .with_entities(func.coalesce(func.sum(Transaction.amount), 0))
        .scalar()
    )
    total_income = abs(float(
        txn_query.filter(Transaction.amount < 0, non_transfer)
        .with_entities(func.coalesce(func.sum(Transaction.amount), 0))
        .scalar()
    ))

    # Top spending categories
    categories = (
        txn_query.filter(Transaction.amount > 0, Transaction.category.isnot(None))
        .with_entities(Transaction.category, func.sum(Transaction.amount))
        .group_by(Transaction.category)
        .order_by(func.sum(Transaction.amount).desc())
        .limit(8)
        .all()
    )
    categories_list = [
        {"category": cat, "amount": round(float(amt), 2)}
        for cat, amt in categories
    ]

    # Goals
    goals = db.query(Goal).all()
    goals_list = []
    for g in goals:
        progress = 0
        if g.target_amount and g.target_amount > 0:
            progress = round((float(g.current_amount or 0) / float(g.target_amount)) * 100, 1)
        goals_list.append({
            "name": g.name,
            "type": g.goal_type,
            "target": float(g.target_amount or 0),
            "current": float(g.current_amount or 0),
            "progress_pct": progress,
            "status": g.status,
            "target_date": str(g.target_date) if g.target_date else None,
        })

    # Liabilities
    liabilities = [a for a in accounts_list if a["type"] in LIABILITY_TYPES]

    # Budgets — query month-to-date spending per budgeted category directly
    # (the top-8 categories list above would report $0 for categories ranked 9th+)
    import calendar
    from app.api.v1.budgets import _spending_by_category

    active_budgets = db.query(Budget).filter(Budget.is_active == True).all()  # noqa: E712
    today = _dt.date.today()
    days_in_month = calendar.monthrange(today.year, today.month)[1]
    days_elapsed = today.day if today.day > 0 else 1
    budget_spending = _spending_by_category(db)

    budgets_list = []
    for b in active_budgets:
        cat_spent = budget_spending.get(b.category, {}).get("spent", 0.0)
        limit = float(b.monthly_limit)
        daily_rate = cat_spent / days_elapsed
        projected = round(daily_rate * days_in_month, 2)
        if cat_spent > limit:
            status = "EXCEEDED"
        elif limit > 0 and (cat_spent / limit > 0.75 or projected > limit):
            status = "WARNING"
        else:
            status = "ON_TRACK"
        budgets_list.append({
            "category": b.category,
            "limit": limit,
            "spent": cat_spent,
            "remaining": round(limit - cat_spent, 2),
            "status": status,
            "projected": projected,
        })

    # Recurring transactions
    recurring_items = detect_recurring(db)
    recurring_summary = build_recurring_summary(recurring_items)
    recurring_list = []
    for r in recurring_items:
        recurring_list.append({
            "name": r["name"],
            "frequency": r["frequency"],
            "monthly_cost": round(_monthly_equivalent(r), 2),
            "is_income": r["is_income"],
            "category": r["category"],
            "next_expected": r["next_expected"],
        })

    return {
        "net_worth": nw["net_worth"],
        "net_worth_change": round(nw_change, 2),
        "net_worth_change_pct": round(nw_change_pct, 1),
        "total_assets": nw["total_assets"],
        "total_liabilities": nw["total_liabilities"],
        "accounts": accounts_list,
        "income": round(total_income, 2),
        "expenses": round(total_spending, 2),
        "cash_flow": round(total_income - total_spending, 2),
        "month": _dt.date.today().strftime("%B %Y"),
        "categories": categories_list,
        "goals": goals_list,
        "liabilities": liabilities,
        "budgets": budgets_list,
        "recurring": recurring_list,
        "recurring_summary": recurring_summary,
        "date": _dt.date.today().isoformat(),
    }


def _build_system_prompt(ctx: dict) -> str:
    accounts_str = "\n".join(
        f"- {a['name']} ({a['type']}): ${a['balance']:,.2f}"
        for a in ctx["accounts"]
    ) or "No accounts connected yet."

    categories_str = "\n".join(
        f"- {c['category']}: ${c['amount']:,.2f}"
        for c in ctx["categories"]
    ) or "No spending data available."

    goals_str = "\n".join(
        f"- {g['name']} ({g['type']}, {g['status']}): ${g['current']:,.0f} / ${g['target']:,.0f} ({g['progress_pct']}%)"
        + (f" — target date: {g['target_date']}" if g["target_date"] else "")
        for g in ctx["goals"]
    ) or "No goals set."

    liabilities_str = "\n".join(
        f"- {l['name']} ({l['type']}): ${abs(l['balance']):,.2f}"
        for l in ctx["liabilities"]
    ) or "No liabilities."

    budgets_str = "\n".join(
        f"- {b['category']}: ${b['spent']:,.2f} / ${b['limit']:,.2f} ({b['status']}) — projected ${b['projected']:,.2f}/mo, remaining ${b['remaining']:,.2f}"
        for b in ctx.get("budgets", [])
    ) or "No budgets set."

    recurring = ctx.get("recurring", [])
    rs = ctx.get("recurring_summary", {})
    recurring_expenses = [r for r in recurring if not r["is_income"]]
    recurring_income = [r for r in recurring if r["is_income"]]
    recurring_str = ""
    if recurring_expenses or recurring_income:
        lines = [f"- Total subscriptions/bills: ${rs.get('total_monthly_recurring_expenses', 0):,.2f}/mo"]
        lines.append(f"- Total recurring income: ${rs.get('total_monthly_recurring_income', 0):,.2f}/mo")
        for r in recurring_expenses[:8]:
            lines.append(f"- {r['name']} ({r['frequency']}): ${r['monthly_cost']:,.2f}/mo [{r['category']}] — next: {r['next_expected']}")
        for r in recurring_income[:4]:
            lines.append(f"- {r['name']} ({r['frequency']}): +${r['monthly_cost']:,.2f}/mo — next: {r['next_expected']}")
        recurring_str = "\n".join(lines)
    else:
        recurring_str = "No recurring transactions detected yet."

    return f"""You are a personal financial advisor for the Mabaje family's private finance dashboard.
You have access to their complete financial picture. Be direct, specific, and actionable.
Use their actual numbers. Never give generic advice.

## Their Financial Data as of {ctx['date']}

### Net Worth
- Current: ${ctx['net_worth']:,.2f}
- 30D Change: ${ctx['net_worth_change']:+,.2f} ({ctx['net_worth_change_pct']:+.1f}%)

### Accounts
{accounts_str}

### This Month: {ctx['month']}
- Income: ${ctx['income']:,.2f}
- Expenses: ${ctx['expenses']:,.2f}
- Net Cash Flow: ${ctx['cash_flow']:+,.2f}

### Top Spending Categories
{categories_str}

### Goals
{goals_str}

### Liabilities
{liabilities_str}

### Monthly Budgets
{budgets_str}

### Recurring Monthly Costs
{recurring_str}

## Instructions
- Answer questions using only their actual data above
- Be specific with dollar amounts and percentages
- Keep responses concise — 2-4 sentences unless they ask for detail
- For insights: identify the single most important action they should take
- Tone: direct, professional, like a trusted CFO
- Flag EXCEEDED budgets as ALERT insights and WARNING budgets as WARN insights
- Praise ON_TRACK budgets when cash flow is tight
- Never say "I don't have access to" — you have everything above"""


def generate_insights(db: Session) -> list[dict]:
    """Call Claude to generate 6 financial insights from live data."""
    ctx = build_financial_context(db)

    if not ctx["accounts"]:
        return [
            {
                "id": "insight_no_accounts",
                "tag": "INFO",
                "priority": "HIGH",
                "title": "No accounts connected",
                "subtitle": "Connect your bank accounts via Plaid to get personalized insights.",
                "detail": "No financial accounts are linked yet, so there is no data to analyze. "
                          "Connect your bank accounts via Plaid to unlock personalized insights.",
                "key_numbers": [],
                "opening_message": "You haven't connected any accounts yet. Would you like help getting started?",
            }
        ]

    system = _build_system_prompt(ctx)

    response = client.messages.create(
        model=MODEL,
        max_tokens=4096,
        system=system,
        messages=[
            {
                "role": "user",
                "content": (
                    "Generate exactly 6 financial insights based on my current data. "
                    "Return ONLY valid JSON — no markdown, no code fences, no extra text.\n\n"
                    "For each insight return:\n"
                    '- id: "insight_1" through "insight_6"\n'
                    "- tag: ALERT | WARN | GOOD | INFO\n"
                    "- priority: HIGH | MEDIUM | LOW\n"
                    "- title: short punchy title (max 8 words)\n"
                    "- subtitle: one sentence summary shown in the card\n"
                    "- detail: 3-5 sentence full explanation with specific numbers from the data\n"
                    '- key_numbers: array of 2-4 objects with { "label": string, "value": string (formatted with $ or %), "type": "positive" | "negative" | "neutral" }\n'
                    "- opening_message: a conversational opener (2-3 sentences, references specific numbers, ends with a question to invite dialogue)\n\n"
                    "Example format:\n"
                    '[{"id":"insight_1","tag":"ALERT","priority":"HIGH",'
                    '"title":"Negative Net Worth",'
                    '"subtitle":"Your net worth is -$93,000 driven by auto loan",'
                    '"detail":"Your current net worth is -$93,000, driven entirely by...",'
                    '"key_numbers":[{"label":"Net Worth","value":"-$93,000","type":"negative"}],'
                    '"opening_message":"Your net worth is currently -$93,000... What would you like to explore?"}]'
                ),
            }
        ],
    )

    text = response.content[0].text.strip()
    # Strip markdown code fences if present
    if text.startswith("```"):
        text = text.split("\n", 1)[1] if "\n" in text else text[3:]
        if text.endswith("```"):
            text = text[:-3].strip()

    try:
        insights = json.loads(text)
        if isinstance(insights, list):
            return insights[:6]
    except json.JSONDecodeError:
        logger.warning("Failed to parse insights JSON from Claude response")

    return [
        {
            "id": "insight_unavailable",
            "tag": "INFO",
            "priority": "MEDIUM",
            "title": "Insights temporarily unavailable",
            "subtitle": "Please try refreshing in a moment.",
            "detail": "The AI response could not be parsed into insights this time. "
                      "This is usually transient — refresh to try again.",
            "key_numbers": [],
            "opening_message": "Insights are temporarily unavailable. Want to try refreshing?",
        }
    ]


def chat(message: str, history: list[dict], db: Session) -> tuple[str, int]:
    """Send a chat message to Claude with full financial context. Returns (response_text, tokens_used)."""
    ctx = build_financial_context(db)
    system = _build_system_prompt(ctx)

    messages = []
    for msg in history:
        messages.append({"role": msg["role"], "content": msg["content"]})
    messages.append({"role": "user", "content": message})

    response = client.messages.create(
        model=MODEL,
        max_tokens=1024,
        system=system,
        messages=messages,
    )

    text = response.content[0].text
    tokens = response.usage.output_tokens

    return text, tokens


def scenario_analysis(scenario: str, time_horizons: list[int], db: Session) -> dict:
    """Analyze a financial scenario using Claude with real financial data."""
    ctx = build_financial_context(db)
    base_prompt = _build_system_prompt(ctx)

    schema = json.dumps({
        "scenario": "short restatement of the scenario",
        "assumptions": ["assumption 1", "assumption 2", "..."],
        "impacts": {
            "immediate": {
                "net_worth_change": 0,
                "monthly_cash_flow_change": 0,
                "description": "..."
            },
            "year_1": {
                "projected_net_worth": 0,
                "net_worth_change_from_today": 0,
                "equity_built": 0,
                "description": "..."
            },
            "year_5": {
                "projected_net_worth": 0,
                "net_worth_change_from_today": 0,
                "equity_built": 0,
                "description": "..."
            },
            "year_10": {
                "projected_net_worth": 0,
                "net_worth_change_from_today": 0,
                "equity_built": 0,
                "description": "..."
            }
        },
        "verdict": "STRONG YES | YES | PROCEED WITH CAUTION | RISKY | NOT RECOMMENDED",
        "verdict_color": "GREEN | LIGHT_GREEN | WARN | RED | DARK_RED",
        "ai_analysis": "3-4 sentence analysis using their real numbers",
        "key_question": "The single most important question they should answer"
    }, indent=2)

    # Build time horizon keys
    horizon_keys = []
    for y in time_horizons:
        if y == 1:
            horizon_keys.append("year_1")
        elif y == 5:
            horizon_keys.append("year_5")
        elif y == 10:
            horizon_keys.append("year_10")

    system = (
        f"{base_prompt}\n\n"
        f"## Scenario Analysis Mode\n"
        f"You are now analyzing a financial 'what if' scenario.\n"
        f"Use the user's REAL financial data above to make projections.\n"
        f"Be specific with dollar amounts. Use current market rates for mortgages, interest rates, etc.\n"
        f"Today's date: {ctx['date']}\n"
    )

    user_msg = (
        f'The user wants to analyze this financial scenario: "{scenario}"\n\n'
        f"Their current financial situation:\n"
        f"- Net worth: ${ctx['net_worth']:,.2f}\n"
        f"- Monthly income: ${ctx['income']:,.2f}\n"
        f"- Monthly expenses: ${ctx['expenses']:,.2f}\n"
        f"- Monthly cash flow: ${ctx['cash_flow']:+,.2f}\n"
        f"- Total assets: ${ctx['total_assets']:,.2f}\n"
        f"- Total liabilities: ${ctx['total_liabilities']:,.2f}\n"
        f"- Goals: {json.dumps(ctx['goals'])}\n\n"
        f"Analyze the scenario:\n"
        f"1. List 4-6 key assumptions you're making\n"
        f"2. Calculate immediate impact on net worth and cash flow\n"
        f"3. Project net worth impact at {', '.join(str(y) for y in time_horizons)} years\n"
        f"4. Give a verdict: STRONG YES / YES / PROCEED WITH CAUTION / RISKY / NOT RECOMMENDED\n"
        f"5. Set verdict_color: GREEN for STRONG YES, LIGHT_GREEN for YES, WARN for PROCEED WITH CAUTION, RED for RISKY, DARK_RED for NOT RECOMMENDED\n"
        f"6. Write a 3-4 sentence analysis using their real numbers\n"
        f"7. End with the single most important question they should answer before deciding\n\n"
        f"Return ONLY valid JSON matching this exact schema:\n{schema}\n\n"
        f"The impacts object must include 'immediate' plus these keys: {', '.join(horizon_keys)}.\n"
        f"Use current market rates. Be specific with dollar amounts."
    )

    response = client.messages.create(
        model=MODEL,
        max_tokens=2048,
        system=system,
        messages=[{"role": "user", "content": user_msg}],
    )

    text = response.content[0].text.strip()
    # Strip markdown code fences if present
    if text.startswith("```"):
        text = text.split("\n", 1)[1] if "\n" in text else text[3:]
        if text.endswith("```"):
            text = text[:-3].strip()

    try:
        result = json.loads(text)
        result["tokens_used"] = response.usage.output_tokens
        return result
    except json.JSONDecodeError:
        logger.warning("Failed to parse scenario JSON from Claude response")
        raise ValueError("Failed to parse scenario analysis from AI response")


def tax_insights(db: Session) -> dict:
    """Call Claude to generate tax optimization insights from live financial data."""
    ctx = build_financial_context(db)

    current_year = _dt.date.today().year

    # Estimate annual income from 30-day data
    annual_income = round(ctx["income"] * 12, 2)

    # Account types present
    account_types = list(set(a["type"] for a in ctx["accounts"]))

    # Goals summary
    goals_summary = [{"name": g["name"], "type": g["type"], "status": g["status"]} for g in ctx["goals"]]

    system = _build_system_prompt(ctx)

    user_msg = (
        f"Analyze tax optimization opportunities for this user.\n\n"
        f"Their financial data:\n"
        f"- Estimated annual income: ${annual_income:,.2f} (based on last 30 days × 12)\n"
        f"- Monthly expenses by category: {json.dumps(ctx['categories'])}\n"
        f"- Detected account types: {json.dumps(account_types)}\n"
        f"- Goals: {json.dumps(goals_summary)}\n"
        f"- Year: {current_year}\n\n"
        f"Generate 4-6 tax optimization insights. For each:\n"
        f"- category: RETIREMENT | HSA | DEDUCTIONS | CREDITS | TIMING\n"
        f"- title: short actionable title\n"
        f"- detail: 2-3 sentences explaining the opportunity and why it matters\n"
        f"- estimated_savings: dollar estimate if quantifiable, null if not\n"
        f"- priority: HIGH | MEDIUM | LOW\n"
        f"- action: one specific next step\n\n"
        f"Also estimate their annual tax liability using standard deduction.\n"
        f"Always include a disclaimer that this is not professional tax advice.\n\n"
        f"Return ONLY valid JSON matching this exact schema — no markdown, no code fences:\n"
        f'{{\n'
        f'  "insights": [\n'
        f'    {{\n'
        f'      "category": "RETIREMENT",\n'
        f'      "title": "...",\n'
        f'      "detail": "...",\n'
        f'      "estimated_savings": 2350,\n'
        f'      "priority": "HIGH",\n'
        f'      "action": "..."\n'
        f'    }}\n'
        f'  ],\n'
        f'  "estimated_tax_summary": {{\n'
        f'    "estimated_annual_income": {annual_income},\n'
        f'    "estimated_federal_tax": 0,\n'
        f'    "estimated_effective_rate": 0.0,\n'
        f'    "disclaimer": "Estimates only — consult a tax professional for actual tax advice"\n'
        f'  }}\n'
        f'}}'
    )

    response = client.messages.create(
        model=MODEL,
        max_tokens=4096,
        system=system,
        messages=[{"role": "user", "content": user_msg}],
    )

    text = response.content[0].text.strip()
    # Strip markdown code fences if present
    if text.startswith("```"):
        text = text.split("\n", 1)[1] if "\n" in text else text[3:]
        if text.endswith("```"):
            text = text[:-3].strip()

    try:
        result = json.loads(text)
        result["tax_year"] = current_year
        result["generated_at"] = _dt.datetime.now(_dt.timezone.utc).isoformat()
        result["tokens_used"] = response.usage.output_tokens
        return result
    except json.JSONDecodeError:
        logger.warning("Failed to parse tax insights JSON from Claude response")
        # Return a minimal valid response
        return {
            "tax_year": current_year,
            "generated_at": _dt.datetime.now(_dt.timezone.utc).isoformat(),
            "insights": [],
            "estimated_tax_summary": {
                "estimated_annual_income": annual_income,
                "estimated_federal_tax": 0,
                "estimated_effective_rate": 0.0,
                "disclaimer": "Estimates only — consult a tax professional for actual tax advice",
            },
            "tokens_used": response.usage.output_tokens,
        }


def generate_weekly_digest(db: Session) -> dict:
    """Generate a Claude-written weekly financial digest covering the past 7 days."""
    ctx = build_financial_context(db)

    if not ctx["accounts"]:
        return {
            "headline": "Connect accounts to receive your weekly digest",
            "net_worth": {"change": 0, "change_pct": 0, "current": 0, "narrative": "No accounts connected yet."},
            "spending": {"total": 0, "vs_weekly_avg": 0, "on_budget": 0, "over_budget": 0,
                         "over_budget_category": None, "over_budget_amount": 0,
                         "narrative": "Connect your accounts to track spending."},
            "biggest_transaction": {"name": "N/A", "amount": 0, "date": None, "narrative": "No transactions yet."},
            "goals": {"summary": "No goals set.", "highlight_goal": None, "progress_change": 0},
            "action_item": {"title": "Connect your bank accounts", "detail": "Link your accounts via Plaid to get personalized weekly digests.", "priority": "HIGH"},
        }

    # Gather weekly-specific data
    today = _dt.date.today()
    week_start = today - _dt.timedelta(days=7)

    # Weekly transactions
    weekly_txns = (
        db.query(Transaction)
        .filter(Transaction.date >= week_start, Transaction.date <= today, Transaction.pending == False)  # noqa: E712
        .all()
    )

    weekly_spending = sum(float(t.amount) for t in weekly_txns if t.amount and float(t.amount) > 0)
    weekly_income = abs(sum(float(t.amount) for t in weekly_txns if t.amount and float(t.amount) < 0))

    # Biggest transaction
    biggest = max(weekly_txns, key=lambda t: abs(float(t.amount or 0)), default=None)
    biggest_info = {
        "name": biggest.name if biggest else "N/A",
        "amount": abs(float(biggest.amount)) if biggest else 0,
        "date": str(biggest.date) if biggest else None,
    } if biggest else {"name": "N/A", "amount": 0, "date": None}

    # Weekly spending by category
    cat_spending = {}
    for t in weekly_txns:
        if t.amount and float(t.amount) > 0 and t.category:
            cat_spending[t.category] = cat_spending.get(t.category, 0) + float(t.amount)

    # Budget comparison
    budgets = ctx.get("budgets", [])
    weekly_budgets = []
    for b in budgets:
        weekly_limit = float(b["limit"]) / 4.33  # monthly to weekly
        cat_spent = cat_spending.get(b["category"], 0)
        weekly_budgets.append({
            "category": b["category"],
            "weekly_limit": round(weekly_limit, 2),
            "spent": round(cat_spent, 2),
            "over": cat_spent > weekly_limit,
        })

    # Net worth change (7-day)
    from app.models.net_worth_snapshot import NetWorthSnapshot
    week_ago_snapshot = (
        db.query(NetWorthSnapshot)
        .filter(NetWorthSnapshot.date <= week_start)
        .order_by(NetWorthSnapshot.date.desc())
        .first()
    )
    nw_change = 0.0
    nw_change_pct = 0.0
    if week_ago_snapshot and week_ago_snapshot.net_worth:
        nw_change = ctx["net_worth"] - float(week_ago_snapshot.net_worth)
        if float(week_ago_snapshot.net_worth) != 0:
            nw_change_pct = (nw_change / float(week_ago_snapshot.net_worth)) * 100

    system = _build_system_prompt(ctx)

    digest_schema = json.dumps({
        "headline": "One-sentence summary of the week (max 15 words)",
        "net_worth": {
            "change": 0, "change_pct": 0.0, "current": 0,
            "narrative": "1-2 sentences explaining the net worth movement"
        },
        "spending": {
            "total": 0, "vs_weekly_avg": 0, "on_budget": 0, "over_budget": 0,
            "over_budget_category": "CATEGORY or null",
            "over_budget_amount": 0,
            "narrative": "1-2 sentences on spending patterns"
        },
        "biggest_transaction": {
            "name": "...", "amount": 0, "date": "YYYY-MM-DD",
            "narrative": "1 sentence about the biggest transaction"
        },
        "goals": {
            "summary": "1-2 sentences on goal progress",
            "highlight_goal": "name of most notable goal",
            "progress_change": 0
        },
        "action_item": {
            "title": "Short actionable title (max 8 words)",
            "detail": "2-3 sentences with specific dollar amounts and reasoning",
            "priority": "HIGH | MEDIUM | LOW"
        }
    }, indent=2)

    user_msg = (
        f"Generate my weekly financial digest for the week of "
        f"{week_start.strftime('%b %d')} - {today.strftime('%b %d, %Y')}.\n\n"
        f"WEEKLY DATA:\n"
        f"- Net worth change this week: ${nw_change:+,.2f} ({nw_change_pct:+.1f}%)\n"
        f"- Current net worth: ${ctx['net_worth']:,.2f}\n"
        f"- Weekly spending: ${weekly_spending:,.2f}\n"
        f"- Weekly income: ${weekly_income:,.2f}\n"
        f"- Biggest transaction: {biggest_info['name']} — ${biggest_info['amount']:,.2f} on {biggest_info['date']}\n"
        f"- Category spending: {json.dumps(cat_spending)}\n"
        f"- Budget performance: {json.dumps(weekly_budgets)}\n"
        f"- Goals: {json.dumps(ctx['goals'])}\n"
        f"- Liabilities: {json.dumps(ctx['liabilities'])}\n\n"
        f"Return ONLY valid JSON matching this exact schema — no markdown, no code fences:\n"
        f"{digest_schema}\n\n"
        f"Use my REAL numbers. Be specific and direct. "
        f"The action_item should be the single most impactful thing I can do this week."
    )

    response = client.messages.create(
        model=MODEL,
        max_tokens=2048,
        system=system,
        messages=[{"role": "user", "content": user_msg}],
    )

    text = response.content[0].text.strip()
    if text.startswith("```"):
        text = text.split("\n", 1)[1] if "\n" in text else text[3:]
        if text.endswith("```"):
            text = text[:-3].strip()

    try:
        sections = json.loads(text)
        return sections
    except json.JSONDecodeError:
        logger.warning("Failed to parse weekly digest JSON from Claude response")
        return {
            "headline": "Weekly digest temporarily unavailable",
            "net_worth": {"change": round(nw_change, 2), "change_pct": round(nw_change_pct, 1),
                          "current": round(ctx["net_worth"], 2),
                          "narrative": "Unable to generate narrative at this time."},
            "spending": {"total": round(weekly_spending, 2), "vs_weekly_avg": 0, "on_budget": 0,
                         "over_budget": 0, "over_budget_category": None, "over_budget_amount": 0,
                         "narrative": "Unable to generate narrative at this time."},
            "biggest_transaction": {**biggest_info, "narrative": "Unable to generate narrative at this time."},
            "goals": {"summary": "Unable to generate narrative at this time.", "highlight_goal": None, "progress_change": 0},
            "action_item": {"title": "Try again later", "detail": "The digest could not be generated. Please try again.", "priority": "MEDIUM"},
        }


def insight_chat(
    insight_title: str,
    insight_detail: str,
    message: str,
    history: list[dict],
    db: Session,
) -> tuple[str, int]:
    """Chat about a specific insight with full financial context."""
    ctx = build_financial_context(db)
    base_prompt = _build_system_prompt(ctx)

    system = (
        f"{base_prompt}\n\n"
        f"## Current Focus\n"
        f"The user is asking about a specific financial insight:\n"
        f"INSIGHT: {insight_title}\n"
        f"CONTEXT: {insight_detail}\n\n"
        f"Keep the conversation focused on this specific topic. "
        f"Reference their actual data when answering. "
        f"Be specific — give timelines, dollar amounts, projections."
    )

    messages = []
    for msg in history:
        messages.append({"role": msg["role"], "content": msg["content"]})
    messages.append({"role": "user", "content": message})

    response = client.messages.create(
        model=MODEL,
        max_tokens=1024,
        system=system,
        messages=messages,
    )

    text = response.content[0].text
    tokens = response.usage.output_tokens

    return text, tokens
