export function normalAudience(value) { return value === 'women' ? 'women' : 'men'; }
export function audienceParams(audience, kids, extra = {}) {
  return new URLSearchParams({ ...extra, audience: normalAudience(audience), kids: kids ? '1' : '0' });
}
export function audienceHref(path, audience, kids, extra) {
  const [base,hash]=path.split('#');const [pathname,search]=base.split('?');const params=new URLSearchParams(search);
  for(const [key,value] of audienceParams(audience,kids,extra))params.set(key,value);
  return `${pathname}?${params}${hash?`#${hash}`:''}`;
}

export function serviceAudience(service,audience,kids=false){if(kids)return Boolean(service.children_allowed);const men=service.allow_men==null?service.audience!=='women':Boolean(Number(service.allow_men)),women=service.allow_women==null?service.audience!=='men':Boolean(Number(service.allow_women));return audience==='women'?women:audience==='men'?men:men||women;}
