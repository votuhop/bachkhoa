"""Cross-check OCR at a second resolution and transform only matching tables.
Outputs private candidates; Node importer additionally checks PostGIS validity.
"""
import pathlib,sys,json,subprocess,tempfile,concurrent.futures,os,hashlib,math,importlib.util
ROOT=pathlib.Path(__file__).resolve().parents[1]
local=ROOT.parent/'.python-libs'
if local.exists():sys.path.insert(0,str(local))
import fitz
from pyproj import CRS
from pyproj.transformer import TransformerGroup
spec=importlib.util.spec_from_file_location('scanner',ROOT/'scripts/scan-extract-coordinates.py');scan=importlib.util.module_from_spec(spec);spec.loader.exec_module(scan)
PRIVATE=ROOT/'storage/extract-import';OUT=PRIVATE/'coordinate-verification';OUT.mkdir(exist_ok=True)
INDEX={r['id']:r for r in json.loads((PRIVATE/'geo-index.json').read_text())}
CRS_SOURCE=CRS.from_epsg(9210)
GROUP=TransformerGroup(CRS_SOURCE,CRS.from_epsg(4326),always_xy=True,allow_ballpark=False)
TRANSFORM=next(t for t in GROUP.transformers if 'VN-2000 to WGS 84 (2)' in t.description)
# Each source needs its own explicit CRS confirmation; never reuse it for a new folder.
CONFIRMED=json.loads((PRIVATE/'crs-confirmation.json').read_text())
manifest=json.loads((PRIVATE/'manifest.json').read_text())
if CONFIRMED.get('source_drive_root_id')!=manifest.get('rootId') or CONFIRMED.get('source_crs')!='EPSG:9210' or CONFIRMED.get('central_meridian')!=105.75 or CONFIRMED.get('scale_factor')!=.9999 or CONFIRMED.get('zone_width_degrees')!=3:raise ValueError('Source-specific CRS confirmation required')
CONFIRMED['name']=CRS_SOURCE.name
def refresh():
    candidates=[];all_rows=[]
    for path in scan.OUT.glob('*.json'):
        r=json.loads(path.read_text())
        for page in r.get('pages',[]):
            textpath=scan.OUT/(r['id']+f"-{page['page']}.txt")
            if textpath.exists():
                p=scan.table(textpath.read_text());p['page']=page['page'];page.clear();page.update(p)
        good=[p for p in r.get('pages',[]) if p['status']=='candidate']
        r['status']='candidate' if len(good)==1 else 'needs_review';r['candidate_page']=good[0]['page'] if len(good)==1 else None
        path.write_text(json.dumps(r,ensure_ascii=False,indent=2));all_rows.append(r)
        if len(good)==1:candidates.append((r,good[0]))
    (PRIVATE/'coordinate-scan.json').write_text(json.dumps(all_rows,ensure_ascii=False,indent=2))
    return candidates
def verify(pair):
    record,first=pair;f=INDEX[record['id']];target=OUT/(f['id']+'.json')
    if target.exists():return json.loads(target.read_text())
    result={'id':f['id'],'name':f['name'],'status':'needs_review','page':first['page']}
    try:
        doc=fitz.open(ROOT/'storage'/f['storage_key']);page=doc[first['page']-1]
        with tempfile.TemporaryDirectory(prefix='bachkhoa-verify-') as tmp:
            image=pathlib.Path(tmp)/'page.png';scale=3600/max(page.rect.width,page.rect.height);page.get_pixmap(matrix=fitz.Matrix(scale,scale),colorspace=fitz.csGRAY).save(image)
            proc=subprocess.run(['tesseract',str(image),'stdout','-l','eng','--psm','1'],capture_output=True,text=True,timeout=60,env={**os.environ,'OMP_THREAD_LIMIT':'1','OMP_NUM_THREADS':'1'})
            if proc.returncode:raise RuntimeError('Second OCR failed')
            (OUT/(f['id']+'.txt')).write_text(proc.stdout)
        doc.close()
        second=[(float(m[1].replace(',','.')),float(m[2].replace(',','.'))) for m in scan.PAIR.finditer(proc.stdout)]
        original=[(r['x'],r['y']) for r in first['rows']]
        if original!=second:raise ValueError('Hai lượt OCR chưa khớp toàn bộ tọa độ')
        xy=[(y,x) for x,y in original]
        lonlat=[TRANSFORM.transform(e,n) for e,n in xy]
        if not all(106.2<lng<107.2 and 10.3<lat<11.4 for lng,lat in lonlat):raise ValueError('Ngoài vùng kiểm tra TP.HCM')
        sha=hashlib.sha256((ROOT/'storage'/f['storage_key']).read_bytes()).hexdigest()
        result.update(status='verified_checks',geometry={'type':'Polygon','coordinates':[lonlat]},native_geometry={'type':'Polygon','coordinates':[xy]},evidence={**CONFIRMED,'verification_method':'Hai lượt OCR khớp toàn bộ X/Y; kiểm tra khép kín và chiều dài cạnh','pdf_sha256':sha,'page':first['page'],'vertices':len(xy)-1,'native_rows':first['rows'],'area_m2':first['area_m2'],'edge_checks':first['side_checks'],'edge_alignment':first['side_alignment'],'transformation':TRANSFORM.description,'operation_accuracy_m':TRANSFORM.accuracy,'ocr_resolutions':[3000,3600]})
    except Exception as e:result['reason']=str(e)
    target.write_text(json.dumps(result,ensure_ascii=False,indent=2));return result
if __name__=='__main__':
    candidates=refresh();print(json.dumps({'tables_to_crosscheck':len(candidates)}),flush=True);results=[]
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as executor:
        for future in concurrent.futures.as_completed([executor.submit(verify,c) for c in candidates]):
            results.append(future.result())
            if len(results)%10==0:print(json.dumps({'checked':len(results),'passed':sum(r['status']=='verified_checks' for r in results)}),flush=True)
    (PRIVATE/'verified-coordinates.json').write_text(json.dumps(results,ensure_ascii=False,indent=2))
    print(json.dumps({'checked':len(results),'passed':sum(r['status']=='verified_checks' for r in results)}),flush=True)
