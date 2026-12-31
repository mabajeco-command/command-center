import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import * as api from "../services/api";
import type { LifeDateInput, LifeEventInput, LifeGoalInput, LifeGoalStatus } from "../services/api";

export const useLifeAreas = () => useQuery({ queryKey: ["life", "areas"], queryFn: api.getLifeAreas });
export const useLifeGoals = () => useQuery({ queryKey: ["life", "goals"], queryFn: api.getLifeGoals });
export const useLifeDates = () => useQuery({ queryKey: ["life", "dates"], queryFn: api.getLifeDates });

function useLifeMutation<V>(fn: (v: V) => Promise<unknown>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["life"] }),
  });
}

export const useCreateLifeArea = () => useLifeMutation((name: string) => api.createLifeArea(name));
export const useRenameLifeArea = () => useLifeMutation(({ id, name }: { id: number; name: string }) => api.renameLifeArea(id, name));
export const useDeleteLifeArea = () => useLifeMutation((id: number) => api.deleteLifeArea(id));

export const useCreateLifeGoal = () => useLifeMutation((data: LifeGoalInput & { steps: string[] }) => api.createLifeGoal(data));
export const useUpdateLifeGoal = () =>
  useLifeMutation(({ id, data }: { id: number; data: Partial<LifeGoalInput> & { status?: LifeGoalStatus } }) => api.updateLifeGoal(id, data));
export const useDeleteLifeGoal = () => useLifeMutation((id: number) => api.deleteLifeGoal(id));

export const useAddLifeStep = () => useLifeMutation(({ goalId, title }: { goalId: number; title: string }) => api.addLifeStep(goalId, title));
export const useToggleLifeStep = () => useLifeMutation(({ id, done }: { id: number; done: boolean }) => api.updateLifeStep(id, { done }));
export const useDeleteLifeStep = () => useLifeMutation((id: number) => api.deleteLifeStep(id));

export const useCreateLifeDate = () => useLifeMutation((data: LifeDateInput) => api.createLifeDate(data));
export const useUpdateLifeDate = () => useLifeMutation(({ id, data }: { id: number; data: LifeDateInput }) => api.updateLifeDate(id, data));
export const useDeleteLifeDate = () => useLifeMutation((id: number) => api.deleteLifeDate(id));

export const useLifeEvents = () => useQuery({ queryKey: ["life", "events"], queryFn: api.getLifeEvents });
export const useCreateLifeEvent = () => useLifeMutation((data: LifeEventInput) => api.createLifeEvent(data));
export const useUpdateLifeEvent = () =>
  useLifeMutation(({ id, data }: { id: number; data: Partial<LifeEventInput> }) => api.updateLifeEvent(id, data));
export const useDeleteLifeEvent = () => useLifeMutation((id: number) => api.deleteLifeEvent(id));
