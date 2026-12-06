# HORIZON DESIGNS

Website für individuelle Grafik-Kits (Dekor) für Supermoto & Enduro. Kunden konfigurieren ein Kit (Semi Custom €250 / Full Custom €350), legen es in den Warenkorb und senden eine Anfrage. Den ersten Design-Entwurf gibt es per E-Mail innerhalb von 48 Stunden.

## Features

- Semi-Custom-Katalog und Full-Custom-Konfigurator
- Warenkorb mit Bearbeiten, Entfernen und Zusammenfassung
- Zweisprachig (DE / EN)
- Anfrage-Versand per E-Mail über [Web3Forms](https://web3forms.com)
- Galerie, Impressum, Datenschutz, Cookie-Banner
- Reines HTML/CSS/JS: kein Build, keine Abhängigkeiten

## Projektstruktur

```
index.html      # gesamte Seite (HTML, CSS, JS)
images/         # Fotos für Hero und Galerie
```

## Lokal starten

`index.html` im Browser öffnen oder einen kleinen Server starten:

```bash
python3 -m http.server 8000
```

## Anpassen (alles am Anfang des `<script>`-Blocks)

| Was | Wo |
|---|---|
| Preise | `PRICE_SEMI`, `PRICE_FULL` |
| Empfänger-E-Mail, Formular-Key | `EMPFAENGER`, `WEB3FORMS_KEY` |
| Hero- und Galerie-Bilder | `MEDIA` |
| Semi-Custom-Designs | `DEFAULT_DECALS` (Bild über `img: "images/..."`) |
| Farben | `C` |
| Texte (DE/EN) | `I18N` |

## Deployment (Cloudflare Pages)

1. Repository mit Cloudflare Pages verbinden.
2. Build command leer lassen, Output directory `/` (Root).
3. Die Datei muss `index.html` heißen. Dateinamen in `images/` beachten Groß-/Kleinschreibung.

## Hinweise

- Der Web3Forms-Key ist öffentlich sichtbar (so vorgesehen). In deren Dashboard die erlaubte Domain einschränken.
- Hochgeladene Bike-Fotos werden nicht automatisch übertragen. Kunden senden sie per E-Mail.
- Warenkorb und Sprache liegen im `localStorage` des Browsers.
- Die Rabattcodes `TONI10` (10 %) und `ONETIMEUSE` (67 %) sind in `/api/coupon` hinterlegt. `ONETIMEUSE` wird nach einer erfolgreich übermittelten Anfrage in `COUPONS_KV` als verwendet markiert; dafür muss das KV-Binding in Cloudflare Pages gesetzt sein. Cloudflare KV ist eventual-consistent; bei zeitgleichen Einlösungen kann es daher zu einem Rennen kommen. Für eine streng atomare Einmalverwendung wäre ein Durable Object oder eine Datenbank mit atomarer Transaktion nötig.