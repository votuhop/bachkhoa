import React,{useState} from 'react';
import {X,Upload,Loader2,FileText} from 'lucide-react';
export default function UploadExtract({onClose,onSaved}){
 const currentYear=Number(new Intl.DateTimeFormat('en',{year:'numeric',timeZone:'Asia/Ho_Chi_Minh'}).format(new Date()));
 const [file,setFile]=useState(null),[year,setYear]=useState(String(currentYear)),[notes,setNotes]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function submit(event){event.preventDefault();if(!file)return;if(file.size>50*1024*1024){setError('Tệp vượt quá 50 MB.');return;}setBusy(true);setError('');
  try{const body=new FormData();body.append('year',year);body.append('notes',notes);body.append('file',file);const response=await fetch('/api/extracts',{method:'POST',body});const data=await response.json();if(!response.ok)throw new Error(data.error||'Chưa lưu được tài liệu.');onSaved(data);}catch(e){setError(e.message);}finally{setBusy(false);}
 }
 return <div className="extract-upload-overlay" onClick={e=>{if(e.target===e.currentTarget&&!busy)onClose();}}><form className="extract-upload-modal" role="dialog" aria-modal="true" aria-labelledby="extract-upload-title" onSubmit={submit}>
 <div className="extract-upload-heading"><div><span className="eyebrow">LƯU THÀNH QUẢ</span><h2 id="extract-upload-title">Thêm tài liệu trích lục</h2></div><button type="button" className="icon-btn" aria-label="Đóng thêm tài liệu" onClick={onClose} disabled={busy}><X size={20}/></button></div>
 <p>Chọn kết quả trích lục đã nhận. Tài liệu mới được lưu trong kho và chờ đối chiếu vị trí trước khi hiện trên bản đồ.</p>
 <label className="extract-file-picker"><Upload size={25}/><strong>{file?.name||'Chọn tệp PDF'}</strong><span>PDF, tối đa 50 MB mỗi tệp</span><input aria-label="Tệp trích lục PDF" type="file" accept=".pdf,application/pdf" required disabled={busy} onChange={e=>setFile(e.target.files?.[0]||null)}/></label>
 <label>Thư mục năm<select aria-label="Năm tài liệu mới" disabled={busy} value={year} onChange={e=>setYear(e.target.value)}>{Array.from({length:currentYear-1969},(_,i)=>String(currentYear-i)).map(value=><option key={value}>{value}</option>)}<option value="Khác">Khác / chưa xác định</option></select></label>
 <label>Ghi chú <span className="muted">(không bắt buộc)</span><textarea aria-label="Ghi chú tài liệu" maxLength={3000} rows={3} disabled={busy} value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Thông tin giúp tìm lại tài liệu…"/></label>
 {error&&<div className="error" role="alert">{error}</div>}
 <div className="extract-upload-footer"><button className="btn" type="button" disabled={busy} onClick={onClose}>Hủy</button><button className="btn primary" disabled={busy||!file}>{busy?<><Loader2 size={17} className="spin"/>Đang lưu…</>:<><FileText size={17}/>Lưu tài liệu</>}</button></div>
 </form></div>;
}
