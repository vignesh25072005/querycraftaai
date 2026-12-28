function draw(){
 const x=+$('x').value,y=+$('y').value,type=$('style').value
 const valid=result.rows.filter(r=>Number.isFinite(r[y])&&(type!=='Scatter'||Number.isFinite(r[x])))
 const rows=valid.slice(0,type==='Scatter'?300:type==='Donut'?10:20)
 const el=$('chart')
 if(!rows.length){el.textContent='Choose a numeric measure. Scatter also needs a numeric X axis.';return}
 const nums=rows.map(r=>r[y]), labels=rows.map(r=>String(r[x]??'NULL'))
 const total=nums.reduce((a,b)=>a+b,0), max=Math.max(0,...nums),min=Math.min(0,...nums)
 const Y=n=>232-(n-min)*196/(max-min||1)
 const X=i=>98+(i+.5)*700/rows.length
 const color=i=>['#0c9381','#5475d5','#e6a84a','#9a73d4','#ec816a','#39afc3','#68b266','#40536d','#d9699f','#b09067'][i%10]
 const title=i=>'<title>'+esc(labels[i])+' · '+fmt(nums[i])+'</title>'
 let body=''
 if(type==='Donut'){
 if(min<0||!total){el.textContent='Donut charts require nonnegative values with a positive total.';return}
 let offset=0
 nums.forEach((v,i)=>{
 let share=v/total*100
 body+='<circle cx="226" cy="144" r="96" fill="none" stroke="'+color(i)+'" stroke-width="42" pathLength="100" stroke-dasharray="'+share+' '+(100-share)+'" stroke-dashoffset="'+(-offset)+'" transform="rotate(-90 226 144)">'+title(i)+'</circle><text x="430" y="'+(42+i*23)+'" style="fill:'+color(i)+'">'+esc(labels[i].slice(0,32))+' · '+share.toFixed(1)+'%</text>'
 offset+=share
 })
 body+='<text x="226" y="148" text-anchor="middle">'+fmt(total)+'</text>'
 }else{
 for(let i=0;i<5;i++){
 const v=min+(max-min)*i/4,py=Y(v)
 body+='<path d="M98 '+py+' H798" stroke="#e4ebef"/><text x="88" y="'+(py+4)+'" text-anchor="end">'+short(v)+'</text>'
 if(min===max)break
 }
 const xs=rows.map(r=>r[x]),low=Math.min(...xs),high=Math.max(...xs)
 if(type==='Line')body+='<polyline points="'+nums.map((v,i)=>X(i)+','+Y(v)).join(' ')+'" fill="none" stroke="#0a907b" stroke-width="3.5"/>'
 nums.forEach((v,i)=>{
 const px=type==='Scatter'?98+(xs[i]-low)*700/(high-low||1):X(i),py=Y(v),w=Math.min(66,460/rows.length)
 body+=type==='Bar'?'<rect x="'+(px-w/2)+'" y="'+Math.min(py,Y(0))+'" width="'+w+'" height="'+Math.abs(Y(0)-py)+'" rx="4" fill="'+(v<0?'#de8761':'#129682')+'">'+title(i)+'</rect>':'<circle cx="'+px+'" cy="'+py+'" r="4.7" fill="#088573" stroke="white">'+title(i)+'</circle>'
 if(type!=='Scatter'&&i%Math.ceil(rows.length/10)===0)body+='<text x="'+px+'" y="258" text-anchor="middle">'+esc(labels[i].slice(0,10))+'</text>'
 if(type==='Bar'&&rows.length<9)body+='<text x="'+px+'" y="'+(py+(v>=0?-9:14))+'" text-anchor="middle">'+short(v)+'</text>'
 })
 if(type==='Scatter')body+='<text x="98" y="258">'+short(low)+'</text><text x="798" y="258" text-anchor="end">'+short(high)+'</text>'
 }
 el.innerHTML='<svg viewBox="0 0 830 285" role="img" aria-label="Result chart">'+body+'</svg><p>Showing '+rows.length+' of '+result.rows.length+' rows · Hover for exact values</p>'
}
