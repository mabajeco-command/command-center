import { useState, useCallback, useEffect, useRef } from "react";
import { usePlaidLink as usePlaidLinkLib } from "react-plaid-link";
import { useQueryClient } from "@tanstack/react-query";
import api from "../services/api";

interface UsePlaidLinkReturn {
  open: () => void;
  loading: boolean;
  error: string | null;
  success: string | null;
  clearMessages: () => void;
}

export function usePlaidLink(): UsePlaidLinkReturn {
  const [linkToken, setLinkToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const pendingOpen = useRef(false);
  const queryClient = useQueryClient();

  const clearMessages = useCallback(() => {
    setError(null);
    setSuccess(null);
  }, []);

  const onSuccess = useCallback(
    async (publicToken: string, metadata: any) => {
      setLoading(true);
      setError(null);
      try {
        const res = await api.post("/plaid/exchange-token", {
          public_token: publicToken,
          institution_id: metadata.institution?.institution_id ?? "",
        });
        setSuccess(
          `Connected ${res.data.institution} — ${res.data.accounts_linked} account(s) linked`
        );
        queryClient.invalidateQueries({ queryKey: ["accounts"] });
        queryClient.invalidateQueries({ queryKey: ["networth"] });
        queryClient.invalidateQueries({ queryKey: ["transactions"] });
        queryClient.invalidateQueries({ queryKey: ["goals"] });
      } catch (err: any) {
        const msg =
          err.response?.data?.detail || err.message || "Failed to link account";
        setError(msg);
      } finally {
        setLoading(false);
        setLinkToken(null);
      }
    },
    [queryClient]
  );

  const onExit = useCallback(() => {
    setLinkToken(null);
    setLoading(false);
    pendingOpen.current = false;
  }, []);

  const { open, ready } = usePlaidLinkLib({
    token: linkToken,
    onSuccess,
    onExit,
  });

  // Auto-open Plaid Link once the token is set and library is ready
  useEffect(() => {
    if (linkToken && ready && pendingOpen.current) {
      pendingOpen.current = false;
      setLoading(false);
      open();
    }
  }, [linkToken, ready, open]);

  const startLink = useCallback(async () => {
    setLoading(true);
    setError(null);
    setSuccess(null);
    pendingOpen.current = true;
    try {
      const res = await api.post("/plaid/link-token");
      setLinkToken(res.data.link_token);
    } catch (err: any) {
      const msg =
        err.response?.data?.detail ||
        err.message ||
        "Failed to create link token";
      setError(msg);
      setLoading(false);
      pendingOpen.current = false;
    }
  }, []);

  return {
    open: startLink,
    loading,
    error,
    success,
    clearMessages,
  };
}
