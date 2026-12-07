"""Read local PDF coordinate tables. Produces candidates only; never writes map data."""
import concurrent.futures,json,pathlib,re,subprocess,tempfile,math,os,time
ROOT=pathlib.Path(__file__).resolve().parents[1]
PRIVATE=ROOT/'storage/extract-import'
OUT=PRIVATE/'ocr-coordinates'
PAIR=re.compile(r'\b(1\d{6}[.,]\d{2})\s+([4-8]\d{5}[.,]\d{2})\b')
NUM=re.compile(r'\b\d+[.,]\d{2}\b')
def table(text):
    rows=[]
    for line in text.splitlines():
        m=PAIR.search(line)
        if not m:continue
        prefix=line[:m.start()];label=re.search(r'(\d+)\s*$',prefix)
        suffix=NUM.search(line[m.end():])
        rows.append({'vertex':int(label.group(1)) if label else None,'x':float(m[1].replace(',','.')),'y':float(m[2].replace(',','.')),'side':float(suffix[0].replace(',','.')) if suffix else None})
    if len(rows)<4:return {'status':'needs_review','reason':'Không đọc đủ bảng tọa độ khép kín','rows':rows}
    if rows[0]['x']!=rows[-1]['x'] or rows[0]['y']!=rows[-1]['y']:return {'status':'needs_review','reason':'Bảng chưa khép kín hoặc có nhiều phần','rows':rows}
    pts=[(r['y'],r['x']) for r in rows]
    if len(set(pts[:-1]))!=len(pts)-1:return {'status':'needs_review','reason':'Trùng đỉnh trung gian','rows':rows}
    if not all(1100000<r['x']<1350000 and 500000<r['y']<800000 for r in rows):return {'status':'needs_review','reason':'Tọa độ ngoài khoảng dự kiến','rows':rows}
    labels=[r['vertex'] for r in rows]
    expected=list(range(1,len(rows)))+[1]
    known=[i for i,v in enumerate(labels) if v is not None]
    if len(known)<math.ceil(len(rows)*.8) or any(labels[i]!=expected[i] for i in known):return {'status':'needs_review','reason':'Chưa xác minh được thứ tự đỉnh','rows':rows}
    lengths=[math.dist(pts[i],pts[i+1]) for i in range(len(pts)-1)]
    # Edge lengths are printed between vertex rows; OCR can assign them to the
    # preceding or following line. Test either whole-table alignment, never mix.
    alignments=[]
    for shift in [0,1]:
        checked=0;bad=[]
        for i,d in enumerate(lengths):
            s=rows[i+shift]['side']
            if s is not None:
                if abs(d-s)<=max(.08,s*.002):checked+=1
                else:bad.append({'vertex':i+1,'calculated':round(d,3),'printed_ocr':s})
        alignments.append((len(bad),-checked,shift,checked,bad))
    _,_,shift,checked,bad=min(alignments)
    area=abs(sum(pts[i][0]*pts[i+1][1]-pts[i+1][0]*pts[i][1] for i in range(len(pts)-1)))/2
    result={'status':'candidate','reason':'OCR bảng khép kín; cần đối chiếu PDF trước xác nhận','rows':rows,'side_checks':checked,'side_alignment':shift,'side_mismatches':bad,'area_m2':round(area,3)}
    if bad or checked<max(3,math.ceil((len(rows)-1)*.8)) or area<.5 or area>1000000:result.update(status='needs_review',reason='Cần kiểm tra chiều dài cạnh, diện tích hoặc OCR')
    return result
def scan(f):
    import fitz
    OUT.mkdir(parents=True,exist_ok=True)
    saved=OUT/(f['id']+'.json')
    if saved.exists():return json.loads(saved.read_text())
    result={'id':f['id'],'name':f['name'],'pages':[]}
    try:
        doc=fitz.open(ROOT/'storage'/f['storage_key'])
        for i in range(min(len(doc),3)):
            textfile=OUT/(f['id']+f'-{i+1}.txt')
            if textfile.exists():text=textfile.read_text()
            else:
                page=doc[i];scale=3000/max(page.rect.width,page.rect.height)
                pix=page.get_pixmap(matrix=fitz.Matrix(scale,scale),colorspace=fitz.csGRAY)
                with tempfile.TemporaryDirectory(prefix='bachkhoa-coord-') as tmp:
                    png=pathlib.Path(tmp)/'page.png';pix.save(png)
                    proc=subprocess.run(['tesseract',str(png),'stdout','-l','eng','--psm','1'],capture_output=True,text=True,timeout=45,env={**os.environ,'OMP_THREAD_LIMIT':'1','OMP_NUM_THREADS':'1'})
                    if proc.returncode:raise RuntimeError('OCR failed')
                    text=proc.stdout;textfile.write_text(text)
            parsed=table(text);parsed['page']=i+1;result['pages'].append(parsed)
        doc.close()
        candidate=[p for p in result['pages'] if p['status']=='candidate']
        result['status']='candidate' if len(candidate)==1 else 'needs_review'
        result['candidate_page']=candidate[0]['page'] if len(candidate)==1 else None
    except Exception as e:result.update(status='error',error=str(e))
    saved.write_text(json.dumps(result,ensure_ascii=False,indent=2));return result
if __name__=='__main__':
    FILES=json.loads((PRIVATE/'geo-index.json').read_text())
    results=[]
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as executor:
        for future in concurrent.futures.as_completed([executor.submit(scan,f) for f in FILES]):
            result=future.result()
            results.append(result)
            if len(results)%10==0:print(json.dumps({'scanned':len(results),'candidates':sum(r['status']=='candidate' for r in results),'total':len(FILES)}),flush=True)
    (PRIVATE/'coordinate-scan.json').write_text(json.dumps(results,ensure_ascii=False,indent=2))
    print(json.dumps({'scanned':len(results),'candidates':sum(r['status']=='candidate' for r in results),'errors':sum(r['status']=='error' for r in results)}),flush=True)
