/* O jogo é grande: vem em pedaços comprimidos, 4 de cada vez, e fica guardado no navegador (a segunda vez abre na hora). BF_PACOTE = {base, arquivos:{nome:[[pedaco,tamanho],...]}} */
(()=>{const P=window.BF_PACOTE;if(!P)return;const F=window.fetch.bind(window),NOME='bf-pacote';
const todos=new Set(Object.values(P.arquivos).flat().map(x=>x[0]));let cofre=null;
const abre=(async()=>{try{cofre=await caches.open(NOME);for(const k of await cofre.keys())if(!todos.has(k.url.split('/').pop()))await cofre.delete(k)}catch{cofre=null}})();
async function pedaco(n,avisa){await abre;const u=P.base+n;let r=null;try{r=await cofre?.match(u)}catch{}
 if(!r){for(let k=0;;k++){try{r=await F(u,{cache:'no-store'});if(!r.ok)throw Error(n+' '+r.status);const b=await r.arrayBuffer();r=new Response(b);if(cofre)cofre.put(u,new Response(b)).catch(()=>{});break}catch(e){if(k>3)throw e;await new Promise(s=>setTimeout(s,800*(k+1)))}}}
 return new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())}
window.fetch=(a,b)=>{const n=String(a?.url||a).split('?')[0].split('/').pop(),L=P.arquivos[n];if(!L)return F(a,b);
 const prom=[];let i=0;const puxa=k=>{for(let j=k;j<Math.min(k+4,L.length);j++)prom[j]??=pedaco(L[j][0])};
 const s=new ReadableStream({async pull(c){if(i>=L.length)return c.close();puxa(i);try{const d=await prom[i];prom[i]=1;i++;for(let o=0;o<d.length;o+=1<<20)c.enqueue(d.subarray(o,o+(1<<20)))}catch(e){c.error(e)}}},{highWaterMark:1});
 return Promise.resolve(new Response(s,{status:200,headers:{'content-type':n.endsWith('.wasm')?'application/wasm':'application/octet-stream'}}))};
})();
/* Aba escondida: o jogo para de desenhar, então a página é que segura a sala e avisa quando o rival chega */
(()=>{const W=window.WebSocket;let titulo=document.title,pisca=0;const vivos=new Set();
const para=()=>{clearInterval(pisca);pisca=0;document.title=titulo};
window.WebSocket=class extends W{constructor(...a){super(...a);if(!String(a[0]).endsWith('/luta'))return;vivos.add(this);this.addEventListener('close',()=>vivos.delete(this));
 this.addEventListener('message',e=>{if(typeof e.data!='string'||!document.hidden||!e.data.includes('"dupla"')||pisca)return;let k=0;pisca=setInterval(()=>document.title=k++%2?titulo:'SEU RIVAL CHEGOU!',700);
  try{const x=new AudioContext();[0,.18].forEach((t,i)=>{const o=x.createOscillator(),g=x.createGain();o.frequency.value=i?880:660;g.gain.setValueAtTime(.12,x.currentTime+t);g.gain.exponentialRampToValueAtTime(.001,x.currentTime+t+.16);o.connect(g).connect(x.destination);o.start(x.currentTime+t);o.stop(x.currentTime+t+.17)})}catch{}})}};
document.addEventListener('visibilitychange',()=>{if(!document.hidden)para()});
setInterval(()=>{if(document.hidden)for(const w of vivos)if(w.readyState==1)w.send('{"t":"ping"}')},5000);
addEventListener('pagehide',()=>{for(const w of vivos)if(w.readyState==1){w.send('{"t":"sai"}');w.close()}});
})();
