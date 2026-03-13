import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  getInvestmentHoldings,
  getInvestmentAllocation,
  getPortfolioAnalysis,
  syncInvestments,
} from "../services/api";

export function useHoldings() {
  return useQuery({
    queryKey: ["investment-holdings"],
    queryFn: getInvestmentHoldings,
    staleTime: 5 * 60 * 1000,
  });
}

export function useAllocation(userAge?: number) {
  return useQuery({
    queryKey: ["investment-allocation", userAge],
    queryFn: () => getInvestmentAllocation(userAge),
    staleTime: 5 * 60 * 1000,
  });
}

export function usePortfolioAnalysis(userAge?: number) {
  return useMutation({
    mutationFn: () => getPortfolioAnalysis(userAge),
  });
}

export function useSyncInvestments() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: syncInvestments,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["investment-holdings"] });
      qc.invalidateQueries({ queryKey: ["investment-allocation"] });
    },
  });
}
