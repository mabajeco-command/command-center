from typing import Optional

# Mapping rules: keyword (lowercase) -> category
CATEGORY_RULES = [
    # Income
    (["payroll", "direct deposit", "salary", "wage"], "INCOME"),
    # Housing
    (["rent", "mortgage"], "HOUSING"),
    # Food
    (["restaurant", "cafe", "coffee", "starbucks", "mcdonald", "chipotle", "doordash",
      "ubereats", "grubhub", "whole foods", "trader joe", "kroger", "grocery", "food"], "FOOD"),
    # Transport
    (["uber", "lyft", "taxi", "parking", "gas station", "shell", "chevron", "exxon",
      "transit", "metro", "auto", "car wash"], "TRANSPORT"),
    # Shopping
    (["amazon", "target", "walmart", "costco", "bestbuy", "shop", "store", "merchandise"], "SHOPPING"),
    # Subscriptions
    (["netflix", "spotify", "hulu", "disney", "apple", "google", "microsoft",
      "subscription", "software", "saas"], "SUBSCRIPTIONS"),
    # Health
    (["pharmacy", "cvs", "walgreen", "doctor", "medical", "dental", "hospital",
      "gym", "fitness", "health"], "HEALTH"),
    # Travel
    (["airline", "delta", "united", "southwest", "hotel", "marriott", "hilton",
      "airbnb", "vrbo", "travel", "expedia"], "TRAVEL"),
    # Investment
    (["fidelity", "vanguard", "schwab", "robinhood", "coinbase", "brokerage",
      "investment", "etf", "dividend"], "INVESTMENT"),
    # Transfer
    (["transfer", "zelle", "venmo", "cashapp", "paypal", "payment"], "TRANSFER"),
    # Bills
    (["utility", "utilities", "electric", "electricity", "water", "gas",
      "power", "sewage", "trash", "waste", "verizon", "att", "t-mobile",
      "sprint", "xfinity", "comcast", "spectrum", "insurance", "geico",
      "progressive", "allstate", "statefarm", "phone bill", "cell",
      "internet", "cable", "bill payment", "bill pay"], "BILLS"),
    # Fees
    (["fee", "interest charge", "late payment", "penalty", "overdraft"], "FEES"),
]


def categorize_transaction(name: str, plaid_category: Optional[str] = None) -> str:
    """Categorize a transaction based on its name and optional Plaid category."""
    name_lower = name.lower()
    plaid_lower = (plaid_category or "").lower()
    search_text = f"{name_lower} {plaid_lower}"

    for keywords, category in CATEGORY_RULES:
        if any(kw in search_text for kw in keywords):
            return category

    return "OTHER"
