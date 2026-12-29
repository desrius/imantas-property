export const states = [
  { name: "Baden-Württemberg", transferTax: 5 },
  { name: "Bayern", transferTax: 3.5 },
  { name: "Berlin", transferTax: 6 },
  { name: "Brandenburg", transferTax: 6.5 },
  { name: "Bremen", transferTax: 5 },
  { name: "Hamburg", transferTax: 5.5 },
  { name: "Hessen", transferTax: 6 },
  { name: "Mecklenburg-Vorpommern", transferTax: 6 },
  { name: "Niedersachsen", transferTax: 5 },
  { name: "Nordrhein-Westfalen", transferTax: 6.5 },
  { name: "Rheinland-Pfalz", transferTax: 5 },
  { name: "Saarland", transferTax: 6.5 },
  { name: "Sachsen", transferTax: 5.5 },
  { name: "Sachsen-Anhalt", transferTax: 5 },
  { name: "Schleswig-Holstein", transferTax: 6.5 },
  { name: "Thüringen", transferTax: 5 }
] as const;

export type StateName = typeof states[number]["name"];
export type BrokerMode = "none" | "split" | "buyer" | "custom";

export type CalculatorInput = {
  name: string;
  state: StateName;
  netIncome: number;
  existingDebt: number;
  livingCostBuffer: number;
  housingRatio: number;
  equity: number;
  renovation: number;
  interestRate: number;
  repaymentRate: number;
  fixedInterestYears: number;
  brokerMode: BrokerMode;
  brokerRate: number;
  notaryRate: number;
  monthlyNonLoanCosts: number;
  maintenanceReservePercent: number;
};

export type Scenario = {
  id: string;
  input: CalculatorInput;
  createdAt: string;
  updatedAt: string;
};

export type CalculationResult = ReturnType<typeof calculate>;

export const defaultInput: CalculatorInput = {
  name: "Mein erster Hauskauf",
  state: "Nordrhein-Westfalen",
  netIncome: 4000,
  existingDebt: 0,
  livingCostBuffer: 500,
  housingRatio: 35,
  equity: 100000,
  renovation: 15000,
  interestRate: 4,
  repaymentRate: 2.5,
  fixedInterestYears: 15,
  brokerMode: "split",
  brokerRate: 3.57,
  notaryRate: 1.8,
  monthlyNonLoanCosts: 350,
  maintenanceReservePercent: 2
};

export function transferTaxFor(state: StateName) {
  return states.find((item) => item.name === state)?.transferTax ?? 0;
}

export function brokerRateFor(input: Pick<CalculatorInput, "brokerMode" | "brokerRate">) {
  if (input.brokerMode === "none") return 0;
  if (input.brokerMode === "split") return 3.57;
  if (input.brokerMode === "buyer") return 7.14;
  return input.brokerRate;
}

export function calculate(input: CalculatorInput) {
  const grossHousingBudget = input.netIncome * input.housingRatio / 100;
  const availableLoanRate = Math.max(0, grossHousingBudget - input.existingDebt - input.monthlyNonLoanCosts);
  const annualRate = (input.interestRate + input.repaymentRate) / 100;
  const maxLoan = annualRate > 0 ? availableLoanRate * 12 / annualRate : 0;
  const acquisitionRate = transferTaxFor(input.state) + input.notaryRate + brokerRateFor(input);
  const availableEquity = Math.max(0, input.equity - input.renovation - input.livingCostBuffer * 12);
  const maxPurchasePrice = maxLoan + availableEquity > 0
    ? (maxLoan + availableEquity) / (1 + acquisitionRate / 100)
    : 0;
  const purchaseCosts = maxPurchasePrice * acquisitionRate / 100;
  const cashRequired = purchaseCosts + input.renovation;
  const equityAfterPurchase = input.equity - cashRequired;
  const equityShare = maxPurchasePrice > 0 ? equityAfterPurchase / maxPurchasePrice * 100 : 0;
  const annualMaintenance = maxPurchasePrice * 0.01 * input.maintenanceReservePercent;
  const monthlyMaintenance = annualMaintenance / 12;
  const remainingBalance = remainingDebt(maxLoan, input.interestRate, input.repaymentRate, input.fixedInterestYears);
  const annualDebtService = maxLoan * annualRate;
  const fixedInterestCost = maxLoan - (remainingBalance < 0 ? maxLoan : remainingBalance);

  return {
    grossHousingBudget,
    availableLoanRate,
    maxLoan,
    acquisitionRate,
    transferTax: maxPurchasePrice * transferTaxFor(input.state) / 100,
    notary: maxPurchasePrice * input.notaryRate / 100,
    broker: maxPurchasePrice * brokerRateFor(input) / 100,
    purchaseCosts,
    availableEquity,
    maxPurchasePrice,
    cashRequired,
    equityAfterPurchase,
    equityShare,
    annualMaintenance,
    monthlyMaintenance,
    annualDebtService,
    remainingBalance: Math.max(0, remainingBalance),
    principalDuringFixedPeriod: Math.max(0, fixedInterestCost),
    monthlyWarmHousing: availableLoanRate + input.monthlyNonLoanCosts
  };
}

export function remainingDebt(principal: number, annualInterest: number, initialRepayment: number, years: number) {
  if (principal <= 0 || years <= 0) return Math.max(0, principal);
  const monthlyInterest = annualInterest / 100 / 12;
  const monthlyPayment = principal * (annualInterest + initialRepayment) / 100 / 12;
  if (monthlyInterest === 0) return Math.max(0, principal - monthlyPayment * 12 * years);
  return Math.max(
    0,
    principal * (1 + monthlyInterest) ** (12 * years)
      - monthlyPayment * (((1 + monthlyInterest) ** (12 * years) - 1) / monthlyInterest)
  );
}

export function money(value: number) {
  return new Intl.NumberFormat("de-DE", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0
  }).format(Number.isFinite(value) ? value : 0);
}

export function percent(value: number, digits = 1) {
  return new Intl.NumberFormat("de-DE", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  }).format(Number.isFinite(value) ? value : 0) + " %";
}
