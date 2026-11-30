"use client";

import { supabase } from "@/lib/supabase";
import { kvGet, kvSet, kvUpdate } from "./kv";
import type { AlertRow, HouseholdRow, IncentiveRow, MemberRow, SubmissionRow } from "@/lib/data";
import type { Village } from "@/lib/types";
import { MEMBER_COLUMNS } from "@/lib/columns";

// The ASHA's village kept on the phone: households and people, her forms,
// alerts and incentive lines. Refreshed whenever the phone is online, read
// when it is not, and updated at once by her own saves (marked _pending
// until the outbox has sent them).

export interface Snapshot {
  villageId: string;
  ashaId: string;
  village: Village | null;
  households: HouseholdRow[];
  submissions: (SubmissionRow & { _pending?: boolean })[];
  alerts: (AlertRow & { _pending?: boolean })[];
  incentives: (IncentiveRow & { asha_id?: string; _pending?: boolean })[];
  savedAt: string | null;
}

const key = (ashaId: string) => `snapshot:${ashaId}`;

export const emptySnapshot = (villageId: string, ashaId: string): Snapshot => ({
  villageId,
  ashaId,
  village: null,
  households: [],
  submissions: [],
  alerts: [],
  incentives: [],
  savedAt: null,
});

export const getSnapshot = (ashaId: string) => kvGet<Snapshot>(key(ashaId));

/** Downloads the village for offline use, keeping local saves not yet sent. Returns null when offline. */
export async function refreshSnapshot(villageId: string, ashaId: string): Promise<Snapshot | null> {
  const [village, households, subs, alerts, incentives] = await Promise.all([
    supabase.from("villages").select("*").eq("id", villageId).maybeSingle(),
    supabase
      .from("households")
      .select(`id, village_id, household_no, head_name, house_type, toilet, drinking_water, electricity, motor_vehicle, cooking_fuel, phone, landmark, last_survey_date, members(${MEMBER_COLUMNS})`)
      .eq("village_id", villageId)
      .order("household_no"),
    supabase.from("form_submissions").select("*").eq("asha_id", ashaId).order("submitted_at", { ascending: false }).limit(2000),
    supabase.from("alerts").select("*").eq("asha_id", ashaId).order("created_at", { ascending: false }).limit(500),
    supabase.from("incentive_entries").select("*").eq("asha_id", ashaId).order("created_at", { ascending: false }).limit(2000),
  ]);
  if ([village, households, subs, alerts, incentives].some((r) => r.error)) return null;

  const old = (await getSnapshot(ashaId)) ?? emptySnapshot(villageId, ashaId);
  // Keep local rows the server does not have yet.
  const keepPending = <T extends { id: string; _pending?: boolean }>(server: T[], local: T[]) => {
    const ids = new Set(server.map((r) => r.id));
    return [...local.filter((r) => r._pending && !ids.has(r.id)), ...server];
  };
  const serverHouseholds = households.data as unknown as HouseholdRow[];
  const pendingHouseholds = old.households.filter((h) => (h as HouseholdRow & { _pending?: boolean })._pending && !serverHouseholds.some((s) => s.id === h.id));
  const snap: Snapshot = {
    villageId,
    ashaId,
    village: village.data as Village | null,
    households: [...serverHouseholds, ...pendingHouseholds],
    submissions: keepPending(subs.data as Snapshot["submissions"], old.submissions),
    alerts: keepPending(alerts.data as Snapshot["alerts"], old.alerts),
    incentives: keepPending(incentives.data as Snapshot["incentives"], old.incentives),
    savedAt: new Date().toISOString(),
  };
  await kvSet(key(ashaId), snap);
  return snap;
}

export async function updateSnapshot(ashaId: string, villageId: string, fn: (s: Snapshot) => void) {
  await kvUpdate<Snapshot>(key(ashaId), (old) => {
    const s = old ?? emptySnapshot(villageId, ashaId);
    fn(s);
    return s;
  });
}

export const allMembers = (s: Snapshot): MemberRow[] => s.households.flatMap((h) => h.members);
