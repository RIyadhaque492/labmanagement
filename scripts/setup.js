import {readFileSync} from 'node:fs';
const pw=process.env.SEED_PASSWORD;
if(!process.env.DATABASE_URL||!(pw?.length>=8))throw new Error('Set DATABASE_URL and SEED_PASSWORD (8+ characters)');
const {sql,hash}=await import('../api/_lib.js');
for(const q of readFileSync('schema.sql','utf8').split(';'))await sql.query(q);
for(const [i,t] of JSON.parse(readFileSync('scripts/tests.json','utf8')).entries())await sql`insert into tests values(${i},${t.c},${t.n},${t.p}) on conflict do nothing`;
for(const [id,role,sec] of [['admin','Admin'],['counter1','Reception'],['counter2','Reception'],['blood','Lab','Blood'],['urine','Lab','Urine'],['ecg','Lab','ECG'],['usg','Lab','Ultrasonography']])await sql`insert into users(id,pass,role,section) values(${id},${hash(pw)},${role},${sec??null}) on conflict do nothing`;
console.log('Database ready');
