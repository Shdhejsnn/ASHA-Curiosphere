"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { loadVillage } from "@/lib/data";
import { loadSession } from "@/lib/session";
import type { AppUser, Household, Village } from "@/lib/types";

export type VillageData = { village: Village | null; households: Household[] };

/** The logged-in ASHA and her village (server when online, phone copy offline). */
export function useAshaVillage() {
  const router = useRouter();
  const [user, setUser] = useState<AppUser | null>(null);
  const [data, setData] = useState<VillageData | null>(null);
  const [error, setError] = useState<{ missing: boolean; message: string } | null>(null);

  useEffect(() => {
    const session = loadSession();
    if (!session) {
      router.replace("/");
      return;
    }
    if (session.role !== "asha") {
      router.replace("/supervisor");
      return;
    }
    setUser(session);
    (async () => {
      try {
        const v = await loadVillage(session.village_id ?? "", session.id);
        setData({ village: v.village, households: v.households as unknown as Household[] });
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        setError({ missing: /schema cache|does not exist/i.test(message), message });
      }
    })();
  }, [router]);

  return { user, data, error };
}
