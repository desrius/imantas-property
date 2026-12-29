# ImmoPlan

Privater, deutschsprachiger Immobilien- und Baufinanzierungsrechner der IMANTAS-Plattform.
ImmoPlan schätzt aus Nettoeinkommen, Tragbarkeitsquote, Eigenkapital, Kreditkonditionen,
Bundesland und Käufer-Makleranteil einen konservativen maximalen Kaufpreis. Angemeldete Nutzer
können mehrere Szenarien in Cloudflare D1 speichern und vergleichen.

## Funktionen

- 30–35-%-Wohnkosten-Orientierung mit frei änderbarer Tragbarkeitsquote
- Kaufnebenkosten für alle 16 Bundesländer
- Ohne Makler, geteilte Provision, volle Käuferprovision oder individueller Satz
- Kreditrate, Darlehen, Kaufkosten, Eigenkapital nach Kauf und Restschuld
- Risikohinweise zu Tilgung, Zinsbindung, Eigenkapital und Liquidität
- Sichtbare FAQ/Wissensdatenbank mit Primär- und Verbraucherschutzquellen
- Gemeinsame IMANTAS-Anmeldung, App-Shell, D1 und Cloudflare-Deployment

Die Methode, Annahmen, Quellen und Grenzen sind in
[`docs/research-and-plan.md`](docs/research-and-plan.md) dokumentiert.

## Entwicklung

Voraussetzungen: Node.js 22, pnpm 10, Cloudflare-Konto und `NODE_AUTH_TOKEN` mit Lesezugriff
auf die privaten `@desrius/*`-Pakete.

```bash
pnpm install
cp .dev.vars.example .dev.vars
pnpm db:migrate
pnpm dev:worker
pnpm dev
```

Frontend: `http://localhost:5173`. API und Assets: `http://localhost:8787`.

## Prüfen und deployen

```bash
pnpm test
pnpm build
pnpm db:migrate:remote
pnpm run deploy
```

Vor dem ersten Remote-Einsatz muss die D1-Datenbank angelegt und `database_id` in
`wrangler.toml` eingetragen werden. Produktions-Host: `property.imantas.de`.

## Datenschutz und Grenzen

Zugang und API-JWTs kommen aus dem zentralen IMANTAS-Auth-Service. Szenarien werden nur über die
serverseitig verifizierte Benutzer-ID gelesen und verändert. Die App ist eine
Planungshilfe und keine Finanz-, Rechts- oder Steuerberatung.
