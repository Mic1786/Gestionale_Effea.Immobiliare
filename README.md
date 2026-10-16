# Effea Immobiliare

Spazio per seguire acquisto, ristrutturazione, rivendita, locazione e gestione a reddito di immobili propri o di terzi. L’interfaccia ha un tema chiaro e neutro; marchio e logo sono stati forniti dall’utente.

## Funzioni

- Workspace separati per patrimonio personale, azienda e incarichi per clienti, con profilo del titolare modificabile.
- Portafoglio con ricerca, filtri e viste griglia, elenco e fasi; immobili e terreni, propri o gestiti per terzi.
- Budget, pagamenti, imprevisti, capitale impiegato, scenari, ROI di rivendita e rendimento operativo annuo.
- Appunti, attività, scadenze, responsabili, rubrica e schema illustrativo degli spazi.
- Report e prima bozza di business plan, stampa/PDF, CSV, importazione ed esportazione JSON.
- Schede clienti con email di accesso, progetti assegnati, permessi e revoca; area cliente privata accessibile tramite link.

## Archivio online e accessi

L’app usa Vinext su Cloudflare Workers e un archivio Cloudflare D1 tramite il binding `DB`. Il codice dell’interfaccia si trova in `public`, la pagina autenticata in `app` e le regole applicative di accesso in `server/access.mjs`. `dist` è l’output di compilazione, non la sorgente da servire come sito statico.

L’accesso pubblicato usa l’identità ChatGPT verificata da Sites. Il titolare è inizialmente riconosciuto tramite la configurazione server `EFFEA_OWNER_EMAIL`; alla creazione dell’archivio la proprietà viene associata al suo identificativo stabile. Modificare l’email del profilo visualizzato nell’app non cambia la proprietà o l’identità di accesso.

I salvataggi online sono condivisi tra le sessioni autorizzate. Il controllo delle revisioni impedisce di sovrascrivere un aggiornamento più recente: in caso di conflitto occorre ricaricare prima di salvare. Non è prevista una collaborazione in tempo reale con aggiornamenti automatici della schermata.

Il modello locale versione 2 conserva workspace, profilo e clienti. La migrazione riconosce il precedente archivio `abita.workspace.v1`, mantiene i progetti e i loro identificativi e non cancella l’originale. Un archivio malformato produce un errore; non viene sostituito silenziosamente. I dati di un’altra origine o di un altro browser vanno trasferiti tramite esportazione/importazione.

## Dare accesso a un cliente

1. Crea la scheda nel workspace e inserisci la stessa email usata dal cliente per accedere a ChatGPT.
2. Assegna esplicitamente i progetti. Nessun progetto selezionato significa nessun progetto accessibile.
3. Mantieni **Sola lettura**, il permesso predefinito. **Consento le modifiche** abilita le modifiche ai progetti assegnati e richiede una scelta esplicita del titolare.
4. Nelle impostazioni native di condivisione del Site, invita la stessa email con ruolo **viewer**. Questa autorizzazione al sito è necessaria oltre alla scheda cliente; il ruolo nativo non conferisce il permesso applicativo di modifica.
5. Copia e condividi il link dell’area cliente. Il destinatario deve accedere con ChatGPT.

Il link identifica la scheda: da solo non concede diritti. Il server controlla identità, email, stato dell’accesso, progetti assegnati e permessi a ogni richiesta. Il cliente non può consultare l’archivio completo, gestire workspace o cambiare i propri permessi. Gli indirizzi email dei collaboratori di progetto non vengono trasmessi nell’area cliente.

La revoca disabilita l’accesso applicativo e conserva la scheda. La creazione di una scheda non invia un’email automatica. La funzione email dei report prepara una bozza nel programma di posta locale: destinatari, allegati e invio restano a scelta dell’utente. Non è configurato un servizio SMTP.

Un workspace si può eliminare solo se non contiene progetti, non ha clienti con accesso attivo e ne rimane almeno un altro.

## Avvio e verifiche

Richiede Node.js 22.13 o successivo. Installare le dipendenze con `npm run install:ci`, quindi usare `npm run dev`; nell’ambiente macOS l’anteprima è disponibile su `http://127.0.0.1:5173`. `npm run build` produce la versione distribuibile; `npm run start` avvia localmente il worker compilato.

Il deployment richiede il binding D1 `DB`, la migrazione SQL presente in `drizzle` applicata al database dell’ambiente e `EFFEA_OWNER_EMAIL` configurata sul server. La configurazione locale di anteprima può usare un’identità di test; il sito distribuito deve usare l’autenticazione nativa Sites e la relativa lista di accesso. L’archivio locale di sviluppo è distinto dal D1 di produzione.

`npm test` verifica calcoli, esportazioni, migrazioni, isolamento tra workspace e controlli di accesso. `npm run check` controlla la sintassi dei moduli; `npm run build` verifica la compilazione dell’app.

## Dati e limiti

Gli immobili, i nomi, le ubicazioni e gli importi iniziali sono dimostrativi. Le fotografie sono illustrative; fonti in [ASSETS.md](ASSETS.md).

Lo schema degli spazi non è in scala e non ha georeferenziazione. Non sono inclusi CAD, catasto, vincoli, dati di mercato o verifica della fattibilità. I modelli economici sono nominali: imposte, finanziamenti e interessi vanno inseriti esplicitamente nei costi. Il ROI di rivendita riguarda l’intera operazione; locazione e gestione usano indicatori annuali. Le commissioni di gestione per terzi sono separate dai canoni del proprietario.

Limiti: 30 workspace; per ciascuno, 200 progetti e 100 clienti. Ogni progetto può contenere 500 costi, 500 attività, 100 contatti, 100 elementi di schema e 15.000 caratteri di appunti. Le importazioni sono limitate a 5 MB; l’archivio online a 1,9 MB. L’email di un cliente deve essere unica nel proprio workspace, anche dopo la revoca.

I link alle copie statiche di un progetto restano distinti dall’area cliente: contengono dati nel frammento URL, non si aggiornano e non assegnano accessi. Per la condivisione ordinaria con clienti usare l’area autenticata o esportare un documento.

## Identità visiva ed evoluzione

Il tema chiaro è definito in `public/light.css`; `public/workspace.css` aggiunge gli stili di workspace e clienti. L’icona quadrata del marchio è usata per browser e dispositivi. Il logo completo trasparente `public/assets/effea-logo-4k.png` misura 3840 × 2312 pixel ed è destinato ai report e agli usi in formato largo. È un’esportazione ricampionata da una rielaborazione raster, non un marchio vettoriale. File e provenienza in [ASSETS.md](ASSETS.md).

Restano da sviluppare documenti allegati, ricavi ricorrenti, consuntivi, calendario, business plan esteso e integrazione con Gestolo sulla base delle API effettivamente disponibili. La [visione di prodotto](docs/visione-prodotto.md) conserva la roadmap iniziale.
