import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';

/** Refetches these queries whenever something changes at the clinic. */
export function useLive(clinicId, ...queryKeys) {
  const client = useQueryClient();
  const keys = JSON.stringify(queryKeys);
  useEffect(() => {
    if (!clinicId) return undefined;
    const refresh = () => {
      for (const queryKey of JSON.parse(keys)) client.invalidateQueries({ queryKey });
    };
    const source = new EventSource(`/api/clinics/${clinicId}/live`); // reconnects by itself
    source.onmessage = refresh;
    source.onopen = refresh; // also after a dropped connection, to catch up
    return () => source.close();
  }, [clinicId, keys, client]);
}

// Estimates change as time passes, even when nothing happens. This also covers
// networks that block long-lived connections.
export const SLOW_REFRESH = 20_000;
