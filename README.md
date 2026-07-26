# KPL Rank Calculator

KPL ranking probability calculator with a local web UI.

## Requirements

- Node.js 18 or newer

## Start

```bash
npm start
```

Then open:

```text
http://127.0.0.1:8765/
```

## Project Structure

```text
public/
  kpl_ui.html
  kpl_ui.css
  js/
    state.js
    data.js
    calc.js
    render.js
    forms.js
    io-export.js
    app.js
server/
  server.js
data/
  kpl_data.json
```

## Data

The app reads and writes `data/kpl_data.json` through the local server API:

- `GET /api/data`
- `POST /api/data`

Before each successful save, the server copies the previous data file to:

```text
data/backups/
```

Backup files use this format:

```text
kpl_data_YYYY-MM-DD_HH-mm-ss_mmm.json
```

## Scripts

```bash
npm start
npm run check
```
