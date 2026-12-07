import {execFileSync} from 'node:child_process';
import sql from 'msnodesqlv8';

function localConnectionString() {
  const instance = process.env.SQLSERVER_INSTANCE || 'BachKhoa';
  const database = process.env.SQLSERVER_DATABASE;
  if (!/^[a-zA-Z0-9_]+$/.test(database || '') || !/^[a-zA-Z0-9_]+$/.test(instance)) {
    throw new Error('Invalid SQL Server LocalDB instance or database name');
  }
  execFileSync('sqllocaldb.exe', ['start', instance], {windowsHide: true});
  const output = execFileSync('sqllocaldb.exe', ['info', instance], {windowsHide: true});
  const info = output.toString(output.includes(0) ? 'utf16le' : 'utf8');
  const pipe = info.match(/np:\\\\[^\r\n]+/i)?.[0].trim();
  if (!pipe) throw new Error('SQL Server LocalDB did not report a named pipe');
  return `Driver={SQL Server};Server=${pipe};Database=${database};Trusted_Connection=Yes;`;
}

// Preserve numbered parameters, including repeated parameters, with ODBC positional binding.
async function run(connection, statement, values = []) {
  const parameters = [];
  const query = statement.replace(/\$(\d+)/g, (_, index) => {
    const value = values[Number(index) - 1];
    if (value === undefined) throw new Error('Missing database parameter ' + index);
    if (typeof value === 'string') {
      parameters.push(value.length > 4000 ? sql.WLongVarChar(value) : sql.NVarChar(value));
    } else {
      parameters.push(value);
    }
    return '?';
  });
  const result = await connection.promises.query(query, parameters);
  const rows = result.first || [];
  return {rows, rowCount: rows.length};
}

export async function openSqlServer() {
  const pool = new sql.Pool({
    connectionString: process.env.SQLSERVER_CONNECTION_STRING || localConnectionString(),
    floor: 1, ceiling: 8, useUTC: true
  });
  await pool.promises.open();
  return {
    query: (statement, values) => run(pool, statement, values),
    end: () => pool.promises.close(),
    async transaction(work) {
      const handle = await pool.promises.beginTransaction();
      try {
        const result = await work({query: (statement, values) => run(handle.connection, statement, values)});
        await pool.promises.commitTransaction(handle);
        return result;
      } catch (error) {
        await pool.promises.rollbackTransaction(handle);
        throw error;
      }
    }
  };
}
