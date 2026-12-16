/* ===== Probar IA: revisa qué llaves de IA funcionan (Groq, OpenRouter, Gemini, Brave Search) ===== */
(function(){
  const $=s=>document.querySelector(s);
  async function call(url,opt){const ac=new AbortController(),t=setTimeout(()=>ac.abort(),9000);try{const r=await fetch(url,Object.assign({signal:ac.signal},opt||{}));let j=null;try{j=await r.json()}catch{}return{r,j}}finally{clearTimeout(t)}}
  const why=(r)=>r.status===401||r.status===403?'llave rechazada o sin permiso':r.status===429?'límite alcanzado por ahora (la llave sí funciona)':'respuesta '+r.status;
  async function run(){
    const out=$('#aiTestMsg'),btn=$('#aiTest');if(!out)return;btn.disabled=true;out.innerHTML='Probando…';
    const v=id=>(($(id)||{}).value||'').trim(),L=[];
    const add=(ok,t)=>L.push(`<p class="mr-s">${ok===true?'✓':ok===false?'✗':'–'} ${t}</p>`);
    const tests=[
      ['Groq','#k-gq',async k=>{const{r,j}=await call('https://api.groq.com/openai/v1/models',{headers:{Authorization:'Bearer '+k}});return r.ok?[true,`responde (${(j&&j.data||[]).length} modelos). Gratis: ~30 peticiones/min y ~1,000/día por modelo.`]:[false,why(r)]}],
      ['OpenRouter','#k-or',async k=>{const{r,j}=await call('https://openrouter.ai/api/v1/auth/key',{headers:{Authorization:'Bearer '+k}});const d=j&&j.data;return r.ok?[true,`responde${d&&d.is_free_tier!=null?(d.is_free_tier?' · cuenta gratis (≈50 peticiones/día en modelos :free)':' · cuenta con créditos'):''}.`]:[false,why(r)]}],
      ['Gemini','#k-gm',async k=>{const{r,j}=await call('https://generativelanguage.googleapis.com/v1beta/models?key='+encodeURIComponent(k));return r.ok?[true,`responde (${(j&&j.models||[]).length} modelos). Ojo: sin facturación activa, Google no da búsqueda web (grounding) en la capa gratis; el análisis con noticias puede fallar.`]:[false,why(r)]}],
      ['Brave Search','#k-br',async k=>{const{r}=await call('https://api.search.brave.com/res/v1/news/search?q=nba&count=1',{headers:{Accept:'application/json','X-Subscription-Token':k}});return r.ok?[true,'responde (noticias disponibles).']:[false,why(r)]}]
    ];
    for(const [name,id,fn] of tests){
      const k=v(id);if(!k){add(null,`${name}: sin llave.`);continue}
      try{const[ok,t]=await fn(k);add(ok,`${name}: ${t}`)}
      catch(e){add(false,`${name}: no se pudo conectar (${e&&e.name==='AbortError'?'tardó más de 9 s':'red o bloqueo del navegador'}).`)}
    }
    const any=['#k-gq','#k-or','#k-gm'].some(id=>v(id));
    L.push(`<p class="status">${any?'La IA solo explica y revisa noticias de última hora: no cambia las probabilidades del modelo.':'Sin llave de IA no hay análisis con noticias. Lo más fácil y gratis: una llave de Groq (console.groq.com).'}</p>`);
    out.innerHTML=L.join('');btn.disabled=false;
  }
  const brk=document.getElementById('k-br');
  if(brk){const lab=brk.closest('label')||brk.parentElement;lab.insertAdjacentHTML('afterend','<button class="btn s" id="aiTest" type="button">Probar IA (llaves escritas arriba)</button><div id="aiTestMsg"></div>');document.getElementById('aiTest').addEventListener('click',run)}
})();
