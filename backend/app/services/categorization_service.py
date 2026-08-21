from typing import Optional

from sqlalchemy.orm import Session

# ── Plaid personal_finance_category → our categories ─────────────────
PLAID_CATEGORY_MAP = {
    # Income
    "INCOME": "INCOME",
    "INCOME_WAGES": "INCOME",
    "INCOME_OTHER_INCOME": "INCOME",
    # Food
    "FOOD_AND_DRINK": "FOOD",
    "FOOD_AND_DRINK_RESTAURANTS": "FOOD",
    "FOOD_AND_DRINK_FAST_FOOD": "FOOD",
    "FOOD_AND_DRINK_COFFEE": "FOOD",
    "FOOD_AND_DRINK_GROCERIES": "FOOD",
    # Transport
    "TRANSPORTATION": "TRANSPORT",
    "TRANSPORTATION_GAS": "TRANSPORT",
    "TRANSPORTATION_PARKING": "TRANSPORT",
    "TRANSPORTATION_PUBLIC_TRANSIT": "TRANSPORT",
    "TRANSPORTATION_TAXIS": "TRANSPORT",
    "TRANSPORTATION_CAR_SERVICES": "TRANSPORT",
    # Shopping
    "GENERAL_MERCHANDISE": "SHOPPING",
    "GENERAL_MERCHANDISE_ONLINE_MARKETPLACES": "SHOPPING",
    "GENERAL_MERCHANDISE_DISCOUNT_STORES": "SHOPPING",
    "GENERAL_MERCHANDISE_CLOTHING_AND_ACCESSORIES": "SHOPPING",
    # Housing / Bills
    "RENT_AND_UTILITIES": "BILLS",
    "RENT_AND_UTILITIES_GAS_AND_ELECTRICITY": "BILLS",
    "RENT_AND_UTILITIES_INTERNET_AND_CABLE": "BILLS",
    "RENT_AND_UTILITIES_TELEPHONE": "BILLS",
    "RENT_AND_UTILITIES_WATER": "BILLS",
    "RENT_AND_UTILITIES_RENT": "HOUSING",
    # Entertainment
    "ENTERTAINMENT": "SHOPPING",
    "ENTERTAINMENT_SPORTING_EVENTS": "SHOPPING",
    "ENTERTAINMENT_CASINOS_AND_GAMBLING": "GAMBLING",
    "GAMBLING": "GAMBLING",
    # Health
    "MEDICAL": "HEALTH",
    "MEDICAL_PHARMACIES_AND_SUPPLEMENTS": "HEALTH",
    "MEDICAL_DOCTOR_VISITS": "HEALTH",
    "MEDICAL_HOSPITALS": "HEALTH",
    # Travel
    "TRAVEL": "TRAVEL",
    "TRAVEL_FLIGHTS": "TRAVEL",
    "TRAVEL_HOTELS_AND_MOTELS": "TRAVEL",
    "TRAVEL_CAR_RENTALS": "TRAVEL",
    # Subscriptions
    "SUBSCRIPTION": "SUBSCRIPTIONS",
    "ENTERTAINMENT_MUSIC_AND_AUDIO": "SUBSCRIPTIONS",
    "ENTERTAINMENT_STREAMING_SERVICES": "SUBSCRIPTIONS",
    "ENTERTAINMENT_VIDEO_GAMES": "SUBSCRIPTIONS",
    # Financial
    "BANK_FEES": "FEES",
    "BANK_FEES_OVERDRAFT": "FEES",
    "BANK_FEES_ATM_FEES": "FEES",
    "LOAN_PAYMENTS": "TRANSFER",
    "TRANSFER_IN": "TRANSFER",
    "TRANSFER_OUT": "TRANSFER",
    # Investment
    "INVESTMENTS": "INVESTMENT",
}

# ── Keyword rules (fallback) ────────────────────────────────────────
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
    # Gambling
    (["prizepicks", "draftkings", "fanduel", "betmgm", "caesars",
      "pointsbet", "barstool", "bet365", "bovada", "betonline",
      "wynnbet", "betrivers", "unibet", "superbook", "fanatics betting",
      "espnbet", "hardrock bet", "sportsbetting", "sportsbook",
      "casino", "poker", "lottery", "powerball", "mega millions",
      "scratch ticket", "horse racing", "parlay", "futures bet"], "GAMBLING"),
    # Fees
    (["fee", "interest charge", "late payment", "penalty", "overdraft"], "FEES"),
]


def _categorize_by_keywords(name: str, plaid_category: Optional[str] = None) -> str:
    """Categorize using keyword matching against name and legacy Plaid category."""
    search_text = f"{name.lower()} {(plaid_category or '').lower()}"
    for keywords, category in CATEGORY_RULES:
        if any(kw in search_text for kw in keywords):
            return category
    return "OTHER"


def _categorize_by_plaid(plaid_personal_finance_cat: str) -> Optional[str]:
    """Map Plaid personal_finance_category to our category."""
    upper = plaid_personal_finance_cat.upper()
    # Try exact match
    mapped = PLAID_CATEGORY_MAP.get(upper)
    if mapped:
        return mapped
    # Try progressively shorter underscore-prefixes (longest first) so
    # multi-word primaries like FOOD_AND_DRINK still match
    parts = upper.split("_")
    for i in range(len(parts) - 1, 0, -1):
        mapped = PLAID_CATEGORY_MAP.get("_".join(parts[:i]))
        if mapped:
            return mapped
    return None


def categorize_transaction(
    name: str,
    plaid_category: Optional[str] = None,
    merchant_name: Optional[str] = None,
    db: Optional[Session] = None,
) -> str:
    """
    Categorization priority:
    1. Merchant memory (user manual overrides)
    2. Plaid personal_finance_category
    3. Keyword matching
    4. OTHER
    """
    # 1. Check merchant memory
    if db and merchant_name:
        from app.models.merchant_category_memory import MerchantCategoryMemory
        memory = (
            db.query(MerchantCategoryMemory)
            .filter(MerchantCategoryMemory.merchant_name == merchant_name.lower().strip())
            .first()
        )
        if memory:
            return memory.category

    # 2. Use Plaid's personal_finance_category
    if plaid_category:
        mapped = _categorize_by_plaid(plaid_category)
        if mapped:
            return mapped

    # 3. Keyword matching
    return _categorize_by_keywords(name, plaid_category)
