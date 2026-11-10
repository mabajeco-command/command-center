import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  getCredit,
  uploadCreditDocument,
  addCreditScore,
  deleteCreditScore,
  setCreditDecision,
  addCreditDispute,
  updateCreditDispute,
  deleteCreditDispute,
} from "../services/api";

const KEY = ["credit"];

export function useCredit() {
  return useQuery({
    queryKey: KEY,
    queryFn: getCredit,
    staleTime: 30 * 1000,
    // Poll while the agent is still reading an uploaded report (it can take a few minutes).
    refetchInterval: (query) =>
      query.state.data?.uploads.some((u) => u.status === "queued" || u.status === "reading") ? 5000 : false,
  });
}

function useCreditMutation<T>(fn: (vars: T) => Promise<unknown>) {
  const queryClient = useQueryClient();
  return useMutation({ mutationFn: fn, onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }) });
}

export const useUploadCreditDocuments = () =>
  useCreditMutation(async (files: File[]) => {
    for (const file of files) await uploadCreditDocument(file);
  });
export const useAddCreditScore = () => useCreditMutation(addCreditScore);
export const useDeleteCreditScore = () => useCreditMutation(deleteCreditScore);
export const useSetCreditDecision = () =>
  useCreditMutation(({ key, ...body }: { key: string; choice: string; notes: string }) => setCreditDecision(key, body));
export const useAddCreditDispute = () => useCreditMutation(addCreditDispute);
export const useUpdateCreditDispute = () =>
  useCreditMutation(({ id, ...body }: { id: string; status?: string; sentOn?: string; outcome?: string }) => updateCreditDispute(id, body));
export const useDeleteCreditDispute = () => useCreditMutation(deleteCreditDispute);
