import { describe, expect, it, vi } from "vitest";

// Pure logic only: no database in tests.
vi.mock("./supabase", () => ({ supabase: {} }));
import { alertsForRole, isEscalated, ROLE_TABS } from "./supervisor";
import { exportRows, submissionSections, toCsv, valueText } from "@/forms/display";
import { getForm } from "@/forms/registry";
import type { AlertRow } from "./data";

const NOW = new Date("2026-11-30T12:00:00Z").getTime();
const minsAgo = (m: number) => new Date(NOW - m * 60_000).toISOString();
const alert = (p: Partial<AlertRow & { form_code: string | null }>): AlertRow & { form_code: string | null } => ({
  id: "a", submission_id: "s", member_id: "m", asha_id: "asha", level: "red", rules: [], reason: "x", status: "open",
  referral_decision: null, refusal_reason: null, referral_facility: null, created_at: minsAgo(5), form_code: "F6", ...p,
});

describe("escalation", () => {
  it("escalates an unacknowledged red alert after 30 minutes", () => {
    expect(isEscalated(alert({ created_at: minsAgo(29) }), NOW)).toBe(false);
    expect(isEscalated(alert({ created_at: minsAgo(31) }), NOW)).toBe(true);
  });
  it("does not escalate acknowledged or amber alerts", () => {
    expect(isEscalated(alert({ created_at: minsAgo(90), status: "acknowledged" }), NOW)).toBe(false);
    expect(isEscalated(alert({ created_at: minsAgo(90), level: "amber" }), NOW)).toBe(false);
  });
  it("keeps an alert escalated once marked", () => {
    expect(isEscalated(alert({ status: "escalated" }), NOW)).toBe(true);
  });
});

describe("who sees which alerts", () => {
  const all = [
    alert({ id: "red-anc", level: "red", form_code: "F6" }),
    alert({ id: "amber-cbac", level: "amber", form_code: "F2" }),
    alert({ id: "amber-death", level: "amber", form_code: "F13" }),
    alert({ id: "amber-anc", level: "amber", form_code: "F6" }),
  ];
  const ids = (role: Parameters<typeof alertsForRole>[0]) => alertsForRole(role, all, NOW).map((a) => a.id);
  it("ANM sees everything", () => expect(ids("anm")).toHaveLength(4));
  it("CHO sees NCD, malaria and TB", () => expect(ids("cho")).toEqual(["amber-cbac"]));
  it("MO sees red, escalated and deaths", () => expect(ids("mo")).toEqual(["red-anc", "amber-death"]));
  it("every supervisor role has tabs, the first being their main job", () => {
    expect(ROLE_TABS.anm[0]).toBe("alerts");
    expect(ROLE_TABS.facilitator[0]).toBe("review");
  });
});

describe("display and export", () => {
  const anc = getForm("F6")!;
  const field = (id: string) => anc.sections.flatMap((s) => s.fields).find((f) => f.id === id)!;

  it("shows values with the form's own labels and units", () => {
    expect(valueText(field("bp_systolic"), 150)).toBe("150 mmHg");
    expect(valueText(field("fetal_movements"), "normal", "hi")).toBe("सामान्य");
    expect(valueText(field("high_risk_signs"), ["high_bp", "twins"])).toBe("High BP (140 and/or 90 or more), Twins");
    expect(valueText(field("albendazole_given"), "yes", "hi")).toBe("हाँ");
  });

  it("lists only filled fields, section by section", () => {
    const secs = submissionSections("F6", { visit_date: "2026-11-30", bp_systolic: 150 }, { today: new Date(), visit: "anc-2", member: null });
    expect(secs.map((s) => s.rows.map((r) => r.id))).toEqual([["visit_date"], ["bp_systolic"]]);
  });

  it("quotes CSV cells with commas, quotes and newlines, with a BOM for Excel", () => {
    const csv = toCsv([["a,b", 'say "hi"', "line\nbreak", "हिंदी"]]);
    expect(csv).toBe('﻿"a,b","say ""hi""","line\nbreak",हिंदी\r\n');
  });

  it("exports one column per form field after the fixed columns", () => {
    const rows = exportRows("F6", [
      { submitted_at: "2026-11-30T10:00:00Z", visit_label: "anc-2", risk_level: "amber", status: "submitted", data: { bp_systolic: 150 }, ashaName: "Sunita", personName: "Usha", village: "Rampur" },
    ]);
    expect(rows[0].slice(0, 7)).toEqual(["Submitted", "Village", "ASHA", "Person", "Visit", "Risk", "Status"]);
    const col = rows[0].indexOf("BP systolic (upper)");
    expect(rows[1][col]).toBe("150 mmHg");
    expect(rows[1][3]).toBe("Usha");
  });
});
