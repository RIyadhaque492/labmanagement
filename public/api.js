async function api(path,body={}){const r=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),j=await r.json().catch(()=>({}));if(!r.ok){alert(j.error||'Request failed');throw new Error(j.error)}return j}
async function load(){const s=await api('state');U=s.me;T.length=0;s.tests.forEach(t=>T.push({c:t.c,n:esc(t.n),p:t.p}));D=s}
const send=async(path,body,next)=>{const r=await api(path,body);await load();next(r)};
login=function(){$('nav').innerHTML='<b>Uni Care Health Centre</b>';$('m').innerHTML=`<section><h2>Staff login</h2><div class="row"><input id="u" placeholder="User ID"><input id="pw" type="password" placeholder="Password"><button onclick="signIn()">Log in</button></div></section><section><h2>Track your report</h2><div class="row"><input id="tn" placeholder="Bill no (UC-00001)"><input id="tp" placeholder="Mobile number"><button onclick="trackBill()">Check status</button></div><p id="tr"></p></section>`};
async function signIn(){await api('login',{id:u.value.trim(),pw:pw.value});await load();go('Dashboard')}
async function trackBill(){const r=await api('track',{no:tn.value.trim(),ph:tp.value.trim()});tr.textContent='Status: '+ST[r.st]+'. Due: ৳'+r.due}
async function signOut(){await api('logout');location.reload()}
saveBill=no=>{const info={name:nm.value,ph:ph.value,age:age.value,sex:sx.value,addr:ad.value,dc:dc.value.toUpperCase(),ref:rf.value,deg:dg.value,dph:dp.value,dlv:dv.value,pm:pm.value,rem:rm.value};send('bill',{no:no||undefined,info,items:picked(),disc:+ds.value,paid:+pd.value},r=>invoice(r.no))};
saveRes=no=>{const got=[...document.querySelectorAll('.rt')].map(t=>[+t.dataset.k,[...t.rows].slice(1).map(x=>[...x.querySelectorAll('input')].map(i=>i.value.trim())).filter(x=>x[1])]).filter(x=>x[1].length);if(confirm('Save results?'))send('results',{no,got},()=>report(no))};
setSt=(no,st)=>send('status',{no,st},()=>patients()).catch(()=>patients());
collect=no=>{const amt=+prompt('Amount received',due(find(no)));if(amt>0)send('collect',{no,amt},()=>invoice(no))};
addExp=()=>send('expense',{n:en.value,amt:+ea.value},()=>expenses());
addDoc=()=>send('doctor',{name:xn.value,deg:xd.value,ph:xm.value},()=>doctors());
setPrice=(id,p)=>send('test',{id,p},()=>tests());
addTest=()=>send('test',{c:xc.value,n:xn.value,p:+xp.value},()=>tests());
const showResults=results;results=no=>{showResults(no);const h=$('m').querySelector('h2');if(h)h.insertAdjacentHTML('afterend',`<button onclick="pull('${no}')">Load machine results</button>`)};
async function pull(no){const l=await(await fetch('/api/machine?bill='+encodeURIComponent(no))).json();const v=Object.fromEntries((l.map?l:[]).map(x=>[x.parameter.toLowerCase(),x.value]));let n=0;document.querySelectorAll('.rt tr').forEach(r=>{const i=r.querySelectorAll('input'),k=i[0]?.value.toLowerCase();if(k in v){i[1].value=v[k];n++}});alert(n+' values filled. Check them before saving.')}
settings=()=>{page('Settings',`<h3>Report pad spacing (mm)</h3><div class="row"><input id="tm" type="number" value="${D.top}"><input id="bm" type="number" value="${D.bot}"><button onclick="send('settings',{top:+tm.value,bot:+bm.value},()=>settings())">Save spacing</button></div><h3>Users</h3>${D.users.map(x=>`<p>${esc(x[0])} (${x[3]||x[2]})</p>`).join('')}<div class="row"><input id="nu" placeholder="User ID"><input id="np" type="password" placeholder="Password"><select id="nr"><option>Reception</option><option>Lab</option><option>Admin</option></select><button onclick="send('user',{id:nu.value,pw:np.value,role:nr.value},()=>settings())">Add user or reset password</button></div>`)};
const showNav=nav;nav=()=>{showNav();const b=[...$('nav').querySelectorAll('button')].pop();b.onclick=signOut};
load().then(()=>go('Dashboard')).catch(()=>login());
