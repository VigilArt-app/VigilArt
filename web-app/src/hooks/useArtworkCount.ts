"use client";

import { useEffect, useState } from "react";
import { FREE_ARTWORK_LIMIT } from "@vigilart/shared/constants";
import { useAuth } from "@/src/components/contexts/authContext";
import { authenticatedFetch } from "@/src/utils/auth/authenticatedFetch";

interface UseArtworkCountResult {
  /** null while loading or when the list cannot be read: never treat it as zero. */
  count: number | null;
  /** null when the account has no artwork cap. */
  limit: number | null;
}

export const useArtworkCount = (refreshKey = 0): UseArtworkCountResult => {
  const { user } = useAuth();
  const userId = user?.id;
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;

    const load = async () => {
      try {
        let total = 0;
        let cursor: string | null = null;
        do {
          const params = new URLSearchParams({ limit: "100" });
          if (cursor) params.set("cursor", cursor);
          const res = await authenticatedFetch(`/artworks/user/${userId}?${params}`);
          if (!res.ok) throw new Error(`Failed to count artworks (${res.status})`);
          const { data } = await res.json();
          total += data.items.length;
          cursor = data.nextCursor;
        } while (cursor && !cancelled);
        if (!cancelled) setCount(total);
      } catch {
        if (!cancelled) setCount(null);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [userId, refreshKey]);

  return { count, limit: user?.subscriptionTier === "FREE" ? FREE_ARTWORK_LIMIT : null };
};
