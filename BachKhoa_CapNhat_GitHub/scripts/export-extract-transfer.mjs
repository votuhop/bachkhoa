import {pool,COMPANY} from '../server/db.js';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
const output=path.resolve(process.argv[2]||'storage/transfer-export');
const storage=path.resolve(process.env.STORAGE_DIR||'storage');
await mkdir(output,{recursive:true,mode:0o700});
try{
 const rows=(await pool.query(`SELECT f.id,f.drive_file_id,f.name,f.source_path,f.source_url,f.year_label,f.size_bytes,f.mime_type,f.notes,f.storage_key,f.sha256,f.source_modified_at,f.coordinate_status,f.coordinate_evidence,f.coordinate_verified_at,ST_AsGeoJSON(f.boundary)::json AS boundary,ST_AsGeoJSON(f.location)::json AS location,s.provider AS source_provider,s.drive_root_id,s.name AS source_name,s.source_url AS source_root_url,s.scanned_at FROM extract_files f JOIN extract_sources s ON s.id=f.source_id AND s.company_id=f.company_id WHERE f.company_id=$1 ORDER BY f.source_path,f.drive_file_id`,[COMPANY])).rows;
 const documents=[],local=[];
 for(const r of rows){
  if(!/^[A-Za-z0-9_-]+$/.test(r.drive_file_id))throw Error('Invalid source ID');
  const content=await readFile(path.join(storage,r.storage_key));
  if(content.length!==Number(r.size_bytes)||createHash('sha256').update(content).digest('hex')!==r.sha256||content.subarray(0,5).toString()!=='%PDF-')throw Error('Source PDF integrity failed');
  if(r.coordinate_status==='verified'&&(!r.boundary||!r.location||r.coordinate_evidence?.pdf_sha256!==r.sha256))throw Error('Coordinate evidence missing or stale');
  const relative='pdf/'+r.drive_file_id+'.pdf';
  documents.push({source_id:r.drive_file_id,legacy_id:r.id,name:r.name,source_path:r.source_path,source_url:r.source_url,source_provider:r.source_provider,notes:r.notes,source_root_id:r.drive_root_id,source_root_name:r.source_name,source_root_url:r.source_root_url,source_scanned_at:r.scanned_at,year_label:r.year_label,size_bytes:Number(r.size_bytes),mime_type:r.mime_type,sha256:r.sha256,file:relative,source_modified_at:r.source_modified_at,coordinate_status:r.coordinate_status==='verified'?'verified':'unlocated',boundary:r.coordinate_status==='verified'?r.boundary:null,location:r.coordinate_status==='verified'?r.location:null,coordinate_evidence:r.coordinate_status==='verified'?r.coordinate_evidence:null,coordinate_verified_at:r.coordinate_status==='verified'?r.coordinate_verified_at:null});
  local.push({source_id:r.drive_file_id,storage_key:r.storage_key,file:relative,size_bytes:Number(r.size_bytes),sha256:r.sha256});
 }
 const mapped=documents.filter(r=>r.coordinate_status==='verified');
 const manifest={format:'bachkhoa-extract-transfer',version:1,created_at:new Date().toISOString(),counts:{documents:documents.length,mapped:mapped.length,awaiting:documents.length-mapped.length},total_pdf_bytes:documents.reduce((s,r)=>s+r.size_bytes,0),checksums:'SHA-256',map_crs:'EPSG:4326',source_crs:'EPSG:9210',matching_rule:'destination_company + source_id; compare sha256 before updating',coordinate_verification:'Numerical cross-checks of PDF coordinate tables and owner-confirmed CRS; not a field boundary survey or legal determination',documents};
 await writeFile(path.join(output,'manifest.json'),JSON.stringify(manifest,null,2),{mode:0o600});
 const features=mapped.map(r=>({type:'Feature',id:r.source_id,geometry:r.boundary,properties:{source_id:r.source_id,legacy_id:r.legacy_id,name:r.name,source_path:r.source_path,file:r.file,pdf_sha256:r.sha256,location:r.location,source_crs:r.coordinate_evidence.source_crs,verification_method:r.coordinate_evidence.verification_method,area_m2:r.coordinate_evidence.area_m2,verified_at:r.coordinate_verified_at}}));
 await writeFile(path.join(output,'verified-parcels.geojson'),JSON.stringify({type:'FeatureCollection',features},null,2),{mode:0o600});
 await writeFile(path.join(output,'local-files.json'),JSON.stringify(local),{mode:0o600});
 console.log(JSON.stringify({...manifest.counts,total_pdf_bytes:manifest.total_pdf_bytes}));
}finally{await pool.end();}
