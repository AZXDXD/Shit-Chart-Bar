export function videoIdFor(value){
  try {
    const u=new URL(value);
    if(!/^https?:$/.test(u.protocol)||u.username||u.password)return null;
    const id=u.hostname==='youtu.be'?u.pathname.match(/^\/([\w-]{11})\/?$/)?.[1]:
      ['youtube.com','www.youtube.com','m.youtube.com','www.youtube-nocookie.com'].includes(u.hostname)?
        (u.pathname==='/watch'?u.searchParams.get('v'):u.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)\/?$/)?.[1]):null;
    return /^[\w-]{11}$/.test(id||'')?id:null;
  }catch{return null}
}
export function validCalibration(chart){
  return chart?.handdb_enabled===true&&!!videoIdFor(chart.youtube_url)&&
    chart.handdb_video_url===chart.youtube_url&&
    Number.isInteger(chart.handdb_offset_ms)&&Math.abs(chart.handdb_offset_ms)<=1800000&&
    Number.isInteger(chart.handdb_ugc_crc)&&chart.handdb_ugc_crc>=0&&chart.handdb_ugc_crc<=4294967295;
}
export function unavailable(chart,user,preview=false){
  const owner=!!user?.id&&user.id===chart?.user_id;
  if(preview&&!owner)return '只有譜師本人能校正';
  if(!preview&&!validCalibration(chart))return '譜師尚未啟用或完成同步校正';
  if(!videoIdFor(chart?.youtube_url))return '未提供有效的 YouTube 示範影片';
  if(chart.status!=='published'&&(!user?.id||user.id!==chart.user_id))return '譜面尚未公開';
  if(!chart.package_path?.startsWith(chart.user_id+'/'+chart.id+'/'))return '尚無可讀取的遊玩包';
  if(!/\.zip$/i.test(chart.package_path))return '目前僅支援 ZIP 遊玩包';
  return '';
}
export function bindSimulation(btn,chart,user){
  const reason=unavailable(chart,user);
  btn.disabled=!!reason;
  btn.title=reason||'在 HandDB 分析這份譜面';
  btn.setAttribute('aria-label',reason?'參考模擬手法，'+reason:'參考模擬手法');
  btn.onclick=reason?null:()=>location.assign('handdb.html?id='+encodeURIComponent(chart.id));
}
