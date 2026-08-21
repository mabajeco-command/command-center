// Canonical transaction category taxonomy.
// Must stay in sync with backend app/services/categorization_service.py
// (PLAID_CATEGORY_MAP / CATEGORY_RULES outputs).

export const CATEGORIES: string[] = [
  "INCOME", "HOUSING", "FOOD", "TRANSPORT", "SHOPPING", "SUBSCRIPTIONS",
  "BILLS", "HEALTH", "TRAVEL", "INVESTMENT", "TRANSFER", "FEES", "GAMBLING", "OTHER",
];

export interface CategoryStyle {
  bg: string;
  border: string;
  text: string;
}

export const CATEGORY_COLORS: Record<string, CategoryStyle> = {
  INCOME:        { bg: "var(--bg-active)", border: "var(--border-active)", text: "var(--green)" },
  HOUSING:       { bg: "var(--cat-housing-bg)", border: "var(--cat-housing-border)", text: "var(--cat-housing-text)" },
  FOOD:          { bg: "var(--cat-food-bg)", border: "var(--cat-food-border)", text: "var(--cat-food-text)" },
  TRANSPORT:     { bg: "var(--cat-transport-bg)", border: "var(--cat-transport-border)", text: "var(--blue)" },
  SHOPPING:      { bg: "var(--cat-housing-bg)", border: "var(--cat-housing-border)", text: "var(--cat-shopping-text)" },
  SUBSCRIPTIONS: { bg: "var(--bg-amber)", border: "var(--border-amber)", text: "var(--amber)" },
  BILLS:         { bg: "var(--cat-housing-bg)", border: "var(--cat-housing-border)", text: "var(--cat-housing-text)" },
  HEALTH:        { bg: "var(--cat-health-bg)", border: "var(--cat-health-border)", text: "var(--cat-health-text)" },
  TRAVEL:        { bg: "var(--cat-travel-bg)", border: "var(--cat-travel-border)", text: "var(--cat-travel-text)" },
  INVESTMENT:    { bg: "var(--bg-active)", border: "var(--border-active)", text: "var(--green)" },
  TRANSFER:      { bg: "var(--cat-neutral-bg)", border: "var(--border-brand)", text: "var(--text-muted)" },
  FEES:          { bg: "var(--cat-fees-bg)", border: "var(--cat-fees-border)", text: "var(--red)" },
  GAMBLING:      { bg: "var(--cat-fees-bg)", border: "var(--cat-fees-border)", text: "var(--red)" },
  OTHER:         { bg: "var(--cat-neutral-bg)", border: "var(--border-brand)", text: "var(--text-muted)" },
};

export function getCategoryStyle(cat: string): CategoryStyle {
  return CATEGORY_COLORS[cat.toUpperCase()] || CATEGORY_COLORS.OTHER;
}
