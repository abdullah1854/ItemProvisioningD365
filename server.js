require('dotenv').config();
const express = require('express');
const path = require('path');
const { ON_HAND_QUERY, RECEIPT_BRACKETS_QUERY } = require('./src/queries/aging-items');
const { generateMockData } = require('./src/mock-data');

const app = express();
const HOST = process.env.HOST || '0.0.0.0';
const PORT = process.env.PORT || 3013;
const USE_MOCK = process.env.USE_MOCK === 'true';

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

let dbQuery = null;
async function getDbQuery() {
  if (!dbQuery) {
    const db = require('./src/database');
    dbQuery = db.query;
  }
  return dbQuery;
}

/**
 * FIFO aging allocation:
 * Oldest stock consumed first → remaining on-hand = newest receipts.
 * Walk from newest bracket to oldest, allocating on-hand.
 */
function fifoAllocate(onHand, brackets) {
  var remaining = onHand;

  // Allocate from newest to oldest (FIFO: oldest consumed first)
  var qtyCurrent = Math.min(remaining, brackets.received_current || 0);
  remaining -= qtyCurrent;

  var qty3to4 = Math.min(remaining, brackets.received_3to4 || 0);
  remaining -= qty3to4;

  var qty4to5 = Math.min(remaining, brackets.received_4to5 || 0);
  remaining -= qty4to5;

  var qty5plus = Math.min(remaining, brackets.received_5plus || 0);
  remaining -= qty5plus;

  // If remaining > 0, these are quantities with no receipt found (orphaned).
  // Treat as oldest (5+ years) for conservative provisioning.
  qty5plus += remaining;

  return { qtyCurrent, qty3to4, qty4to5, qty5plus };
}

// Main data endpoint
app.get('/api/aging-items', async (_req, res) => {
  try {
    const t0 = Date.now();
    let data;

    if (USE_MOCK) {
      data = generateMockData(150);
      console.log(`[MOCK] Generated ${data.length} rows`);
    } else {
      const queryFn = await getDbQuery();

      // Run both queries in parallel
      const [onHandResult, bracketsResult] = await Promise.all([
        queryFn(ON_HAND_QUERY),
        queryFn(RECEIPT_BRACKETS_QUERY),
      ]);

      const onHandRows = onHandResult.recordset;
      const bracketRows = bracketsResult.recordset;

      // Index brackets by itemId
      const bracketMap = {};
      bracketRows.forEach(function (r) {
        bracketMap[r.itemid] = r;
      });

      // FIFO allocation for each on-hand item
      data = [];
      onHandRows.forEach(function (item) {
        var brackets = bracketMap[item.itemId] || {};
        var alloc = fifoAllocate(item.onHandQty, brackets);

        // Skip items with zero aging qty
        var agingQty = alloc.qty3to4 + alloc.qty4to5 + alloc.qty5plus;
        if (agingQty <= 0) return;

        var cost = item.unitCost || 0;
        var prov3to4 = alloc.qty3to4 * cost * 0.1;
        var prov4to5 = alloc.qty4to5 * cost * 0.4;
        var prov5plus = alloc.qty5plus * cost * 1.0;
        var totalProvision = prov3to4 + prov4to5 + prov5plus;
        var stockValue = item.onHandQty * cost;
        var agingStockValue = agingQty * cost;

        data.push({
          itemId: item.itemId,
          description: item.description,
          itemGroup: item.itemGroup,
          onHandQty: item.onHandQty,
          unitCost: round2(cost),
          stockValue: round2(stockValue),
          qtyCurrent: alloc.qtyCurrent,
          qty3to4: alloc.qty3to4,
          qty4to5: alloc.qty4to5,
          qty5plus: alloc.qty5plus,
          agingQty: agingQty,
          agingStockValue: round2(agingStockValue),
          prov3to4: round2(prov3to4),
          prov4to5: round2(prov4to5),
          prov5plus: round2(prov5plus),
          provisionAmount: round2(totalProvision),
          effectiveValue: round2(stockValue - totalProvision),
        });
      });

      // Sort by provision amount descending
      data.sort(function (a, b) { return b.provisionAmount - a.provisionAmount; });
    }

    const elapsed = ((Date.now() - t0) / 1000).toFixed(2);

    res.json({
      data,
      metadata: {
        rowCount: data.length,
        queryTimeSeconds: parseFloat(elapsed),
        source: USE_MOCK ? 'mock' : 'fabric',
        generatedAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    console.error('Query error:', err.message);
    res.status(500).json({ error: 'Database query failed', detail: err.message });
  }
});

function round2(v) {
  return Math.round(v * 100) / 100;
}

// SPA fallback
app.get('/', (_req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

app.listen(PORT, HOST, () => {
  const mode = USE_MOCK ? 'MOCK DATA' : 'FABRIC LIVE';
  console.log(`Item Provisioning Dashboard running on http://${HOST}:${PORT} [${mode}]`);
});
