import {sql,hash,same,sign,auth,dept,Fail,need,str,int,log} from './_lib.js';
const cookie=(v,age)=>`uc=${v}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${age}`;
const getBill=async no=>{const b=(await sql`select * from bills where no=${str(no,20)}`)[0];need(b,'Bill not found',404);return b};
const depts=async items=>{const t=await sql`select id,n from tests`;return items.map(i=>dept(t.find(x=>x.id===i).n))};
async function billData(body){
  const f=body.info||{},info={};
  for(const k of ['name','ph','age','addr','dc','ref','deg','dph','rem'])info[k]=str(f[k]);
  info.sex=['Female','Male','Other'].includes(f.sex)?f.sex:'Other';
  info.pm=['Cash','bKash','Nagad','Card'].includes(f.pm)?f.pm:'Cash';
  info.dlv=/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(f.dlv)?f.dlv:'';
  need(info.name&&Array.isArray(body.items)&&body.items.length,'Patient name and a test are required');
  const items=[...new Set(body.items.map(int))];
  return{info,items,disc:int(body.disc),paid:int(body.paid),tests:await sql`select id,p from tests`};
}
const routes={
  async login(b,u,res){
    const x=(await sql`select * from users where id=${str(b.id,30)}`)[0];
    need(!x?.locked_until||x.locked_until<new Date(),'Too many attempts. Try again in 15 minutes.',429);
    const ok=x&&same(hash(String(b.pw),x.pass.split(':')[0]),x.pass);
    if(!ok){if(x)await sql`update users set fails=case when fails>=4 then 0 else fails+1 end, locked_until=case when fails>=4 then now()+interval '15 minutes' end where id=${x.id}`;throw new Fail('Wrong ID or password',401)}
    await sql`update users set fails=0,locked_until=null where id=${x.id}`;
    res.setHeader('Set-Cookie',cookie(sign(x.id),43200));return{};
  },
  async logout(b,u,res){res.setHeader('Set-Cookie',cookie('',0));return{}},
  async track(b){
    const x=(await sql`select st,info,pr,disc,paid from bills where no=${str(b.no,20).toUpperCase()}`)[0];
    need(x&&x.info.ph&&x.info.ph===str(b.ph),'No bill matches that number and mobile.',404);
    return{st:x.st,due:x.pr.reduce((a,c)=>a+c,0)-x.disc-x.paid};
  },
  async state(_,u){
    const admin=u.role==='Admin',lab=u.role==='Lab';
    const tests=await sql`select * from tests order by id`;
    let bills=await sql`select b.*,extract(epoch from b.at)*1000 as ms,(select jsonb_object_agg(k,rows) from results r where r.bill_id=b.id) as res from bills b order by b.id`;
    if(lab&&u.section)bills=bills.filter(b=>b.items.some(i=>dept(tests[i].n)===u.section));
    return{me:[u.id,'',u.role,u.section],tests,
      bills:bills.map(b=>({...b.info,no:b.no,at:Number(b.ms),st:b.st,by:b.by_user,items:b.items,pr:b.pr,disc:lab?0:b.disc,paid:lab?0:b.paid,res:b.res?b.items.map((_,k)=>b.res[k]||null):undefined})),
      docs:(await sql`select * from doctors order by id`).map(d=>({code:'DR-'+String(d.id).padStart(3,'0'),name:d.name,deg:d.deg,ph:d.ph})),
      pays:lab?[]:await sql`select no,amt,extract(epoch from at)*1000 as at from payments`,
      exp:lab?[]:await sql`select n,amt,extract(epoch from at)*1000 as at from expenses order by id`,
      logs:admin?await sql`select t,by_user as by,extract(epoch from at)*1000 as at from logs order by id desc limit 100`:[],
      users:admin?(await sql`select id,role,section from users order by id`).map(x=>[x.id,'',x.role,x.section]):[],
      ...(await sql`select top,bot from settings`)[0]};
  },
  async bill(body,u){
    need(u.role!=='Lab','Not allowed',403);
    const old=body.no?await getBill(body.no):null;
    need(!old||u.role==='Admin','Only Super admin can edit a bill',403);
    const d=await billData(body);
    const pr=d.items.map(i=>{const k=old?old.items.indexOf(i):-1;if(k>=0)return old.pr[k];const t=d.tests.find(x=>x.id===i);need(t,'Unknown test');return t.p});
    need(d.disc+d.paid<=pr.reduce((a,c)=>a+c,0),'Discount plus paid exceeds the total');
    const info=JSON.stringify(d.info),items=JSON.stringify(d.items),prices=JSON.stringify(pr);
    let no=old?.no;
    if(!old){
      no=(await sql`with b as(insert into bills(by_user,info,items,pr,disc,paid) values(${u.id},${info},${items},${prices},${d.disc},${d.paid}) returning no,paid), p as(insert into payments(no,amt) select no,paid from b where paid>0) select no from b`)[0].no;
    }else{
      const changed=JSON.stringify(old.items)!==items,diff=d.paid-old.paid;
      await sql.transaction([
        sql`update bills set info=${info},items=${items},pr=${prices},disc=${d.disc},paid=${d.paid},st=case when ${changed}::boolean then 0 else st end where id=${old.id}`,
        sql`delete from results where bill_id=${old.id} and ${changed}::boolean`,
        sql`insert into payments(no,amt) select ${no},${diff}::int where ${diff}::int<>0`]);
    }
    await log((old?'Edited bill ':'Created bill ')+no,u);return{no};
  },
  async results(body,u){
    need(u.role!=='Reception','Not allowed',403);
    const b=await getBill(body.no),ds=await depts(b.items);
    need(Array.isArray(body.got)&&body.got.length,'Enter at least one result');
    const q=body.got.map(([k,rows])=>{
      k=int(k);need(k<b.items.length&&(!u.section||ds[k]===u.section),'Not your section',403);
      need(Array.isArray(rows)&&rows.length<=80,'Invalid results');
      const j=JSON.stringify(rows.map(r=>[0,1,2,3].map(i=>str(r[i]))));
      return u.role==='Admin'
        ?sql`insert into results values(${b.id},${k},${j}) on conflict(bill_id,k) do update set rows=excluded.rows returning k`
        :sql`insert into results values(${b.id},${k},${j}) on conflict do nothing returning k`;
    });
    const saved=await sql.transaction(q);
    need(saved.every(r=>r.length),'Already saved. Only Super admin can edit.',403);
    await sql`update bills set st=case when (select count(*) from results where bill_id=${b.id})=${b.items.length} then 3 else 2 end where id=${b.id}`;
    await log('Saved results for '+b.no,u);return{};
  },
  async status(body,u){
    const b=await getBill(body.no),st=int(body.st);need(st<=4,'Invalid status');
    need(!u.section||(await depts(b.items)).includes(u.section),'Not your section',403);
    need(u.role!=='Lab'||st<=2,'Reports are released by saving results or by the counter',403);
    await sql`update bills set st=${st} where id=${b.id}`;await log(b.no+' status '+st,u);return{};
  },
  async collect(body,u){
    need(u.role!=='Lab','Not allowed',403);const v=int(body.amt),no=str(body.no,20);
    const r=await sql`with b as(update bills set paid=paid+${v}::int where no=${no} and ${v}::int>0 and paid+${v}::int+disc<=(select sum(x::int) from jsonb_array_elements_text(pr) x) returning no) insert into payments(no,amt) select no,${v}::int from b returning no`;
    need(r.length,'Amount is more than the due');await log('Collected '+v+' on '+no,u);return{};
  },
  async expense(b,u){need(u.role!=='Lab','Not allowed',403);const n=str(b.n),amt=int(b.amt);need(n&&amt,'Enter details and amount');await sql`insert into expenses(n,amt) values(${n},${amt})`;await log('Added expense '+amt,u);return{}},
  async doctor(b,u){need(u.role!=='Lab','Not allowed',403);need(str(b.name),'Enter the doctor name');await sql`insert into doctors(name,deg,ph) values(${str(b.name)},${str(b.deg)},${str(b.ph)})`;await log('Added doctor',u);return{}},
  async test(b,u){
    need(u.role==='Admin','Not allowed',403);const p=int(b.p);
    if(b.id!==undefined)await sql`update tests set p=${p} where id=${int(b.id)}`;
    else{need(str(b.n),'Enter a test name');await sql`insert into tests select max(id)+1,${str(b.c)||'Other'},${str(b.n)},${p}::int from tests`}
    await log('Updated test prices',u);return{};
  },
  async user(b,u){
    need(u.role==='Admin','Not allowed',403);const id=str(b.id,30),pw=String(b.pw||'');
    need(/^[a-z0-9_]{3,30}$/.test(id)&&pw.length>=8,'ID: 3+ small letters or numbers. Password: 8+ characters.');
    const role=id==='admin'?'Admin':b.role;
    await sql`insert into users(id,pass,role) values(${id},${hash(pw)},${role}) on conflict(id) do update set pass=excluded.pass,fails=0,locked_until=null`;
    await log('Set password or added user '+id,u);return{};
  },
  async settings(b,u){need(u.role==='Admin','Not allowed',403);await sql`update settings set top=${int(b.top)},bot=${int(b.bot)}`;return{}},
};
export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  try{
    const path=str(req.query.path,40);
    if(path==='machine'){
      if(req.method==='POST'){
        const key=process.env.MACHINE_API_KEY;need(key&&same(String(req.headers['x-api-key']||''),key),'Bad API key',401);
        const{bill,machine,results}=req.body;await getBill(bill);need(Array.isArray(results)&&results.length<=100,'Invalid results');
        await sql.transaction(results.map(r=>sql`insert into machine_results(bill_no,parameter,value,machine) values(${str(bill,20)},${str(r.parameter)},${str(r.value)},${str(machine)})`));
        return res.json({received:results.length});
      }
      const u=await auth(req);need(u&&u.role!=='Reception','Not allowed',403);
      return res.json(await sql`select parameter,value from machine_results where bill_no=${str(req.query.bill,20)} order by id`);
    }
    need(req.method==='POST'&&String(req.headers['content-type']).startsWith('application/json'),'Bad request',405);
    need(Object.hasOwn(routes,path),'Not found',404);
    const u=await auth(req);need(u||['login','logout','track'].includes(path),'Please log in',401);
    res.json(await routes[path](req.body||{},u,res));
  }catch(e){if(!(e instanceof Fail))console.error(e);res.status(e instanceof Fail?e.code:500).json({error:e instanceof Fail?e.message:'Server error'})}
}
