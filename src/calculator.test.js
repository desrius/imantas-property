import { describe, expect, it } from "vitest";
import { calculate, defaultInput, remainingDebt, transferTaxFor } from "./calculator";
describe("property affordability", () => {
    it("uses each state's transfer tax", () => {
        expect(transferTaxFor("Bayern")).toBe(3.5);
        expect(transferTaxFor("Nordrhein-Westfalen")).toBe(6.5);
    });
    it("reduces the available loan rate by existing debts and monthly property costs", () => {
        const result = calculate(defaultInput);
        expect(result.grossHousingBudget).toBe(1400);
        expect(result.availableLoanRate).toBe(1050);
    });
    it("solves purchase price and acquisition costs together", () => {
        const input = { ...defaultInput, equity: 100_000, renovation: 0, livingCostBuffer: 0 };
        const result = calculate(input);
        expect(result.maxPurchasePrice + result.purchaseCosts).toBeCloseTo(result.maxLoan + input.equity, 5);
    });
    it("never returns a negative maximum loan", () => {
        const result = calculate({ ...defaultInput, netIncome: 500, monthlyNonLoanCosts: 1000 });
        expect(result.maxLoan).toBe(0);
    });
    it("calculates a declining annuity balance", () => {
        expect(remainingDebt(300000, 4, 2, 15)).toBeGreaterThan(0);
        expect(remainingDebt(300000, 4, 2, 15)).toBeLessThan(300000);
    });
});
