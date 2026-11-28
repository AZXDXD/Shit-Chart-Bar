// Public-name rules only. Never derive names from Email, its prefix, or IDs.
export const NAME_WHITESPACE = '\t\n\v\f\r \u0085\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff';
export const EMAIL_NAME_PATTERN = `[^${NAME_WHITESPACE}@<>]+@[^${NAME_WHITESPACE}@<>.]+([.][^${NAME_WHITESPACE}@<>.]+)+`;
const emailName = new RegExp(EMAIL_NAME_PATTERN, 'u');
const edges = new RegExp(`^[${NAME_WHITESPACE}]+|[${NAME_WHITESPACE}]+$`, 'gu');
export const trimPublicName = value => typeof value === 'string' ? value.replace(edges, '') : '';
export const isEmailName = value => typeof value === 'string' && emailName.test(value);
export function choosePublicName(candidates, forbidden = []) {
  const privateValues = new Set(forbidden.filter(x => typeof x === 'string' && x).map(trimPublicName));
  for (const value of candidates) {
    const name = trimPublicName(value);
    if (name && !isEmailName(name) && !privateValues.has(name)) return name;
  }
  let fallback = '玩家', number = 2;
  while ([...privateValues].some(value => value.toLowerCase() === fallback.toLowerCase())) fallback = '玩家 ' + number++;
  return fallback;
}
export function safeAuthName(user) {
  const sources = [user?.user_metadata || {}, ...(user?.identities || []).filter(x => ['google','discord'].includes(x.provider)).map(x => x.identity_data || {})];
  const names = sources.flatMap(m => [m.custom_claims?.global_name,m.global_name,m.full_name,m.name,m.user_name,m.preferred_username,m.username]);
  const emails = [user?.email,...sources.map(m => m.email)].filter(x => typeof x === 'string');
  const forbidden = [user?.id,...emails,...emails.map(x => x.split('@')[0]),...sources.flatMap(m => [m.provider_id,m.sub])];
  return choosePublicName(names.filter(n => typeof n === 'string' && !forbidden.some(x => typeof x === 'string' && trimPublicName(x).toLowerCase() === trimPublicName(n).toLowerCase())),forbidden);
}
export function publicName(profile, fallback = '玩家') {
  return choosePublicName([profile?.charter_name,profile?.username,fallback]);
}
export function validatePublicName(value, user = null) {
  const sources = [user?.user_metadata || {}, ...(user?.identities || []).map(x => x.identity_data || {})];
  const forbidden = [user?.id,...sources.flatMap(m => [m.provider_id,m.sub])].filter(x => typeof x === 'string' && x);
  if (value != null && (typeof value !== 'string' || forbidden.some(x => trimPublicName(x) === trimPublicName(value)))) throw new Error('公開名稱不可使用私人識別值');
  if (isEmailName(value)) throw new Error('公開名稱不可包含 Email 格式內容；可使用中文、日文、英文或一般暱稱');
}
