import { describe, expect, it } from "vitest";
import { pickForm } from "./pick";
import { FORMS, getForm } from "./registry";

const forms = (...codes: string[]) => codes.map((c) => getForm(c)!);

describe("pickForm", () => {
  it("opens the newborn visit for the day said", () => {
    expect(pickForm("सात दिन वाला नवजात विज़िट", forms("F3", "F8", "F13"))).toMatchObject({ code: "F3", visit: "day-7" });
  });
  it("opens the numbered ANC from an ordinal", () => {
    expect(pickForm("दूसरी एएनसी जाँच", forms("F5", "F6", "F7", "F9"))).toMatchObject({ code: "F6", visit: "anc-2" });
  });
  it("tells fever from TB", () => {
    expect(pickForm("बुखार है, मलेरिया जाँच करनी है", forms("F11", "F12"))?.code).toBe("F11");
    expect(pickForm("टीबी की दवा", forms("F11", "F12"))?.code).toBe("F12");
  });
  it("finds vaccination and delivery", () => {
    expect(pickForm("टीका लगवाया", forms("F3", "F8"))?.code).toBe("F8");
    expect(pickForm("डिलीवरी हो गई", forms("F6", "F7"))?.code).toBe("F7");
  });
  it("understands the English examples shown on screen", () => {
    expect(pickForm("second ANC", forms("F5", "F6", "F7"))).toMatchObject({ code: "F6", visit: "anc-2" });
    expect(pickForm("newborn visit day 7", forms("F3", "F8"))).toMatchObject({ code: "F3", visit: "day-7" });
  });
  it("returns null when nothing matches", () => {
    expect(pickForm("नमस्ते", FORMS.filter((f) => f.code === "F12"))).toBeNull();
  });
});
