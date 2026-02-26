# D365 F&O Item Provisioning Dashboard

**The inventory provisioning report that D365 F&O doesn't have — built with AI, shipped in a weekend.**

![Dashboard](https://img.shields.io/badge/D365_F%26O-Item_Provisioning-1e2d4d?style=for-the-badge)
![Node.js](https://img.shields.io/badge/Node.js-Express-339933?style=for-the-badge&logo=node.js&logoColor=white)
![Fabric](https://img.shields.io/badge/Microsoft_Fabric-SQL_Endpoint-0078d4?style=for-the-badge)
![License](https://img.shields.io/badge/License-MIT-green?style=for-the-badge)

---

![Dashboard Screenshot](screenshots/dashboard.png)

## The Problem

**D365 Finance & Operations has no native inventory provisioning report.**

One of the most critical financial exercises — calculating how much to write down against aging stock — has zero out-of-the-box support in D365 F&O. No standard report. No workspace. No built-in FIFO lot-level aging with tiered provision rates.

So what does every organization do?

1. **Export to Excel** — Pull `inventsum` and `inventtrans` into a spreadsheet
2. **Manual FIFO matching** — Receipt-by-receipt allocation done by hand
3. **Apply provision rates** — Manually, per item, per bracket
4. **Wait for the BI team** — Or spend weeks building a Power BI report: requirements, data model, DAX measures, visuals, test, deploy, maintain
5. **Repeat every quarter** — Because the Excel breaks, the BI report needs updates, and people leave

This is how it's done at most D365 shops. It takes **days to weeks** every reporting cycle.

## What We Built

A lightweight web dashboard that queries **Microsoft Fabric** directly (via Synapse Link to D365 F&O) and computes **FIFO lot-level aging** with tiered provision rates — no Power BI, no Excel, no BI team required.

Only the specific quantities that fall into aging brackets are provisioned, not the entire on-hand.

![Detail Table](screenshots/detail-table.png)

### What's Inside

- **Dashboard** — KPI cards, provision-by-bracket bar chart, FIFO quantity doughnut, top-15 items by provision
- **Detail Table** — 17 columns, sortable, color-coded by bracket severity, zero-suppressed aging cells
- **Built-in Guide** — Explains FIFO methodology with a worked example and column definitions
- **Filters** — Item group, aging bracket, free-text search (debounced)
- **Excel Export** — Dated `.xlsx` with auto-sized columns, one click
- **Mock Data Mode** — 150 synthetic items for local dev without any Fabric connection
- **Fully Configurable** — Legal entity, warehouse filter, item group filter via environment variables
- **Standard D365 F&O tables only** — `inventsum`, `inventtrans`, `inventtable`, `inventitemgroupitem`, `inventtablemodule`, `ecoresproducttranslation`

![Built-in Guide](screenshots/guide.png)

---

## How We Built It

This project was built with **AI tools as co-developers**, not just assistants. Here's exactly how.

### 1. Microsoft Fabric MCP — The Data Layer

We used Microsoft's **[Fabric MCP Server](https://github.com/microsoft/mcp)** (`@microsoft/fabric-mcp`) to give the AI direct access to our D365 data architecture. Instead of switching between SSMS, documentation, and code, we explored everything from the IDE:

```
Prompt: "What tables does D365 F&O use for inventory on-hand?
         Show me the schema for inventsum and inventtrans."
```

The Fabric MCP provided OpenAPI specs, table schemas, and best practices for every D365 workload — without touching live data. This meant:

- **Schema discovery** — Found `inventsum.physicalinvent` for on-hand, `inventtrans.datephysical` for receipt dates
- **Query validation** — Iterated on SQL joins between `inventsum`, `inventtrans`, `inventitemgroupitem`, and `ecoresproducttranslation` with the AI understanding the actual table structure
- **Zero guesswork** — No hallucinated column names, no wrong join conditions, no assumed data types

> The Fabric MCP Server is an open-source project from Microsoft that provides AI agents with Fabric API specs and schemas. We used a local clone at our workspace — it connects to nothing, reads everything, and gives the AI the context it needs to write correct queries on the first try.

### 2. Claude Code — The Development Engine

[Claude Code](https://claude.ai/claude-code) handled the full development loop:

```
Prompt: "Build a FIFO aging allocation engine. Oldest stock
         is consumed first, so remaining on-hand = newest receipts.
         Walk backwards from newest receipt, allocating on-hand
         to each bracket. 3-4yr = 10%, 4-5yr = 40%, 5yr+ = 100%."
```

Claude Code wrote the Express server, FIFO allocation logic, both SQL queries, the entire frontend, and this README. When we said "the bar chart isn't rendering" — it read the code, identified the Chart.js global defaults were conflicting, stripped them down, and fixed it. Real pair programming, not autocomplete.

### 3. Magic Patterns — The UI Foundation

The production UI — layout, color system, responsive grid, card components — was generated by [Magic Patterns](https://magicpatterns.com). Not a wireframe. Shipping HTML/CSS that we refined for the provisioning use case. The financial-institutional aesthetic (dark header, colored bracket indicators, tabular-nums for data alignment) came from iterating on a clear design brief:

```
Prompt: "Make the Item Provisioning Dashboard neat, clean,
         professional and production grade. Financial institutional
         tone — this is for accountants and finance managers."
```

### The Result

**One person + AI built what traditionally requires a BI analyst, a report developer, and weeks of calendar time.**

~1,200 lines of code. 3 npm dependencies. Zero Power BI.

---

## How It Works

### FIFO Lot-Level Aging

Standard aging reports tell you "this item is X years old." That's wrong for provisioning. If you have 100 units on hand and received 80 last month, you don't provision all 100. Under FIFO (First In, First Out), the **oldest stock is consumed first**, so remaining inventory = the **most recent receipts**.

```
Item: Wireless Mouse — 100 units on hand

Receipt History:
  80 received in 2025 (current)     → 80 allocated (no provision)
  30 received in 2022 (3-4yr)       → 20 allocated (10% provision)
  50 received in 2019 (5yr+)        → 0 reaches here

Result: Only 20 units provisioned at 10%
        Not 100. Not 50. Just the 20 that are actually old.
```

Stock with no matching receipt record is conservatively treated as 5+ years.

### Provision Brackets

| Age | Rate | Treatment |
|-----|------|-----------|
| **< 3 years** | 0% | Current stock — no provision |
| **3-4 years** | 10% | Slow-moving — minor write-down |
| **4-5 years** | 40% | Aging — significant write-down |
| **5+ years** | 100% | Obsolete — fully written off |

### Architecture

```
Browser ──► Express (server.js) ──► Fabric SQL Endpoint (Synapse Link)
              │                         │
              ├─ FIFO allocation        ├─ inventsum (on-hand)
              │  (server-side)          ├─ inventtrans (receipts)
              │                         ├─ inventtable (items)
              └─ /api/aging-items       └─ ecoresproducttranslation
                                            (descriptions)
```

Two SQL queries execute **in parallel** against Fabric. The server joins the results, runs FIFO allocation per item, and returns JSON. The frontend renders everything — KPIs, charts, sortable table, Excel export.

---

## Installation

### Run with Mock Data (No Fabric, No Setup)

```bash
git clone https://github.com/abdullah1854/ItemProvisioningD365.git
cd d365fo-item-provisioning
npm install
cp .env.example .env
npm run dev
```

Open `http://localhost:3013`. Dashboard loads 150 mock items instantly.

### Connect to Your D365 Data via Fabric

1. **Prerequisites**
   - [Node.js](https://nodejs.org) v18+
   - [ODBC Driver 18 for SQL Server](https://learn.microsoft.com/en-us/sql/connect/odbc/download-odbc-driver-for-sql-server)
   - A Microsoft Fabric workspace with Synapse Link to D365 F&O enabled

2. **Configure `.env`**

```env
USE_MOCK=false
FABRIC_SQL_ENDPOINT=your-endpoint.datawarehouse.fabric.microsoft.com
FABRIC_DATABASE=your_synapse_linked_database
AZURE_USERNAME=your-user@yourtenant.onmicrosoft.com
AZURE_PASSWORD=your-password
DATA_AREA_ID=dat
WAREHOUSE_FILTER=P%
ITEM_GROUP_FILTER=PARTS_%
```

> **Important:** `DATA_AREA_ID` must be **lowercase** — D365 stores `dataareaid` in lowercase internally.

3. **Start**

```bash
npm start
```

### Configuration Reference

| Variable | Default | Description |
|----------|---------|-------------|
| `USE_MOCK` | `true` | Mock data (`true`) or Fabric live (`false`) |
| `FABRIC_SQL_ENDPOINT` | — | Fabric SQL analytics endpoint |
| `FABRIC_DATABASE` | — | Synapse-linked database name |
| `AZURE_USERNAME` | — | Azure AD username |
| `AZURE_PASSWORD` | — | Azure AD password |
| `DATA_AREA_ID` | `dat` | D365 legal entity — **must be lowercase** |
| `WAREHOUSE_FILTER` | `P%` | SQL LIKE pattern for warehouses |
| `ITEM_GROUP_FILTER` | `PARTS_%` | SQL LIKE pattern for item groups |
| `PORT` | `3013` | Server port |

---

## Adapting for Your Organization

1. Set `DATA_AREA_ID` to your legal entity (lowercase)
2. Adjust `WAREHOUSE_FILTER` and `ITEM_GROUP_FILTER` for your inventory structure
3. Modify provision rates (10%, 40%, 100%) in `server.js` to match your accounting policy
4. Change currency locale from `en-SG` in `public/js/app.js` to your region

---

## What This Means

### For D365 F&O Teams

This is a proof of concept that **specific, well-defined financial reports don't need Power BI**. The traditional path — gateway configuration, dataset modeling, DAX measures, report design, scheduled refresh, Pro licensing — takes weeks and creates a maintenance burden for something that could be a lightweight web app.

With Fabric's SQL endpoint, your D365 data is already accessible via standard SQL. You don't need a BI tool in between.

| | Power BI Path | Direct from Fabric |
|---|---|---|
| **Data connection** | Gateway + scheduled refresh + credential management | One `.env` file |
| **Business logic** | DAX measures (FIFO in DAX — good luck) | 20 lines of JavaScript |
| **Deployment** | Publish workspace + RLS + Pro licenses | `npm start` |
| **Maintenance** | Refresh failures + broken visuals + DAX debugging | Read the code |
| **Time** | 2-6 weeks with a BI team | A weekend with AI |

### For the AI Community

This project shows that **AI doesn't just write code — it replaces entire workflows**. The combination of:

- **Fabric MCP** for data context (the AI understands your actual schema)
- **Claude Code** for development (the AI writes, debugs, and iterates)
- **Magic Patterns** for UI generation (the AI designs production interfaces)

...means one person with domain knowledge can ship what used to require a cross-functional team. The bottleneck isn't coding skill anymore — it's knowing what to build and being able to describe it clearly.

### What's Next

This pattern — **Fabric SQL + lightweight app + AI development** — applies to any D365 reporting gap:

- Vendor aging analysis
- Customer credit exposure
- Intercompany reconciliation
- Purchase order commitment tracking
- Any report where the business logic is too complex for standard D365 workspaces

If D365 doesn't have the report, you don't need to wait for Microsoft to build it or pay a consulting firm to create it in Power BI. You can build it yourself, with AI, in a weekend.

---

## Credits

- **[Microsoft Fabric MCP Server](https://github.com/microsoft/mcp)** — AI-accessible API specs and schemas for Fabric workloads. Gave the AI the context to write correct D365 queries without guessing.
- **[Claude Code](https://claude.ai/claude-code)** — AI pair programming for the full development lifecycle.
- **[Magic Patterns](https://magicpatterns.com)** — Production-grade UI generation.

---

## Contributing

Contributions welcome. Ideas:

- Configurable provision rates via UI or env vars
- Azure AD Service Principal auth (instead of password)
- Multi-entity support (multiple legal entities in one view)
- Historical trend tracking (provision amounts over time)
- Direct X++ integration as an alternative data source
- Docker containerization for one-command deployment

---

## License

MIT — see [LICENSE](LICENSE).
