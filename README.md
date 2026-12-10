# HORIZON DESIGNS

Website für individuelle Grafik-Kits (Dekor) für Supermoto & Enduro. Kunden konfigurieren ein Kit (Semi Custom €180 statt €250 / Full Custom €325 statt €350), legen es in den Warenkorb und senden eine Anfrage. Holo Chrome als Druckbasis und Glitzer als Finish sind auswählbar. Auf die Aktionspreise sind keine zusätzlichen Rabattcodes anwendbar. Den ersten Design-Entwurf gibt es per E-Mail innerhalb von 48 Stunden.

## Features

- Semi-Custom-Katalog und Full-Custom-Konfigurator
- Aktionspreise, Holo-Chrome-Druckbasis und Glitzer-Finish
- Warenkorb mit Bearbeiten, Entfernen und Zusammenfassung
- Zweisprachig (DE / EN)
- Anfragen mit eindeutiger Anfragenummer, Speicherung in Cloudflare D1 und E-Mail-Bestätigung
- Kunden-Auftragsfortschritt mit Status und freigegebenen Admin-Notizen
- Geschützter Admin-Bereich unter `/admin.html` zum Suchen und Bearbeiten von Anfragen
- Galerie, Impressum, Datenschutz, Cookie-Banner
- Reines HTML/CSS/JS: kein Build, keine Abhängigkeiten

## Projektstruktur

```
index.html                              # Shop und Anfrageformular
admin.html, admin.js                    # passwortgeschützte Anfragenverwaltung
admin-login.html, admin-login.js        # Admin-Login für pages.dev
functions/api/inquiry.js                # speichert Anfragen und versendet E-Mails
functions/api/admin/inquiries.js        # geschützte Admin-API und Kundenänderungs-E-Mails
functions/api/order-status.js           # Kundenabfrage (Auftragsnummer + E-Mail)
functions/api/admin/coupons.js          # geschützte Gutschein-API
functions/api/admin/login.js            # Passwortprüfung und Sitzung
functions/api/admin/logout.js           # beendet die Sitzung
functions/api/coupon.js                 # prüft Gutscheincodes
functions/_middleware.js                # schützt Admin-Seite und Admin-API
functions/_lib/session.js               # signierte, kurzlebige Admin-Sitzungen
migrations/0001_create_inquiries.sql    # Anfragen-Schema
migrations/0002_manage_coupons.sql      # Gutschein-Schema und Standardcodes
migrations/0003_customer_notes.sql      # separate customer-visible order notes
images/                                 # Fotos für Hero und Galerie
```

## Lokal starten

`index.html` im Browser öffnen oder einen kleinen Server starten:

```bash
python3 -m http.server 8000
```

Das ist nur eine Vorschau der statischen Seiten. Anfrageversand, D1-Speicherung und Admin-API funktionieren erst mit den Cloudflare-Pages-Bindings und Secrets aus der Deployment-Einrichtung.

## Anpassen

| Was | Wo |
|---|---|
| Preise | `PRICE_SEMI`, `PRICE_FULL` |
| Empfänger / Absender-E-Mail | Cloudflare Pages-Variablen `TO_EMAIL`, `FROM_EMAIL` |
| E-Mail-Service | Cloudflare Pages Secret `RESEND_API_KEY` |
| Admin-Login | Pages Secrets `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET` |
| Hero- und Galerie-Bilder | `MEDIA` |
| Semi-Custom-Designs | `DEFAULT_DECALS` (Bild über `img: "images/..."`) |
| Farben | `C` |
| Texte (DE/EN) | `I18N` |

## Cloudflare Pages einrichten

1. Repository mit Cloudflare Pages verbinden.
2. Build command leer lassen, Output directory `/` (Root).
3. Die Datei muss `index.html` heißen. Dateinamen in `images/` beachten Groß-/Kleinschreibung.
4. Eine Cloudflare-D1-Datenbank erstellen und alle drei Migrationen ausführen:

   ```powershell
   npx.cmd wrangler d1 create horizon-inquiries
   npx.cmd wrangler d1 execute horizon-inquiries --remote --file=migrations\0001_create_inquiries.sql
   npx.cmd wrangler d1 execute horizon-inquiries --remote --file=migrations\0002_manage_coupons.sql
   npx.cmd wrangler d1 execute horizon-inquiries --remote --file=migrations\0003_customer_notes.sql
   ```

5. In den Pages-Projekteinstellungen unter **Settings → Functions → D1 database bindings** die Datenbank mit dem Variablennamen `INQUIRIES_DB` anbinden.
6. In **Settings → Variables and Secrets** folgende Werte setzen:

   | Name | Typ | Wert |
   |---|---|---|
   | `RESEND_API_KEY` | Secret | Resend API-Key |
   | `FROM_EMAIL` | Variable | Verifizierter Absender, z. B. `HORIZON DESIGNS <anfragen@deine-domain.at>` |
   | `TO_EMAIL` | Variable | Empfänger für neue Anfragen; Standard ist `horizondecalsx@gmail.com` |
   | `BREVO_API_KEY` | Secret | Versand von Bestätigungs- und Status-E-Mails an Kunden |
   | `BREVO_SENDER` | Variable | In Brevo verifizierte Absenderadresse für Kunden-E-Mails |
   | `COUPONS_KV` | KV-Binding, optional | Nur nötig, wenn noch ältere, nicht in D1 verwaltete Gutscheine daraus verwendet werden |
   | `ADMIN_PASSWORD` | Secret | Starkes Admin-Passwort, mindestens 16 Zeichen |
   | `ADMIN_SESSION_SECRET` | Secret | Zufälliger Signaturschlüssel, mindestens 32 Zeichen |

   Erzeuge zum Beispiel einen zufälligen Sitzungsschlüssel im VS-Code-Terminal:

   ```powershell
   node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
   ```

   Speichere den ausgegebenen Wert als `ADMIN_SESSION_SECRET`. Lege für `ADMIN_PASSWORD` ein einzigartiges, langes Passwort in einem Passwortmanager an. Beide Werte nur als **Secrets** in Cloudflare speichern, niemals im Repository.
7. (Empfohlen) Richte eine Cloudflare-Rate-Limiting-Regel für `POST /api/admin/login` ein, um wiederholte Passwortversuche zu begrenzen.
8. Nach dem Deployment ist der Admin-Login unter `https://<dein-projekt>.pages.dev/admin-login.html` erreichbar. Nach Anmeldung führt er zu `/admin.html`. Die Anmeldung setzt ein `HttpOnly`, `Secure`, `SameSite=Strict` Sitzungscookie, das nach 8 Stunden abläuft. Admin-Seite und Admin-API bleiben ohne gültige Sitzung gesperrt.

## Hinweise

- Für Kunden-Bestätigungs- und Änderungs-E-Mails müssen `BREVO_API_KEY` und `BREVO_SENDER` gesetzt sein; die Absenderadresse muss in Brevo verifiziert sein. Änderungen an kundenrelevanten Auftragsdaten (Status, Kontaktdaten, Betrag, Bestelldetails oder Kundennotiz) lösen eine E-Mail aus. Änderungen ausschließlich an internen Notizen bleiben intern. Auftragsänderungen werden auch bei fehlgeschlagenem Mailversand gespeichert; der Admin-Bereich zeigt den Versandfehler an.
- Kunden sehen den Status, die Bestelldetails und ausschließlich die separat gepflegte **Notiz für den Kunden**. **Interne Notizen** bleiben privat. Die Auftragsabfrage erfordert sowohl Auftragsnummer als auch die beim Bestellen verwendete E-Mail-Adresse.
- Anfrageangaben und verwaltete Gutscheine werden in D1 gespeichert; Bike-Fotos werden an die Admin-E-Mail angehängt, aber nicht in D1 abgelegt.
- Schlägt der E-Mail-Versand nach dem Speichern fehl, bleibt die Anfrage in der Verwaltung sichtbar und die Website zeigt die Anfragenummer an.
- Warenkorb und Sprache liegen im `localStorage` des Browsers.
- `TONI10` und `ONETIMEUSE` werden beim Gutschein-Migrationslauf angelegt. Rabatt, maximale Gesamteinlösungen, bisherige Einlösungen und Aktiv-Status lassen sich unter **Gutscheine verwalten** im Admin-Bereich pflegen. Ein leeres Einlösungslimit bedeutet unbegrenzt. Falls `ONETIMEUSE` vor der Umstellung bereits eingelöst wurde, den Zähler nach der Migration einmalig im Admin-Bereich auf den bisherigen Stand setzen.
- Bereits vorhandene zusätzliche Gutscheine in `COUPONS_KV` bleiben als Altbestand prüfbar; neue und verwaltete Codes werden in D1 angelegt.
- Für `*.pages.dev` verwendet die Verwaltung einen eigenen Passwort-Login statt Cloudflare Access. Wenn du später eine eigene Domain verbindest, kannst du auf Cloudflare Access umstellen.