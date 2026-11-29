// Keep this conservative HTTP(S) DNS URL rule in sync with the public profile migration.
const VIDEO_URL = /^https?:\/\/([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?[.])+[a-z]([a-z0-9-]{0,61}[a-z0-9])?([\/?#]([a-z0-9._~!$&()*+,;=:@\/?#-]|%[0-9a-f]{2})*)?$/i;
export function hasChartVideo(value) {
  if (typeof value !== 'string') return false;
  const candidate = value.replace(/^ +| +$/g, '');
  return VIDEO_URL.exec(candidate)?.[0] === candidate;
}

export function renderChartMediaStatus(chart, variant = 'overlay') {
  const strip = typeof chart.strip_path === 'string' && !!chart.strip_path.trim();
  const video = hasChartVideo(chart.youtube_url);
  return `<div class="chart-media-status chart-status-${variant === 'inline' ? 'inline' : 'overlay'}"><span class="media-status ${strip ? 'media-strip' : 'media-missing'}">${strip ? '有展示譜' : '無展示譜'}</span><span class="media-status ${video ? 'media-video' : 'media-missing'}">${video ? '有影片' : '無影片'}</span></div>`;
}
