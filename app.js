const $=id=>document.getElementById(id),all=s=>[...document.querySelectorAll(s)]
const esc=x=>String(x??'—').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const fmt=n=>typeof n==='number'?n.toLocaleString('en-US',{maximumFractionDigits:3}):String(n??'—')
const short=n=>Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:1}).format(n)
const quote=k=>'"'+k.replaceAll('"','""')+'"'
const options=(el,pairs)=>el.replaceChildren(...pairs.map(([k,v])=>new Option(v,k)))
const button=(parent,label,act)=>{let b=document.createElement('button');b.textContent=label;b.onclick=act;parent.append(b)}
const show=(id,visible)=>$(id).hidden=!visible
let id='demo',schema={},result=null,tab=0,current='',historyList=JSON.parse(localStorage.getItem('qc_history')||'[]'),thread=[]
const table=()=>$('table').value,provider=()=>$('provider').value
async function api(path,params={}){
 const res=await fetch('/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,provider:provider(),table:table(),...params})})
 const data=await res.json()
 if(!res.ok)throw Error(data.error)
 return data
}
async function busy(fn){
 const nodes=all('button,input,select,textarea').filter(n=>!n.disabled)
 nodes.forEach(n=>n.disabled=true);$('status').textContent='Working…'
 try{await fn();$('status').textContent=''}
 catch(e){$('status').textContent=e.message;$('status').scrollIntoView({block:'nearest'})}
 finally{nodes.forEach(n=>n.disabled=false)}
}
function grid(cols,rows){
 return '<div class="scroll"><table><thead><tr>'+cols.map(c=>'<th>'+esc(c)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td title="'+esc(v)+'">'+esc(fmt(v))+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
}
function historyView(){
 $('history').replaceChildren()
 const list=historyList.filter(r=>r.id===id)
 if(!list.length)$('history').textContent='No queries for this source yet.'
 for(let row of list){
 const card=document.createElement('div');card.className='card'
 card.innerHTML='<h2>'+(row.saved?'★ ':'')+esc(row.name)+'</h2><p>'+esc(row.time)+'</p><pre>'+esc(row.sql)+'</pre>'
 button(card,'Open editor',()=>busy(async()=>{await switchTab(0,false);$('sql').value=row.sql;$('editor').open=true;$('q').value='';show('results',false)}))
 button(card,'Remove',()=>{historyList=historyList.filter(x=>x!==row);persist();historyView()})
 $('history').append(card)
 }
}
function persist(){localStorage.setItem('qc_history',JSON.stringify(historyList))}
function record(name,sql,saved=false){
 historyList=historyList.filter(h=>!(h.id===id&&h.sql===sql&&!h.saved))
 historyList.unshift({id,name,sql,saved,time:new Date().toLocaleString()})
 historyList=historyList.filter((h,i)=>h.saved||i<80);persist()
}
function render(data,title,sql){
 result=data;current=sql
 $('heading').textContent=title;$('meta').textContent=data.rows.length+' rows'+(data.more?' shown · Results capped':'')+' · '+data.cols.length+' columns'
 $('grid').innerHTML=grid(data.cols,data.rows)
 const choices=data.cols.map((c,i)=>[i,c])
 const nums=choices.filter(([i])=>data.rows.some(r=>Number.isFinite(r[i])))
 options($('x'),choices);options($('y'),nums)
 $('y').value=nums.at(-1)?.[0]??''
 $('style').value=/month|date/i.test(data.cols[0])?'Line':'Bar'
 $('answer').textContent='';$('explanation').textContent=''
 show('results',true);view(data.rows.length>1&&nums.length>0&&choices.length>1)
 highlights()
}
function highlights(){
 const j=+$('y').value, k=+$('x').value
 const rows=result.rows.filter(r=>Number.isFinite(r[j]))
 let msg='No numeric measure to summarize.'
 if(!result.rows.length)msg='No matching rows. Try a broader filter.'
 else if(rows.length){
 const high=rows.reduce((a,b)=>a[j]>=b[j]?a:b)
 msg=rows.length===1?result.cols[j]+' · '+fmt(high[j]):'Highest '+result.cols[j]+' is '+fmt(high[j])+' ('+result.cols[k]+' = '+fmt(high[k])+'). Average across '+rows.length+' returned numeric values is '+fmt(rows.reduce((s,r)=>s+r[j],0)/rows.length)+'.'
 }
 $('summary').textContent=msg
}
function view(chart){
 show('graph',chart);show('grid',!chart)
 $('chartBtn').classList.toggle('selected',chart);$('tableBtn').classList.toggle('selected',!chart)
 if(chart)draw()
}
$('chartBtn').onclick=()=>view(true);$('tableBtn').onclick=()=>view(false)
for(const key of ['x','y','style'])$(key).onchange=()=>{draw();highlights()}
function suggestions(){
 $('chips').replaceChildren()
 const questions=id==='demo'?['Revenue by city','Monthly revenue','Top 5 products by profit','Units by category','Sales by channel']:['Preview table','Count rows',...Object.entries(schema[table()].cols).filter(([k,t])=>/int|num|real|float|dec/i.test(t)).slice(0,3).map(([k])=>'Average '+k)]
 questions.forEach(q=>button($('chips'),q,()=>{$('q').value=q;$('ask').click()}))
}
async function runQuestion(){
 const q=$('q').value.trim()
 show('results',false);const d=await api('ask',{q,history:thread.slice(-2)})
 thread.push([q,d.sql]);$('sql').value=d.sql;render(d,q,d.sql);record(q,d.sql)
}
async function direct(sql,name,save=true){
 show('results',false);const d=await api('query',{sql});$('sql').value=sql;render(d,name,sql);if(save)record(name,sql)
}
async function switchTab(i,refresh=true){
 tab=i
 all('nav button').forEach((b,j)=>b.classList.toggle('on',i===j))
 all('section').forEach((s,j)=>s.hidden=i!==j)
 $('title').textContent=['Ask your data','DataCraft analyst','Query history'][i]
 $('crumb').textContent=['QueryCraft','DataCraft','History'][i]
 $('subtitle').textContent=['Explore your database with questions or SQL.','Profile a table, find patterns and build charts without SQL.','Recent and starred queries for this source.'][i]
 show('profile',i===1);show('results',false)
 if(i===2)return historyView()
 if(i===1)return analyze()
 suggestions()
 if(refresh){
 $('q').value=''
 if(id==='demo')await direct('SELECT substr(order_date,1,7) AS Month, SUM(revenue) AS Revenue FROM orders GROUP BY 1 ORDER BY 1','Monthly revenue · INR',false)
 else await direct('SELECT * FROM '+quote(table())+' LIMIT 20','Table preview',false)
 }
}
async function init(d){
 id=d.id;schema=d.schema;thread=[]
 options($('source'),Object.entries(d.sources));$('source').value=id
 const names=Object.keys(schema);options($('table'),names.map(k=>[k,k]))
 $('table').value=id==='demo'?'orders':names[0]
 $('tables').replaceChildren()
 for(let [k,v] of Object.entries(schema)){
 let el=document.createElement('details')
 el.innerHTML='<summary>'+esc(k)+' · '+fmt(v.count)+'</summary>'+Object.entries(v.cols).map(([n,t])=>'<div><span>'+esc(n)+'</span><span>'+esc(t)+'</span></div>').join('')
 button(el,'Explore table',()=>busy(async()=>{$('table').value=k;await switchTab(1)}))
 $('tables').append(el)
 }
 await switchTab(tab===2?0:tab)
}
async function analyze(){
 $('profile').replaceChildren();show('results',false)
 const p=await api('profile'),cols=p.stats.map(s=>s.name)
 const metrics=[['Total rows',schema[table()].count],['Columns',cols.length],['Missing cells',p.stats.reduce((a,s)=>a+s.missing,0)],['Duplicate rows',p.duplicates]]
 $('overview').innerHTML=metrics.map(([k,v])=>'<div class="tile"><strong>'+fmt(v)+'</strong><p>'+k+'</p></div>').join('')
 const fields=['name','type','missing','unique','mean','median','min','max','outliers']
 $('profile').innerHTML='<div class="card"><h2>Data quality</h2><p>Missing cells, duplicates and statistics use the first '+fmt(p.n)+' rows. Outliers use 1.5 × IQR.</p>'+grid(fields,p.stats.map(s=>fields.map(k=>s[k])))+'</div>'+(p.pairs.length?'<div class="card"><h2>Strongest correlations</h2><p>Pearson coefficients · First 12 numeric fields, including IDs.</p>'+grid(['Field A','Field B','Correlation'],p.pairs)+'</div>':'')+'<div class="card"><h2>Raw preview</h2>'+grid(cols,p.preview)+'</div>'
 const choices=cols.map(k=>[k,k])
 for(let key of ['group','measure','filter'])options($(key),choices)
 const group=p.stats.find(s=>s.type!=='Number'&&s.unique>1&&s.unique<=30)||p.stats.find(s=>s.type!=='Number')||p.stats[0]
 const measure=p.stats.find(s=>s.type==='Number'&&!/id$/i.test(s.name))
 $('group').value=$('filter').value=group.name;$('measure').value=measure?.name||cols[0];$('value').value='';$('agg').value=measure?'SUM':'COUNT'
 await plot()
}
async function plot(){
 const group=quote($('group').value),metric=quote($('measure').value),agg=$('agg').value
 const value=$('value').value.replaceAll("'","''")
 const where=value?" WHERE instr(lower(CAST("+quote($('filter').value)+" AS TEXT)),lower('"+value+"'))>0":""
 const sql='SELECT '+group+', '+agg+'('+(agg==='COUNT'?'*':metric)+') AS '+quote(agg==='COUNT'?'Rows':agg+' '+$('measure').value)+' FROM '+quote(table())+where+' GROUP BY 1 ORDER BY 2 DESC LIMIT 50'
 await direct(sql,'Top groups by '+(agg==='COUNT'?'row count':agg+' '+$('measure').value),false)
}
all('nav button').forEach((b,i)=>b.onclick=()=>busy(()=>switchTab(i)))
$('table').onchange=()=>busy(analyze)
$('source').onchange=()=>busy(async()=>init(await api('init',{id:$('source').value})))
$('ask').onclick=()=>busy(runQuestion)
$('q').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();$('ask').click()}}
$('plot').onclick=()=>busy(plot)
$('openSQL').onclick=()=>busy(async()=>{await switchTab(0,false);$('editor').open=true;$('sql').value=current;show('results',!!result)})
$('run').onclick=()=>busy(()=>direct($('sql').value,'SQL result'))
$('save').onclick=()=>{record($('q').value||'Saved SQL',$('sql').value,true);$('status').textContent='Saved in query history.'}
$('explain').onclick=()=>busy(async()=>{$('explanation').textContent=(await api('explain',{sql:$('sql').value})).text})
$('insights').onclick=()=>busy(async()=>{
 if(provider()==='Gemini'&&!confirm('Send column names and up to 30 displayed rows to Gemini?'))return
 $('answer').textContent=(await api('insights',{sample:[result.cols,...result.rows.slice(0,30)]})).text
})
$('provider').onchange=()=>{$('hint').textContent=provider()==='Gemini'?'Gemini · Sends schema, questions and recent SQL to Google':provider()==='Ollama'?'Local LLM · Follow-up questions enabled':'Local rules · Presets only · Check SQL for ignored filters';thread=[]}
$('csv').onclick=()=>{
 const cell=v=>{let s=String(v??'');if(typeof v==='string'&&/^\s*[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'}
 const a=document.createElement('a');a.download='querycraft-results.csv';a.href=URL.createObjectURL(new Blob(['\uFEFF'+[result.cols,...result.rows].map(r=>r.map(cell).join(',')).join('\r\n')],{type:'text/csv'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
$('print').onclick=()=>window.print()
const dialog=document.querySelector('dialog')
function modal(importing){show('importer',importing);show('setup',!importing);dialog.showModal()}
$('add').onclick=()=>modal(true);$('settings').onclick=()=>modal(false);$('close').onclick=()=>dialog.close()
$('upload').onclick=()=>busy(async()=>{
 const f=$('file').files[0];dialog.close()
 if(!f||f.size>20*1024*1024)throw Error('Choose a file up to 20 MB.')
 const data=await new Promise((ok,fail)=>{let r=new FileReader();r.onload=()=>ok(r.result.split(',')[1]);r.onerror=()=>fail(Error('Cannot read file'));r.readAsDataURL(f)})
 tab=1;await init(await api('upload',{name:f.name,data}))
})
$('mysql').onclick=()=>busy(async()=>{
 dialog.close()
 const details=Object.fromEntries(['db','user','password','name'].map(k=>[k,$(k).value]))
 $('password').value='';tab=1;await init(await api('mysql',details))
})
busy(async()=>init(await api('init')))
