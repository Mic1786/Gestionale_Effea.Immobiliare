# Effea Immobiliare — elaborazione del logo

Modalità: strumento ImageGen integrato, modifica di immagine esistente con trasparenza. Non è stata utilizzata la modalità CLI/API.

Originale fornito dall’utente: `Nuovo progetto-5-2.png`, 493 × 297 pixel con canale alpha; copia conservata in `dist/assets/effea-logo-original.png`.

La prima elaborazione è stata scartata perché presentava pixel estranei fuori dal logo. La seconda è stata controllata a confronto con l’originale su fondo bianco. È una rielaborazione del marchio: nomi, colori, albero e leone rimangono riconoscibili; dettagli e spessori non sono identici al pixel all’originale.

## File finali

- `dist/assets/effea-logo-hd.png`: risultato nativo della seconda elaborazione, 1616 × 973 pixel, PNG trasparente. Versione leggera usata nella navigazione.
- `dist/assets/effea-logo-4k.png`: esportazione ricampionata a 3840 × 2312 pixel con proporzioni e alpha preservati, per report e utilizzo esterno. Il ricampionamento a 3840 pixel è un passaggio di esportazione successivo al restauro; non aggiunge dettaglio reale oltre al risultato del modello.

## Prompt finale

> Image 1 is the authoritative Effea Immobiliare logo and exact design to preserve. Image 2 is an upscale attempt to repair. Produce a clean professional high-resolution restored version of image 1, with the clarity of image 2 but without its defects. Essential targeted fixes: REMOVE every stray red, yellow or blue speck, every isolated pixel, and all noise outside the intended logo contours; no colored smudges above the tree or between text lines. Keep background genuinely transparent and clean. Restore the original lion's pose and original typography from image 1, not a redesigned mascot or font. Text verbatim: 'Effea' in heavy dark navy and 'Immobiliare' in clean bright blue. Match the original spacing and original slimmer 'Immobiliare' weight, proportions, tree shape, gold foliage, taupe trunk, lion colors and original pose. Do not add elements or decorative outlines. Solid smooth logo contours with high-quality antialiasing, zero grain, zero noise, zero extraneous pixels. This is faithful logo restoration for a website, not creative redesign. Aim for 4K maximum native resolution, 3840-pixel width if supported, keeping proportions and full original composition visible. Transparent PNG.
