import React, {useEffect, useRef, useState} from 'react';
import {Check, Layers, LocateFixed, Loader2, Info} from 'lucide-react';

let loader;
let authFailed = false;
const authListeners = new Set();
export function loadGoogleMaps(key) {
  if (authFailed) return Promise.reject(new Error('Google chưa chấp nhận cấu hình truy cập.'));
  if (window.google?.maps?.importLibrary) return Promise.resolve(window.google.maps);
  if (loader) return loader;
  loader = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    const timer = setTimeout(() => fail(), 20000);
    function fail() {
      clearTimeout(timer);
      script.remove();
      delete window.atlasGoogleReady;
      loader = undefined;
      reject(new Error('Không kết nối được Google Maps.'));
    }
    window.atlasGoogleReady = () => {
      clearTimeout(timer);
      delete window.atlasGoogleReady;
      resolve(window.google.maps);
    };
    window.gm_authFailure = () => {
      authFailed = true;
      authListeners.forEach(listener => listener());
      fail();
    };
    const params = new URLSearchParams({key, v:'quarterly', loading:'async', callback:'atlasGoogleReady', language:'vi', region:'VN'});
    script.src = 'https://maps.googleapis.com/maps/api/js?' + params;
    script.async = true;
    script.referrerPolicy = 'strict-origin-when-cross-origin';
    script.onerror = fail;
    document.head.append(script);
  });
  return loader;
}
const colors = {completed:'#f05829'};

// Uses Google's official JavaScript API, including native attribution and controls.
// The same canvas supports lookup and manual WGS84 location selection.
export default function GoogleMap({config, records=[], selected, onSelect, onBounds, value, onPick, fallback, shapes=[], legendTitle='KHO THÀNH QUẢ'}) {
  const host = useRef(null);
  const mapRef = useRef(null);
  const callbacks = useRef({onSelect, onBounds, onPick});
  callbacks.current = {onSelect, onBounds, onPick};
  const markers = useRef([]);
  const polygons=useRef([]);
  const [ready,setReady] = useState(false);
  const [error,setError] = useState('');
  const [useFallback,setUseFallback] = useState(false);
  const [layers,setLayers] = useState(false);
  const [type,setType] = useState('hybrid');
  useEffect(() => {
    if (useFallback) return;
    let active = true;
    const listeners = [];
    const authError = () => {if(active)setError('Google chưa chấp nhận khóa, tên miền hoặc cấu hình thanh toán.');};
    authListeners.add(authError);
    loadGoogleMaps(config.googleKey).then(async maps => {
      const [{Map}] = await Promise.all([maps.importLibrary('maps'),maps.importLibrary('marker')]);
      if (!active) return;
      const map = new Map(host.current, {
        center: value ? {lat:Number(value.lat),lng:Number(value.lng)} : {lat:10.774,lng:106.689},
        zoom:value?14:12, mapTypeId:'hybrid', mapId:config.mapId||'DEMO_MAP_ID',
        mapTypeControl:false, streetViewControl:false, fullscreenControl:!value,
        scaleControl:true, gestureHandling:'cooperative', clickableIcons:false,
      });
      mapRef.current=map;
      listeners.push(map.addListener('idle',()=>{
        const b=map.getBounds();
        if(b) callbacks.current.onBounds?.([b.getSouthWest().lng(),b.getSouthWest().lat(),b.getNorthEast().lng(),b.getNorthEast().lat()].map(n=>n.toFixed(6)).join(','));
      }));
      listeners.push(map.addListener('click',e=>{
        if(e.latLng) callbacks.current.onPick?.({lat:e.latLng.lat(),lng:e.latLng.lng()});
      }));
      setReady(true);
    }).catch(e=>{if(active)setError(e.message);});
    return ()=>{
      active=false;authListeners.delete(authError);
      listeners.forEach(listener=>listener.remove());
      markers.current.forEach(marker=>{marker.map=null;});
      markers.current=[];mapRef.current=null;
    };
  },[config.googleKey,config.mapId,useFallback]);
  useEffect(()=>{
    if(!ready||!mapRef.current)return;
    markers.current.forEach(marker=>{marker.map=null;});
    const {AdvancedMarkerElement,PinElement}=window.google.maps.marker;
    const rows=value?[{id:'picker',lat:value.lat,lng:value.lng,status:'completed',title:'Vị trí hồ sơ'}]:records;
    markers.current=rows.filter(r=>Number.isFinite(Number(r.lat))&&Number.isFinite(Number(r.lng))).map(r=>{
      const pin=new PinElement({background:colors[r.status]||colors.completed,borderColor:'#ffffff',glyphColor:'#ffffff',scale:r.id===selected?1.25:1});
      const marker=new AdvancedMarkerElement({map:mapRef.current,position:{lat:Number(r.lat),lng:Number(r.lng)},title:r.code?`${r.code} · ${r.title}`:r.title});
      marker.append(pin);
      marker.addListener('click',()=>callbacks.current.onSelect?.(r.id));
      return marker;
    });
  },[ready,records,selected,value?.lat,value?.lng]);
  useEffect(()=>{
    if(!ready||!mapRef.current||!selected)return;
    const r=records.find(r=>r.id===selected);
    if(r){mapRef.current.panTo({lat:r.lat,lng:r.lng});mapRef.current.setZoom(16);}
  },[ready,selected]);
  useEffect(()=>{
    polygons.current.forEach(p=>p.setMap(null));polygons.current=[];
    if(!ready||!mapRef.current||!window.google?.maps?.Polygon)return;
    polygons.current=shapes.map(feature=>{const polygon=new window.google.maps.Polygon({map:mapRef.current,paths:feature.geometry.coordinates.map(ring=>ring.map(([lng,lat])=>({lat,lng}))),strokeColor:'#f05829',strokeWeight:feature.id===selected?4:2,fillColor:'#f05829',fillOpacity:.22});polygon.addListener('click',()=>callbacks.current.onSelect?.(feature.id));return polygon;});
    return()=>{polygons.current.forEach(p=>p.setMap(null));polygons.current=[];};
  },[ready,shapes,selected]);
  function fit(){
    if(!mapRef.current||!records.length)return;
    const bounds=new window.google.maps.LatLngBounds();records.forEach(r=>bounds.extend({lat:r.lat,lng:r.lng}));
    mapRef.current.fitBounds(bounds,50);
  }
  function changeType(next){setType(next);mapRef.current?.setMapTypeId(next);}
  if(useFallback)return fallback;
  return <div className={'map-area google-area '+(value?'google-picker':'')}>
    <div className="google-canvas" ref={host} aria-label={value?'Chọn vị trí trên Google Maps':'Bản đồ Google'}/>
    {!ready&&!error&&<div className="google-loading"><Loader2 className="spin" size={23}/><span>Đang kết nối Google Maps…</span></div>}
    {error&&<div className="google-loading" role="alert"><Info size={25}/><strong>Chưa mở được nền Google</strong><p>{error}</p><button type="button" className="btn" onClick={()=>setUseFallback(true)}>Dùng nền hiện tại</button></div>}
    {ready&&!error&&<>
      {!value&&<div className="map-location"><span className="live-dot"/><span>TP. Hồ Chí Minh</span><small>GOOGLE MAPS</small></div>}
      <div className="map-tools">{!value&&<button type="button" title="Xem tất cả vị trí" aria-label="Xem tất cả vị trí" onClick={fit}><LocateFixed size={19}/></button>}<button type="button" title="Lớp bản đồ" aria-label="Lớp bản đồ" onClick={()=>setLayers(!layers)}><Layers size={19}/></button></div>
      {layers&&<div className="layer-menu"><strong>Nền Google Maps</strong>{[['hybrid','Vệ tinh + tên đường'],['roadmap','Bản đồ đường phố'],['satellite','Ảnh vệ tinh']].map(([id,label])=><button type="button" key={id} onClick={()=>changeType(id)}><span>{label}</span>{type===id&&<Check size={14}/>}</button>)}<small>Nền tham khảo, không phải bản đồ địa chính.</small></div>}
      {!value&&<div className="map-legend"><strong>{legendTitle}</strong>{[['completed','Đã có kết quả']].map(([id,label])=><span key={id}><i style={{background:colors[id]}}/>{label}</span>)}</div>}
    </>}
  </div>;
}
