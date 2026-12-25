import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './api.js';

/** The signed-in clinic, if there is one. Patients are never signed in. */
export function useSession() {
  const { data, isPending } = useQuery({ queryKey: ['me'], queryFn: () => api.get('/auth/me'), staleTime: 60_000 });
  return { user: data?.user ?? null, demo: data?.demo ?? false, isPending };
}

export function useStartSession(path) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (data) => api.post(path, data),
    onSuccess: ({ user }) => {
      client.removeQueries({ queryKey: ['desk'] }); // may belong to another clinic
      client.setQueryData(['me'], (old) => ({ ...old, user }));
    },
  });
}

export function useSignOut() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api.post('/auth/logout'),
    onSuccess: () => {
      client.setQueryData(['me'], (old) => ({ ...old, user: null }));
      client.removeQueries({ queryKey: ['desk'] });
    },
  });
}
