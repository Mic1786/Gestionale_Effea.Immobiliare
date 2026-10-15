# Effea Immobiliare

Prima versione navigabile di uno spazio personale per investimenti immobiliari, con stile chiaro e neutro. Il marchio e il logo sono stati forniti dall’utente.

## Cosa funziona

- Portafoglio con ricerca, filtri e viste griglia, elenco e fasi.
- Creazione e modifica di immobili e terreni, propri o gestiti per terzi.
- Strategie distinte per rivendita, affitto e compensi di gestione.
- Budget, pagamenti, riserva imprevisti e monitor del capitale impiegato.
- Scenari dei ricavi, ROI dell’operazione e rendimento operativo annuo.
- Appunti, attività con responsabili e scadenze, rubrica di progetto.
- Studio degli spazi con elementi trascinabili, dimensioni e posizioni relative.
- Business plan iniziale generato dai dati, stampa/PDF, CSV dei costi.
- Backup e importazione JSON, link a copie statiche e preparazione email tramite il programma locale.

## Avvio e verifiche

Servire la cartella `dist` via HTTP; per esempio `npm run dev`, quindi aprire `http://127.0.0.1:4173`.

`npm test` verifica calcoli, scenari, aggregazioni, gestione dei valori anomali e sicurezza delle esportazioni. `npm run check` verifica la sintassi dei moduli.

## Dati e limiti della prima versione

I dati vengono salvati in localStorage nel browser e nell’origine del sito utilizzata. Non c’è sincronizzazione tra browser o dispositivi. I dati inseriti nell’anteprima locale non si trasferiscono automaticamente al sito pubblicato: usare esportazione e importazione.

I nomi, gli immobili, gli importi e le ubicazioni iniziali sono dimostrativi. Le foto sono illustrative; fonti in [ASSETS.md](ASSETS.md). I quattro esempi coprono rivendita, locazione, gestione per terzi e studio di un terreno.

Il sito pubblicato è privato. Il link di un progetto contiene una copia dei dati nel frammento URL, leggibile da chi ha già accesso al sito: non abilita accesso a terzi, non si aggiorna e non assegna permessi. Per la condivisione esterna usare PDF o file progetto. La funzione email prepara un riepilogo nel client locale; l’utente sceglie destinatari, allegati e invio.

Lo schema degli spazi è illustrativo, non in scala e senza georeferenziazione. Non sono inclusi CAD, catasto, vincoli, dati di mercato o verifica della fattibilità.

I modelli sono nominali e non comprendono automaticamente imposte, interessi, mutui o flussi di cassa dettagliati. I costi necessari devono essere inseriti esplicitamente. Le commissioni per la gestione di terzi sono separate dai canoni del proprietario. Il ROI di rivendita riguarda tutta l’operazione; affitti e gestione usano indicatori annuali.

Limiti del prototipo: 200 progetti, 500 costi e attività per progetto, 100 contatti e 100 elementi di schema, 15.000 caratteri di appunti. Importazioni fino a 5 MB; i campi fuori limite sono normalizzati. Il CSV distingue il residuo per singola voce dal budget disponibile a livello progetto quando esistono sforamenti.

## Evoluzione

Archivio online, autenticazione applicativa, permessi e collaborazione, documenti allegati, consuntivi e ricavi ricorrenti, versioni di scenario, calendario, confronto tra strategie, business plan esteso e integrazione con Gestolo sulla base delle API effettivamente disponibili.

La [visione di prodotto](docs/visione-prodotto.md) definisce flusso, moduli, modello dati e roadmap.

## Identità visiva aggiornata

Tema chiaro neutro definito in `dist/light.css`, caricato dopo i fogli precedenti. Logo trasparente rielaborato per maggiore definizione, con originale conservato e PNG di esportazione con lato lungo di 3840 pixel. Il logo rielaborato presenta lievi differenze rispetto all’originale nei dettagli e nello spessore dei caratteri; non è un file vettoriale. Procedura e prompt in [design/logo-processing.md](design/logo-processing.md).
