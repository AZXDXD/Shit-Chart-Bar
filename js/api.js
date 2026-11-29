// ============================================================
// js/api.js — 所有資料庫操作 API
// ============================================================
import { supabase, getStorageUrl } from './supabase.js?v=scb-ui-cf006dfd6295';
import { currentUser, setCurrentProfile } from './auth.js?v=scb-ui-cf006dfd6295';
import { normalizeTags } from './chart-tags.js?v=scb-ui-cf006dfd6295';
import { safeAuthName, validatePublicName } from './public-name.js?v=scb-ui-cf006dfd6295';

// ╔══════════════════════════════════════════════════════════╗
// ║  CHARTS                                                  ║
// ╚══════════════════════════════════════════════════════════╝

/** Canonical published aggregates only; never reads private favorite ledgers. */
export async function enrichPublicStatistics(rows) {
  const ids=[...new Set(rows.filter(c=>c.status===undefined||c.status==='published').map(c=>c.id))];
  const byId=new Map();
  for(let offset=0;offset<ids.length;offset+=100){
    const {data,error}=await supabase.rpc('public_chart_statistics',{chart_ids:ids.slice(offset,offset+100)});
    if(error) throw new Error('公開統計暫時無法載入，請稍後重試');
    for(const stats of data) byId.set(stats.id,stats);
  }
  return rows.map(row=>({...row,...byId.get(row.id)}));
}

/**
 * 搜尋 / 列表譜面（呼叫 search_charts RPC）
 * @param {Object} opts
 * @param {string}  opts.query      - 關鍵字
 * @param {string}  opts.difficulty - 'BASIC'|'ADVANCED'|'EXPERT'|'MASTER'|'ULTIMA'|'WORLDS_END'|null
 * @param {string[]} opts.difficulties - New multi-search RPC; [] means all. Omit for legacy RPC.
 * @param {number}  opts.minRating  - 最小定數
 * @param {number}  opts.maxRating  - 最大定數
 * @param {string}  opts.sortBy     - 'published_at'|'avg_rating'|'download_count'|'rating_desc'
 * @param {number}  opts.page       - 頁碼（從 0 開始）
 * @param {number}  opts.limit      - 每頁筆數
 * @returns {Array} Chart rows. Multi-search arrays also carry totalCount, including empty pages.
 */
export async function searchCharts({
  query = '', difficulty = null, difficulties = undefined, minRating = 1.0, maxRating = null,
  sortBy = 'published_at', page = 0, limit = 20, tagId = null, weStarLevel = null, weAttribute = null,
} = {}) {
  // An explicit array opts into the new RPC; legacy callers retain all ten arguments.
  const multi = difficulties !== undefined;
  if (multi && (!Array.isArray(difficulties) || difficulties.some(d => !['BASIC','ADVANCED','EXPERT','MASTER','ULTIMA','WORLDS_END'].includes(d)))) {
    throw new Error('無效的難度篩選');
  }
  const selected = multi ? [...new Set(difficulties)] : [];
  const onlyWe = multi ? selected.length === 1 && selected[0] === 'WORLDS_END' : difficulty === 'WORLDS_END';
  const includeWe = multi ? !selected.length || selected.includes('WORLDS_END') : onlyWe;
  const { data, error } = await supabase.rpc(multi ? 'search_charts_multi' : 'search_charts', {
    query,
    tag_filter: tagId,
    ...(multi ? {diffs: selected.length ? selected : null} : {diff: difficulty}),
    min_r:       onlyWe ? null : minRating,
    max_r:       onlyWe ? null : maxRating,
    we_star_filter: includeWe ? weStarLevel : null,
    we_attribute_filter: includeWe ? weAttribute : null,
    sort_by:     sortBy,
    page_limit:  limit,
    page_offset: page * limit,
  });
  if (error) {
    if (multi && ['PGRST202','42883'].includes(error.code)) throw new Error('多選難度搜尋尚未部署，請先部署新的搜尋 migration');
    throw error;
  }
  const rows = multi ? data.charts : data;
  const missingMedia = rows.filter(row => row.youtube_url === undefined || row.strip_path === undefined);
  if (missingMedia.length) {
    // Existing search RPCs omit youtube_url. One RLS-protected query per page.
    const {data: media, error: mediaError} = await supabase.from('charts')
      .select('id, strip_path, youtube_url').in('id', missingMedia.map(row => row.id));
    if (mediaError) throw mediaError;
    const byId = new Map(media.map(row => [row.id, row]));
    for (const row of missingMedia) Object.assign(row, {strip_path:null, youtube_url:null}, byId.get(row.id));
  }
  const charts = (await enrichPublicStatistics(rows)).map(enrichChart);
  if (!multi) return charts;
  // Preserve the existing array API while retaining metadata on an empty page.
  Object.defineProperty(charts, 'totalCount', {value: Number(data.total_count)});
  return charts;
}

/**
 * 取得單一譜面詳情
 */
export async function getChart(chartId, { countView = true } = {}) {
  const { data, error } = await supabase
    .from('charts')
    .select(`
      *,
      profiles:user_id (id, username, charter_name, avatar_url, bio, is_verified,
                        yt_channel, twitter_handle, discord_invite),
      chart_tags (tag_id, tags (id, name, color))
    `)
    .eq('id', chartId)
    .single();
  if (error) throw error;

  // Use only the new unique-view RPC; never fall back to the legacy counter.
  if (countView && currentUser && data.status === 'published') {
    try {
      const { data: count, error: viewError } = await supabase.rpc('record_chart_view', { chart_uuid: chartId });
      if (viewError) throw viewError;
      data.view_count = count;
    } catch (viewError) {
      console.error('[chart-detail] record_chart_view', {
        message: viewError?.message, code: viewError?.code,
        details: viewError?.details, hint: viewError?.hint,
      });
      data.view_notice = '帳號瀏覽記錄未完成，請稍後重試。';
    }
  }

  return enrichChart(data);
}

/**
 * 取得創作者的所有譜面
 */
export async function getChartsByUser(userId, includesDrafts = false) {
  if (includesDrafts && (!currentUser || userId !== currentUser.id)) throw new Error('請先登入自己的帳號');
  let q = supabase
    .from('charts')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (!includesDrafts) q = q.eq('status', 'published');

  const { data, error } = await q;
  if (error) throw error;
  return data.map(enrichChart);
}

/**
 * 完整取得目前登入者的管理列表（含未發布譜面與標籤）。
 */
export async function getMyChartsForManagement() {
  const owner = currentUser?.id;
  if (!owner) return [];
  const charts = [];
  for (let page = 0; ; page++) {
    const { data, error } = await supabase.from('charts')
      .select('*, chart_tags (tags (name))').eq('user_id', owner)
      .order('created_at', { ascending: false }).order('id', { ascending: true })
      .range(page * 200, (page + 1) * 200 - 1);
    if (error) throw error;
    if (currentUser?.id !== owner) return [];
    charts.push(...data.map(enrichChart));
    if (data.length < 200) break;
  }
  return [...new Map(charts.map(chart => [chart.id, chart])).values()];
}

/** 建立新譜面（草稿）。 */
export async function createChart(metadata) {
  validatePublicName(metadata.charter_name, currentUser);
  if (!currentUser) throw new Error('請先登入');
  const { data, error } = await supabase
    .from('charts')
    .insert({ ...metadata, user_id: currentUser.id, status: 'draft' })
    .select()
    .single();
  if (error) throw error;
  return data;
}

/**
 * 更新譜面資訊
 */
export async function updateChart(chartId, updates) {
  if ('charter_name' in updates) validatePublicName(updates.charter_name, currentUser);
  if ('status' in updates) throw new Error('請使用發布或下架操作變更狀態');
  return writeChart(chartId, updates);
}

async function writeChart(chartId, updates) {
  if (!currentUser) throw new Error('請先登入');
  if ('user_id' in updates || 'id' in updates) throw new Error('不可變更譜面擁有者');
  const { data, error } = await supabase
    .from('charts')
    .update(updates)
    .eq('id', chartId)
    .eq('user_id', currentUser.id)
    .select()
    .single();
  if (error) throw error;
  return data;
}

/**
 * 發布 / 下架譜面
 */
export async function setChartStatus(chartId, status) {
  if (!currentUser) throw new Error('請先登入');
  if (status === 'published') {
    const { data, error } = await supabase.from('charts').select('package_path, cover_path').eq('id', chartId).eq('user_id', currentUser.id).single();
    if (error) throw error;
    if (!data.package_path || !data.cover_path) throw new Error('請先上傳完整遊玩包與曲繪封面');
  }
  if (!['draft', 'published', 'unpublished'].includes(status)) throw new Error('無效的發布狀態');
  return writeChart(chartId, { status });
}

/**
 * 刪除譜面
 */
export async function deleteChart(chartId) {
  if (!currentUser) throw new Error('請先登入');
  const { error } = await supabase
    .from('charts')
    .delete()
    .eq('id', chartId)
    .eq('user_id', currentUser.id);
  if (error) throw error;
}

/**
 * 設定譜面標籤（全量更新）
 */
export async function setChartTags(chartId, names) {
  if (!currentUser) throw new Error('請先登入');
  const { error } = await supabase.rpc('set_chart_tags', { target_chart: chartId, tag_names: normalizeTags(names) });
  if (error) throw error;
}

// 為每張譜面加上 Storage URL
function enrichChart(chart) {
  return {
    ...chart,
    cover_url:   getStorageUrl('cover-art',      chart.cover_path),
    // Private packages get a short-lived URL only when the user downloads.
    package_url: null,
    strip_url:   getStorageUrl('chart-strips',    chart.strip_path),
  };
}

// ╔══════════════════════════════════════════════════════════╗
// ║  REVIEWS                                                 ║
// ╚══════════════════════════════════════════════════════════╝

/**
 * 取得譜面評論列表
 */
export async function getReviews(chartId, { limit = 20, page = 0 } = {}) {
  const { data, error } = await supabase
    .from('reviews')
    .select(`
      id, chart_id, user_id, rating, body, created_at, updated_at,
      profiles:user_id (id, username, charter_name, avatar_url)
    `)
    .eq('chart_id', chartId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .range(page * limit, (page + 1) * limit - 1);
  if (error) throw error;
  return data;
}

/**
 * 取得目前用戶對某譜面的評論
 */
export async function getMyReview(chartId) {
  if (!currentUser) return null;
  const { data } = await supabase
    .from('reviews')
    .select('*')
    .eq('chart_id', chartId)
    .eq('user_id', currentUser.id)
    .single();
  return data;
}

/**
 * 新增或更新評論（UPSERT）
 */
export async function upsertReview(chartId, { rating, body }) {
  if (!currentUser) throw new Error('請先登入');
  const { data, error } = await supabase
    .from('reviews')
    .upsert({
      chart_id:       chartId,
      user_id:        currentUser.id,
      rating,
      body,
    }, { onConflict: 'chart_id,user_id' })
    .select()
    .single();
  if (error) throw error;
  return data;
}

/**
 * 刪除評論
 */
export async function deleteReview(reviewId) {
  if (!currentUser) throw new Error('請先登入');
  const { error } = await supabase
    .from('reviews')
    .delete()
    .eq('id', reviewId)
    .eq('user_id', currentUser.id);
  if (error) throw error;
}

/**
 * 讚／倒讚切換，由 RPC 取得 auth.uid() 並回傳最新統計。
 */
export async function toggleReviewReaction(reviewId, reaction) {
  if (!currentUser) throw new Error('請先登入');
  if (!['like', 'dislike'].includes(reaction)) throw new Error('無效的評論反應');
  const { data, error } = await supabase.rpc('toggle_review_reaction', {
    review_uuid: reviewId, requested_reaction: reaction,
  });
  if (error) throw error;
  return data[0];
}

export async function getReviewReactions(reviewIds) {
  if (!reviewIds.length) return [];
  const { data, error } = await supabase.rpc('get_review_reactions', { review_ids: reviewIds });
  if (error) throw error;
  return data;
}

// ╔══════════════════════════════════════════════════════════╗
// ║  FAVORITES                                               ║
// ╚══════════════════════════════════════════════════════════╝

export async function isFavorited(chartId) {
  if (!currentUser) return false;
  const { data, error } = await supabase
    .from('favorites')
    .select('chart_id')
    .eq('chart_id', chartId)
    .eq('user_id', currentUser.id)
    .maybeSingle();
  if (error) throw error;
  return !!data;
}

export async function toggleFavorite(chartId) {
  if (!currentUser) throw new Error('請先登入');
  const faved = await isFavorited(chartId);
  if (faved) {
    const { error } = await supabase.from('favorites')
      .delete().eq('chart_id', chartId).eq('user_id', currentUser.id);
    if (error) throw error;
    return false;
  } else {
    const { error } = await supabase.from('favorites')
      .insert({ chart_id: chartId, user_id: currentUser.id });
    if (error) throw error;
    return true;
  }
}

export async function getMyFavorites({ limit = 20, page = 0, includeIdentity = false } = {}) {
  if (!currentUser) return [];
  const { data, error } = await supabase
    .from('favorites')
    .select(includeIdentity ? 'chart_id, created_at, charts!inner (*, profiles:user_id (username, charter_name))' : 'chart_id, created_at, charts!inner (*)')
    .eq('user_id', currentUser.id)
    .order('created_at', { ascending: false })
    .order('chart_id', { ascending: true })
    .range(page * limit, (page + 1) * limit - 1);
  if (error) throw error;
  return enrichPublicStatistics(data.filter(f => f.charts).map(f => ({ ...enrichChart(f.charts), favorite_created_at: f.created_at })));
}

export async function getAllMyFavorites() {
  const owner = currentUser?.id;
  if (!owner) return [];
  const charts = [];
  for (let page = 0; ; page++) {
    const batch = await getMyFavorites({ limit: 200, page, includeIdentity: true });
    if (currentUser?.id !== owner) return [];
    charts.push(...batch);
    if (batch.length < 200) break;
  }
  return [...new Map(charts.map(chart => [chart.id, chart])).values()];
}

export async function removeMyFavorite(chartId) {
  if (!currentUser) throw new Error('請先登入');
  const { error } = await supabase.from('favorites').delete().eq('chart_id', chartId).eq('user_id', currentUser.id);
  if (error) throw error;
}

// ╔══════════════════════════════════════════════════════════╗
// ║  TAGS & TAG VOTES                                        ║
// ╚══════════════════════════════════════════════════════════╝

export async function getAllTags() {
  const { data, error } = await supabase.rpc('popular_chart_tags');
  if (error) throw error;
  return data;
}

export async function searchChartTags(query, limit = 10) {
  const { data, error } = await supabase.rpc('search_chart_tags', {
    search_query: query, result_limit: Math.max(1, Math.min(20, limit)),
  });
  if (error) throw error;
  return data || [];
}

// ╔══════════════════════════════════════════════════════════╗
// ║  COMMUNITY RATINGS                                       ║
// ╚══════════════════════════════════════════════════════════╝

export async function submitCommunityRating(chartId, rating) {
  if (!currentUser) throw new Error('請先登入');
  const { data, error } = await supabase
    .from('community_ratings')
    .upsert({
      chart_id: chartId,
      user_id:  currentUser.id,
      rating,
    }, { onConflict: 'chart_id,user_id' })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function getMyCommunityRating(chartId) {
  if (!currentUser) return null;
  const { data } = await supabase
    .from('community_ratings')
    .select('rating')
    .eq('chart_id', chartId)
    .eq('user_id', currentUser.id)
    .single();
  return data?.rating ?? null;
}

// ╔══════════════════════════════════════════════════════════╗
// ║  DOWNLOADS                                               ║
// ╚══════════════════════════════════════════════════════════╝

/**
 * 原子化記錄登入帳號的唯一下載，回傳資料庫真實總數。
 */
export async function recordDownload(chartId) {
  const { data, error } = await supabase.rpc('record_chart_download', { target_chart: chartId });
  if (error) throw error;
  return data;
}

// ╔══════════════════════════════════════════════════════════╗
// ║  PROFILES                                                ║
// ╚══════════════════════════════════════════════════════════╝

export async function updateProfile(updates) {
  if (!currentUser) throw new Error('請先登入');
  const user = currentUser, owner = user.id;
  const allowed = ['username','charter_name','avatar_url','bio','yt_channel','twitter_handle','discord_invite','github_url','website_url','favorites_public'];
  if (!updates || Object.keys(updates).some(field => !allowed.includes(field))) throw new Error('不支援的帳號資料欄位');
  for (const field of ['username','charter_name']) if (field in updates) validatePublicName(updates[field], user);
  const columns = 'id,username,charter_name,avatar_url,bio,yt_channel,twitter_handle,discord_invite,github_url,website_url,favorites_public';
  const existing = await supabase.from('profiles').select(columns).eq('id',owner).maybeSingle();
  if (existing.error) throw new Error('無法讀取帳號資料，未儲存任何變更');
  if (currentUser?.id !== owner) throw new Error('登入狀態已改變，請重試');
  if (existing.data && Object.keys(updates).length === 0) return existing.data;
  let result;
  if (!existing.data) {
    result = await supabase.from('profiles').upsert({username:safeAuthName(user),...updates,id:owner},
      {onConflict:'id',ignoreDuplicates:true}).select(columns).maybeSingle();
    if (result.error) throw new Error('帳號初始化失敗，請重新整理後重試');
    if (!result.data && Object.keys(updates).length === 0) result = await supabase.from('profiles').select(columns).eq('id',owner).maybeSingle();
  }
  if ((existing.data || !result?.data) && Object.keys(updates).length) result = await supabase.from('profiles').update(updates).eq('id',owner).select(columns).single();
  if (result.error || !result.data) throw new Error('帳號資料儲存失敗；公開名稱不可使用 Email 或私人識別值，請檢查後重試');
  if (currentUser?.id===owner) setCurrentProfile(result.data);
  return result.data;
}

export async function getAccountProfile() {
  if (!currentUser) throw new Error('請先登入');
  const owner=currentUser.id;
  const {data,error}=await supabase.from('profiles').select('id,username,charter_name,avatar_url,bio,is_verified,yt_channel,twitter_handle,discord_invite,github_url,website_url,favorites_public').eq('id',owner).maybeSingle();
  if(error)throw new Error('帳號資料暫時無法載入');
  if(currentUser?.id!==owner)throw new Error('登入狀態已改變');
  return data;
}

export async function getPublicProfile(userId) {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, username, charter_name, avatar_url, bio, is_verified, yt_channel, twitter_handle')
    .eq('id', userId)
    .single();
  if (error) throw error;
  return data;
}

// ╔══════════════════════════════════════════════════════════╗
// ║  REALTIME SUBSCRIPTIONS                                  ║
// ╚══════════════════════════════════════════════════════════╝

/**
 * 即時監聽新評論（在詳情頁使用）
 * @returns {Function} unsubscribe 函數
 */
export function subscribeToReviews(chartId, callback) {
  const channel = supabase
    .channel('reviews:' + chartId)
    .on('postgres_changes', {
      event:  '*',
      schema: 'public',
      table:  'reviews',
      filter: `chart_id=eq.${chartId}`,
    }, payload => callback(payload))
    .subscribe();

  return () => supabase.removeChannel(channel);
}
