import axios from "axios";

const API_BASE = `${import.meta.env.VITE_API_BASE ?? "http://localhost:8101"}/api/v1`;

const api = axios.create({
  baseURL: API_BASE,
  headers: {
    "Content-Type": "application/json",
  },
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const message =
      error.response?.data?.detail ||
      error.response?.data?.message ||
      error.message ||
      "An unexpected error occurred";

    console.error("[API Error]", message);
    return Promise.reject(error);
  }
);

export default api;

// ── Types ──────────────────────────────────────────────────────────

export interface Account {
  account_id: number;
  name: string;
  type: string;
  balance: number;
  source?: string;
  last_updated?: string | null;
}

export interface AccountDetail {
  id: number;
  name: string;
  official_name: string | null;
  type: string;
  subtype: string | null;
  current_balance: number | null;
  available_balance: number | null;
  currency: string;
  institution_name: string | null;
  last_synced: string | null;
  created_at: string;
  source: string;
  last_updated: string | null;
  notes: string | null;
  interest_rate: number | null;
  min_payment: number | null;
  is_business: boolean;
}

export interface ManualAccountCreate {
  name: string;
  type: string;
  subtype?: string;
  balance: number;
  institution_name?: string;
  interest_rate?: number;
  min_payment?: number;
  notes?: string;
}

export interface ManualAccountUpdate {
  balance?: number;
  name?: string;
  institution_name?: string;
  interest_rate?: number;
  min_payment?: number;
  notes?: string;
}

export interface AccountSummary {
  total_assets: number;
  total_liabilities: number;
  net_worth: number;
  account_count: number;
}

export interface NetWorthCurrent {
  total_assets: number;
  total_liabilities: number;
  net_worth: number;
  breakdown: {
    assets: Account[];
    liabilities: Account[];
  };
}

export interface NetWorthSnapshot {
  id: number;
  date: string;
  total_assets: number;
  total_liabilities: number;
  net_worth: number;
  created_at: string;
}

export interface Transaction {
  id: number;
  account_id: number;
  amount: number;
  date: string;
  name: string;
  merchant_name: string | null;
  category: string | null;
  subcategory: string | null;
  pending: boolean;
  notes: string | null;
  tags: string | null;
  plaid_category: string | null;
  created_at: string;
}

export interface TransactionPage {
  items: Transaction[];
  total: number;
  page: number;
  limit: number;
  pages: number;
  // Money totals across the entire filtered set, not just this page
  total_in: number;
  total_out: number;
  net: number;
}

export interface TransactionSummary {
  start_date: string;
  end_date: string;
  total_income: number;
  total_spending: number;
  net: number;
  transaction_count: number;
}

export interface Goal {
  id: number;
  name: string;
  description: string | null;
  goal_type: string;
  target_amount: number;
  current_amount: number;
  target_date: string | null;
  status: string;
  progress_pct: number;
  created_at: string;
  updated_at: string;
}

export interface BudgetItem {
  id: number;
  category: string;
  monthly_limit: number;
  is_active: boolean;
  spent_this_month: number;
  remaining: number;
  percent_used: number;
  status: "ON_TRACK" | "WARNING" | "EXCEEDED";
  transaction_count: number;
  days_remaining_in_month: number;
  projected_spending: number;
  created_at: string;
  updated_at: string;
}

export interface BudgetSummary {
  month: string;
  total_budgeted: number;
  total_spent: number;
  total_remaining: number;
  categories_on_track: number;
  categories_warning: number;
  categories_exceeded: number;
  unbudgeted_spending: number;
  unbudgeted_categories: { category: string; spent: number }[];
  budgets: BudgetItem[];
}

// ── API Functions ──────────────────────────────────────────────────

// Net Worth
export const getNetworthCurrent = () =>
  api.get<NetWorthCurrent>("/networth/current").then((r) => r.data);

export const getNetworthHistory = (period: "7d" | "30d" | "90d" | "1y" | "all") =>
  api.get<NetWorthSnapshot[]>("/networth/history", { params: { period } }).then((r) => r.data);

export const takeSnapshot = () =>
  api.post<NetWorthSnapshot>("/networth/snapshot").then((r) => r.data);

export interface SchedulerStatus {
  enabled: boolean;
  next_run: string | null;
  last_run: string | null;
  total_snapshots: number;
}

export const getSchedulerStatus = () =>
  api.get<SchedulerStatus>("/networth/scheduler-status").then((r) => r.data);

// Net Worth Milestones
export interface Milestone {
  label: string;
  target: number;
  reached: boolean;
  reached_date: string | null;
  progress_pct: number;
}

export interface NextMilestone {
  label: string;
  target: number;
  remaining: number;
  progress_pct: number;
}

export interface MilestonesResponse {
  current_net_worth: number;
  milestones: Milestone[];
  next_milestone: NextMilestone | null;
}

export const getMilestones = () =>
  api.get<MilestonesResponse>("/networth/milestones").then((r) => r.data);

// Wealth Score
export interface WealthScoreComponent {
  name: string;
  score: number;
  max: number;
  weighted: number;
  detail: string;
}

export interface WealthScoreResponse {
  score: number;
  grade: string;
  components: WealthScoreComponent[];
  ai_summary: string;
}

export const getWealthScore = () =>
  api.get<WealthScoreResponse>("/networth/wealth-score").then((r) => r.data);

// Transactions
export interface TransactionParams {
  page?: number;
  limit?: number;
  account_id?: number;
  category?: string;
  start_date?: string;
  end_date?: string;
  search?: string;
  flow?: "income" | "expense";
}

export const getTransactions = (params?: TransactionParams) =>
  api.get<TransactionPage>("/transactions", { params }).then((r) => r.data);

export const getTransactionSummary = (start_date: string, end_date: string, account_id?: number) =>
  api.get<TransactionSummary>("/transactions/summary", {
    params: { start_date, end_date, ...(account_id ? { account_id } : {}) },
  }).then((r) => r.data);

export const updateTransaction = (id: number, data: { notes?: string; tags?: string; category?: string }) =>
  api.patch<Transaction>(`/transactions/${id}`, data).then((r) => r.data);

export const recategorizeTransactions = () =>
  api.post<{ updated: number; total: number }>("/transactions/recategorize").then((r) => r.data);

// Calendar / Monthly P&L
export interface CalendarMonth {
  year: number;
  month: number;
  label: string;
  total_income: number;
  total_spending: number;
  net: number;
  transaction_count: number;
}

export interface CalendarResponse {
  months: CalendarMonth[];
}

export interface CalendarCategoryItem {
  category: string;
  amount: number;
  is_income: boolean;
  transaction_count: number;
}

export interface CalendarTopTx {
  id: number;
  name: string;
  amount: number;
  date: string;
  category: string;
}

export interface CalendarTransferTx extends CalendarTopTx {
  direction: "in" | "out";
}

export interface CalendarMonthDetail {
  year: number;
  month: number;
  label: string;
  total_income: number;
  total_spending: number;
  net: number;
  transaction_count: number;
  categories: CalendarCategoryItem[];
  top_expenses: CalendarTopTx[];
  top_income: CalendarTopTx[];
  // Internal transfers — money moved between own accounts; excluded
  // from income/spending
  transfers: {
    total_moved: number;
    transaction_count: number;
    top: CalendarTransferTx[];
  };
}

export const getCalendar = () =>
  api.get<CalendarResponse>("/transactions/calendar").then((r) => r.data);

export const getCalendarMonth = (year: number, month: number) =>
  api.get<CalendarMonthDetail>(`/transactions/calendar/${year}/${month}`).then((r) => r.data);

// Recurring Transactions
export interface RecurringItem {
  name: string;
  normalized_name: string;
  frequency: "MONTHLY" | "WEEKLY" | "BIWEEKLY" | "ANNUAL";
  confidence: "HIGH" | "MEDIUM" | "LOW";
  avg_amount: number;
  is_income: boolean;
  last_date: string;
  next_expected: string;
  transaction_count: number;
  category: string;
  account_id: number;
}

export interface RecurringSummary {
  total_monthly_recurring_expenses: number;
  total_monthly_recurring_income: number;
  monthly_net_recurring: number;
  subscription_count: number;
  bill_count: number;
  income_count: number;
}

export interface RecurringResponse {
  recurring: RecurringItem[];
  summary: RecurringSummary;
}

export interface RecurringSummaryResponse extends RecurringSummary {
  top_names: string[];
}

export const getRecurringTransactions = () =>
  api.get<RecurringResponse>("/transactions/recurring").then((r) => r.data);

export const getRecurringSummary = () =>
  api.get<RecurringSummaryResponse>("/transactions/recurring/summary").then((r) => r.data);

// Upcoming Payments
export interface UpcomingPayment {
  name: string;
  expected_date: string;
  days_until: number;
  amount: number;
  category: string;
  frequency: string;
  confidence: string;
  account_id: number;
  account_name: string;
  is_income: boolean;
}

export interface CashFlowDay {
  date: string;
  balance_start: number;
  payments_due: { name: string; amount: number }[];
  balance_end: number;
}

export interface UpcomingResponse {
  upcoming: UpcomingPayment[];
  cash_flow_projection: CashFlowDay[];
  total_due_next_30_days: number;
  lowest_projected_balance: number;
  lowest_balance_date: string;
  danger_threshold: number;
  danger_detected: boolean;
  starting_balance: number;
}

export const getUpcomingPayments = () =>
  api.get<UpcomingResponse>("/transactions/upcoming").then((r) => r.data);

// Spending Trends
export interface TrendMonth {
  month: string;
  month_short: string;
  year: number;
  month_num: number;
  total_spending: number;
  total_income: number;
  net: number;
  by_category: Record<string, number>;
  mom_change_pct?: number;
}

export interface TrendsResponse {
  months: TrendMonth[];
  all_categories: string[];
  period: string;
}

export const getSpendingTrends = (months = 6) =>
  api.get<TrendsResponse>("/transactions/trends", { params: { months } }).then((r) => r.data);

// Accounts
export const getAccounts = () =>
  api.get<AccountDetail[]>("/accounts").then((r) => r.data);

export const getAccountSummary = () =>
  api.get<AccountSummary>("/accounts/summary").then((r) => r.data);

export const getAccount = (id: number) =>
  api.get<AccountDetail>(`/accounts/${id}`).then((r) => r.data);

export const deleteAccount = (id: number) =>
  api.delete(`/accounts/${id}`);

export const createManualAccount = (data: ManualAccountCreate) =>
  api.post<AccountDetail>("/accounts/manual", data).then((r) => r.data);

export const updateManualAccount = (id: number, data: ManualAccountUpdate) =>
  api.patch<AccountDetail>(`/accounts/manual/${id}`, data).then((r) => r.data);

export const setAccountBusiness = (id: number, is_business: boolean) =>
  api.patch<AccountDetail>(`/accounts/${id}`, { is_business }).then((r) => r.data);

// Goals
export const getGoals = (params?: { status?: string; goal_type?: string }) =>
  api.get<Goal[]>("/goals", { params }).then((r) => r.data);

export const createGoal = (data: {
  name: string;
  goal_type: string;
  target_amount: number;
  target_date?: string;
  description?: string;
}) => api.post<Goal>("/goals", data).then((r) => r.data);

export const updateGoal = (id: number, data: Partial<Goal>) =>
  api.patch<Goal>(`/goals/${id}`, data).then((r) => r.data);

export const deleteGoal = (id: number) =>
  api.delete(`/goals/${id}`);

// Plaid
export const getLinkToken = () =>
  api.post<{ link_token: string }>("/plaid/link-token").then((r) => r.data);

export const exchangeToken = (public_token: string, institution_id: string) =>
  api.post("/plaid/exchange-token", { public_token, institution_id }).then((r) => r.data);

export const syncAccounts = () =>
  api.post<{ accounts_updated: number; transactions_added: number }>("/plaid/sync").then((r) => r.data);

export interface SyncStatus {
  last_synced: string | null;
  syncing: boolean;
  items_needing_relink: string[];
}

export const getSyncStatus = () =>
  api.get<SyncStatus>("/plaid/sync-status").then((r) => r.data);

// Bills
export interface Bill {
  id: number;
  name: string;
  amount: number | null;
}

export const getBills = () =>
  api.get<Bill[]>("/bills").then((r) => r.data);

export const createBill = (data: { name: string; amount: number | null }) =>
  api.post<Bill>("/bills", data).then((r) => r.data);

export const updateBill = (id: number, data: { name?: string; amount?: number | null }) =>
  api.patch<Bill>(`/bills/${id}`, data).then((r) => r.data);

export const deleteBill = (id: number) =>
  api.delete(`/bills/${id}`);

// AI Advisor
export interface AIKeyNumber {
  label: string;
  value: string;
  type: "positive" | "negative" | "neutral";
}

export interface AIInsight {
  id: string;
  tag: "ALERT" | "WARN" | "GOOD" | "INFO";
  priority: "HIGH" | "MEDIUM" | "LOW";
  title: string;
  subtitle: string;
  detail: string;
  key_numbers: AIKeyNumber[];
  opening_message: string;
}

export interface AIInsightsResponse {
  insights: AIInsight[];
  generated_at: string;
}

export interface AIChatResponse {
  response: string;
  tokens_used: number;
}

export const getAIInsights = () =>
  api.post<AIInsightsResponse>("/ai/insights").then((r) => r.data);

export const sendAIChat = (message: string, history: { role: string; content: string }[]) =>
  api.post<AIChatResponse>("/ai/chat", { message, history }).then((r) => r.data);

export const sendInsightChat = (
  insight_id: string,
  insight_title: string,
  insight_detail: string,
  message: string,
  history: { role: string; content: string }[],
) =>
  api
    .post<AIChatResponse>("/ai/insight-chat", {
      insight_id,
      insight_title,
      insight_detail,
      message,
      history,
    })
    .then((r) => r.data);

// Budgets
export const getBudgets = () =>
  api.get<BudgetItem[]>("/budgets").then((r) => r.data);

export const getBudgetSummary = () =>
  api.get<BudgetSummary>("/budgets/summary").then((r) => r.data);

export const createBudget = (data: { category: string; monthly_limit: number }) =>
  api.post<BudgetItem>("/budgets", data).then((r) => r.data);

export const updateBudget = (id: number, data: { monthly_limit?: number; is_active?: boolean }) =>
  api.patch<BudgetItem>(`/budgets/${id}`, data).then((r) => r.data);

export const deleteBudget = (id: number) =>
  api.delete(`/budgets/${id}`);

// Markets
export interface MarketIndex {
  symbol: string;
  name: string;
  price: number;
  change: number;
  change_pct: number;
}

export interface MarketHeadline {
  headline: string;
  summary: string;
  source: string;
  url: string;
  datetime: number;
}

export interface WatchlistItemData {
  symbol: string;
  name: string;
  price: number;
  change: number;
  change_pct: number;
  high: number;
  low: number;
  sparkline: number[];
}

export interface StockCandles {
  // Accumulated from daily quotes (Finnhub free tier has no candles)
  closes: number[];
  dates: string[];
  supported: boolean;
  source?: string;
}

export interface CompanyProfile {
  name: string | null;
  ticker: string | null;
  logo: string | null;
  industry: string | null;
  market_cap: number | null;
  exchange: string | null;
  currency: string | null;
  ipo: string | null;
  weburl: string | null;
}

export interface StockQuote {
  symbol: string;
  price: number;
  change: number;
  change_pct: number;
  high: number;
  low: number;
  open: number;
  prev_close: number;
  timestamp: number;
}

export interface StockDetail {
  symbol: string;
  quote: StockQuote;
  candles: StockCandles;
  news: MarketHeadline[];
  profile: CompanyProfile;
}

export interface SymbolLookupResult {
  symbol: string;
  name: string;
  price: number;
  change: number;
  change_pct: number;
  high: number;
  low: number;
  industry?: string;
  exchange?: string;
}

export interface AIStockAnalysis {
  symbol: string;
  analysis: string;
  sentiment: "BULLISH" | "BEARISH" | "NEUTRAL";
  key_points: string[];
  disclaimer: string;
}

export const getMarketIndices = () =>
  api.get<{ indices: MarketIndex[] }>("/markets/indices").then((r) => r.data);

export const getMarketNews = () =>
  api.get<{ headlines: MarketHeadline[] }>("/markets/news").then((r) => r.data);

export const getWatchlist = () =>
  api.get<{ watchlist: WatchlistItemData[] }>("/markets/watchlist").then((r) => r.data);

export const addToWatchlist = (symbol: string) =>
  api.post("/markets/watchlist", { symbol }).then((r) => r.data);

export const removeFromWatchlist = (symbol: string) =>
  api.delete(`/markets/watchlist/${symbol}`).then((r) => r.data);

export const getStockDetail = (symbol: string) =>
  api.get<StockDetail>(`/markets/quote/${symbol}`).then((r) => r.data);

export const lookupSymbol = (symbol: string) =>
  api.get<SymbolLookupResult>(`/markets/lookup/${symbol}`).then((r) => r.data);

export const getAIStockAnalysis = (symbol: string) =>
  api.post<AIStockAnalysis>("/markets/ai-analysis", { symbol }).then((r) => r.data);

// Retirement Projector
export interface RetirementProjectionRequest {
  current_age: number;
  retirement_age: number;
  current_savings: number;
  monthly_contribution: number;
  expected_annual_return: number;
  retirement_monthly_expense: number;
}

export interface RetirementProjectionPoint {
  age: number;
  year: number;
  balance: number;
}

export interface RetirementProjection {
  total_at_retirement: number;
  required_nest_egg: number;
  on_track: boolean;
  shortfall: number;
  current_monthly_contribution: number;
  needed_monthly_contribution: number;
  contribution_gap: number;
  years_to_retirement: number;
  yearly_projection: RetirementProjectionPoint[];
}

export interface RetirementAIAnalysis {
  analysis: string;
  tokens_used: number;
}

export const getRetirementProjection = (data: RetirementProjectionRequest) =>
  api.post<RetirementProjection>("/retirement/project", data).then((r) => r.data);

// Scenario Planner
export interface ScenarioImpact {
  net_worth_change?: number;
  monthly_cash_flow_change?: number;
  projected_net_worth?: number;
  net_worth_change_from_today?: number;
  equity_built?: number;
  description: string;
}

export interface ScenarioResponse {
  scenario: string;
  assumptions: string[];
  impacts: Record<string, ScenarioImpact>;
  verdict: string;
  verdict_color: string;
  ai_analysis: string;
  key_question: string;
  tokens_used: number;
}

export const analyzeScenario = (scenario: string, time_horizons: number[] = [1, 5, 10]) =>
  api.post<ScenarioResponse>("/ai/scenario", { scenario, time_horizons }).then((r) => r.data);

// Tax Insights
export interface TaxInsight {
  category: string;
  title: string;
  detail: string;
  estimated_savings: number | null;
  priority: "HIGH" | "MEDIUM" | "LOW";
  action: string;
}

export interface TaxSummary {
  estimated_annual_income: number;
  estimated_federal_tax: number;
  estimated_effective_rate: number;
  disclaimer: string;
}

export interface TaxInsightsResponse {
  tax_year: number;
  generated_at: string;
  insights: TaxInsight[];
  estimated_tax_summary: TaxSummary;
  tokens_used: number;
}

export const getTaxInsights = () =>
  api.get<TaxInsightsResponse>("/ai/tax-insights").then((r) => r.data);

export const getRetirementAIAnalysis = (data: {
  current_age: number;
  retirement_age: number;
  current_savings: number;
  monthly_contribution: number;
  expected_annual_return: number;
  retirement_monthly_expense: number;
  total_at_retirement: number;
  required_nest_egg: number;
  on_track: boolean;
  shortfall: number;
  current_monthly_contribution_result: number;
  needed_monthly_contribution: number;
  contribution_gap: number;
}) => api.post<RetirementAIAnalysis>("/retirement/ai-analysis", data).then((r) => r.data);

// Investments
export interface InvestmentHolding {
  ticker: string | null;
  name: string;
  type: string;
  value: number;
  quantity: number;
  price: number;
  cost_basis: number | null;
  gain_loss: number | null;
  gain_loss_pct: number | null;
  account: string;
  weight: number;
  price_source: "live" | "last_sync";
}

export interface HoldingsResponse {
  holdings: InvestmentHolding[];
  total_portfolio_value: number;
  total_gain_loss: number;
  total_gain_loss_pct: number;
  live_pricing_count: number;
  as_of: string;
}

export interface AllocationEntry {
  value: number;
  pct: number;
  target: number;
}

export interface AllocationResponse {
  allocation: Record<string, AllocationEntry>;
  target_allocation: string;
  user_age: number;
  rebalancing_needed: boolean;
  drift_threshold_exceeded: string[];
}

export interface PortfolioAnalysis {
  analysis: string;
  recommendations: string[];
  risk_flags: string[];
  tokens_used?: number;
}

export const getInvestmentHoldings = () =>
  api.get<HoldingsResponse>("/investments/holdings").then((r) => r.data);

export const getInvestmentAllocation = (user_age?: number) =>
  api.get<AllocationResponse>("/investments/allocation", { params: user_age ? { user_age } : {} }).then((r) => r.data);

export const getPortfolioAnalysis = (user_age?: number) =>
  api.get<PortfolioAnalysis>("/investments/analysis", { params: user_age ? { user_age } : {} }).then((r) => r.data);

export const syncInvestments = () =>
  api.post<{ holdings_synced: number }>("/investments/sync").then((r) => r.data);

// Weekly Digest
export interface DigestSections {
  headline: string;
  net_worth: {
    change: number;
    change_pct: number;
    current: number;
    narrative: string;
  };
  spending: {
    total: number;
    vs_weekly_avg: number;
    on_budget: number;
    over_budget: number;
    over_budget_category: string | null;
    over_budget_amount: number;
    narrative: string;
  };
  biggest_transaction: {
    name: string;
    amount: number;
    date: string | null;
    narrative: string;
  };
  goals: {
    summary: string;
    highlight_goal: string | null;
    progress_change: number;
  };
  action_item: {
    title: string;
    detail: string;
    priority: "HIGH" | "MEDIUM" | "LOW";
  };
}

export interface WeeklyDigest {
  id: number;
  week_label: string;
  generated_at: string | null;
  is_read: boolean;
  dismissed_at: string | null;
  sections: DigestSections;
}

export interface DigestHistoryItem {
  id: number;
  week_label: string;
  generated_at: string | null;
  is_read: boolean;
  headline: string;
}

export const getWeeklyDigest = () =>
  api.get<WeeklyDigest | null>("/ai/weekly-digest").then((r) => r.data);

export const generateWeeklyDigest = () =>
  api.post<WeeklyDigest>("/ai/weekly-digest/generate").then((r) => r.data);

export const getDigestHistory = (limit?: number) =>
  api.get<DigestHistoryItem[]>("/ai/digests", { params: limit ? { limit } : {} }).then((r) => r.data);

export const getDigestDetail = (id: number) =>
  api.get<WeeklyDigest>(`/ai/digests/${id}`).then((r) => r.data);

export const markDigestRead = (id: number) =>
  api.post(`/ai/digests/${id}/read`).then((r) => r.data);

export const dismissDigest = (id: number) =>
  api.post(`/ai/digests/${id}/dismiss`).then((r) => r.data);

// ── Business (Homewick) ────────────────────────────────────────────
// NOTE: /business/summary and /business/contractors send money in CENTS.
// /business/pnl sends DOLLARS (same convention as transactions:
// amount < 0 = money in).

export interface BusinessRevenueMonth {
  month: string; // "2026-03"
  membership_cents: number;
  one_off_cents: number;
}

export interface BusinessSummary {
  available: boolean;
  error?: string;
  mrr_cents: number;
  active_members: number;
  paused_members: number;
  pending_cancellation: number;
  canceled_members: number;
  new_members_this_month: number;
  ytd_revenue_cents: number;
  revenue_by_month: BusinessRevenueMonth[];
  as_of: string;
}

export interface BusinessContractor {
  id: string;
  name: string;
  is_active: boolean;
  hired_on: string | null;
  pay_percent: number | null;
  ytd_paid_cents: number;
  unpaid_cents: number;
  last_paid_at: string | null;
  needs_1099: boolean;
}

export interface BusinessContractorsResponse {
  available: boolean;
  error?: string;
  contractors: BusinessContractor[];
  total_ytd_paid_cents: number;
  count_needing_1099: number;
  as_of: string;
}

export interface BusinessPnlAccount {
  id: number;
  name: string;
  balance: number;
}

export interface BusinessPnlMonth {
  month: string;
  income: number;
  expenses: number;
}

export interface BusinessPnlTransaction {
  id: number;
  date: string;
  name: string;
  amount: number; // dollars; amount < 0 = money in
  category: string | null;
}

export interface BusinessPnl {
  has_business_accounts: boolean;
  accounts: BusinessPnlAccount[];
  mtd_income: number;
  mtd_expenses: number;
  mtd_net: number;
  monthly: BusinessPnlMonth[];
  recent: BusinessPnlTransaction[];
}

export const getBusinessSummary = () =>
  api.get<BusinessSummary>("/business/summary").then((r) => r.data);

export const getBusinessContractors = () =>
  api.get<BusinessContractorsResponse>("/business/contractors").then((r) => r.data);

export const getBusinessPnl = () =>
  api.get<BusinessPnl>("/business/pnl").then((r) => r.data);
