import {readFile} from 'node:fs/promises';
import pg from 'pg';
import {openSqlServer} from '../server/sqlserver.js';

const tables = {
  companies: 'id name',
  users: 'id company_id email password_hash name role',
  sessions: 'token_hash user_id expires_at',
  records: 'id company_id code title district address sheet parcel status work_type assignee recorded_on lng lat source_crs location_quality visibility notes is_demo created_at updated_at',
  documents: 'id record_id company_id original_name storage_key mime_type size_bytes version uploaded_by created_at',
  activity: 'id company_id record_id user_id action created_at',
  articles: 'id company_id title category summary body source verified_on is_demo'
};

function readColumn(name, engine) {
  if (name === 'lat' || name === 'lng') {
    const axis = name === 'lat' ? 'Y' : 'X';
    return (engine === 'pg' ? `ST_${axis}(location)` : `location.ST${axis}`) + ' AS ' + name;
  }
  if (['created_at','updated_at','expires_at'].includes(name)) {
    return (engine === 'pg'
      ? `to_char(${name} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US')`
      : `CONVERT(varchar(26), CAST(SWITCHOFFSET(${name}, '+00:00') AS datetime2(6)), 126)`) + ' AS ' + name;
  }
  if (['recorded_on','verified_on'].includes(name)) {
    return (engine === 'pg' ? `${name}::text` : `CONVERT(char(10),${name},23)`) + ' AS ' + name;
  }
  return name;
}
function comparable(name, value) {
  if (value == null) return null;
  if (['created_at','updated_at','expires_at'].includes(name)) {
    const [time, microseconds = ''] = String(value).split('.');
    return time + '.' + microseconds.padEnd(6,'0');
  }
  return String(value);
}

const mode = process.argv[2];
if (!['--rehearse','--copy'].includes(mode)) throw new Error('Choose --rehearse or --copy. Stop the source app before the final copy.');
const source = new pg.Client({connectionString:process.env.DATABASE_URL});
const target = await openSqlServer();
const rehearsal = new Error('Rehearsal completed');
try {
  await source.connect();
  await source.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  const schema = await readFile(new URL('../db/schema-sqlserver.sql',import.meta.url),'utf8');
  await target.transaction(async tx => {
    await tx.query(schema);
    for (const [table, fields] of Object.entries(tables)) {
      const columns = fields.split(' ');
      const order = table === 'sessions' ? 'token_hash' : 'id';
      if ((await tx.query(`SELECT TOP (1) 1 AS occupied FROM ${table} WITH (TABLOCKX,HOLDLOCK)`)).rows.length) {
        throw new Error('Target table must be empty: ' + table);
      }
      const select = engine => 'SELECT '+columns.map(c=>readColumn(c,engine)).join(',')+' FROM '+table+' ORDER BY '+order;
      const {rows} = await source.query(select('pg'));
      const destinations = columns.flatMap(c => c === 'lng' ? ['location'] : c === 'lat' ? [] : [c]);
      const placeholders = columns.flatMap((c,i) => c === 'lng' ? [`geometry::Point($${i+1},$${i+2},4326)`] : c === 'lat' ? [] : ['$'+(i+1)]);
      if (table === 'activity') await tx.query('SET IDENTITY_INSERT activity ON');
      for (const row of rows) {
        const values = columns.map(c => ['created_at','updated_at','expires_at'].includes(c) ? row[c]+'+00:00' : row[c]);
        await tx.query(`INSERT INTO ${table} (${destinations.join(',')}) VALUES (${placeholders.join(',')})`, values);
      }
      if (table === 'activity') await tx.query('SET IDENTITY_INSERT activity OFF');
      const readback = (await tx.query(select('sqlserver'))).rows;
      if (readback.length !== rows.length) throw new Error('Row count mismatch in '+table);
      for (let i=0; i<rows.length; i++) {
        for (const field of columns) {
          if (comparable(field,rows[i][field]) !== comparable(field,readback[i][field])) {
            throw new Error('Copied value mismatch in '+table+'.'+field+' at row '+(i+1));
          }
        }
      }
      console.log(table, rows.length, 'verified');
    }
    if (mode === '--rehearse') throw rehearsal;
  });
} catch (error) {
  if (error !== rehearsal) throw error;
} finally {
  await source.end();
  await target.end();
}
