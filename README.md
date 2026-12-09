# Veranstaltungs-Anmeldung

Responsive Web-App zur Verwaltung von Veranstaltungen und Teilnehmeranmeldungen. Das Frontend wird über GitHub Pages veröffentlicht; Supabase übernimmt Datenbank, Admin-Login und serverseitige Teilnehmerfunktionen. Optionaler E-Mail-Versand erfolgt über Resend.

## Funktionen

- Admin-Login über Supabase Auth (kein öffentliches Admin-Registrierungsformular).
- Veranstaltungen anlegen, bearbeiten, öffnen/schließen und löschen.
- Eingabefelder pro Veranstaltung konfigurieren: Freitext, Zahl oder Auswahlfeld.
- Ein gemeinsamer Einladungslink pro Veranstaltung.
- Teilnehmer ohne Konto anmelden lassen; optionale E-Mail nur für Bestätigung und Änderungslink.
- E-Mail-Adresse wird von der Edge Function nicht in die Teilnehmerdatenbank geschrieben.
- Zufälliger Bearbeitungstoken; in der Datenbank wird ausschließlich dessen SHA-256-Hash gespeichert.
- Teilnehmer können über den persönlichen Link ihre Angaben bearbeiten.
- Admin-Übersicht, Teilnehmerzahl und CSV-Export.

## 1. Supabase einrichten

1. Neues Projekt unter https://supabase.com erstellen.
2. Im SQL Editor den Inhalt von `supabase/schema.sql` ausführen.
3. Unter Authentication → Providers / Settings die öffentliche Registrierung deaktivieren.
4. Unter Authentication → Users einen Admin-Benutzer anlegen.
5. Unter Project Settings → API die Project URL und den `anon`/publishable Key kopieren.
6. In den Supabase Edge Function Secrets setzen:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY` (niemals im Frontend verwenden!)
   - `PUBLIC_APP_URL` (vollständige GitHub-Pages-URL, z. B. `https://BENUTZER.github.io/REPOSITORY/`)
   - `ALLOWED_ORIGIN` (GitHub-Pages-Origin, z. B. `https://BENUTZER.github.io`)
   - `RESEND_API_KEY` (optional)
   - `EMAIL_FROM` (optional; Absenderdomain muss bei Resend verifiziert sein)

## 2. Edge Function veröffentlichen

Mit Supabase CLI:

```bash
supabase login
supabase link --project-ref DEIN_PROJECT_REF
supabase functions deploy participant
supabase secrets set PUBLIC_APP_URL=https://BENUTZER.github.io/REPOSITORY/
supabase secrets set ALLOWED_ORIGIN=https://BENUTZER.github.io
supabase secrets set RESEND_API_KEY=re_xxxxxxxxx
supabase secrets set EMAIL_FROM="Veranstaltung <anmeldung@deine-domain.de>"
```

`RESEND_API_KEY` und `EMAIL_FROM` nur setzen, wenn E-Mail-Versand gewünscht ist. Ohne E-Mail-Dienst funktioniert die Anmeldung weiterhin; der Änderungslink wird nach dem Absenden direkt angezeigt.

## 3. GitHub Pages konfigurieren

1. Dieses Projekt in ein GitHub-Repository hochladen.
2. In `vite.config.js` `REPOSITORY-NAME` durch den exakten Repository-Namen ersetzen. Bei einem Repository `https://BENUTZER.github.io/` ist `base: "/"` zu verwenden.
3. Repository → Settings → Pages → Build and deployment → Source: **GitHub Actions**.
4. Repository → Settings → Secrets and variables → Actions → folgende Repository Secrets anlegen:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
5. Auf den Branch `main` pushen. Der Workflow baut und veröffentlicht die App.

Hinweis: Der Vite-Build verwendet die GitHub-Pages-Basis `/REPOSITORY-NAME/`. Die Workflow-Umgebungsvariable `GITHUB_PAGES=true` aktiviert diese Einstellung.

## 4. Lokal starten

```bash
cp .env.example .env
# .env bearbeiten
npm install
npm run dev
```

## Sicherheits- und Datenschutzhinweise

- Der Supabase Service-Role-Key gehört ausschließlich in Supabase Edge Function Secrets. Niemals in GitHub Pages, `.env` mit `VITE_`-Präfix oder Quellcode eintragen.
- Der öffentliche Client hat keinen direkten Datenbankzugriff auf Teilnehmer. Teilnehmerzugriffe laufen über die Edge Function.
- E-Mail-Adressen werden nur im Arbeitsspeicher der Edge Function für den Versand verarbeitet und nicht in die Teilnehmer-Tabelle geschrieben. Der externe Versanddienst verarbeitet die Adresse und kann sie gemäß seinen eigenen Protokoll- und Aufbewahrungsregeln speichern.
- Wer den Änderungslink besitzt, kann die zugehörige Anmeldung bearbeiten. Der Link ist daher wie ein Passwort zu behandeln.
- Ein verloren gegangener Änderungslink kann nicht automatisch einer Person zugeordnet werden. Admins können den Datensatz bearbeiten; ein sicherer Token-Neuausstellungs-Workflow kann als nächste Erweiterung ergänzt werden.
- Für den produktiven Einsatz Datenschutzinformation, Aufbewahrungsfristen, Auftragsverarbeitung und Impressum prüfen.
- Derzeit gibt es keine automatische Erkennung, ob zwei verschiedene Personen denselben Namen verwenden. Doppeleintragungen werden technisch über den individuellen Änderungslink verhindert; ein gemeinsam genutzter Veranstaltungslink allein kann nicht erkennen, ob dieselbe Person erneut mit einem anderen Browser anmeldet.

## Projektstruktur

```text
src/                 React-Oberfläche
supabase/schema.sql  Tabellen und Row-Level-Security
supabase/functions/ Edge Function für öffentliche Anmeldungen
.github/workflows/  GitHub-Pages-Deployment
```
