import test from 'node:test';
import assert from 'node:assert/strict';
import { calculate, portfolioMetrics, euro, percent } from '../public/finance.js';

const saleProject = {
  strategy: 'Rivendita',
  phase: 'In sviluppo',
  surface: 100,
  costs: [
    { category: 'Acquisto', amount: 100_000, paid: 100_000 },
    { category: 'Lavori', amount: 40_000, paid: 10_000 },
    { category: 'Spese tecniche', amount: 10_000, paid: 0 },
  ],
  contingencyPct: 10,
  sale: 200_000,
};

test('la vendita include imprevisti solo sui lavori e calcola utile e ROI', () => {
  const result = calculate(saleProject);
  assert.equal(result.baseCosts, 150_000);
  assert.equal(result.contingency, 4_000);
  assert.equal(result.investment, 154_000);
  assert.equal(result.paid, 110_000);
  assert.equal(result.remaining, 44_000);
  assert.equal(result.revenue, 200_000);
  assert.equal(result.profit, 46_000);
  assert.equal(result.roi, 46_000 / 154_000 * 100);
  assert.equal(result.pricePerSqm, 1_540);
  assert.equal(result.metricValue, result.roi);
  assert.equal(result.annualNet, 0);
  assert.equal(result.annualYield, null);
  assert.equal(result.overBudget, false);
});

test('lo scenario modifica i ricavi e lascia invariati budget e pagamenti', () => {
  const result = calculate(saleProject, -10);
  assert.equal(result.revenue, 180_000);
  assert.equal(result.profit, 26_000);
  assert.equal(result.investment, 154_000);
  assert.equal(result.paid, 110_000);
  assert.equal(calculate(saleProject, -150).revenue, 0);
  assert.equal(calculate(saleProject, Infinity).revenue, 200_000);
});

test('gli affitti usano occupazione e spese annuali anche negli scenari', () => {
  const project = {
    strategy: 'Affitto',
    costs: [{ category: 'Acquisto', amount: 100_000 }],
    rent: 1_000,
    occupancy: 75,
    annualExpenses: 3_000,
  };
  const result = calculate(project);
  assert.equal(result.annualIncome, 9_000);
  assert.equal(result.annualNet, 6_000);
  assert.equal(result.annualYield, 6);
  assert.equal(result.roi, 6);
  assert.equal(result.revenue, 9_000);
  assert.equal(result.profit, 6_000);
  assert.equal(result.metricLabel, 'Rendimento annuo');
  assert.equal(calculate(project, -20).annualNet, 4_200);
  assert.equal(calculate({ ...project, occupancy: 200 }).annualIncome, 12_000);
  assert.equal(calculate({ ...project, occupancy: -10 }).annualNet, -3_000);
});

test('l’agenzia rende il rapporto non disponibile senza investimento iniziale', () => {
  const project = { strategy: 'Agenzia', annualFees: 50_000, annualExpenses: 15_000 };
  const withoutSetup = calculate(project, 10);
  assert.ok(Math.abs(withoutSetup.annualIncome - 55_000) < 1e-8);
  assert.ok(Math.abs(withoutSetup.annualNet - 40_000) < 1e-8);
  assert.equal(withoutSetup.roi, null);
  assert.equal(withoutSetup.annualYield, null);
  const withSetup = calculate({ ...project, costs: [{ amount: 10_000 }] });
  assert.equal(withSetup.annualNet, 35_000);
  assert.equal(withSetup.annualYield, 350);
});

test('i pagamenti oltre budget restano visibili e il residuo non diventa negativo', () => {
  const result = calculate({
    strategy: 'Rivendita',
    costs: [{ amount: 1_000, paid: 1_500 }],
    sale: 900,
  });
  assert.equal(result.paid, 1_500);
  assert.equal(result.remaining, 0);
  assert.equal(result.overBudget, true);
  assert.equal(result.roi, -10);
});

test('input assenti, non finiti o costi negativi non producono NaN o Infinity', () => {
  const empty = calculate();
  assert.equal(empty.investment, 0);
  assert.equal(empty.roi, null);
  assert.equal(empty.pricePerSqm, null);
  assert.equal(calculate(null).investment, 0);
  const result = calculate({
    costs: [null, { amount: -50, paid: -100 }, { amount: Infinity }, { amount: '100', paid: '20' }],
    contingencyPct: NaN,
    sale: Infinity,
    surface: -1,
  });
  assert.equal(result.investment, 100);
  assert.equal(result.paid, 20);
  assert.equal(result.revenue, 0);
  assert.equal(result.pricePerSqm, null);
  for (const value of Object.values(result)) {
    if (typeof value === 'number') assert.ok(Number.isFinite(value));
  }
});

test('il portafoglio pondera il ROI sulle sole rivendite e separa il netto annuo', () => {
  const result = portfolioMetrics([
    { strategy: 'Rivendita', costs: [{ amount: 100, paid: 150 }], sale: 150, phase: 'Concluso' },
    { strategy: 'Rivendita', costs: [{ amount: 300, paid: 0 }], sale: 330, phase: 'In sviluppo' },
    { strategy: 'Affitto', costs: [{ amount: 200, paid: 0 }], rent: 10, occupancy: 100, annualExpenses: 20 },
    { strategy: 'Agenzia', annualFees: 80, annualExpenses: 30 },
  ]);
  assert.equal(result.investment, 600);
  assert.equal(result.paid, 150);
  assert.equal(result.remaining, 500);
  assert.equal(result.saleProfit, 80);
  assert.equal(result.saleRoi, 20);
  assert.equal(result.annualNet, 150);
  assert.equal(result.active, 3);
  assert.equal(result.count, 4);
});

test('il portafoglio vuoto non ha ROI e i progetti senza capitale non pesano sul ROI', () => {
  assert.deepEqual(portfolioMetrics(null), {
    investment: 0, paid: 0, remaining: 0, active: 0,
    saleRoi: null, saleProfit: 0, annualNet: 0, count: 0,
  });
  const result = portfolioMetrics([
    null,
    { strategy: 'Rivendita', costs: [{ amount: 100 }], sale: 120 },
    { strategy: 'Rivendita', sale: 100 },
  ]);
  assert.equal(result.saleRoi, 20);
  assert.equal(result.saleProfit, 120);
  assert.equal(result.count, 2);
});

test('la formattazione italiana gestisce percentuali, importi e valori assenti', () => {
  assert.equal(euro(12_345.6).replace(/\s/g, ' '), '12.346 €');
  assert.equal(euro(-100).replace(/\s/g, ' '), '-100 €');
  assert.equal(percent(12.34), '12,3%');
  assert.equal(percent(-1.25), '-1,3%');
  assert.equal(euro(null), '—');
  assert.equal(euro(Infinity), '—');
  assert.equal(percent(NaN), '—');
  assert.equal(percent(undefined), '—');
});
