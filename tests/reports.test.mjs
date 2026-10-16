import test from 'node:test';
import assert from 'node:assert/strict';
import { reportHTML, costsCSV, emailText, filename } from '../public/reports.js';
import { euro } from '../public/finance.js';

// Decodifica il CSV per verificare i valori risultanti, anche con righe interne.
function parseCSV(content) {
  const rows = [];
  let row = [], field = '', quoted = false;
  const csv = content.replace(/^\uFEFF/, '');
  for (let index = 0; index < csv.length; index++) {
    const character = csv[index];
    if (character === '"') {
      if (quoted && csv[index + 1] === '"') { field += '"'; index++; }
      else quoted = !quoted;
    } else if (character === ';' && !quoted) {
      row.push(field); field = '';
    } else if (character === '\r' && csv[index + 1] === '\n' && !quoted) {
      row.push(field); rows.push(row); row = []; field = ''; index++;
    } else field += character;
  }
  assert.equal(quoted, false, 'tutte le virgolette CSV devono essere chiuse');
  return rows;
}

const baseProject = {
  title: 'Villa sul lago', location: 'Trento', ownership: 'Proprio',
  strategy: 'Rivendita', phase: 'In sviluppo', surface: 100, duration: 24,
  costs: [{ label: 'Acquisto', category: 'Acquisto', amount: 100_000, paid: 20_000 }],
  sale: 150_000, rent: 9_000, occupancy: 100, annualFees: 90_000,
  annualExpenses: 0, notes: 'Acquisto e ristrutturazione.',
};

test('il titolo dello schema app compare in report, CSV, email e nome file', () => {
  const project = { ...baseProject, name: 'Titolo legacy da ignorare' };
  const report = reportHTML(project);
  assert.ok(report.includes('<h2>Villa sul lago</h2>'));
  assert.ok(report.includes('<th scope="row">Progetto</th><td>Villa sul lago</td>'));
  assert.ok(!report.includes(project.name));
  const rows = parseCSV(costsCSV(project));
  assert.ok(rows.slice(1).every(row => row[0] === project.title));
  assert.ok(emailText(project).startsWith('Progetto immobiliare: Villa sul lago\n'));
  assert.equal(filename(project), 'effea-villa-sul-lago');
  assert.ok(reportHTML({ name: 'Progetto precedente' }).includes('Progetto precedente'));
});

test('gli input del report sono testo escaped e la copertina resta locale', () => {
  const payload = '<script>alert("x")</script>';
  const report = reportHTML({
    ...baseProject, title: payload, location: '<img src=x onerror=alert(1)>',
    notes: payload, cover: 'javascript:alert(1)',
    costs: [{ label: payload, category: payload }],
    people: [{ id: 'p1', name: payload, role: payload, email: payload }],
    tasks: [{ title: payload, owner: 'p1', due: '2026-10-15', done: false }],
  });
  assert.ok(!report.includes('<script>'));
  assert.ok(!report.includes('<img src=x'));
  assert.ok(!report.includes('src="javascript:'));
  assert.ok(report.includes('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;'));
  assert.ok(report.includes('src="assets/apartment.jpg"'));
  assert.ok(report.includes('15 ottobre 2026'));
  assert.ok(report.includes('Europe/Rome'));
  assert.ok(reportHTML({ cover: 'assets/villa.jpg' }).includes('src="assets/villa.jpg"'));
});

test('il CSV conserva virgolette, separatori e righe interne e neutralizza le formule', () => {
  const title = '=HYPERLINK("https://example.invalid";"villa")';
  const label = '  +SUM(1;2)\n"seconda riga"';
  const csv = costsCSV({
    title,
    costs: [
      { label, category: '@Lavori', amount: 1_000.25, paid: 400 },
      { label: '-1+2', category: 'Professionisti', amount: 100, paid: 0 },
    ],
  });
  assert.equal(csv.charCodeAt(0), 0xFEFF);
  const rows = parseCSV(csv);
  assert.equal(rows.length, 5);
  assert.ok(rows.every(row => row.length === 6));
  assert.equal(rows[1][0], `'${title}`);
  assert.equal(rows[1][1], "'@Lavori");
  assert.equal(rows[1][2], `'${label.trim()}`);
  assert.equal(rows[1][3], '1000,25');
  assert.equal(rows[1][4], '400,00');
  assert.equal(rows[1][5], '600,25');
  assert.equal(rows[2][2], "'-1+2");
  assert.equal(rows[4][3], '1100,25');
});

test('il residuo totale CSV conserva i pagamenti dovuti sulle voci non saldate', () => {
  const project = {
    title: 'Budget con sforamento',
    costs: [
      { label: 'Voce A', category: 'Acquisto', amount: 100, paid: 200 },
      { label: 'Voce B', category: 'Lavori', amount: 100, paid: 0 },
    ],
  };
  const rows = parseCSV(costsCSV(project));
  assert.equal(rows[1][5], '0,00');
  assert.equal(rows[2][5], '100,00');
  assert.equal(rows.at(-1)[5], '100,00');
  const withReserve = parseCSV(costsCSV({ ...project, contingencyPct: 10 }));
  assert.equal(withReserve.at(-2)[5], '10,00');
  assert.equal(withReserve.at(-1)[5], '110,00');
});

test('i nomi file usano title e producono uno stem locale senza percorsi o estensioni', () => {
  assert.equal(filename({ title: '../Attico Città & Lago.exe' }), 'effea-attico-citta-lago-exe');
  assert.equal(filename({ title: '<script>\\../../?*' }), 'effea-script');
  assert.equal(filename({ title: '   ' }), 'effea-progetto');
  assert.equal(filename(null), 'effea-progetto');
  assert.ok(filename({ title: 'a'.repeat(200) }).length <= 76);
  assert.match(filename({ title: 'Àéî öù — Centro!' }), /^effea-[a-z0-9-]+$/);
});

test('la rivendita espone margine e ROI dell’intera operazione senza annualizzarli', () => {
  const report = reportHTML(baseProject);
  const email = emailText(baseProject);
  assert.ok(report.includes(`<label>Margine previsto</label><strong>${euro(50_000)}</strong>`));
  assert.ok(report.includes('<label>ROI previsto</label><strong>50,0%</strong>'));
  assert.ok(report.includes('non è annualizzato'));
  assert.ok(!report.includes('<label>Netto annuo previsto</label>'));
  assert.ok(email.includes(`Margine previsto: ${euro(50_000)}`));
  assert.ok(email.includes('ROI previsto: 50,0%'));
  assert.ok(!email.includes('Netto annuo previsto:'));
});

test('gli affitti espongono netto e rendimento annui anziché margine della vendita', () => {
  const project = { ...baseProject, strategy: 'Affitto', rent: 1_000, occupancy: 75, annualExpenses: 3_000 };
  const report = reportHTML(project);
  const email = emailText(project);
  assert.ok(report.includes(`<label>Netto annuo previsto</label><strong>${euro(6_000)}</strong>`));
  assert.ok(report.includes('<label>Rendimento annuo</label><strong>6,0%</strong>'));
  assert.ok(report.includes('<th>Ricavi annui</th><th>Netto annuo</th>'));
  assert.ok(!report.includes('<label>Margine previsto</label>'));
  assert.ok(email.includes(`Netto annuo previsto: ${euro(6_000)}`));
  assert.ok(email.includes('Rendimento annuo: 6,0%'));
  assert.ok(!email.includes('Margine previsto:'));
});

test('la gestione per terzi usa compensi annui e rende assente il ROI senza capitale', () => {
  const project = { title: 'Immobile di terzi', strategy: 'Agenzia', annualFees: 20_000, annualExpenses: 5_000 };
  const report = reportHTML(project);
  const email = emailText(project);
  assert.ok(report.includes('Gestione per terzi'));
  assert.ok(report.includes(`<label>Netto annuo previsto</label><strong>${euro(15_000)}</strong>`));
  assert.ok(report.includes('<label>ROI annuo</label><strong>—</strong>'));
  assert.ok(email.includes(`Netto annuo previsto: ${euro(15_000)}`));
  assert.ok(email.includes('ROI annuo: —'));
});
