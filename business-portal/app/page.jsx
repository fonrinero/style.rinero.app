import {redirect} from 'next/navigation';
export default async function BusinessHome({searchParams}){const query=await searchParams;const target=new URL('https://style.rinero.app/business-account');for(const key of ['lang','mode','tab'])if(typeof query?.[key]==='string')target.searchParams.set(key,query[key]);redirect(target.toString())}
