# Family Dashboard – frontend starter

Dette er første konkrete kodegrundlag til Overblik. Det er en frontend-prototype, ikke en færdig integration eller produktionsklar Cloudflare-deployment. Alle tal og aftaler er eksempeldata.

## Kør lokalt

1. Installer Node.js (LTS).
2. Pak zip-filen ud.
3. Åbn mappen `family-dashboard` i VS Code.
4. Kør `npm install`.
5. Kør `npm run dev`.
6. Åbn den lokale adresse, som Vite viser.

## Filer

- `src/App.tsx`: Overblik, opgaver, temaindstilling og redigering.
- `src/styles.css`: farvetemaer og responsivt layout.
- `src/main.tsx`: React-startpunkt.
- `index.html`, `package.json`, `tsconfig.json`, `vite.config.ts`: projektopsætning.

## Døgnfarver

Automatisk tema beregner solopgang og solnedgang omkring Ryomgård og skifter mellem morgen, dag, aften og nat. Brugeren kan vælge Lyst eller Mørkt manuelt. Temaindstillingen gemmes lokalt i browseren i denne prototype.

## Næste tekniske trin

Før deployment skal vi tilføje Cloudflare Pages/Workers-konfiguration, fælles lagring af layout og tema i backend samt rigtige integrationer. Ingen integrationer er forbundet i denne starter.
