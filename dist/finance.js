/**
 * Stime nominali per confrontare progetti immobiliari.
 * Le formule non includono imposte, finanziamenti, interessi o valore del denaro
 * nel tempo: vanno aggiunti esplicitamente ai costi prima di usare le stime.
 */

const euroFormatter = new Intl.NumberFormat('it-IT', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
});

const percentFormatter = new Intl.NumberFormat('it-IT', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

function finite(value, fallback = 0) {
  if (value == null || typeof value === 'boolean' || value === '') return fallback;
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function nonNegative(value) {
  return Math.max(0, finite(value));
}

// Mantiene finiti anche i risultati di dati importati con magnitudini anomale.
function bounded(value) {
  if (Number.isNaN(value)) return 0;
  return Math.max(-Number.MAX_VALUE, Math.min(Number.MAX_VALUE, value));
}

function total(values) {
  return values.reduce((sum, value) => bounded(sum + value), 0);
}

function ratio(numerator, denominator) {
  return denominator > 0 ? bounded((numerator / denominator) * 100) : null;
}

export function euro(value) {
  const number = finite(value, null);
  return number == null ? '—' : euroFormatter.format(number);
}

export function percent(value) {
  const number = finite(value, null);
  return number == null ? '—' : `${percentFormatter.format(number)}%`;
}

/**
 * scenario è la variazione percentuale dei ricavi (es. -10 = ricavi -10%).
 * cost.paid è l'importo effettivamente pagato, anche quando supera il budget.
 */
export function calculate(project = {}, scenario = 0) {
  const source = project && typeof project === 'object' ? project : {};
  const costs = Array.isArray(source.costs) ? source.costs : [];
  const baseCosts = total(costs.map(cost => nonNegative(cost?.amount)));
  const workCosts = total(costs
    .filter(cost => cost?.category === 'Lavori')
    .map(cost => nonNegative(cost?.amount)));

  // Il fondo imprevisti si applica solo ai lavori, non all'intero investimento.
  const contingency = bounded(workCosts * (nonNegative(source.contingencyPct) / 100));
  const investment = bounded(baseCosts + contingency);
  const paid = total(costs.map(cost => nonNegative(cost?.paid)));
  const remaining = Math.max(0, investment - paid);
  const change = Math.max(0, bounded(1 + finite(scenario) / 100));
  const surface = nonNegative(source.surface);
  const pricePerSqm = surface > 0 ? bounded(investment / surface) : null;
  const annualExpenses = nonNegative(source.annualExpenses);

  let revenue = 0;
  let profit = 0;
  let roi = null;
  let annualIncome = 0;
  let annualNet = 0;
  let annualYield = null;
  let metricLabel = 'ROI previsto';

  if (source.strategy === 'Affitto') {
    const occupancy = Math.min(100, nonNegative(source.occupancy));
    // Canone mensile × 12 × quota di occupazione; rendimento netto sui costi.
    annualIncome = bounded(nonNegative(source.rent) * 12 * (occupancy / 100) * change);
    annualNet = bounded(annualIncome - annualExpenses);
    annualYield = ratio(annualNet, investment);
    revenue = annualIncome;
    profit = annualNet;
    roi = annualYield;
    metricLabel = 'Rendimento annuo';
  } else if (source.strategy === 'Agenzia') {
    annualIncome = bounded(nonNegative(source.annualFees) * change);
    annualNet = bounded(annualIncome - annualExpenses);
    annualYield = ratio(annualNet, investment);
    revenue = annualIncome;
    profit = annualNet;
    roi = annualYield;
    metricLabel = 'ROI annuo';
  } else {
    // ROI della rivendita sull'intera operazione, senza annualizzazione.
    revenue = bounded(nonNegative(source.sale) * change);
    profit = bounded(revenue - investment);
    roi = ratio(profit, investment);
  }

  return {
    baseCosts,
    contingency,
    investment,
    paid,
    remaining,
    revenue,
    profit,
    roi,
    annualIncome,
    annualNet,
    annualYield,
    pricePerSqm,
    metricLabel,
    metricValue: source.strategy === 'Affitto' || source.strategy === 'Agenzia' ? annualYield : roi,
    overBudget: paid > investment,
  };
}

export function portfolioMetrics(projects = []) {
  const source = Array.isArray(projects) ? projects.filter(project => project && typeof project === 'object') : [];
  const rows = source.map(project => ({ project, metrics: calculate(project) }));
  const sales = rows.filter(({ project }) => project.strategy === 'Rivendita');
  // Media ponderata per capitale: progetti senza capitale non hanno peso.
  const weightedSales = sales.filter(({ metrics }) => metrics.investment > 0);
  const saleInvestment = total(weightedSales.map(({ metrics }) => metrics.investment));
  const weightedProfit = total(weightedSales.map(({ metrics }) => metrics.profit));

  return {
    investment: total(rows.map(({ metrics }) => metrics.investment)),
    paid: total(rows.map(({ metrics }) => metrics.paid)),
    // Si somma il residuo di ogni progetto: un eccesso non finanzia altri progetti.
    remaining: total(rows.map(({ metrics }) => metrics.remaining)),
    active: source.filter(project => project.phase !== 'Concluso').length,
    saleRoi: ratio(weightedProfit, saleInvestment),
    saleProfit: total(sales.map(({ metrics }) => metrics.profit)),
    annualNet: total(rows
      .filter(({ project }) => project.strategy === 'Affitto' || project.strategy === 'Agenzia')
      .map(({ metrics }) => metrics.annualNet)),
    count: source.length,
  };
}
