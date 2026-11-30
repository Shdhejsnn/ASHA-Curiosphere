import { describe, expect, it } from "vitest";
import { localDateISO } from "@/lib/age";
import { cbacScore, cbacWaistPoints } from "./cbac";
import { FORMS, formsForMember, missingRequired, visibleValues } from "./registry";
import type { FieldDef, FormContext, SubjectMember } from "./types";

const TODAY = new Date("2026-11-30T00:00:00");
const daysAgo = (d: number) => localDateISO(new Date(TODAY.getFullYear(), TODAY.getMonth(), TODAY.getDate() - d));
const person = (p: Partial<SubjectMember>): SubjectMember => ({
  id: "m1",
  name: "Test",
  sex: "F",
  date_of_birth: null,
  age_years: 30,
  is_pregnant: false,
  lmp_date: null,
  residence_status: "resident",
  ...p,
});

const allFields = (fields: FieldDef[]): FieldDef[] => fields.flatMap((fd) => [fd, ...allFields(fd.fields ?? [])]);

describe("form definitions", () => {
  it("has the 14 forms F1-F14 in order", () => {
    expect(FORMS.map((f) => f.code)).toEqual(Array.from({ length: 14 }, (_, i) => `F${i + 1}`));
  });

  for (const form of FORMS) {
    describe(form.code, () => {
      it("has unique field ids within each level", () => {
        const top = form.sections.flatMap((s) => s.fields.map((fd) => fd.id));
        expect(new Set(top).size).toBe(top.length);
        for (const fd of allFields(form.sections.flatMap((s) => s.fields))) {
          if (fd.fields) {
            const ids = fd.fields.map((x) => x.id);
            expect(new Set(ids).size).toBe(ids.length);
          }
        }
      });

      it("labels every field in English and Hindi, and every option too", () => {
        for (const fd of allFields(form.sections.flatMap((s) => s.fields))) {
          expect(fd.label.en.trim(), fd.id).not.toBe("");
          expect(fd.label.hi.trim(), fd.id).not.toBe("");
          for (const o of fd.options ?? []) {
            expect(o.label.en.trim(), `${fd.id}.${o.value}`).not.toBe("");
            expect(o.label.hi.trim(), `${fd.id}.${o.value}`).not.toBe("");
          }
        }
      });

      it("gives choice fields options and numbers a sane range", () => {
        for (const fd of allFields(form.sections.flatMap((s) => s.fields))) {
          if (fd.type === "select" || fd.type === "multiselect") expect(fd.options?.length, fd.id).toBeGreaterThan(1);
          if (fd.type === "number" && fd.min !== undefined && fd.max !== undefined) expect(fd.min, fd.id).toBeLessThan(fd.max);
        }
      });

      it("names its official source", () => {
        expect(form.source.name).not.toBe("");
      });

      if (form.visits) {
        it("suggests a visit that exists", () => {
          const s = form.suggestVisit?.(person({ date_of_birth: daysAgo(10), is_pregnant: true }), TODAY, []);
          if (s !== undefined) expect(form.visits!.map((v) => v.value)).toContain(s);
        });
      }
    });
  }
});

describe("which forms apply to whom", () => {
  const codes = (m: SubjectMember) => formsForMember(m, TODAY).map((f) => f.code);

  it("newborn (5 days) gets HBNC and immunisation, not CBAC or HBYC", () => {
    const c = codes(person({ date_of_birth: daysAgo(5), age_years: 0, sex: "M" }));
    expect(c).toContain("F3");
    expect(c).toContain("F8");
    expect(c).not.toContain("F2");
    expect(c).not.toContain("F4");
  });

  it("child of 9 months gets HBYC and child feeding", () => {
    const c = codes(person({ date_of_birth: daysAgo(275), age_years: 0 }));
    expect(c).toEqual(expect.arrayContaining(["F4", "F8", "F10"]));
    expect(c).not.toContain("F3");
  });

  it("pregnant woman of 28 gets ANC and delivery, not CBAC", () => {
    const c = codes(person({ age_years: 28, is_pregnant: true }));
    expect(c).toEqual(expect.arrayContaining(["F5", "F6", "F7", "F9"]));
    expect(c).not.toContain("F2");
  });

  it("man of 45 gets CBAC but no maternal forms", () => {
    const c = codes(person({ age_years: 45, sex: "M" }));
    expect(c).toContain("F2");
    expect(c).not.toContain("F5");
    expect(c).not.toContain("F9");
  });

  it("nobody gets forms for the household or the ASHA herself", () => {
    const c = codes(person({ age_years: 40 }));
    expect(c).not.toContain("F1");
    expect(c).not.toContain("F14");
  });
});

describe("CBAC score (official points table)", () => {
  it("scores waist bands by sex at the boundaries", () => {
    expect([80, 81, 90, 91].map((w) => cbacWaistPoints(w, "F"))).toEqual([0, 1, 1, 2]);
    expect([90, 91, 100, 101].map((w) => cbacWaistPoints(w, "M"))).toEqual([0, 1, 1, 2]);
  });

  it("adds up the six answers and flags above 4 as priority", () => {
    const s = cbacScore({ age: 52, tobacco: "daily", alcohol_daily: "no", waist_cm: 96, activity_150: "no", family_history: "yes" }, "M");
    // age 2 + tobacco 2 + alcohol 0 + waist 1 + activity 1 + family 2 = 8
    expect(s).toEqual({ total: 8, complete: true, priority: true });
  });

  it("treats exactly 4 as not priority", () => {
    const s = cbacScore({ age: 45, tobacco: "past_or_sometimes", alcohol_daily: "yes", waist_cm: 85, activity_150: "yes", family_history: "no" }, "F");
    // 1 + 1 + 1 + 1 + 0 + 0 = 4
    expect(s).toEqual({ total: 4, complete: true, priority: false });
  });

  it("marks the score incomplete while answers are missing", () => {
    expect(cbacScore({ age: 35 }, "F").complete).toBe(false);
  });
});

describe("required fields and visible values", () => {
  const hbnc = FORMS.find((f) => f.code === "F3")!;
  const ctx = (visit: string): FormContext => ({ visit, member: person({ date_of_birth: daysAgo(7) }), today: TODAY });

  it("HBNC day 7 requires the baby-alive question but not the card's fields", () => {
    const missing = missingRequired(hbnc, {}, ctx("day-7")).map((f) => f.id);
    expect(missing).toContain("v_baby_alive");
    expect(missing).not.toContain("delivery_date");
  });

  it("drops answers from sections hidden for this visit", () => {
    const v = visibleValues(hbnc, { v_baby_alive: "yes", delivery_date: "2026-11-20", weight_kg: 2.6 }, ctx("day-7"));
    expect(v).toEqual({ v_baby_alive: "yes", weight_kg: 2.6 });
  });

  it("hides baby examination once the baby is reported dead", () => {
    const v = visibleValues(hbnc, { v_baby_alive: "no", weight_kg: 2.6 }, ctx("day-7"));
    expect(v).toEqual({ v_baby_alive: "no" });
  });
});

describe("age display", () => {
  it("counts an exact birthday as the full year", async () => {
    const { describeAge } = await import("@/lib/age");
    expect(describeAge("1981-11-30", TODAY)).toBe("45 years");
    expect(describeAge("1981-12-01", TODAY)).toBe("44 years");
    expect(describeAge(daysAgo(7), TODAY)).toBe("7 days");
    expect(describeAge("2026-02-28", TODAY)).toBe("9 months");
  });
});

describe("pregnancy dates", () => {
  it("computes EDD as LMP + 280 days in local time", () => {
    const reg = FORMS.find((f) => f.code === "F5")!;
    const edd = reg.sections[0].fields.find((f) => f.id === "edd")!;
    expect(edd.compute?.({ lmp_date: "2026-03-01" }, { today: TODAY })).toBe("2026-12-06");
  });
});
