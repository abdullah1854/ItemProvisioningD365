/**
 * Aging Item Provisioning Queries
 *
 * Uses FIFO lot-level aging: oldest stock consumed first, so remaining
 * on-hand is allocated starting from the NEWEST receipts backward.
 * Only the portion that falls into aging brackets gets provisioned.
 *
 * Provision brackets:
 *   3-4 years = 10%
 *   4-5 years = 40%
 *   5+ years  = 100%
 *
 * All queries use standard D365 F&O tables:
 *   inventsum, inventtrans, inventtable, inventitemgroupitem,
 *   inventtablemodule, ecoresproducttranslation
 */

const dataAreaId = process.env.DATA_AREA_ID || 'dat';
const warehouseFilter = process.env.WAREHOUSE_FILTER || 'P%';
const itemGroupFilter = process.env.ITEM_GROUP_FILTER || 'PARTS_%';

// Query 1: On-hand items with item info
const ON_HAND_QUERY = `
SELECT
  isum.itemid AS itemId,
  COALESCE(ept.name, inv.namealias) AS description,
  ig.itemgroupid AS itemGroup,
  SUM(isum.physicalinvent) AS onHandQty,
  COALESCE(itm.price, 0) AS unitCost
FROM inventsum isum
JOIN inventitemgroupitem ig
  ON isum.itemid = ig.itemid AND ig.itemdataareaid = '${dataAreaId}' AND ig.itemgroupid LIKE '${itemGroupFilter}'
LEFT JOIN inventtable inv
  ON isum.itemid = inv.itemid AND inv.dataareaid = '${dataAreaId}'
LEFT JOIN ecoresproducttranslation ept
  ON inv.product = ept.product AND ept.languageid = 'en-us'
LEFT JOIN inventtablemodule itm
  ON isum.itemid = itm.itemid AND itm.dataareaid = '${dataAreaId}' AND itm.moduletype = 0
WHERE isum.dataareaid = '${dataAreaId}'
  AND isum.physicalinvent > 0
  AND isum.inventlocationid LIKE '${warehouseFilter}'
GROUP BY isum.itemid,
  COALESCE(ept.name, inv.namealias), ig.itemgroupid, COALESCE(itm.price, 0)
HAVING SUM(isum.physicalinvent) > 0
`;

// Query 2: Receipt brackets per item (FIFO aging buckets)
const RECEIPT_BRACKETS_QUERY = `
WITH on_hand_items AS (
  SELECT isum.itemid
  FROM inventsum isum
  JOIN inventitemgroupitem ig
    ON isum.itemid = ig.itemid AND ig.itemdataareaid = '${dataAreaId}' AND ig.itemgroupid LIKE '${itemGroupFilter}'
  WHERE isum.dataareaid = '${dataAreaId}' AND isum.physicalinvent > 0 AND isum.inventlocationid LIKE '${warehouseFilter}'
  GROUP BY isum.itemid
  HAVING SUM(isum.physicalinvent) > 0
)
SELECT
  it.itemid,
  SUM(CASE WHEN CAST(DATEDIFF(day, it.datephysical, GETDATE()) AS FLOAT)/365.25 < 3 THEN it.qty ELSE 0 END) AS received_current,
  SUM(CASE WHEN CAST(DATEDIFF(day, it.datephysical, GETDATE()) AS FLOAT)/365.25 >= 3
            AND CAST(DATEDIFF(day, it.datephysical, GETDATE()) AS FLOAT)/365.25 < 4 THEN it.qty ELSE 0 END) AS received_3to4,
  SUM(CASE WHEN CAST(DATEDIFF(day, it.datephysical, GETDATE()) AS FLOAT)/365.25 >= 4
            AND CAST(DATEDIFF(day, it.datephysical, GETDATE()) AS FLOAT)/365.25 < 5 THEN it.qty ELSE 0 END) AS received_4to5,
  SUM(CASE WHEN CAST(DATEDIFF(day, it.datephysical, GETDATE()) AS FLOAT)/365.25 >= 5 THEN it.qty ELSE 0 END) AS received_5plus
FROM inventtrans it
JOIN on_hand_items oh ON it.itemid = oh.itemid
WHERE it.dataareaid = '${dataAreaId}' AND it.qty > 0 AND it.datephysical IS NOT NULL
GROUP BY it.itemid
`;

module.exports = { ON_HAND_QUERY, RECEIPT_BRACKETS_QUERY };
