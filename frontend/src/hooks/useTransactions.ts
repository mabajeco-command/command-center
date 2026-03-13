import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  getTransactions,
  getTransactionSummary,
  updateTransaction,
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
