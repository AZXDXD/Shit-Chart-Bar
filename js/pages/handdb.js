import {videoIdFor,unavailable,validCalibration} from '../handdb-gate.js?v=117';
import {openPackage} from '../handdb-package.js';

const id=new URLSearchParams(location.search).get('id');
const status=document.getElementById('phase'),back=document.getElementById('back');
const show=text=>status.textContent=text;
function calculate(text){
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL('../handdb-worker.js',import.meta.url),{type:'module'});
    const timer=setTimeout(()=>finish({error:'分析逾時，請改用較短譜面'}),60000);
    function finish({events,error}){
      clearTimeout(timer);worker.terminate();
      if(error)reject(Error(error));else resolve(events);
    }
    worker.onmessage=e=>finish(e.data);
    worker.onerror=()=>finish({error:'分析器載入失敗，請重新整理'});
    worker.postMessage(text);
  });
}
async function choose(charts,diff){
  if(charts.length===1)return charts[0];
  const label=document.getElementById('choose'),select=label.querySelector('select');
  select.append(new Option('請選擇 '+diff+' 的譜面檔',''));
  charts.forEach((c,i)=>select.append(new Option(c.name,String(i))));
  show('遊玩包中有多份譜面，請確認難度。');label.hidden=false;
  return new Promise(resolve=>select.onchange=()=>{
    if(select.value!==''){label.hidden=true;resolve(charts[Number(select.value)])}
  });
}
async function boot(){
  if(!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id||''))throw Error('請從譜面資訊頁開啟 HandDB');
  back.href='chart_detail.html?id='+encodeURIComponent(id);back.textContent='← 返回譜面資訊';
  const [auth,api,storage]=await Promise.all(['auth','api','storage'].map(k=>import('../'+k+'.js?v=scb-ui-cf006dfd6295')))
    .catch(()=>{throw Error('無法連線至網站服務，請重新整理')});
  let chart;
  try{await auth.initAuth();chart=await api.getChart(id,{countView:false})}
  catch{throw Error('找不到譜面或沒有檢視權限')}
  const params=new URLSearchParams(location.search);
  const nonce=params.get('calibrate'),preview=!!nonce;
  const video=preview?params.get('video'):videoIdFor(chart.youtube_url);
  if(preview&&(window.parent===window||!/^[a-zA-Z0-9_-]{11}$/.test(video||'')))throw Error('請從譜面編輯頁進行校正');
  const reason=unavailable(preview?{...chart,youtube_url:'https://youtu.be/'+video}:chart,auth.currentUser,preview);
  if(preview)back.hidden=true;
  if(reason)throw Error(reason);
  const title=chart.title+' · '+chart.difficulty;
  document.title=title+' | HandDB';
  show('正在讀取 '+title+' 的遊玩包…');
  let archive;
  try{
    const result=await storage.getChartDownload(id);
    if(result.chart.package_path!==chart.package_path)throw Error();
    const response=await fetch(result.url,{cache:'no-store',referrerPolicy:'no-referrer'});
    if(!response.ok||Number(response.headers.get('content-length'))>104857600)throw Error();
    const bytes=await response.arrayBuffer();
    if(bytes.byteLength>104857600)throw Error();
    archive=openPackage(bytes);
  }catch{throw Error('遊玩包讀取失敗，請確認存取權限與 ZIP 格式後重試')}
  const file=preview?await choose(archive.charts,chart.difficulty):archive.charts.find(f=>f.crc===chart.handdb_ugc_crc);
  if(!file)throw Error('譜面檔已更動，請譜師重新校正。');
  show('正在分析 '+file.name+' 的音符、左右手與指位…');
  const text=await archive.text(file).catch(()=>{throw Error('無法解壓譜面，請確認 ZIP 或更新瀏覽器')});
  const events=await calculate(text);
  show('正在建立手部動畫…');
  const audio=await archive.audio(text).catch(()=>null);
  const {startSimulation}=await import('../handdb-player.js?v=1172');
  document.getElementById('playerRoot').hidden=false;
  const calibrated=validCalibration(chart)&&videoIdFor(chart.youtube_url)===video&&file.crc===chart.handdb_ugc_crc;
  const confirm=preview?ms=>window.parent.postMessage({type:'handdb-confirm',nonce,id,video,ms,crc:file.crc},location.origin):null;
  startSimulation(events,title,video,audio,JSON.stringify([id,file.name,file.crc]),calibrated?chart.handdb_offset_ms:null,confirm);
  show(file.name+'　·　'+(audio?'備用音源已就緒':'無備用音源')+'　·　模擬結果僅供參考');
}
boot().catch(error=>{show(error.message||'無法分析譜面');document.getElementById('retry').hidden=false});
document.getElementById('retry').onclick=()=>location.reload();
