# Abita — visione di prodotto

Nome di lavoro, da verificare prima di un uso commerciale. Abita è uno spazio unico per studiare, sviluppare e seguire investimenti immobiliari: terreni, immobili da acquistare, ristrutturazioni, locazioni, rivendite e incarichi di agenzia. Il nucleo comprende compravendita e affitto di immobili propri, oltre alla gestione di immobili altrui su incarico; per ogni progetto si distinguono titolarità e strategia. Parte dall’uso personale e prepara una futura offerta di servizio a più clienti.

## Esperienza e obiettivo

Il prodotto deve aiutare a rispondere a quattro domande: che cosa sto valutando, quanto richiede, come procede e quale risultato posso aspettarmi dalle mie ipotesi? L’interfaccia prende ispirazione dalla chiarezza di Airbnb e Apple: fotografie ampie, gerarchia leggibile, spazi generosi, navigazione semplice e dettagli disponibili quando servono. La direzione visiva attuale usa grigi neutri e grafite, contrasti morbidi, cifre monospaziate e indicatori compatti di capitale, con pochi accenti di stato. Non replica marchi o schermate esistenti.

Ogni opportunità diventa un progetto con identità, ubicazione, strategia, stato, dati economici, documenti, note e attività. La vista portafoglio permette di confrontare progetti in ricerca, in valutazione, in sviluppo, operativi, conclusi o archiviati.

## Percorso di lavoro

1. **Raccogliere l’opportunità.** Inserire terreno o immobile, indirizzo, fotografie, fonte dell’annuncio, referente e prima richiesta economica. Annotare informazioni mancanti e verifiche da svolgere.
2. **Valutare la fattibilità.** Confrontare acquisto, lavori, costi accessori, tempi e possibili ricavi. Conservare più scenari con ipotesi esplicite: prudente, base e favorevole.
3. **Definire il progetto.** Scegliere la strategia principale — affitto, rivendita o gestione per terzi — e organizzare unità, spazi, interventi e fasi. Affitto breve e lungo richiedono modelli di ricavo distinti.
4. **Programmare lo sviluppo.** Assegnare attività, scadenze, responsabili e fornitori. Confrontare preventivi, impegni di spesa e costi sostenuti senza confonderli con pagamenti già effettuati.
5. **Seguire l’operatività.** Registrare ricavi, spese ricorrenti, manutenzioni e incarichi. Per l’agenzia distinguere il denaro del proprietario dalle commissioni e dai ricavi propri.
6. **Rendere condivisibile il risultato.** Preparare un report e un business plan con sintesi, piano di sviluppo, budget, fonti delle ipotesi, scenari e questioni ancora aperte.

## Moduli principali

| Modulo | Contenuti essenziali |
| --- | --- |
| Portafoglio | Progetti, filtri per stato e strategia, capitale previsto e risultati stimati |
| Scheda progetto | Immobile o terreno, ubicazione, descrizione, superfici e documenti |
| Analisi economica | Scenari, fonti di capitale, ricavi, costi, indicatori e confronto delle ipotesi |
| Costi e pagamenti | Categoria, fornitore, preventivo, costo effettivo, scadenza e pagamento |
| Sviluppo | Fasi, attività, note, responsabilità e dipendenze |
| Persone | Collaboratori, consulenti e fornitori collegati ai progetti |
| Report | Sintesi leggibile, dettaglio economico, avanzamento ed esportazione |

Il prototipo include già un canvas schematico per posizionare fabbricati, aree verdi e piscine, trascinarli e modificarne dimensioni e coordinate relative. Lo schema non è in scala e non rappresenta confini, superfici o volumetrie reali. Planimetrie, unità dettagliate e un eventuale CAD saranno sviluppi separati: un canvas illustrativo non sostituisce un progetto tecnico. Mappe, particelle catastali, vincoli, urbanistica e altri dati territoriali richiedono fonti, licenze e integrazioni specifiche: non sono presenti o verificati automaticamente nel prototipo.

## Regole economiche

I numeri iniziali sono **scenari aritmetici sulle ipotesi inserite**, non valutazioni di mercato, perizie o risultati garantiti. Ogni cifra deve indicare periodo, valuta, provenienza e natura stimata o effettiva. Imposte e oneri vanno inseriti e verificati caso per caso; nessuna aliquota implicita.

- **Investimento complessivo:** acquisto + lavori + costi accessori + riserva prevista, evitando duplicazioni.
- **Margine di rivendita stimato:** prezzo di vendita − investimento complessivo − costi di uscita.
- **ROI semplice della rivendita:** margine / investimento complessivo × 100; non annualizzato e distinto dal rendimento del capitale proprio.
- **Rendimento netto operativo annuo della locazione:** ricavi annui − costi operativi annui, rapportati all’investimento complessivo. Va separato dal flusso dopo rate e imposte.
- **Flusso di cassa:** entrate e uscite nel periodo; la rata comprende anche rimborso capitale, che non equivale a costo economico.

Il prodotto deve mostrare formule e ipotesi ed evitare divisioni per zero. Finanziamenti articolati, rendimenti annualizzati, IRR e analisi fiscale completa entrano solo dopo aver definito flussi e convenzioni affidabili.

## Roadmap

**Prototipo locale:** esplorazione del portafoglio, scheda progetto, creazione e modifica, budget essenziale, scenari semplici, attività, canvas schematico e report stampabile. I dati dimostrativi devono essere riconoscibili. Il salvataggio nel browser resta su quel browser e dispositivo: non offre backup automatico, accesso multiutente, sincronizzazione o protezione tramite account. L’esportazione JSON permette di conservare manualmente una copia. Il link contiene una fotografia dei dati, non una collaborazione sincronizzata. Non inserire documenti riservati in un prototipo dimostrativo.

**MVP personale con backend:** account, archivio persistente, backup, allegati, cronologia delle modifiche, consuntivi, confronto preventivo/effettivo ed esportazione dati. Report PDF e business plan devono distinguere dati confermati, stime e campi da completare.

**Collaborazione e servizio commerciale:** organizzazioni separate, inviti, permessi, condivisione per progetto, link revocabili e con scadenza, notifiche email, audit, abbonamenti e recupero dati. Prima della vendita servono verifica di sicurezza, privacy, condizioni del servizio e assistenza. Un link pubblico non deve esporre automaticamente costi, contatti o documenti interni.

## Dati, ruoli e integrazioni

Schema iniziale: `Organizzazione`, `Utente`, `Partecipazione`, `Progetto`, `Immobile/Terreno`, `Unità`, `Scenario`, `VoceEconomica`, `Pagamento`, `Attività`, `Persona/Fornitore`, `Nota`, `Documento`, `Report` e `Condivisione`. Ogni record condiviso richiede identificatore stabile, organizzazione proprietaria, date di creazione/modifica e autore. Le voci economiche devono poter collegare categoria, scenario, periodo, fornitore e pagamenti; i report condivisi devono conservare una versione identificabile.

Ruoli futuri: proprietario/amministratore, responsabile di progetto, collaboratore operativo e lettore. I permessi economici e documentali vanno separati, applicati nel backend e verificati per ogni richiesta. Collaborazione richiede gestione dei conflitti, registro delle modifiche e separazione tra organizzazioni.

**Gestolo:** prevedere un confine di integrazione per anagrafiche, progetti, fornitori, costi e attività. Non si presume l’esistenza di API o formati specifici. Prima di implementare servono documentazione reale, identificativi condivisi, regole sulla fonte autorevole dei dati, consenso, gestione duplicati ed errori. Partire da importazione/esportazione controllata; valutare API e sincronizzazione solo quando disponibili e definite.
