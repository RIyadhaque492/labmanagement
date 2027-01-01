import {neon} from '@neondatabase/serverless';
import {createHmac,scryptSync,randomBytes,timingSafeEqual} from 'node:crypto';
export const sql=neon(process.env.DATABASE_URL);
export const hash=(pw,salt=randomBytes(16).toString('hex'))=>salt+':'+scryptSync(pw,salt,32).toString('hex');
export const same=(a,b)=>a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const mac=v=>{if(!(process.env.AUTH_SECRET?.length>=32))throw new Error('AUTH_SECRET missing');return createHmac('sha256',process.env.AUTH_SECRET).update(v).digest('base64url')};
export const sign=id=>{const v=Buffer.from(JSON.stringify({id,exp:Date.now()+12*36e5})).toString('base64url');return v+'.'+mac(v)};
export async function auth(req){const[v,s]=(/(?:^|; )uc=([^;]+)/.exec(req.headers.cookie||'')?.[1]||'').split('.');if(!s||!same(s,mac(v)))return null;const d=JSON.parse(Buffer.from(v,'base64url'));if(d.exp<Date.now())return null;return(await sql`select id,role,section from users where id=${d.id}`)[0]||null}
export const dept=n=>/ECG|Echo/i.test(n)?'ECG':/X-Ray|USG|FNAC|Endoscopy/i.test(n)?'Ultrasonography':/Urine|Stool|Semen|Pregnancy/i.test(n)?'Urine':'Blood';
export class Fail extends Error{constructor(m,c=400){super(m);this.code=c}}
export const need=(ok,m,c)=>{if(!ok)throw new Fail(m,c)};
export const str=(v,max=200)=>String(v??'').trim().slice(0,max);
export const int=v=>{const n=Number(v);need(Number.isInteger(n)&&n>=0&&n<1e8,'Invalid number');return n};
export const log=(t,u)=>sql`insert into logs(t,by_user) values(${t},${u.id})`;
