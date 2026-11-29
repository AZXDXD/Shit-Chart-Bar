import { filterFavorites, defaultFavoriteFilters } from './favorites-search.js?v=scb-ui-cf006dfd6295';
import { publicName } from './public-name.js?v=scb-ui-cf006dfd6295';
export { publicName } from './public-name.js?v=scb-ui-cf006dfd6295';
export const profileFilters = defaultFavoriteFilters;
export function safeSocialUrl(value) {
  try { const url = new URL(value); return ['http:','https:'].includes(url.protocol) && !url.username && !url.password && value.length <= 2048 ? url.href : ''; } catch { return ''; }
}
export function searchProfileCharts(rows, filters, collection) {
  const q = filters.query.trim().toLocaleLowerCase();
  return filterFavorites(rows.filter(row => !q || [row.title,publicName(row),...(row.chart_tags || []).map(t=>t.tags?.name)].some(v=>String(v || '').toLocaleLowerCase().includes(q)))
    .map(row=>({...row,favorite_created_at:collection==='posts' ? row.published_at || row.created_at : row.favorite_created_at})), {...filters,query:''});
}
