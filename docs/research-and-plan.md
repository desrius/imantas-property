# ImmoPlan – Recherche und Produktplan

## Ziel

ImmoPlan berechnet keine pauschale Bankkreditlinie, sondern eine konservative persönliche
Kaufpreisobergrenze. Der Rechner verbindet monatliche Wohnkosten, bestehende Raten,
Eigenkapital, Renovierung, Kaufnebenkosten, Bundesland, Makleranteil, Zins und Anfangstilgung.
Alle Berechnungen können nach Anmeldung im IMANTAS-Konto gespeichert, geändert und wieder
aufgerufen werden.

## Recherchierte Regeln

1. **Tragbare Wohnkosten statt maximaler Bankrate.** 35 % des Netto-Haushaltseinkommens ist im
   Produkt der konservative Startwert. Die Verbraucherzentrale weist darauf hin, dass Banken
   häufig bis 40 % als pauschalen Richtwert nennen, aber ein vollständiger Haushaltsplan statt
   einer bloßen Faustformel entscheidend ist. Der Nutzer kann den Wert auf 5–80 % ändern.
2. **Laufende Kosten gehören in die Grenze.** Die Kreditrate ist nicht die Warmmiete. Im
   Standard werden laufende Hauskosten ohne Darlehen sowie Bestandsraten abgezogen.
3. **Anfangstilgung nicht zu niedrig.** Verbraucherzentrale: mindestens 2 %, besser mehr.
4. **Zinsbindung länger als zehn Jahre.** Dadurch sinkt das kurzfristige Zinsänderungsrisiko.
   Sondertilgung und Tilgungssatzwechsel sollten konkret im Angebot vereinbart werden.
5. **Eigenkapital schützt, darf aber nicht verbraucht werden.** Kaufnebenkosten und Renovierung
   werden zuerst aus Eigenkapital finanziert. Zusätzlich hält ImmoPlan zwölf Monatsbeiträge des
   selbst definierten Sicherheits-Puffers zurück.
6. **2 % der Bausubstanz als langfristige Instandhaltungsorientierung.** Das ist keine
   allgemeingültige Monatszahl und kann bei Neubau oder Altbau stark abweichen. Der Wert wird
   daher zusätzlich transparent angezeigt und muss in den laufenden Hauskosten berücksichtigt
   werden.
7. **Keine versteckte Rendite- oder Förderannahme.** Wertsteigerung, Steuervorteile und KfW-
   Förderung werden nicht vorausgesetzt. Förderbedingungen müssen tagesaktuell geprüft werden.

## Kaufnebenkosten

Die Grunderwerbsteuer wird je Bundesland fest berechnet:

| Bundesland | Satz |
|---|---:|
| Baden-Württemberg | 5,0 % |
| Bayern | 3,5 % |
| Berlin | 6,0 % |
| Brandenburg | 6,5 % |
| Bremen | 5,0 % |
| Hamburg | 5,5 % |
| Hessen | 6,0 % |
| Mecklenburg-Vorpommern | 6,0 % |
| Niedersachsen | 5,0 % |
| Nordrhein-Westfalen | 6,5 % |
| Rheinland-Pfalz | 5,0 % |
| Saarland | 6,5 % |
| Sachsen | 5,5 % |
| Sachsen-Anhalt | 5,0 % |
| Schleswig-Holstein | 6,5 % |
| Thüringen | 5,0 % |

Notar und Grundbuch beginnen mit einem änderbaren Planungswert von 1,8 %. Dieser enthält keine
individuelle Kosten- oder Steuerberatung. GNotKG-Kosten hängen vom Kaufpreis, der Beurkundung,
der Eigentumsumschreibung und einer eventuell einzutragenden Grundschuld ab.

Makleroptionen:

- Ohne Käuferprovision: 0 %
- Geteilte Provision: 3,57 % Käuferanteil als typischer Planungswert
- Käufer zahlt gesamte Provision: 7,14 % als Planungswert
- Individueller Käuferanteil

Bei einer Wohnung oder einem Einfamilienhaus begrenzen §§ 656c und 656d BGB die Weitergabe der
Provision. Der konkrete Maklervertrag bleibt entscheidend.

## Rechenmodell

```text
monatliches Wohnkostenbudget
  = Haushaltsnetto × ausgewählter Wohnkostenanteil

monatliche Kreditrate
  = max(0, Wohnkostenbudget - Bestandsraten - laufende Hauskosten)

maximaler Darlehensbetrag
  = monatliche Kreditrate × 12 / (Sollzins + Anfangstilgung)

verwendbares Eigenkapital
  = max(0, Eigenkapital - Renovierung/Umzug - 12 × Sicherheits-Puffer)

Kaufnebenkostenquote
  = Grunderwerbsteuer + Notar/Grundbuch + Käufer-Maklerquote

maximaler Kaufpreis
  = (maximaler Darlehensbetrag + verwendbares Eigenkapital)
    / (1 + Kaufnebenkostenquote)
```

Zusätzlich werden Kaufkosten, Restschuld nach der Zinsbindung, Kaufpreis-Eigenkapital und Risiken
ausgegeben. Die Restschuld nutzt die Annuität der anfänglichen Rate mit monatlicher Verzinsung.

## Produktumfang

- Login über `auth.imantas.de`, Zugriff ausschließlich nach IMANTAS-Anmeldung
- Gemeinsame App-Shell und responsives Dark-Mode-Design
- Live-Rechner mit allen 16 Bundesländern
- Makleroptionen und frei wählbarer Käuferanteil
- Speichern, Laden, Ändern und Löschen von bis zu 100 Szenarien pro Nutzer
- Warnungen bei Tilgung unter 2 %, Zinsbindung unter 10 Jahren, zu wenig Eigenkapital oder Reserve
- Sichtbare FAQ und Wissensdatenbank mit Quellen
- Cloudflare Worker, Static Assets und D1 je Nutzer
- Öffentliche GitHub-Ablage, CI, TypeScript-Prüfung und fokussierte Rechentests

## Architektur

```text
Browser
  React 19 + Vite
  @desrius/app-shell + @desrius/auth-client
      ↓ JWT-authenticated fetch
Cloudflare Worker / Hono
  @desrius/auth-server
      ↓ nutzergebundene SQL-Abfragen
Cloudflare D1
  users
  scenarios (input_json)
```

Die API berechnet keine vertrauensabhängigen Werte im Browser. Gespeicherte Eingaben werden
serverseitig mit Zod validiert und beim Lesen erneut geprüft. Jede Abfrage enthält die Benutzer-ID
aus dem zentral verifizierten JWT.

## Akzeptanzkriterien

- Maximaler Kaufpreis reagiert sofort auf alle relevanten Eingaben.
- Kaufkosten sind mit/ohne Makler sichtbar und stimmen mathematisch.
- Gespeicherte Daten können ausschließlich vom Eigentümer gelesen, geändert oder gelöscht werden.
- Unangemeldete Anfragen erhalten HTTP 401.
- Build, TypeScript und Tests laufen in CI.
- Public Repository, Cloudflare Worker und `property.imantas.de` sind eingerichtet.

## Grenzen und Pflichtinformationen

ImmoPlan ist eine transparent dokumentierte Planungshilfe. Es ersetzt keine persönliche Kredit-,
Steuer-, Rechts- oder Immobilienberatung. Vor einer Entscheidung müssen Einkommen, Haushaltsplan,
Objektzustand, Energiebedarf, Gebührenbescheide, Maklervertrag, Kreditangebot und Förderprogramme
mit aktuellen Daten geprüft werden.

## Quellen

- Verbraucherzentrale, „Immobilienfinanzierung: So berechnen Sie, was Sie sich leisten können“
- Verbraucherzentrale, „Diese Modelle gibt es und das sollten Sie beachten“
- Verbraucherzentrale, „Häufige Fragen rund um Hauskauf und Hauskredit“
- BaFin, „Immobilienkredit“
- KfW, „Wohneigentumsprogramm (124)“
- §§ 656c, 656d BGB
- Statistisches Bundesamt, Wohnkostenanteil und Überbelastung
