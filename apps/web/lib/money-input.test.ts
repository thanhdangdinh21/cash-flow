import { describe, expect, it } from "vitest";
import { parseMoneyText, sanitizeMoneyInput } from "@repo/shared/amount";

describe("parseMoneyText", () => {
  it.each([
    ["50,000", 50000],
    ["50.000", 50000],
    ["1.500.000", 1500000],
    ["1,234.56", 1234.56],
    ["1.234,56", 1234.56],
    ["12,5", 12.5],
    ["12.50", 12.5],
    ["0.125", 0.125],
    ["1234.567", 1234.567],
    [".5", 0.5],
    ["12.", 12],
    ["50000", 50000],
    ["", 0],
    ["1.500.000 ₫", 1500000],
  ])("reads %s as %d", (text, amount) => {
    expect(parseMoneyText(text)).toBe(amount);
  });

  it.each(["1.2.3", "1,2,3.4", "1.234,5,6", "."])("rejects malformed %s", (text) => {
    expect(parseMoneyText(text)).toBeNaN();
  });
});

describe("sanitizeMoneyInput", () => {
  it("keeps digits and every separator", () => {
    expect(sanitizeMoneyInput("$1,234.56 usd")).toBe("1,234.56");
  });
});
