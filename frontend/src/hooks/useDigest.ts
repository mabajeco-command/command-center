import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  getWeeklyDigest,
  getDigestHistory,
  getDigestDetail,
  markDigestRead,
  dismissDigest,
} from "../services/api";

export function useWeeklyDigest(enabled = true) {
  return useQuery({
    queryKey: ["digest", "weekly"],
    queryFn: () => getWeeklyDigest(),
    enabled,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
}

export function useDigestHistory(limit = 12) {
  return useQuery({
    queryKey: ["digest", "history", limit],
    queryFn: () => getDigestHistory(limit),
  });
}

export function useDigestDetail(id: number | null) {
  return useQuery({
    queryKey: ["digest", "detail", id],
    queryFn: () => getDigestDetail(id!),
    enabled: !!id,
  });
}

export function useGenerateDigest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => getWeeklyDigest(true),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["digest"] });
    },
  });
}

export function useMarkDigestRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: markDigestRead,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["digest"] });
    },
  });
}

export function useDismissDigest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: dismissDigest,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["digest"] });
    },
  });
}
