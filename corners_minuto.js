/* ===== Córners: ¿en qué minuto del escaneo acierta o falla más el modelo? =====
   Módulo independiente (no toca corners.js): lee los picks y análisis guardados de córners y agrega una tarjeta en la pantalla del Modelo de córners.
   Agrupa por el minuto en que se escaneó el partido (live.elapsed) y compara acierto contra lo que prometía el modelo. */
(function(){
  const KP='radarpi_corners_picks_v1',KA='radarpi_corners_analyses_v1';
  const read=k=>{try{return JSON.parse(localStorage.getItem(k)||'[]')||[]}catch{return[]}};
  const min=p=>{const e=p&&p.live&&p.live.elapsed;return e==null||isNaN(+e)?null:+e};
  const BK=[['10–19',10,20],['20–29',20,30],['30–39',30,40],['40–49 · descanso',40,50],['50–59',50,60],['60–69',60,70],['70–79',70,80],['80+',80,200]];
  function cmStats(){
    const P=read(KP).filter(p=>p.mode==='live'&&min(p)!=null),A=read(KA).filter(a=>a.mode==='live'&&a.live&&a.live.elapsed!=null);
    return BK.map(([nm,lo,hi])=>{
      const rows=P.filter(p=>min(p)>=lo&&min(p)<hi),D=rows.filter(p=>p.res==='w'||p.res==='l'),w=D.filter(p=>p.res==='w').length,n=D.length,
        pm=n?D.reduce((t,p)=>t+(+p.prob||0),0)/n:0,roi=n?D.reduce((t,p)=>t+(p.res==='w'?(+p.odd-1):-1),0)/n:0,z=n?(w/n-pm)/Math.sqrt(Math.max(pm*(1-pm),1e-4)/n):0,
        side=s=>{const d=D.filter(p=>p.side===s);return{n:d.length,w:d.filter(p=>p.res==='w').length}},
        an=A.filter(a=>+a.live.elapsed>=lo&&+a.live.elapsed<hi);
      return{nm,n,w,pm,roi,z,nulls:rows.length-n,over:side('over'),under:side('under'),an:an.length,withPick:an.filter(a=>a.best).length};
    });
  }
  function cmHtml(){
    const S=cmStats(),tot=S.reduce((t,s)=>t+s.n,0);
    if(!tot&&!S.some(s=>s.an))return '';
    const ok=S.filter(s=>s.n>=6),df=s=>s.w/s.n-s.pm,best=ok.slice().sort((a,b)=>df(b)-df(a))[0],worst=ok.slice().sort((a,b)=>df(a)-df(b))[0];
    const chip=s=>s.n<6?'<span class="ch am">poca muestra</span>':s.z>=1?'<span class="ch ok">★ acierta más de lo prometido</span>':(s.w/s.n-s.pm)>=.06?'<span class="ch ok">★ por encima (provisional)</span>':(s.z<=-1||(s.w/s.n-s.pm)<=-.12)?'<span class="ch bad">⚠ falla más de lo prometido</span>':'<span class="ch am">como lo prometido</span>';
    const rows=S.filter(s=>s.n||s.an).map(s=>`<div class="pf-r"><div><b>Minuto ${s.nm}</b><small>${s.n?`${s.w}/${s.n} acertados (${Math.round(100*s.w/s.n)}%) · prometía ${Math.round(s.pm*100)}% · Más ${s.over.w}/${s.over.n} · Menos ${s.under.w}/${s.under.n}${s.nulls?` · ${s.nulls} nulos`:''}`:'sin picks resueltos'} · ${s.an} análisis, ${s.withPick} con pick</small></div><div class="pf-v">${s.n?`<b class="${s.roi>=0?'ok':'bad'}">${s.roi>=0?'+':''}${Math.round(s.roi*100)}%</b>`:''}${chip(s)}</div></div>`).join('');
    const msg=best&&df(best)>=.06?`Mejor ventana hasta ahora: <b>minuto ${best.nm}</b> (${best.w}/${best.n}, ${Math.round(100*best.w/best.n)}% contra ${Math.round(best.pm*100)}% prometido).`:'Todavía no hay una ventana de minutos claramente mejor.';
    const warn=worst&&df(worst)<=-.12?` Peor ventana: <b>minuto ${worst.nm}</b> (${worst.w}/${worst.n}, ${Math.round(100*worst.w/worst.n)}% contra ${Math.round(worst.pm*100)}%).`:'';
    return `<div class="card perf" id="cn-min-card"><h2>Acierto según el minuto del escaneo</h2><p class="status">${msg}${warn} Cuenta solo picks de córners en vivo resueltos (los nulos no cuentan). Una ventana se marca con 6 o más picks; con menos de 20 en total puede ser suerte.</p>${rows}</div>`;
  }
  function inject(){
    const root=document.getElementById('corners-root');if(!root)return;
    const old=document.getElementById('cn-min-card'),anchor=root.querySelector('#cn-res')||root.querySelector('#cn-exp');
    if(!anchor){if(old)old.remove();return}
    const html=cmHtml();if(!html){if(old)old.remove();return}
    const host=anchor.parentElement;if(!host)return;
    if(old&&old.previousElementSibling===host)return;
    if(old)old.remove();host.insertAdjacentHTML('afterend',html);
  }
  let t=null;const sched=()=>{clearTimeout(t);t=setTimeout(()=>{try{inject()}catch{}},250)};
  document.addEventListener('DOMContentLoaded',()=>{});
  const root=document.getElementById('corners-root');
  if(root)new MutationObserver(sched).observe(root,{childList:true,subtree:true});
  sched();
  window.cmStats=cmStats;
})();
