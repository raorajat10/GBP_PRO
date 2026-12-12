import { describe, expect, it } from "vitest";
import { checkServices, describeServiceChange, parseServiceLines } from "@/lib/gbp/services-edit";
import { toAttributeWrite, toServiceItems } from "@/lib/gbp/google/mappers";

describe("parseServiceLines", () => {
  it("reads one service per line, dropping bullets, blanks and repeats", () => {
    const text =
      "- Bosch Automotive Battery Sales\r\n\n• Inverter Installation  &  Setup\n2. Battery Testing\n- bosch automotive battery sales\n   ";
    expect(parseServiceLines(text)).toEqual([
      "Bosch Automotive Battery Sales",
      "Inverter Installation & Setup",
      "Battery Testing",
    ]);
  });
});

describe("checkServices", () => {
  it("refuses a name longer than Google allows", () => {
    const r = checkServices(`ok\n${"x".repeat(141)}`);
    expect(r.ok).toBe(false);
  });
  it("allows an empty list (remove every service)", () => {
    expect(checkServices("  \n")).toEqual({ ok: true, services: [] });
  });
});

describe("describeServiceChange", () => {
  it("counts added and removed, ignoring case", () => {
    expect(describeServiceChange(["A", "B"], ["a", "C", "D"])).toBe("2 services added, 1 removed");
    expect(describeServiceChange(["A"], ["A"])).toBe("");
  });
});

describe("toServiceItems", () => {
  const cat = "categories/gcid:battery_store";
  it("keeps existing items (with price) and adds new ones under the main category", () => {
    const existing = [
      {
        freeFormServiceItem: { category: cat, label: { displayName: "Battery repair" } },
        price: { units: "500" },
      },
      { structuredServiceItem: { serviceTypeId: "job_type_id:inverter_installation" } },
      { freeFormServiceItem: { category: cat, label: { displayName: "Old service" } } },
    ];
    const items = toServiceItems(
      ["battery repair", "Inverter installation", "Car battery sales"],
      existing,
      cat,
    );
    expect(items[0]).toBe(existing[0]);
    expect(items[1]).toBe(existing[1]);
    expect(items[2]).toEqual({
      freeFormServiceItem: {
        category: cat,
        label: { displayName: "Car battery sales", languageCode: "en" },
      },
    });
    expect(items).toHaveLength(3); // "Old service" removed
  });
  it("needs a main category for new services", () => {
    expect(() => toServiceItems(["New"], [], null)).toThrow(/main category/);
  });
});

describe("toAttributeWrite", () => {
  const meta = [
    { parent: "attributes/has_delivery", valueType: "BOOL" },
    { parent: "attributes/pay_credit_card", valueType: "BOOL" },
    { parent: "attributes/pay_debit_card", valueType: "BOOL" },
    { parent: "attributes/pay_cash_only", valueType: "BOOL" },
    { parent: "attributes/pay_mobile_upi", valueType: "BOOL", displayName: "UPI" },
    {
      parent: "attributes/wi_fi",
      valueType: "ENUM",
      valueMetadata: [{ value: "free_wi_fi" }, { value: "paid_wi_fi" }],
    },
    { parent: "attributes/has_restroom", valueType: "BOOL", deprecated: true },
  ];

  it("sets what Google offers and clears what was switched off", () => {
    const w = toAttributeWrite(
      { on: ["home_delivery", "accepts_cards", "free_wifi", "accepts_upi"], off: ["women_owned"] },
      meta,
    );
    expect(w.attributes).toEqual([
      { name: "attributes/has_delivery", valueType: "BOOL", values: [true] },
      { name: "attributes/pay_credit_card", valueType: "BOOL", values: [true] },
      { name: "attributes/pay_debit_card", valueType: "BOOL", values: [true] },
      { name: "attributes/wi_fi", valueType: "ENUM", values: ["free_wi_fi"] },
      { name: "attributes/pay_mobile_upi", valueType: "BOOL", values: [true] },
    ]);
    expect(w.applied).toEqual(["home_delivery", "accepts_cards", "free_wifi", "accepts_upi"]);
    expect(w.unsupported).toEqual(["women_owned"]);
  });

  it("never turns 'accepts cash' into 'cash only', and skips deprecated ones", () => {
    const w = toAttributeWrite({ on: ["accepts_cash", "restroom"], off: [] }, meta);
    expect(w.mask).toEqual([]);
    expect(w.unsupported).toEqual(["accepts_cash", "restroom"]);
  });

  it("switching off clears the attribute instead of writing No", () => {
    const w = toAttributeWrite({ on: [], off: ["home_delivery"] }, meta);
    expect(w.mask).toEqual(["attributes/has_delivery"]);
    expect(w.attributes).toEqual([]);
  });
});
