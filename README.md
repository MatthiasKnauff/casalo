# Casalo

Hausverwaltung für WEG (Mietverwaltung folgt): Stammdaten, Buchhaltung nach GoBD, Bank (Kontoauszüge einlesen, Vorschläge,
mit einem Klick buchen), Hausgeld mit Wirtschaftsplan, Sollstellung, SEPA-Lastschrift und Mahnwesen, Jahresabrechnung nach § 28 WEG
mit Heizkosten, Vermögensbericht und § 35a. Ein Produkt für viele Hausverwaltungen – je Verwaltung eine eigene Installation mit
Einrichtungsassistent (inklusive Muster-WEG zum Ausprobieren).

Gebaut nach dem Konzept des neuen Bauportals (Kern aus `MatthiasKnauff/bauportal-neu`): TypeScript und SolidJS, PostgreSQL,
ein Programm im Docker, jede Änderung ein Befehl im Protokoll (Rückgängig, Abgleich), Datenmodell einmal im Beipackzettel des
Moduls beschrieben, Rechte in der Datenbank, dieselben Bausteine in allen Apps. Der alte Stand (Flask) liegt im Zweig `alt`.

## So kommt eine Änderung auf die Server

1. **Push auf `main`** – GitHub prüft (Typen, Tests, Dienste, Klick unter 50 ms) und baut die Images. Die Pipeline schreibt die
   fertige Compose-Datei in den Zweig `deploy-test`, Portainer aktualisiert den **Testserver**.
2. **Testserver ansehen** – oben steht „Testserver – wird vX.Y.Z“.
3. **Release freigeben** – neues Release auf GitHub anlegen. Die Pipeline baut die Images mit der Versionsnummer, schreibt sie
   in `deploy-prod`, Portainer aktualisiert den **Produktivserver** (casalo.knauff.info).

Im Stack: App, PostgreSQL, Datei-, Druck- und KI-Dienst und das KI-Telefon (Asterisk an der Fritzbox). Port, Volume und
Datenbank-Kennwort kommen aus dem Stack: `HOST_PORT`, `VOLUME_NAME`, `DB_PASSWORT`.

## Module

| Modul | Was es kann |
|---|---|
| Stammdaten | Einheiten (MEA, Fläche, Personen), Eigentümer:innen mit Zeitraum, Zahlweg und SEPA-Mandat |
| Buchhaltung | Bankkonten, Kostenarten mit Verteilerschlüssel (Kontenrahmen ab Werk), Buchungsjournal nach GoBD, Salden, Jahr festschreiben |
| Bank | CAMT.053/052, MT940 und CSV einlesen, Vorschläge (Einheit bzw. Kostenart), sichere Vorschläge auf einmal buchen |
| Hausgeld | Wirtschaftsplan mit Einzelplänen, Sollstellung, Hausgeldkonten, SEPA-Lastschrift (pain.008), Mahnwesen, Sonderumlagen |
| Abrechnung | Jahresabrechnung (§ 28 Abs. 2 WEG) mit Heizkosten, Einzelabrechnungen drucken, Spitzen anfordern, Vermögensbericht, § 35a |
| Adressen | Eigentümer:innen, Mieter:innen, Dienstleister, Versorger, Behörden |
| Gemeinschaften | die verwalteten Gemeinschaften und wer sie betreut |
| Verwaltung | Hausverwaltung, Benutzer, Rollen (Geschäftsführung, Buchhaltung, Objektbetreuung, Hausmeister:in, Beirat/Gast) und Rechte, Mail, KI, Updates, Aufbau |

## Entwickeln

```
npm ci
npm run typen && npm test          # Tests brauchen PostgreSQL (TEST_DATABASE_URL)
npm run dev:server & npm run dev:ui
```
