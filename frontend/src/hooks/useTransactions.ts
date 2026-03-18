import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  getTransactions,
  getTransactionSummary,
  updateTransaction,
  getRecurringTransactions,
  getRecurringSummary,
  getCalendar,
  getCalendarMonth,
  getUpcomingPayments,
  getSpendingTrends,
  type TransactionParams,
} from "../services/api";

export function useTransactions(params?: TransactionParams) {
  return useQuery({
    queryKey: ["transactions", params],
    queryFn: () => getTransactions(params),
  });
}

export function useTransactionSummary(start_date: string, end_date: string, account_id?: number) {
  return useQuery({
    queryKey: ["tx-summary", start_date, end_date, account_id],
    queryFn: () => getTransactionSummary(start_date, end_date, account_id),
    enabled: !!start_date && !!end_date,
  });
}

export function useRecurringTransactions() {
  return useQuery({
    queryKey: ["recurring"],
    queryFn: () => getRecurringTransactions(),
  });
}

export function useRecurringSummary() {
  return useQuery({
    queryKey: ["recurring-summary"],
    queryFn: () => getRecurringSummary(),
  });
}

export function useCalendar() {
  return useQuery({
    queryKey: ["calendar"],
    queryFn: () => getCalendar(),
  });
}

export function useCalendarMonth(year: number, month: number) {
  return useQuery({
    queryKey: ["calendar-month", year, month],
    queryFn: () => getCalendarMonth(year, month),
    enabled: !!year && !!month,
  });
}

export function useUpcomingPayments() {
  return useQuery({
    queryKey: ["upcoming-payments"],
    queryFn: () => getUpcomingPayments(),
  });
}

export function useSpendingTrends(months = 6) {
  return useQuery({
    queryKey: ["spending-trends", months],
    queryFn: () => getSpendingTrends(months),
  });
}

export function useUpdateTransaction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: { notes?: string; tags?: string; category?: string } }) =>
      updateTransaction(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
    },
  });
}
