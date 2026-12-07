import { cookies } from 'next/headers';
import { normalAudience } from './audience';
export async function readAudience(params = {}) {
  const jar=await cookies();
  const audience=normalAudience(typeof params.audience==='string'?params.audience:jar.get('rinero-audience')?.value);
  const choice=typeof params.kids==='string'?params.kids:jar.get('rinero-kids')?.value;
  return {audience,kids:choice==='1'};
}
