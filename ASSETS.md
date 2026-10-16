# Immagini e identità visiva

Le risorse pubbliche sono conservate in `public/assets` e distribuite all’indirizzo `/assets/…`. La cartella `dist` viene generata dalla compilazione Vinext.

## Fotografie dimostrative

Le fotografie stock provengono da Unsplash e sono illustrative. Non rappresentano gli immobili, i luoghi, i proprietari o gli investimenti presenti nei dati della demo. Nomi, località, valori e progetti dimostrativi sono esempi indipendenti dalle fotografie.

| File in `public/assets` | Soggetto | Fonte originale | Dimensioni locali |
| --- | --- | --- | --- |
| `villa.jpg` | Villa moderna con piscina | [Immagine Unsplash](https://images.unsplash.com/photo-1613977257363-707ba9348227?auto=format&fit=crop&w=1200&q=85) | 1200 × 800 px |
| `apartment.jpg` | Soggiorno luminoso | [Immagine Unsplash](https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1200&q=85) | 1200 × 900 px |
| `country.jpg` | Casa rurale in un paesaggio verde | [Immagine Unsplash](https://images.unsplash.com/photo-1518780664697-55e3ad937233?auto=format&fit=crop&w=1200&q=85) | 1200 × 1500 px |
| `land.jpg` | Terreno agricolo al tramonto | [Immagine Unsplash](https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1200&q=85) | 1200 × 675 px |

Riferimento per i termini del servizio stock: [Unsplash License](https://unsplash.com/license).

Immagini scaricate e verificate visivamente il 15 ottobre 2026. Le fotografie sono conservate localmente per rendere l’app indipendente dalla disponibilità delle immagini remote.

## Logo completo Effea Immobiliare

- `public/assets/effea-logo.jpg`: originale JPEG fornito dall’utente come `Nuovo progetto-5.jpg`, 493 × 297 pixel, con sfondo.
- `public/assets/effea-logo-original.png`: originale trasparente fornito dall’utente come `Nuovo progetto-5-2.png`, 493 × 297 pixel.
- `public/assets/effea-logo-4k.png`: logo completo trasparente, 3840 × 2312 pixel. Esportazione ricampionata dalla rielaborazione ImageGen da 1616 × 973 pixel, con proporzioni e trasparenza preservate; usata nei report e negli spazi adatti al marchio completo.

La rielaborazione conserva leone, albero, colori e scritte, con lievi differenze nei dettagli e negli spessori rispetto all’originale. La dimensione di esportazione 4K non rappresenta la risoluzione nativa generata dal modello e non aggiunge dettaglio reale. Il logo completo resta un’immagine raster.

Il [documento di elaborazione](design/logo-processing.md) conserva il prompt e la procedura storica del restauro; i percorsi correnti delle risorse sono quelli elencati qui.

## Icona quadrata

L’icona del marchio adatta il logo allo spazio quadrato richiesto per header, scheda del browser e dispositivi, con margine e fondo chiaro per mantenerlo leggibile. L’icona è distinta dal logo completo usato nei report.

| File in `public/assets` | Formato | Uso |
| --- | --- | --- |
| `effea-icon.svg` | Contenitore SVG quadrato | Header e icona principale |
| `favicon.svg` | SVG quadrato | Icona browser |
| `effea-icon-32.png` | 32 × 32 px | Browser |
| `effea-icon-64.png` | 64 × 64 px | Browser e interfaccia |
| `effea-icon-180.png` | 180 × 180 px | Dispositivi Apple |
| `effea-icon-512.png` | 512 × 512 px | Manifest e icona grande |

Il contenitore SVG non converte il marchio raster incorporato in un disegno vettoriale.
