# Agent handoff: HORIZON DESIGNS

## Ziel

Diese Datei ist die schnelle Einstiegshilfe für Folgesessions. Lies zuerst diesen Abschnitt und nur bei Bedarf die verlinkten Dateien/Abschnitte. Keine Secrets oder Kundendaten ins Repository schreiben.

## Projektmodell

- Cloudflare Pages/Functions, statisches Frontend, kein Framework-Build für die Website.
- Haupt-Frontend: monolithisches `index.html` mit eingebettetem CSS und eingebettetem JavaScript.
- Admin: `admin.html`, `admin-login.html`, `admin.js`, `admin-login.js`.
- Zusatz-CSS: `css/horizon-redesign.css`; wird nach dem eingebetteten Haupt-CSS geladen.
- Zusatz-JS: `js/horizon-ux.js`; additive UX-Ebene und keine Ersatzlogik für `index.html`.
- Backend: `functions/api/*.js` und `functions/api/admin/*.js` als Cloudflare Pages Functions.
- Datenbank: Cloudflare D1; Schema in `migrations/*.sql`.
- Produkte/Preise/Zusatzleistungen können über `/api/settings` und die Admin-Katalogverwaltung geladen werden.
- Sprache: DE/EN über `I18N` und `localStorage`.
- Warenkorb/Sprache/Cookie-Einwilligung werden lokal im Browser gespeichert.

## Ordnerübersicht

```text
index.html                 Haupt-Shop, Seiten, eingebettetes CSS/JS, I18N, Konfigurator
admin.html                 Admin-Oberfläche
admin-login.html           Admin-Anmeldung
admin.js                   Admin-Anfragen/Katalog-Verarbeitung
admin-login.js             Anmeldeflow
css/horizon-redesign.css   Redesign-Erweiterung; nach Haupt-CSS laden
css/styles.css             Zusätzliche Stylesheet-Datei; nicht automatisch als Hauptquelle voraussetzen
js/horizon-ux.js           Additive Header/Scroll/UX-Verbesserungen
js/app.js                  Zusätzliche JS-Datei; derzeit nicht als Hauptskript für index.html voraussetzen
functions/_middleware.js   Schutz für Admin-Seiten/APIs
functions/_lib/session.js  Sitzungs-/Cookie-/JSON-Helfer
functions/api/             Öffentliche APIs
functions/api/admin/       Geschützte Admin-APIs
migrations/                D1-Schema und Migrationen
images/raceline/           Raceline-Bilder
images/showbike/           Allgemeine/Showbike-Bilder
```

## Wichtige Daten- und Codeorte in `index.html`

Suche gezielt statt die Datei vollständig zu lesen:

- `DEFAULT_DECALS`: Standard/Semi-Custom-Produkte.
- `MEDIA`: Hero-/Galerie-/Semi-Custom-Bildzuordnung.
- `I18N`: deutsche und englische Texte.
- `loadShopSettings`: lädt `/api/settings`, Preise, Produkte und Extras.
- Warenkorb-/Konfiguratorlogik: Inline-Modul ab `<script type="module">`.
- Home-Hero, darunter der Plate/Startnummer-Callout.
- API-Aufrufe: `/api/settings`, `/api/catalog`, `/api/coupon`, `/api/inquiry`, `/api/order-status`.

Bei Bildänderungen die exakte Groß-/Kleinschreibung der Pfade beachten.

## Cloudflare/Backend

- D1-Binding: `INQUIRIES_DB`.
- Wichtige Bindings/Secrets können sein: `RESEND_API_KEY`, `FROM_EMAIL`, `TO_EMAIL`, `BREVO_API_KEY`, `BREVO_SENDER`, `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET`, optional `COUPONS_KV`.
- Niemals Werte aus Secrets in HTML/JS oder Commits kopieren.
- Admin-Schutz liegt in `functions/_middleware.js`; geschützte API-Routen nicht versehentlich öffentlich machen.
- Kundendaten, Status und intern/kundensichtbare Notizen unterscheiden.
- Änderungen an kundenrelevanten Daten können E-Mails auslösen.
- Bild-Uploads/Anhänge gehören zum Anfrageflow; Bike-Fotos werden laut Dokumentation nicht in D1 gespeichert.

## Aktueller bekannter Stand

- Website wurde neu gestaltet; Hauptdesign liegt teilweise in eingebettetem CSS und teilweise in `css/horizon-redesign.css`.
- Raceline wird über `images/raceline/firstpicraceline.jpg`, `raceline1.jpg` und `raceline2.jpg` abgebildet.
- Dynamische Shop-Produkte sollen konfiguriertes `image_url` verwenden; Raceline darf nicht auf zufällige Showbike-Bilder fallen.
- Die Raceline-Zuordnung und -Priorität liegen in `loadShopSettings` und `DEFAULT_DECALS` in `index.html`.
- Die Home-Hero-Startnummer/Plate-Plakette muss auf weißem Hintergrund dunkel lesbar sein. Die endgültige Kontrastregel liegt in `css/horizon-redesign.css` bei `.plate-tag`, `.plate-num` und `.plate-txt`.
- Bei Weiß-/Hintergrund-Problemen zuerst prüfen, ob eine dunkle Hero-/Footer-Vererbung oder eine `color: #fff`-Spezialregel eine helle Fläche überschreibt.

## Architekturregeln für Änderungen

1. Erst die betroffene Datei und direkten Aufrufer suchen; nicht reflexartig neue Dateien/Frameworks einführen.
2. Bestehende IDs, DOM-Struktur und API-Verträge erhalten, wenn nicht ausdrücklich ein Umbau gewünscht ist.
3. `index.html` ist der Haupt-Frontend-Monolith. Änderungen in separaten JS/CSS-Dateien nur, wenn sie den Monolith-Patterns entsprechen.
4. Bei Produktbildern: Produktname/Shortname normalisieren, Raceline gezielt abdecken und `image_url` nicht durch Showbike-Fallback überschreiben.
5. Bei Textkontrast:
   - weiße/dunkle Text auf ausreichend kontrastreicher Fläche,
   - nicht pauschal `color: #fff` auf weißen Container anwenden,
   - Hero-Dunkelbereiche und weiße Karten getrennt stylen,
   - `!important` nur bei nachgewiesener Cascade-Problematik verwenden.
6. Keine bestehenden Preispflichtwerte oder Anfrage-/Cart-Storage-Schlüssel ohne Bedarf ändern.
7. Keine Secrets in Screenshots, Logs oder Beispielkonfigurationen übernehmen.
8. Kleine/gezielte Änderungen bevorzugen; keine unrelated Preexisting Issues beheben.

## Typische Validierung

Statische Vorschau (Node):

```powershell
cd C:\Users\Lukas\Downloads\horizon-designs
node -e "const http=require('http'),fs=require('fs'),path=require('path'); http.createServer((req,res)=>{let p=decodeURIComponent(req.url.split('?')[0]).replace(/^[/\\\\]+/,''); p=p&&fs.existsSync(p)?p:'index.html'; fs.readFile(p,(e,d)=>{if(e){res.statusCode=404;return res.end('Not found')}res.end(d)})}).listen(8765,'127.0.0.1')"
```

Danach `http://127.0.0.1:8765/`.

JavaScript-Syntax der Inline-Skripte prüfen:

```powershell
$html=Get-Content -Raw 'C:\Users\Lukas\Downloads\horizon-designs\index.html'
[regex]::Matches($html,'(?s)<script(?:\s[^>]*)?>(.*?)</script>') | ForEach-Object {
  $code=$_.Groups[1].Value
  if($code.Trim()){ $p=Join-Path $env:TEMP ('horizon-inline-'+[guid]::NewGuid()+'.js'); [IO.File]::WriteAllText($p,$code); node --check $p; Remove-Item $p -Force }
}
```

Weitere Checks:

```powershell
git --no-pager diff --check
git --no-pager diff --stat
```

## Bekannte Projektfallen

- `package.json` enthält npm-Skripte, die für dieses statische Repository nicht zwingend funktionsfähig sind: `server.js` und eine webpack-Konfiguration sind nicht als Teil der dokumentierten statischen Hauptstrategie zu erwarten.
- `README.md` kann ältere Angaben enthalten; bei Widersprüchen zuerst den tatsächlichen aktuellen Code und API-Bindings prüfen.
- Der lokale statische Server kann Cloudflare Functions/D1 nicht ausführen.
- Cloudflare-Funktionen sollten bevorzugt über Wrangler/Pages mit passenden Bindings getestet werden.
- Inline-Skripte in `index.html` nicht als normale externe JS-Datei behandeln.
- Pfade in Links und Images mit `/` oder relativen Pfaden konsistent testen.

## Handoff für neue Sessions

Vor der Arbeit:

1. `AGENTS.md` lesen.
2. `git status --short` prüfen.
3. Nur betroffene Dateien öffnen.
4. Änderungen gegen bestehende IDs/API-Verträge validieren.

Nach der Arbeit:

1. Kurz notieren: geänderte Dateien, Verhalten, offene Risiken.
2. Kleinsten passenden Syntax-/Diff-/Preview-Check ausführen.
3. Keine nur vermeintlich erfolgreichen Checks melden; HTTP-/Serverfehler explizit nennen.

