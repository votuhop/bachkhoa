import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pool,COMPANY} from '../server/db.js';
const input=path.resolve(process.argv[2]||'storage/extract-import/verified-coordinates.json');
const storage=path.resolve(process.env.STORAGE_DIR||'storage');
const entries=JSON.parse(await readFile(input,'utf8'));
const report={verified:0,unchanged:0,awaiting:0,errors:[]};
try{
 for(const entry of entries){
  if(entry.status!=='verified_checks'){report.awaiting++;continue;}
  try{
   const file=(await pool.query('SELECT f.id,f.sha256,f.storage_key,f.coordinate_status,s.drive_root_id FROM extract_files f JOIN extract_sources s ON s.id=f.source_id AND s.company_id=f.company_id WHERE f.id=$1 AND f.company_id=$2',[entry.id,COMPANY])).rows[0];
   if(!file)throw Error('File not found in this company');
   if(entry.evidence?.source_drive_root_id!==file.drive_root_id||entry.evidence?.source_crs!=='EPSG:9210'||entry.evidence?.central_meridian!==105.75||entry.evidence?.scale_factor!==.9999||entry.evidence?.zone_width_degrees!==3)throw Error('CRS not confirmed');
   const hash=createHash('sha256').update(await readFile(path.join(storage,file.storage_key))).digest('hex');
   if(hash!==file.sha256||hash!==entry.evidence.pdf_sha256)throw Error('Source PDF hash changed');
   if(entry.geometry?.type!=='Polygon'||entry.native_geometry?.type!=='Polygon')throw Error('Polygon required');
   const ring=entry.geometry.coordinates?.[0],native=entry.native_geometry.coordinates?.[0];
   if(!ring||!native||ring.length!==native.length||ring.length<4||entry.evidence.vertices!==ring.length-1)throw Error('Vertex count mismatch');
   if(!ring.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&p[0]>106.2&&p[0]<107.2&&p[1]>10.3&&p[1]<11.4))throw Error('Coordinates outside review region');
   if(JSON.stringify(ring[0])!==JSON.stringify(ring.at(-1)))throw Error('Ring must be closed');
   if(file.coordinate_status==='verified'){report.unchanged++;continue;}
   const result=await pool.query(`WITH shapes AS (SELECT ST_SetSRID(ST_GeomFromGeoJSON($1),4326) AS boundary,ST_SetSRID(ST_GeomFromGeoJSON($2),0) AS native) UPDATE extract_files f SET boundary=s.boundary,location=ST_PointOnSurface(s.boundary),coordinate_status='verified',coordinate_evidence=$3::jsonb,coordinate_verified_at=now() FROM shapes s WHERE f.id=$4 AND f.company_id=$5 AND f.sha256=$6 AND ST_IsValid(s.boundary) AND ST_IsValid(s.native) AND ST_NPoints(s.boundary)=$7 AND abs(ST_Area(s.native)-$8)<0.1 AND ST_Area(s.native)>0.5 AND ST_CoveredBy(s.boundary,ST_MakeEnvelope(106.2,10.3,107.2,11.4,4326)) RETURNING f.id`,[JSON.stringify(entry.geometry),JSON.stringify(entry.native_geometry),JSON.stringify(entry.evidence),entry.id,COMPANY,hash,ring.length,entry.evidence.area_m2]);
   if(!result.rowCount)throw Error('PostGIS geometry, area or source validation failed');
   report.verified++;
  }catch(error){report.errors.push({id:entry.id,error:error.message});}
 }
}finally{await pool.end();}
await writeFile(path.join(path.dirname(input),'coordinate-import-report.json'),JSON.stringify(report,null,2),{mode:0o600});
console.log(JSON.stringify({verified:report.verified,unchanged:report.unchanged,awaiting:report.awaiting,errors:report.errors.length}));
if(report.errors.length)process.exitCode=1;
