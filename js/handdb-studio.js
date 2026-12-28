import {videoIdFor,validCalibration} from './handdb-gate.js?v=117';

export function setupHandDB(currentId,notify){
  const byId=id=>document.getElementById(id);
  const input=byId('ytUrl'),toggle=byId('enableSim'),open=byId('calibrateSim');
  const dialog=byId('simDialog'),frame=byId('simPreview'),label=byId('simStatus');
  let calibration=null,session=null,wasEnabled=false;
  function refresh(){
    const id=videoIdFor(input.value);
    if(!id)toggle.checked=false;
    if(calibration?.video!==id)calibration=null;
    toggle.disabled=!id;
    open.disabled=!toggle.checked;
    label.textContent=!id?'請先填入有效的 YouTube 示範影片網址。':
      !toggle.checked?'已關閉，觀眾無法開啟模擬。':
      calibration?'已確認偏移 '+calibration.ms+' 毫秒。儲存譜面後觀眾才會套用。':
      '請開啟校正視窗並確認首音時間，再儲存或發布。';
  }
  function reset(chart){
    if(dialog.open)dialog.close();
    session=null;
    wasEnabled=chart?.handdb_enabled===true;
    calibration=validCalibration(chart)?{id:chart.id,video:videoIdFor(chart.youtube_url),ms:chart.handdb_offset_ms,crc:chart.handdb_ugc_crc}:null;
    toggle.checked=wasEnabled;refresh();
  }
  toggle.addEventListener('change',refresh);
  input.addEventListener('input',refresh);
  open.onclick=()=>{
    const id=currentId(),video=videoIdFor(input.value);
    if(!id||!video||!toggle.checked)return notify('請確認已建立草稿並填妥示範影片','error');
    const nonce=crypto.randomUUID();
    session={id,video,nonce};
    frame.src='handdb.html?'+new URLSearchParams({id,video,calibrate:nonce});
    dialog.showModal();
  };
  byId('closeSim').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{session=null;frame.removeAttribute('src')});
  window.addEventListener('message',event=>{
    const d=event.data;
    if(!session||event.origin!==location.origin||event.source!==frame.contentWindow||
      !dialog.open||d?.type!=='handdb-confirm'||d.nonce!==session.nonce||
      d.id!==session.id||d.id!==currentId()||d.video!==session.video||
      videoIdFor(input.value)!==d.video||!toggle.checked||
      !Number.isInteger(d.ms)||Math.abs(d.ms)>1800000||
      !Number.isInteger(d.crc)||d.crc<0||d.crc>4294967295)return;
    calibration={id:d.id,video:d.video,ms:d.ms,crc:d.crc};
    dialog.close();refresh();
  });
  reset();
  return {reset,values(){
    const youtube_url=input.value.trim()||null;
    if(!toggle.checked)return wasEnabled?
      {youtube_url,handdb_enabled:false,handdb_offset_ms:null,handdb_ugc_crc:null,handdb_video_url:null}:{youtube_url};
    const id=videoIdFor(youtube_url);
    if(!id)throw Error('啟用手法模擬需要 YouTube 示範影片');
    if(!calibration||calibration.video!==id||calibration.id!==currentId())throw Error('請先完成手法同步校正，或關閉參考模擬手法');
    return {youtube_url,handdb_enabled:true,handdb_video_url:youtube_url,handdb_offset_ms:calibration.ms,handdb_ugc_crc:calibration.crc};
  },saved(enabled){wasEnabled=!!enabled}};
}
