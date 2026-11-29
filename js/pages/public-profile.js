import { supabase, getStorageUrl } from '../supabase.js?v=scb-ui-cf006dfd6295';
import { safeSocialUrl, publicName } from '../public-profile-utils.js?v=scb-ui-cf006dfd6295';
import { getAllTags } from '../api.js?v=scb-ui-cf006dfd6295';
import { createChartSearch, defaultChartFilters, playerQueryParams, renderChartCard, bindChartGrid, emptyChartMessage } from '../chart-search.js?v=scb-ui-cf006dfd6295';
const $=id=>document.getElementById(id),id=new URLSearchParams(location.search).get('id');
const socialFields=['yt_channel','discord_invite','github_url','twitter_handle','website_url'];
let collection='posts',offset=0,total=0,revision=0,loading=false;
const controls=createChartSearch($('searchSection'),{player:true,popularTags:getAllTags,onChange:()=>load(true)});
bindChartGrid($('chartGrid'));
async function fetchCollection(kind,start=0,filters=defaultChartFilters(),limit=20){
 const {data,error}=await supabase.rpc('public_player_charts',playerQueryParams(id,kind,filters,start,limit));
 if(error)throw error;return data;
}
async function load(reset=true){
 const token=++revision,kind=collection,filters=controls.get();
 if(reset){offset=0;$('chartGrid').replaceChildren();}
 const start=offset;loading=true;$('loadMoreBtn').disabled=true;$('loadMoreBtn').hidden=true;$('resultCount').textContent='載入中…';
 try{
  const data=await fetchCollection(kind,start,filters);
  if(token!==revision)return;
  if(data.visibility==='private'||data.visibility==='not_found'){
   $('chartGrid').replaceChildren();$('resultCount').textContent=data.visibility==='private'?'此玩家未公開收藏列表':'找不到這位玩家';offset=0;total=0;return;
  }
  total=Number(data.total_count);
  if(!data.charts.length&&start>0&&total>0)return load(true);
  if(!data.charts.length&&!start)$('chartGrid').innerHTML=emptyChartMessage();
  else for(const chart of data.charts)$('chartGrid').insertAdjacentHTML('beforeend',renderChartCard({...chart,cover_url:getStorageUrl('cover-art',chart.cover_path)}));
  offset=start+data.charts.length;$('resultCount').textContent=total?`共 ${total} 筆`:'0 筆';
  $('loadMoreBtn').hidden=offset>=total||start>=100000;
 }catch{
  if(token!==revision)return;
  $('resultCount').textContent='載入失敗，請重新搜尋或稍後再試';
  if(reset)$('chartGrid').innerHTML=emptyChartMessage('譜面暫時無法載入');
 }finally{if(token===revision){loading=false;$('loadMoreBtn').disabled=false;}}
}
$('loadMoreBtn').onclick=()=>{if(!loading)load(false);};
for(const kind of ['posts','favorites'])$(kind).onclick=()=>{
 collection=kind;controls.setCollection(kind);
 for(const k of ['posts','favorites'])$(k).setAttribute('aria-selected',String(k===kind));
 $('chartSectionTitle').textContent=kind==='posts'?'投稿的譜面':'收藏的譜面';load(true);
};
$('avatar').onerror=()=>{$('avatar').hidden=true;$('avatarFallback').hidden=false;};
async function start(){
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id||'')){$('notice').textContent='無效的玩家 ID';return;}
 try{
  const {data:profile,error}=await supabase.rpc('public_player_profile',{player:id});if(error)throw error;
  if(!profile){$('notice').textContent='找不到這位玩家';return;}
  $('name').textContent=publicName(profile);document.title=`${publicName(profile)}｜大份吧`;$('bio').textContent=profile.bio||'這位玩家還沒有填寫個人簡介';
  const avatar=safeSocialUrl(profile.avatar_url||'');$('avatar').hidden=!avatar;$('avatarFallback').hidden=!!avatar;if(avatar)$('avatar').src=avatar;
  socialFields.forEach((field,i)=>{const url=safeSocialUrl(profile[field]||'');if(!url)return;const a=document.createElement('a');a.href=url;a.textContent=['YouTube','Discord','GitHub','X','個人網站'][i];a.target='_blank';a.rel='noopener noreferrer';$('socials').append(a);});
  $('player').hidden=false;$('notice').textContent='';
  const counts=Promise.all(['posts','favorites'].map(kind=>fetchCollection(kind,0,defaultChartFilters(),1))).then(([posts,favorites])=>{
   $('counts').textContent=`投稿 ${posts.total_count} · ${favorites.visibility==='private'?'此玩家未公開收藏列表':`公開收藏 ${favorites.total_count}`}`;
  }).catch(()=>{$('counts').textContent='譜面數量暫時無法載入';});
  await Promise.all([load(true),counts,controls.loadTags()]);
 }catch{$('notice').textContent='個人主頁暫時無法載入，請稍後再試';}
}
start();
