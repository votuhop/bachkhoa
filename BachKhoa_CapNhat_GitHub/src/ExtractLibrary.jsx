import React,{useEffect,useState} from 'react';
import {Search,FileText,Download,ExternalLink,FolderOpen,MapPin,Info,Loader2,ChevronLeft,ChevronRight,RefreshCw,Plus} from 'lucide-react';
import './extract-library.css';
import ExtractMap from './ExtractMap';
import UploadExtract from './UploadExtract';
async function get(path){const response=await fetch('/api/extracts'+path);const data=await response.json();if(!response.ok)throw new Error(data.error||'Chưa tải được kho trích lục.');return data;}
const bytes=n=>new Intl.NumberFormat('vi-VN',{maximumFractionDigits:1}).format(Number(n)/1048576)+' MB';
export default function ExtractLibrary({mapConfig={},writable=false}){
 const [uploadOpen,setUploadOpen]=useState(false),[savedMessage,setSavedMessage]=useState('');
 const [features,setFeatures]=useState([]),[selected,setSelected]=useState(null),[mapVisible,setMapVisible]=useState(true);
 const [summary,setSummary]=useState(null),[data,setData]=useState({items:[],total:0}),[query,setQuery]=useState(''),[year,setYear]=useState(''),[offset,setOffset]=useState(0),[busy,setBusy]=useState(true),[error,setError]=useState(''),[refresh,setRefresh]=useState(0);
 useEffect(()=>{let active=true;get('/summary').then(s=>{if(active)setSummary(s);}).catch(e=>{if(active)setError(e.message);});return()=>{active=false;};},[refresh]);
 useEffect(()=>{let active=true;setBusy(true);const timer=setTimeout(()=>{
 const params=new URLSearchParams({q:query,year,offset:String(offset),limit:'50'});
 get('/?'+params).then(result=>{if(active){setData(result);setError('');}}).catch(e=>{if(active)setError(e.message);}).finally(()=>{if(active)setBusy(false);});
 },200);return()=>{active=false;clearTimeout(timer);};},[query,year,offset,refresh]);
 useEffect(()=>{let active=true;const timer=setTimeout(()=>get('/map?'+new URLSearchParams({q:query,year})).then(data=>{if(active)setFeatures(data.features||[]);}).catch(e=>{if(active)setError(e.message);}),200);return()=>{active=false;clearTimeout(timer);};},[query,year,refresh]);
 useEffect(()=>{if(savedMessage){const timer=setTimeout(()=>setSavedMessage(''),6000);return()=>clearTimeout(timer);}},[savedMessage]);
 return <div className="extract-library">
 <div className="extract-overview">
  <div><FolderOpen size={21}/><span>Tài liệu trong kho<strong>{summary?.total??'—'}</strong></span></div>
  <div><FileText size={21}/><span>Dung lượng đã lưu<strong>{summary?bytes(summary.bytes):'—'}</strong></span></div>
  <div><MapPin size={21}/><span>Chờ đối chiếu vị trí<strong>{summary?.awaiting_location??'—'}</strong></span></div>
 </div>
 <div className="notice"><Info size={19}/><p>Tệp PDF đã được lưu vào kho riêng để xem và tải lại. Bản đồ chỉ hiển thị các thửa đã đối chiếu được bảng tọa độ. Những tài liệu còn chờ kiểm tra vẫn được giữ trong danh sách; tên tệp gốc được giữ nguyên.</p></div>
 {savedMessage&&<div className="extract-save-message" role="status">{savedMessage}</div>}
 <section className="content-card extract-card">
 <div className="section-header"><div><h2>Kho trích lục</h2><p>Tìm lại tài liệu theo tên tệp và thư mục gốc.</p></div><div className="extract-header-actions">{writable&&<button className="btn primary" onClick={()=>setUploadOpen(true)}><Plus size={16}/> Thêm tài liệu trích lục</button>}<button className="btn" onClick={()=>setRefresh(n=>n+1)} aria-label="Tải lại danh mục"><RefreshCw size={16}/> Tải lại</button></div></div>
 <div className="extract-filters"><div className="search-field"><Search size={18}/><input aria-label="Tìm trích lục" placeholder="Tên tệp, phường, số trong tên tệp…" value={query} onChange={e=>{setQuery(e.target.value);setOffset(0);}}/></div><select aria-label="Năm thư mục" value={year} onChange={e=>{setYear(e.target.value);setOffset(0);}}><option value="">Tất cả thư mục năm</option>{summary?.years?.map(y=><option value={y} key={y}>{y==='Khác'?'Thư mục khác':y}</option>)}</select></div>
 <div className="extract-map-toggle"><button className="btn" onClick={()=>setMapVisible(v=>!v)}>{mapVisible?'Ẩn bản đồ':'Hiện bản đồ'}</button><span>{summary?.mapped??0} thửa đã đối chiếu trong toàn kho</span></div>
 {mapVisible&&<ExtractMap features={features} selected={selected} onSelect={setSelected} mapConfig={mapConfig}/>}
 {error?<div className="empty"><Info/><h3>Chưa tải được kho trích lục</h3><p>{error}</p></div>:<>
 <div className="extract-result" aria-live="polite">{busy?<><Loader2 size={16} className="spin"/> Đang tìm tài liệu…</>:`${data.total} tài liệu${query||year?' phù hợp bộ lọc':''}`}</div>
 {data.items.length?<div className="table-scroll"><table><thead><tr><th>TÀI LIỆU</th><th>THƯ MỤC NGUỒN</th><th>DUNG LƯỢNG</th><th>VỊ TRÍ</th><th>THAO TÁC</th></tr></thead><tbody>{data.items.map(file=><tr key={file.id}><td><div className="file-name"><FileText size={20}/><strong>{file.name}</strong></div><small className="muted">PDF · Tài liệu công ty</small>{file.notes&&<small className="muted extract-file-note" title={file.notes}>{file.notes}</small>}</td><td className="extract-path">{file.source_path.split('/').slice(0,-1).join(' / ')}</td><td>{bytes(file.size_bytes)}</td><td>{file.has_location?<button className="text-button extract-show-map" onClick={()=>{setSelected(file.id);setMapVisible(true);setTimeout(()=>document.querySelector('.extract-map-section')?.scrollIntoView({behavior:'smooth',block:'center'}),0);}}><MapPin size={13}/> Xem trên bản đồ</button>:<span className="extract-location"><MapPin size={13}/>Chờ đối chiếu</span>}</td><td><div className="extract-actions"><a className="btn" href={'/api/extracts/'+file.id+'/download?inline=true'} target="_blank" rel="noreferrer" aria-label={'Xem '+file.name}><ExternalLink size={15}/> Xem PDF</a><a className="icon-btn" href={'/api/extracts/'+file.id+'/download'} aria-label={'Tải '+file.name} title="Tải bản lưu"><Download size={17}/></a>{file.source_url?<a className="text-button" href={file.source_url} target="_blank" rel="noreferrer" title="Mở tệp gốc trên Drive, theo quyền Google Drive">Nguồn Drive</a>:<small className="muted">Tải lên từ website</small>}</div></td></tr>)}</tbody></table></div>:<div className="empty"><FolderOpen/><h3>{query||year?'Không tìm thấy tài liệu':'Kho trích lục chưa có tài liệu'}</h3><p>{query||year?'Thử từ khóa khác hoặc chọn tất cả thư mục.':'Quản trị viên sẽ nhập tài liệu từ nguồn công ty.'}</p></div>}
 <div className="extract-pagination"><span>{data.total?`${offset+1}–${Math.min(offset+50,data.total)} / ${data.total}`:'0 tài liệu'}</span><div><button className="btn" aria-label="Trang trước" disabled={!offset||busy} onClick={()=>setOffset(n=>Math.max(0,n-50))}><ChevronLeft size={17}/> Trước</button><button className="btn" aria-label="Trang sau" disabled={offset+50>=data.total||busy} onClick={()=>setOffset(n=>n+50)}>Sau <ChevronRight size={17}/></button></div></div>
 </>}
 </section>
 {summary?.sources?.map(source=><div className="extract-source" key={source.id||source.source_url||source.name}><FolderOpen size={16}/><span>Nguồn: {source.source_url?<a href={source.source_url} target="_blank" rel="noreferrer">{source.name}</a>:source.name} · {source.provider==='upload'?'Lần tải lên gần nhất':'Danh mục nhập ngày'} {new Date(source.scanned_at).toLocaleDateString('vi-VN')} · {source.provider==='upload'?'Đã lưu trong kho':source.scan_complete?'Đã quét đủ thư mục tại thời điểm nhập':'Chưa quét xong'}.</span></div>)}
 <p className="small muted">Đây là bản nhập tại thời điểm kiểm tra, chưa đồng bộ tự động với Drive. Nút “Tải lại” chỉ tải lại danh mục trên website.</p>
 {uploadOpen&&<UploadExtract onClose={()=>setUploadOpen(false)} onSaved={data=>{setUploadOpen(false);setQuery(data.name);setYear('');setOffset(0);setRefresh(n=>n+1);setSavedMessage('Đã lưu tài liệu vào kho. Tệp mới đang chờ đối chiếu vị trí.');}}/>}
 </div>;
}
