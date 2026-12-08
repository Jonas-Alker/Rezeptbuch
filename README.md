# Saskias Rezeptbuch

Unsere eigene Rezeptbuch-Web-App (PWA) — kostenlos gehostet auf **Cloudflare Workers + D1 (SQLite)**.

## Features
- **Alle 75 Rezepte** mit Titelbildern, Kategorien, Ernährungshinweisen, Portionen, Schwierigkeitsgrad, Zubereitungsart, Arbeits- & Gesamtzeit, Zutaten, Schritten, Anmerkungen, Nährwerten und Quell-Links.
- **7 Ansichten + Live-Suche & Filter:** Alle Rezepte (Galerie & Tabelle), Backen, Kochen, Zubereiten, Kategorien und Schwierigkeit — inkl. Filter nach Kategorie, Ernährungshinweisen, Schwierigkeit und maximaler Zeit.
- **Automatischer Portionen-Umrechner:** Skaliert deutsche Mengenangaben (inkl. Brüche wie `½`, `1,5` und Bereiche wie `2–3`) live mit.
- **Kochmodus:** Ablenkungsfreie Vollbild-Ansicht mit **Screen Wake Lock** (Bildschirm bleibt beim Kochen an), abhakbaren Zutaten & Schritten sowie eingebauten **Küchen-Timern** (Zeiten im Schritttext werden automatisch erkannt).
- **Rezept-Import per Link:** Neue Rezepte einfach per URL (z. B. `oetker.de`, `chefkoch.de`, Foodblogs) auslesen lassen — inkl. automatischer WebP-Bildkomprimierung.
- **Warmes Kochbuch-Design + Dark Mode:** Umschaltbar zwischen hellem Creme/Terrakotta-Look und dunklem Modus.
- **Öffentlich lesbar, PIN-geschützt bearbeitbar:** Alle mit Link können lesen & kochen; zum Anlegen, Importieren, Bearbeiten oder Löschen wird einmalig eine Bearbeitungs-PIN eingerichtet.
- **Installierbare Mobile-App (PWA):** Mobilansicht mit unterer Navigationsleiste, Offline-Cache für bereits angesehene Rezepte und Homescreen-Installation auf iPhone & Android.

---

## Lokal starten

```bash
npm install
npm run dev
```

Vite startet Frontend und Cloudflare Worker inkl. lokaler D1-Datenbank zusammen auf `http://localhost:5174`.

## Auf Cloudflare deployen

```bash
npm run db:migrate:remote
npm run deploy
```

## Als App aufs Handy packen (PWA)
- **iPhone (Safari):** URL öffnen → **Teilen** → **Zum Home-Bildschirm**.
- **Android (Chrome):** URL öffnen → **Menü (⋮)** → **App installieren**.
