import { supabase, getStorageUrl } from '../supabase.js?v=scb-player-59d6cd5804d5';
import { initAuth, currentUser, setCurrentProfile } from '../auth.js?v=scb-player-59d6cd5804d5';
import { safeSocialUrl, publicName, profileFilters } from '../public-profile-utils.js?v=scb-player-59d6cd5804d5';
import { renderChartCover, escapeHtml as esc } from '../chart-cover.js?v=scb-player-59d6cd5804d5';
import { chartLevel, renderWeAttribute } from '../chart-metadata.js?v=scb-player-59d6cd5804d5';
import { renderChartMediaStatus } from '../chart-media-status.js?v=scb-player-59d6cd5804d5';
import { isEmailName } from '../public-name.js?v=scb-player-59d6cd5804d5';
const $ = id => document.getElementById(id);
const id = new URLSearchParams(location.search).get('id');
const fields=['yt_channel','discord_invite','github_url','twitter_handle','website_url'];
let profile, collection='posts', rows=[], filters=profileFilters(), page=0, revision=0, ready=false, total=0;
function identity() {
  $('name').textContent=publicName(profile); document.title=`${publicName(profile)}｜大份吧`;
  $('bio').textContent=profile.bio || '這位玩家還沒有填寫個人簡介';
  const avatar=safeSocialUrl(profile.avatar_url || ''); $('avatar').hidden=!avatar; $('avatarFallback').hidden=!!avatar;
  if(avatar) $('avatar').src=avatar;
  $('socials').replaceChildren();
  fields.forEach((field,i)=>{const url=safeSocialUrl(profile[field] || ''); if(!url)return; const a=document.createElement('a'); a.href=url;a.textContent=['YouTube','Discord','GitHub','X','個人網站'][i];a.target='_blank';a.rel='noopener noreferrer';$('socials').append(a);});
  $('edit').hidden=currentUser?.id!==id || !ready;
}
$('avatar').onerror=()=>{$('avatar').hidden=true;$('avatarFallback').hidden=false;};
async function fetchCollection(kind, offset=0, search=filters, limit=20) {
  if (!ready) throw new Error('公開玩家搜尋等待 migration');
  const {data,error}=await supabase.rpc('public_player_charts',{
    player:id, collection:kind, page_offset:offset, page_limit:limit,
    query:search.query, diffs:search.difficulties,
    min_r:search.minRating, max_r:search.maxRating,
    we_star_filter:search.weStarLevel, we_attribute_filter:search.weAttribute || null,
    strip_filter:search.strip===''?null:search.strip==='yes',
    video_filter:search.video===''?null:search.video==='yes', sort_by:search.sortBy,
  });
  if(error)throw error;
  return {...data,charts:data.charts.map(c=>({...c,cover_url:getStorageUrl('cover-art',c.cover_path)}))};
}
function card(c){
  const diff={BASIC:'basic',ADVANCED:'advanced',EXPERT:'expert',MASTER:'master',ULTIMA:'ultima',WORLDS_END:'we'}[c.difficulty] || 'master';
  return `<article class="chart-card"><a href="chart_detail.html?id=${encodeURIComponent(c.id)}"><div class="card-cover">${renderChartMediaStatus(c)}<div class="card-cover-img">${renderChartCover(c)}</div><div class="worlds-end-overlay"><span class="card-diff-badge diff-${diff}">${esc(c.difficulty==='WORLDS_END'?"WORLD'S END":c.difficulty)} ${esc(chartLevel(c))}</span>${renderWeAttribute(c)}</div></div><div class="card-body"><h3 class="card-title">${esc(c.title)}</h3><p class="card-composer">${esc(c.composer || '')}</p></div></a><div class="card-body card-designer">Chart by <a href="profile.html?id=${encodeURIComponent(c.user_id)}">${esc(publicName(c))}</a></div></article>`;
}
function render(){
  const pages=Math.max(1,Math.ceil(total/20));
  $('result').textContent=total?`共 ${total} 筆`:'沒有符合條件的譜面';
  $('grid').innerHTML=rows.map(card).join('');
  $('pagination').hidden=pages===1;$('prev').disabled=page===0;$('next').disabled=page===pages-1 || (page+1)*20>100000;$('page').textContent=` ${page+1} / ${pages} `;
}
async function load(reset=true){
  const version=++revision;rows=[];total=0;if(reset)page=0;
  const requestedPage=page, requestedCollection=collection;
  $('grid').replaceChildren();$('pagination').hidden=true;$('result').textContent='載入中…';
  try{const data=await fetchCollection(requestedCollection,requestedPage*20);if(version!==revision)return;
    if(data.visibility==='private'){$('result').textContent='此玩家未公開收藏列表';return;}
    if(data.visibility==='not_found'){$('result').textContent='找不到這位玩家';return;}
    total=Number(data.total_count);rows=data.charts;
    if(!rows.length&&total>0&&requestedPage>0){page=Math.min(5000,Math.ceil(total/20)-1);return load(false);}
    render();
  }catch(e){if(version===revision)$('result').textContent=`載入失敗：${e.message}。若尚未部署個人主頁 SQL，此功能等待 migration。`;}
}
for(const kind of ['posts','favorites'])$(kind).onclick=()=>{collection=kind;for(const k of ['posts','favorites'])$(k).setAttribute('aria-selected',String(k===kind));load();};
$('prev').onclick=()=>{if(page>0){page--;load(false);}};$('next').onclick=()=>{if((page+1)*20<total){page++;load(false);}};
$('filters').onsubmit=event=>{
  event.preventDefault();const data=new FormData(event.currentTarget), next={...profileFilters(),query:data.get('query'),difficulties:data.getAll('difficulty'),strip:data.get('strip'),video:data.get('video'),sortBy:data.get('sortBy'),weAttribute:String(data.get('weAttribute') || '').trim()};
  for(const k of ['minRating','maxRating','weStarLevel'])next[k]=data.get(k)===''?null:Number(data.get(k));
  if(next.minRating!==null&&next.maxRating!==null&&next.minRating>next.maxRating){$('filterError').textContent='最低定數不可大於最高定數';return;}
  $('filterError').textContent='';filters=next;load();
};
$('filters').onreset=()=>{filters=profileFilters();page=0;$('filterError').textContent='';load();};
$('edit').onclick=()=>{if(currentUser?.id!==id)return;const form=$('editor');for(const k of ['charter_name','bio',...fields])form.elements[k].value=profile[k] || '';for(const k of fields)form.elements[k].disabled=!(profile.social_fields || fields).includes(k);form.elements.favorites_public.checked=profile.favorites_public===true;form.hidden=false;$('saveStatus').textContent='';};
$('cancel').onclick=()=>{$('editor').hidden=true;};
$('editor').onsubmit=async event=>{
  event.preventDefault();if(currentUser?.id!==id)return;
  const data=new FormData(event.currentTarget),updates={charter_name:String(data.get('charter_name')).trim(),bio:String(data.get('bio')),favorites_public:data.has('favorites_public')};
  if(isEmailName(updates.charter_name)){$('saveStatus').textContent='公開名稱不可包含 Email 格式內容；請改用暱稱';return;}
  if(!updates.charter_name||[...updates.charter_name].length>80||([...updates.bio].length>500 && updates.bio!==profile.bio)){$('saveStatus').textContent='名稱需為 1～80 字，簡介最多 500 字';return;}
  for(const k of (profile.social_fields || fields)){const v=String(data.get(k)).trim();if(v&&!safeSocialUrl(v)){$('saveStatus').textContent='社群連結只接受有效的 HTTP／HTTPS 網址（最多 2048 字元）';return;}updates[k]=v || null;}
  const owner=currentUser.id;$('save').disabled=true;$('cancel').disabled=true;$('saveStatus').textContent='儲存中…';
  try{const {data:saved,error}=await supabase.from('profiles').update(updates).eq('id',owner).select('id').single();if(error)throw error;if(!saved)throw new Error('無法更新');if(currentUser?.id!==owner)return;Object.assign(profile,updates);setCurrentProfile({...profile});identity();$('saveStatus').textContent='儲存成功';counts().catch(()=>{$('counts').textContent='資料已儲存，數量暫時無法更新';});load();}
  catch(e){$('saveStatus').textContent='儲存失敗：'+e.message;}finally{$('save').disabled=false;$('cancel').disabled=false;}
};
let countRevision=0;
async function counts(){
  const version=++countRevision;
  const [posts,favorites]=await Promise.all(['posts','favorites'].map(kind=>fetchCollection(kind,0,profileFilters(),1)));
  if(version!==countRevision)return;
  $('counts').textContent=`投稿 ${posts.total_count} · ${favorites.visibility==='private'?'此玩家未公開收藏列表':`公開收藏 ${favorites.total_count}`}`;
}
function authChanged(){if(profile)identity();$('editor').hidden=true;}
for(const event of ['authLogin','authLogout','authProfileLoaded'])window.addEventListener(event,authChanged);
async function start(){
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id || '')){$('notice').textContent='無效的玩家 ID';return;}
  try{
    const {data,error}=await supabase.rpc('public_player_profile',{player:id});
    ready=!error;
    if(error&&['42883','PGRST202'].includes(error.code)){$('notice').textContent='等待 migration：玩家個人主頁 RPC 尚未部署。';return;}
    if(error)throw error;if(!data){$('notice').textContent='找不到這位玩家';return;}profile=data;$('player').hidden=false;identity();
    $('notice').textContent=ready?'':'等待 migration：公開收藏、完整社群連結及資料編輯尚未啟用。';
    await Promise.all([counts().catch(()=>{$('counts').textContent='數量等待 migration 或資料載入失敗';}),load()]);
  }catch(e){$('notice').textContent='個人主頁載入失敗：'+e.message;}
}
start();initAuth().then(authChanged).catch(()=>{});
