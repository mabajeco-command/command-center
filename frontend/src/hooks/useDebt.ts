import { useQuery, useMutation } from "@tanstack/react-query";
import { getDebtSummary, getPayoffPlan, getDebtComparison } from "../services/api";

export function useDebtSummary() {
  return useQuery({
    queryKey: ["debt-summary"],
    queryFn: getDebtSummary,
  });
}

export function usePayoffPlan() {
  return useMutation({
    mutationFn: ({ extra_monthly, strategy }: { extra_monthly: number; strategy: string }) =>
      getPayoffPlan(extra_monthly, strategy),
  });
}

export function useDebtComparison() {
  return useMutation({
    mutationFn: ({ extra_monthly }: { extra_monthly: number }) =>
      getDebtComparison(extra_monthly),
  });
}
