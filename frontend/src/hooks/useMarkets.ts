import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  getMarketIndices,
  getMarketNews,
  getWatchlist,
  getStockDetail,
  addToWatchlist,
  removeFromWatchlist,
  lookupSymbol,
  getAIStockAnalysis,
} from "../services/api";

export function useMarketNews() {
  return useQuery({
    queryKey: ["market-news"],
    queryFn: getMarketNews,
    refetchInterval: 5 * 60 * 1000, // 5 min
    staleTime: 4 * 60 * 1000,
  });
}

export function useIndices() {
  return useQuery({
    queryKey: ["market-indices"],
    queryFn: getMarketIndices,
    refetchInterval: 60 * 1000, // 60s
    staleTime: 30 * 1000,
  });
}

export function useWatchlist() {
  return useQuery({
    queryKey: ["watchlist"],
    queryFn: getWatchlist,
    refetchInterval: 60 * 1000,
    staleTime: 30 * 1000,
  });
}

export function useStockDetail(symbol: string | null) {
  return useQuery({
    queryKey: ["stock-detail", symbol],
    queryFn: () => getStockDetail(symbol!),
    enabled: !!symbol,
    staleTime: 30 * 1000,
  });
}

export function useAddToWatchlist() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: addToWatchlist,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["watchlist"] }),
  });
}

export function useRemoveFromWatchlist() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: removeFromWatchlist,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["watchlist"] }),
  });
}

export function useSymbolLookup() {
  return useMutation({
    mutationFn: lookupSymbol,
  });
}

export function useAIStockAnalysis() {
  return useMutation({
    mutationFn: getAIStockAnalysis,
  });
}
