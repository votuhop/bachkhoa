import pg from 'pg';

const engine = process.env.DB_ENGINE || 'postgres';
if (!['postgres', 'sqlserver'].includes(engine)) throw new Error('Unknown DB_ENGINE');
export const isSqlServer = engine === 'sqlserver';
export const pool = isSqlServer
  ? await (await import('./sqlserver.js')).openSqlServer()
  : new pg.Pool({connectionString: process.env.DATABASE_URL});

export async function transaction(work) {
  if (isSqlServer) return pool.transaction(work);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export const now = isSqlServer ? 'SYSUTCDATETIME()' : 'now()';
export const point = (lng, lat) => isSqlServer
  ? `geometry::Point(${lng},${lat},4326)`
  : `ST_SetSRID(ST_MakePoint(${lng},${lat}),4326)`;
export const longitude = isSqlServer ? 'r.location.STX' : 'ST_X(r.location)';
export const latitude = isSqlServer ? 'r.location.STY' : 'ST_Y(r.location)';
export const limitRows = (select, count) => isSqlServer
  ? select.replace(/^SELECT /, `SELECT TOP (${count}) `)
  : select + ' LIMIT ' + count;
