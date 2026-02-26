const odbc = require('odbc');

let pool = null;

async function getPool() {
  if (pool) return pool;

  const server = process.env.FABRIC_SQL_ENDPOINT;
  const connStr =
    `Driver={ODBC Driver 18 for SQL Server};` +
    `Server=${server},1433;` +
    `Database=${process.env.FABRIC_DATABASE};` +
    `UID=${process.env.AZURE_USERNAME};` +
    `PWD=${process.env.AZURE_PASSWORD};` +
    `Authentication=ActiveDirectoryPassword;` +
    `Encrypt=yes`;

  pool = await odbc.pool(connStr, { maxSize: 5, shrink: true });
  console.log(`Connected to Fabric SQL endpoint: ${server}`);
  return pool;
}

async function query(sqlText, params = {}) {
  const p = await getPool();

  let finalSql = sqlText;
  for (const [name, value] of Object.entries(params)) {
    if (value instanceof Date) {
      const iso = value.toISOString().split('T')[0];
      finalSql = finalSql.replace(new RegExp(`@${name}`, 'g'), `'${iso}'`);
    } else if (typeof value === 'number') {
      finalSql = finalSql.replace(new RegExp(`@${name}`, 'g'), String(value));
    } else {
      const escaped = String(value).replace(/'/g, "''");
      finalSql = finalSql.replace(new RegExp(`@${name}`, 'g'), `N'${escaped}'`);
    }
  }

  const result = await p.query(finalSql);
  return { recordset: result };
}

module.exports = { getPool, query };
