import { localeHeaders } from './locale-request';
import { userMessage } from './translate.cjs';
export async function customerApi(path, body, method = body === undefined ? 'GET' : 'POST') {
  let response;
  try { response = await fetch(`/api/v1/${path}`, { method, credentials: 'same-origin', cache: 'no-store', headers: { ...localeHeaders(), ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) }, body: body === undefined ? undefined : JSON.stringify(body) }); }
  catch { throw new Error('The request could not be completed.'); }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(typeof data.error === 'string' ? data.error : 'The request could not be completed.'); error.status = response.status; throw error;
  }
  return data;
}
