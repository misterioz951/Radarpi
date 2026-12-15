/* ===== Rendimiento general: acierto, lo que prometía el modelo y retorno por tipo de pick ===== */
function perfRows(){
  const L=(k,d)=>LS(k,d)||d,F=L('picks',[]),N=L('nbapicks',[]),C=L('combipicks',[]),H=L('htpicks',[]),K=L('radarpi_corners_picks_v1',[]);
  const side=x=>(x.meta&&x.meta.side)||(/\bMás\b/.test(x.t||'')?'Más':/\bMenos\b/.test(x.t||'')?'Menos':'');
  const ckind=c=>c.single?'s':c.legs.every(l=>l.slug==='nba')?'n':c.legs.every(l=>l.slug!=='nba')?'f':'m';
  const fam=x=>typeof grp==='function'?grp(x.mk):'Fútbol';
  return[
    ['Fútbol · todos los picks',F],
    ['Fútbol · resultado y doble oportunidad',F.filter(x=>fam(x)==='Resultado')],
    ['Fútbol · goles totales',F.filter(x=>fam(x)==='Goles totales')],
    ['Fútbol · ambos marcan',F.filter(x=>fam(x)==='Ambos marcan')],
    ['NBA · jugador «Más»',N.filter(x=>x.st!=='Partido'&&side(x)==='Más')],
    ['NBA · «Más» en partidos parejos (margen esperado < 6)',N.filter(x=>x.st!=='Partido'&&side(x)==='Más'&&x.meta&&x.meta.mar!=null&&x.meta.mar<6)],
    ['NBA · «Más» en partidos desiguales (margen esperado ≥ 9)',N.filter(x=>x.st!=='Partido'&&side(x)==='Más'&&x.meta&&x.meta.mar!=null&&x.meta.mar>=9)],
    ['NBA · jugador «Menos»',N.filter(x=>x.st!=='Partido'&&side(x)==='Menos')],
    ['NBA · mercados de partido',N.filter(x=>x.st==='Partido')],
    ['Combinadas de fútbol',C.filter(c=>ckind(c)==='f')],
    ['Combinadas de NBA',C.filter(c=>ckind(c)==='n')],
    ['Combinadas de NBA con líneas alternativas',C.filter(c=>ckind(c)==='n'&&c.legs.some(l=>/\(alt\.\)/.test(l.market||'')))],
    ['Combinadas mixtas',C.filter(c=>ckind(c)==='m')],
    ['Líneas sueltas de Combi',C.filter(c=>ckind(c)==='s')],
    ['Descanso (2.ª parte)',H],
    ['Córners',K.map(x=>({res:x.res,p:x.prob,q:x.odd}))]
  ];
}
function perfStat(rows){
  const D=rows.filter(x=>(x.res==='w'||x.res==='l')&&x.p!=null);const n=D.length;if(!n)return{n:0,pend:rows.filter(x=>!x.res).length};
  const w=D.filter(x=>x.res==='w').length,pm=D.reduce((t,x)=>t+x.p,0)/n,q=D.filter(x=>x.q>1),roi=q.length?q.reduce((t,x)=>t+(x.res==='w'?x.q-1:-1),0)/q.length:null;
  const hit=w/n,moe=1.96*Math.sqrt(Math.max(hit*(1-hit),.0001)/n),z=(hit-pm)/Math.sqrt(Math.max(pm*(1-pm),.0001)/n),brier=D.reduce((t,x)=>t+Math.pow((x.res==='w'?1:0)-x.p,2),0)/n,Q=D.filter(x=>x.q>1),brierQ=Q.length?Q.reduce((t,x)=>t+Math.pow((x.res==='w'?1:0)-1/x.q,2),0)/Q.length:null,brierM=Q.length?Q.reduce((t,x)=>t+Math.pow((x.res==='w'?1:0)-x.p,2),0)/Q.length:null;
  return{n,w,hit,pm,roi,moe,z,brier,brierQ,brierM,pend:rows.filter(x=>!x.res).length};
}
function perfDraw(){
  const el=document.getElementById('perfRoot');if(!el)return;
  const rows=perfRows().map(([t,r])=>({t,s:perfStat(r)})).filter(x=>x.s.n||x.s.pend);
  if(!rows.length){el.innerHTML='';return}
  const chip=s=>s.n<20?'<span class="ch am">pocos datos</span>':s.z<-2?'<span class="ch bad">optimista</span>':(s.roi!=null&&s.roi>0)?'<span class="ch ok">va bien</span>':'<span class="ch am">regular</span>';
  el.innerHTML='<div class="card perf"><h2>Rendimiento general</h2><p class="status">Acierto real contra lo que prometía el modelo, y retorno por unidad con cuotas registradas. Con menos de 20 resueltos puede ser suerte.</p>'
   +rows.map(({t,s})=>s.n?`<div class="pf-r"><div><b>${t}</b><small>${s.w}/${s.n} acertados (${Math.round(s.hit*100)}% ±${Math.round(s.moe*100)}) · prometía ${Math.round(s.pm*100)}% · Brier ${s.brier.toFixed(3)}${s.brierQ!=null?` (cuota ${s.brierQ.toFixed(3)}${s.brierM>s.brierQ?' · el mercado predice mejor':''})`:''}${s.pend?' · '+s.pend+' pendientes':''}</small></div><div class="pf-v"><b class="${s.roi==null?'':s.roi>=0?'ok':'bad'}">${s.roi==null?'–':(s.roi>=0?'+':'')+Math.round(s.roi*100)+'%'}</b>${chip(s)}</div></div>`
     :`<div class="pf-r"><div><b>${t}</b><small>${s.pend} pendientes, sin resultados todavía</small></div></div>`).join('')+(()=>{const N=(LS('nbapicks',[])||[]).filter(k=>(k.res==='w'||k.res==='l')&&k.q>1&&k.p&&k.st!=='Partido');if(N.length<40)return '';
  const B=[['menos de 4%',-9,.04],['4% a 6%',.04,.06],['6% o más',.06,9]].map(([t,lo,hi])=>{const d=N.filter(k=>{const e=k.p*k.q-1;return e>=lo&&e<hi});const w=d.filter(k=>k.res==='w').length,roi=d.length?d.reduce((a,k)=>a+(k.res==='w'?k.q-1:-1),0)/d.length:0;return{t,n:d.length,w,roi}});
  return `<p class="status"><b>NBA por ventaja declarada</b> (tus props resueltos): ${B.map(b=>b.n?`${b.t}: ${b.w}/${b.n} (${b.roi>=0?'+':''}${Math.round(b.roi*100)}%)`:`${b.t}: sin picks`).join(' · ')}. Si los de más ventaja rinden mejor, sube la «ventaja mínima» en Ajustes → NBA.</p>`})()
  +(()=>{const clv=(arr)=>{const d=arr.filter(k=>k.q>1&&k.qc>1);if(!d.length)return null;const v=d.map(k=>1/k.qc-1/k.q);return{n:d.length,avg:v.reduce((a,b)=>a+b,0)/d.length,pos:v.filter(x=>x>0.0005).length}};
  const a=clv((LS('picks',[])||[]).filter(k=>!k.experimental)),b=clv(LS('nbapicks',[])||[]);
  const f=(t,c)=>c?`${t}: ${c.avg>=0?'+':''}${(c.avg*100).toFixed(1)} pts de probabilidad implícita (n=${c.n}, ${c.pos} con mejor precio que la última cuota vista)`:`${t}: aún sin datos`;
  return `<p class="status"><b>CLV aproximado</b> (tu cuota contra la última cuota vista antes del partido; positivo = conseguiste mejor precio). ${f('Fútbol',a)} · ${f('NBA',b)}. Con menos de 100 picks no concluyas nada.</p>`})()
  +(()=>{const N=LS('nbapicks',[])||[];return N.some(x=>['REB','PRA','3PM'].includes(x.st))?'<p class="status">Nota: los picks de NBA de rebotes, PRA y triples guardados antes de la v24 se calcularon con rebotes y triples en 0 (error de lectura de ESPN). Sus resultados no son fiables; los de puntos y asistencias no se vieron afectados.</p>':''})()+'</div>';
}
(function(){
  perfDraw();
  try{const f=switchRadarTab;switchRadarTab=function(t){const r=f.apply(this,arguments);if(t==='m')try{perfDraw()}catch{}return r}}catch{}
})();
