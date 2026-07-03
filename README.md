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
  kpl_ui.js
server/
  server.js
data/
  kpl_data.json
```

## Data

The app reads and writes `data/kpl_data.json` through the local server API:

- `GET /api/data`
- `POST /api/data`

## Scripts

```bash
npm start
npm run check
```
