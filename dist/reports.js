import { calculate, euro, percent } from './finance.js';

const numberFormatter = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 2 });
const csvNumberFormatter = new Intl.NumberFormat('it-IT', {
  useGrouping: false,
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const documentDateFormatter = new Intl.DateTimeFormat('it-IT', {
  day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Rome',
});
const coverPaths = new Set([
  'assets/apartment.jpg', 'assets/villa.jpg', 'assets/country.jpg', 'assets/land.jpg',
]);

const text = value => value == null ? '' : String(value);
const html = value => text(value).replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);
const present = (value, fallback = 'Da definire') => text(value).trim() || fallback;
const finite = value => {
  if (value == null || typeof value === 'boolean' || value === '') return 0;
  const result = Number(value);
  return Number.isFinite(result) ? result : 0;
};
const nonNegative = value => Math.max(0, finite(value));
const projectSource = project => project && typeof project === 'object' ? project : {};
const list = value => Array.isArray(value) ? value.filter(item => item && typeof item === 'object') : [];
const projectTitle = (project, fallback = 'Da definire') => present(project.title, present(project.name, fallback));
const strategyName = project => project.strategy === 'Agenzia' ? 'Gestione per terzi' : present(project.strategy);

function cover(project) {
  const candidate = text(project.cover || project.image);
  const path = candidate.replace(/^\.\//, '');
  if (coverPaths.has(path)) return path;
  if (coverPaths.has(`assets/${path}.jpg`)) return `assets/${path}.jpg`;
  return 'assets/apartment.jpg';
}

function dueDate(value) {
  const raw = text(value);
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/.exec(raw);
  if (!match) return 'Da definire';
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12));
  if (!Number.isFinite(date.getTime()) || date.getUTCFullYear() !== Number(match[1]) || date.getUTCMonth() !== Number(match[2]) - 1 || date.getUTCDate() !== Number(match[3])) return 'Da definire';
  return documentDateFormatter.format(date);
}

function roadmap(project) {
  const exit = project.strategy === 'Affitto'
    ? 'Messa a reddito: definizione del canone, selezione degli inquilini e avvio della locazione.'
    : project.strategy === 'Agenzia'
      ? 'Gestione per terzi: definizione dell’incarico, dei servizi e dei compensi.'
      : 'Rivendita: preparazione dell’immobile, commercializzazione e vendita.';
  return [
    'Valutazione: raccolta dei documenti, analisi dell’immobile e verifica delle ipotesi economiche.',
    'Acquisto o incarico: definizione della disponibilità dell’immobile, degli accordi e dei costi.',
    'Progetto e lavori: definizione degli interventi, dei preventivi, dei responsabili e delle scadenze.',
    exit,
    'Monitoraggio: aggiornamento dei pagamenti, confronto con il budget e verifica del risultato effettivo.',
  ];
}

export function filename(project) {
  const source = projectSource(project);
  const slug = projectTitle(source, '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    .slice(0, 70).replace(/-+$/g, '') || 'progetto';
  return `effea-${slug}`;
}

/** Genera una bozza leggibile; i dati del progetto entrano soltanto come testo. */
export function reportHTML(project) {
  const p = projectSource(project);
  const metrics = calculate(p);
  const recurring = p.strategy === 'Affitto' || p.strategy === 'Agenzia';
  const costs = list(p.costs);
  const tasks = list(p.tasks);
  const people = list(p.people);
  const peopleById = new Map(people.map(person => [text(person.id), present(person.name, 'Responsabile da definire')]));
  const ownerName = owner => peopleById.get(text(owner)) || present(owner, 'Da assegnare');
  const area = nonNegative(p.surface) > 0 ? `${numberFormatter.format(nonNegative(p.surface))} m²` : 'Da definire';
  const duration = nonNegative(p.duration) > 0 ? `${numberFormatter.format(nonNegative(p.duration))} mesi` : 'Da definire';
  const documentDate = documentDateFormatter.format(new Date());
  const objective = p.strategy === 'Affitto'
    ? 'acquisto e valorizzazione dell’immobile con successiva locazione'
    : p.strategy === 'Agenzia'
      ? 'valorizzazione e gestione dell’immobile per conto di terzi'
      : 'acquisto e ristrutturazione dell’immobile con successiva rivendita';
  const costRows = costs.map(cost => `<tr><td>${html(present(cost.label, 'Voce da definire'))}</td><td>${html(present(cost.category, 'Altro'))}</td><td>${html(euro(nonNegative(cost.amount)))}</td><td>${html(euro(nonNegative(cost.paid)))}</td></tr>`).join('');
  const scenarioRows = [-10, 0, 10].map(change => {
    const scenario = calculate(p, change);
    return `<tr><td>${change < 0 ? 'Prudente · −10%' : change > 0 ? 'Favorevole · +10%' : 'Base · 0%'}</td><td>${html(euro(scenario.revenue))}</td><td>${html(euro(recurring ? scenario.annualNet : scenario.profit))}</td><td>${html(percent(scenario.metricValue))}</td></tr>`;
  }).join('');
  const taskRows = tasks.map(task => `<tr><td>${html(present(task.title, 'Attività da definire'))}</td><td>${html(ownerName(task.owner))}</td><td>${html(dueDate(task.due))}</td><td>${task.done === true ? 'Completata' : 'Da completare'}</td></tr>`).join('');
  const peopleRows = people.map(person => `<tr><td>${html(present(person.name, 'Nome da definire'))}</td><td>${html(present(person.role, 'Ruolo da definire'))}</td><td>${html(present(person.email, 'Non indicata'))}</td></tr>`).join('');
  const economicAssumptions = p.strategy === 'Affitto'
    ? `<li>Canone mensile ipotizzato: ${html(euro(nonNegative(p.rent)))}; occupazione: ${html(percent(Math.min(100, nonNegative(p.occupancy))))}.</li><li>Ricavo annuo = canone mensile × 12 × occupazione. Netto annuo = ricavo annuo − spese annuali (${html(euro(nonNegative(p.annualExpenses)))}).</li><li>Rendimento annuo = netto annuo / investimento totale × 100.</li>`
    : p.strategy === 'Agenzia'
      ? `<li>Compensi annui ipotizzati: ${html(euro(nonNegative(p.annualFees)))}; spese annuali: ${html(euro(nonNegative(p.annualExpenses)))}.</li><li>Netto annuo = compensi annui − spese annuali. ROI annuo = netto annuo / investimento iniziale × 100.</li>`
      : `<li>Prezzo di rivendita ipotizzato: ${html(euro(nonNegative(p.sale)))}.</li><li>Margine previsto = prezzo di rivendita − investimento totale. ROI = margine previsto / investimento totale × 100; il rapporto riguarda l’intera operazione e non è annualizzato.</li>`;

  return `<article class="report-paper">
    <header class="report-heading">
      <div><img class="report-logo" src="assets/effea-logo-4k.png" alt="Effea Immobiliare" width="493" height="297"><p class="eyebrow">EFFEA IMMOBILIARE · Business plan</p><h1>Piano di investimento</h1><h2>${html(projectTitle(p, 'Nuovo progetto immobiliare'))}</h2><p>Bozza iniziale · documento del ${html(documentDate)} · fuso Europe/Rome</p></div>
      <span class="subtle">Uso personale e condivisione del progetto</span>
    </header>
    <img src="${cover(p)}" alt="Immagine di riferimento del progetto" style="display:block;width:100%;height:210px;object-fit:cover;border-radius:10px;margin-bottom:22px">
    <section aria-label="Dati del progetto"><h2>1. Progetto e obiettivo</h2>
      <table><tbody>
        <tr><th scope="row">Progetto</th><td>${html(projectTitle(p))}</td><th scope="row">Località</th><td>${html(present(p.location))}</td></tr>
        <tr><th scope="row">Titolarità / incarico</th><td>${html(present(p.ownership))}</td><th scope="row">Strategia</th><td>${html(strategyName(p))}</td></tr>
        <tr><th scope="row">Fase attuale</th><td>${html(present(p.phase))}</td><th scope="row">Superficie</th><td>${html(area)}</td></tr>
        <tr><th scope="row">Durata prevista</th><td>${html(duration)}</td><th scope="row">Costo per m²</th><td>${metrics.pricePerSqm == null ? 'Da definire' : html(`${euro(metrics.pricePerSqm)} / m²`)}</td></tr>
      </tbody></table>
      <p>L’operazione prevede ${objective}. Il budget e le attività riportati di seguito costituiscono il punto di partenza per aggiornare il progetto con preventivi, documenti e consuntivi.</p>
      <h3>Sintesi e appunti del progetto</h3><pre>${html(present(p.notes, 'Sintesi da completare: descrivere l’immobile, gli interventi previsti, le ragioni dell’operazione e i principali elementi ancora da verificare.'))}</pre>
    </section>
    <section><h2>2. Quadro economico</h2>
      <div class="report-summary"><div><label>Investimento totale previsto</label><strong>${html(euro(metrics.investment))}</strong></div><div><label>${recurring ? 'Netto annuo previsto' : 'Margine previsto'}</label><strong>${html(euro(recurring ? metrics.annualNet : metrics.profit))}</strong></div><div><label>${html(metrics.metricLabel)}</label><strong>${html(percent(metrics.metricValue))}</strong></div></div>
      <p>Pagamenti registrati: <strong>${html(euro(metrics.paid))}</strong>. Importo ancora da pagare rispetto al budget: <strong>${html(euro(metrics.remaining))}</strong>.${metrics.overBudget ? ' I pagamenti registrati superano il budget previsto: aggiornare le voci e le ipotesi prima della condivisione.' : ''}</p>
      <h3>Budget dei costi</h3><table><thead><tr><th>Voce</th><th>Categoria</th><th>Budget</th><th>Pagato</th></tr></thead><tbody>
        ${costRows || '<tr><td colspan="4">Nessuna voce di costo inserita. Integrare acquisto, lavori e spese prima di valutare il risultato.</td></tr>'}
        <tr><td>Fondo imprevisti</td><td>${html(percent(nonNegative(p.contingencyPct)))} sui lavori</td><td>${html(euro(metrics.contingency))}</td><td>—</td></tr>
        <tr><th colspan="2" scope="row">Totale</th><th>${html(euro(metrics.investment))}</th><th>${html(euro(metrics.paid))}</th></tr>
      </tbody></table>
    </section>
    <section><h2>3. Scenari dei ricavi</h2><p>Confronto con ricavi inferiori del 10%, invariati o superiori del 10%. Budget, durata, occupazione e spese annuali restano quelli inseriti; gli scenari sono ipotesi di confronto.</p>
      <table><thead><tr><th>Scenario</th><th>${recurring ? 'Ricavi annui' : 'Ricavo da vendita'}</th><th>${recurring ? 'Netto annuo' : 'Margine'}</th><th>${html(metrics.metricLabel)}</th></tr></thead><tbody>${scenarioRows}</tbody></table>
    </section>
    <section><h2>4. Fasi e attività operative</h2><p>Fase attuale: <strong>${html(present(p.phase))}</strong>. Orizzonte previsto: <strong>${html(duration)}</strong>. La sequenza seguente è una traccia operativa da adattare agli accordi e alle verifiche del progetto.</p><ol>${roadmap(p).map(stage => `<li>${html(stage)}</li>`).join('')}</ol>
      <h3>Attività registrate</h3><table><thead><tr><th>Attività</th><th>Responsabile</th><th>Scadenza</th><th>Stato</th></tr></thead><tbody>${taskRows || '<tr><td colspan="4">Nessuna attività registrata. Definire responsabili, verifiche documentali, preventivi e scadenze.</td></tr>'}</tbody></table>
    </section>
    <section><h2>5. Persone coinvolte</h2><table><thead><tr><th>Nome</th><th>Ruolo</th><th>Email</th></tr></thead><tbody>${peopleRows || '<tr><td colspan="3">Nessuna persona assegnata. Completare il gruppo di lavoro e gli incarichi.</td></tr>'}</tbody></table></section>
    <section><h2>6. Ipotesi e punti da completare</h2><ul>
      <li>Investimento totale = voci di costo inserite + fondo imprevisti. Il fondo si applica soltanto alla categoria “Lavori”.</li>
      ${economicAssumptions}
      <li>Imposte, interessi e oneri di finanziamento sono esclusi salvo inserimento esplicito tra i costi o le spese. Il piano non contiene un prospetto completo dei flussi di cassa.</li>
      <li>Un ROI indicato con “—” segnala che il rapporto non è calcolabile perché l’investimento è assente o nullo.</li>
      <li>Completare o verificare documentazione dell’immobile, disponibilità o incarico del proprietario, fattibilità degli interventi, autorizzazioni, preventivi, fonti di copertura e riscontri sui ricavi ipotizzati.</li>
      <li>Aggiornare i dati dopo ogni preventivo, pagamento o variazione del progetto; gli importi mancanti sono trattati come zero e possono rendere la stima incompleta.</li>
    </ul><p>Questa bozza è uno strumento operativo di pianificazione e non costituisce consulenza finanziaria. Ricavi, tempi e rendimenti sono stime basate sui dati inseriti e non offrono alcuna garanzia di risultato.</p></section>
  </article>`;
}

function csvCell(value) {
  let content;
  if (typeof value === 'number') {
    content = csvNumberFormatter.format(Number.isFinite(value) ? value : 0);
  } else {
    content = text(value);
    // La quotatura CSV da sola non impedisce l'esecuzione di formule in Excel.
    if (/^[\s\u0000-\u001f]*[=+\-@]/.test(content)) content = `'${content}`;
  }
  return `"${content.replace(/"/g, '""')}"`;
}

export function costsCSV(project) {
  const p = projectSource(project);
  const metrics = calculate(p);
  const rows = [['Progetto', 'Categoria', 'Voce', 'Budget EUR', 'Pagato EUR', 'Residuo EUR']];
  let remainingByLine = metrics.contingency;
  for (const cost of list(p.costs)) {
    const amount = nonNegative(cost.amount);
    const paid = nonNegative(cost.paid);
    const remaining = Math.max(0, amount - paid);
    remainingByLine = Math.min(Number.MAX_VALUE, remainingByLine + remaining);
    rows.push([projectTitle(p, 'Progetto'), present(cost.category, 'Altro'), present(cost.label, 'Voce da definire'), amount, paid, remaining]);
  }
  rows.push([projectTitle(p, 'Progetto'), 'Accantonamenti', 'Fondo imprevisti sui lavori', metrics.contingency, 0, metrics.contingency]);
  // In CSV il totale residuo somma le singole righe: gli sforamenti di una voce
  // non cancellano gli importi ancora da pagare sulle altre voci.
  rows.push([projectTitle(p, 'Progetto'), '', 'TOTALE', metrics.investment, metrics.paid, remainingByLine]);
  return `\uFEFF${rows.map(row => row.map(csvCell).join(';')).join('\r\n')}\r\n`;
}

/** Testo per una bozza aperta manualmente nel programma email, senza invio. */
export function emailText(project) {
  const p = projectSource(project);
  const metrics = calculate(p);
  const recurring = p.strategy === 'Affitto' || p.strategy === 'Agenzia';
  return [
    `Progetto immobiliare: ${projectTitle(p, 'Nuovo progetto')}`,
    `Località: ${present(p.location)}`,
    `Titolarità / incarico: ${present(p.ownership)}`,
    `Strategia: ${strategyName(p)} · Fase: ${present(p.phase)}`,
    '',
    `Investimento previsto: ${euro(metrics.investment)}`,
    `${recurring ? 'Netto annuo previsto' : 'Margine previsto'}: ${euro(recurring ? metrics.annualNet : metrics.profit)}`,
    `${metrics.metricLabel}: ${percent(metrics.metricValue)}`,
    `Pagamenti registrati: ${euro(metrics.paid)} · Residuo previsto: ${euro(metrics.remaining)}`,
    '',
    'Sintesi del progetto:',
    present(p.notes, 'Sintesi da completare.'),
    '',
    'Bozza iniziale basata sui dati inseriti in Effea Immobiliare. Imposte, interessi e finanziamenti esclusi salvo inserimento esplicito nei costi. Le stime non garantiscono alcun risultato.',
  ].join('\n');
}
