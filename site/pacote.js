/* O jogo é grande: vem em pedaços comprimidos, 4 de cada vez, e fica guardado no navegador (a segunda vez abre na hora). BF_PACOTE = {base, arquivos:{nome:[[pedaco,tamanho],...]}} */
(()=>{const P=window.BF_PACOTE;if(!P)return;const F=window.fetch.bind(window),NOME='bf-pacote';
const GR=P.grupos||{};const todos=new Set([...Object.values(P.arquivos),...Object.values(GR)].flat().map(x=>x[0]));let cofre=null;
/* disco cheio ou navegador lento para guardar: nao espera mais de 3 s, segue sem guardar */
const espera=(p,ms)=>Promise.race([p,new Promise(r=>setTimeout(()=>r(null),ms))]);
const abre=espera((async()=>{try{if(location.search.includes('semcofre'))return;cofre=await caches.open(NOME);for(const k of await cofre.keys())if(!todos.has(k.url.split('/').pop()))await cofre.delete(k)}catch{cofre=null}})(),3000);
/* VOO: pedaco que ja esta baixando (ninguem baixa duas vezes); CEDO: o jogo, ja baixando antes do clique */
const VOO={},OUVE={},CEDO={};
async function pedaco(n,_,avisa){await abre;if(VOO[n]){OUVE[n]=avisa;await VOO[n];delete OUVE[n]}const u=P.base+n;let r=null;try{r=cofre?await espera(cofre.match(u),3000):null}catch{}
 if(!r){for(let k=0;;k++){try{r=await F(u,{cache:'no-store'});if(!r.ok)throw Error(n+' '+r.status);let b;if(avisa&&r.body){const T=+r.headers.get('content-length')||0,L=[];let c=0;for(const l=r.body.getReader();;){const {done,value}=await l.read();if(done)break;L.push(value);c+=value.length;if(T)avisa(c/T)}b=await new Blob(L).arrayBuffer()}else b=await r.arrayBuffer();r=new Response(b);if(cofre)cofre.put(u,new Response(b)).catch(()=>{});break}catch(e){if(k>3)throw e;await new Promise(s=>setTimeout(s,800*(k+1)))}}}
 return new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())}
/* cada lutador e cada lugar: baixa so quando alguem escolhe. bfPega(nome) poe na frente; bfQuanto = 0 a 1; bfPronto1 = 1 quando o jogo ja pode abrir */
const EST={},FILA=[];let ocup=0;
const pesa=n=>GR[n].reduce((s,x)=>s+x[1],0);
async function traz(n){const e=EST[n];try{const t=pesa(n),b=new Uint8Array(t);let o=0;const Q=GR[n].map(()=>0),soma=()=>e.q=Math.min(.99,GR[n].reduce((s,x,i)=>s+x[1]*Q[i],0)/t);await Promise.all(GR[n].map(([h,k],i)=>{const o0=o;o+=k;return pedaco(h,null,r=>{Q[i]=r;soma()}).then(d=>{b.set(d,o0);Q[i]=1;soma()})}));
 while(!window.bfMotor?.rtenv)await new Promise(r=>setTimeout(r,100));bfMotor.copyToFS('/tmp/bf_'+n+'.pck',b.buffer);e.q=1;e.ok=1}catch(x){console.error('pacote',n,x);e.erro=(e.erro||0)+1;if(e.erro<6)setTimeout(()=>{FILA.unshift(n);anda()},1500*e.erro)}}
async function guarda(n){await Promise.all(GR[n].map(([h])=>VOO[h]??=(async()=>{try{if(await cofre.match(P.base+h))return;const r=await F(P.base+h,{cache:'no-store'});if(!r.ok)return;const T=+r.headers.get('content-length')||0,L=[];let c=0;for(const l=r.body.getReader();;){const {done,value}=await l.read();if(done)break;L.push(value);c+=value.length;if(T)OUVE[h]?.(c/T)}await cofre.put(P.base+h,new Response(new Blob(L)))}catch{}finally{delete VOO[h]}})()))}
/* a pagina abriu: ja vai baixando o jogo e a primeira luta, antes de qualquer clique */
window.bfCedo=async l=>{if(navigator.connection?.saveData)return;const L=Object.values(P.arquivos).flat();let i=0;await Promise.all([0,1,2,3].map(async()=>{while(i<L.length){const h=L[i++][0];try{await(CEDO[h]??=pedaco(h))}catch{delete CEDO[h]}}}));window.bfAdianta(l)};
function anda(){while(ocup<2&&FILA.length){const n=FILA.shift();ocup++;traz(n).finally(()=>{ocup--;anda()})}}
window.bfPega=n=>{window.bfMat?.pede(n);if(!GR[n]||EST[n]&&!FILA.includes(n))return;const i=FILA.indexOf(n);if(i>=0)FILA.splice(i,1);EST[n]??={q:0};FILA.unshift(n);anda()};
window.bfQuanto=n=>EST[n]?.q||0;window.bfPronto1=n=>EST[n]?.ok?1:0;
/* depois que o menu abriu, com a internet parada: deixa guardado no navegador o que quase toda luta usa */
window.bfAdianta=async l=>{await abre;for(const n of l){while(ocup||FILA.length)await new Promise(r=>setTimeout(r,500));if(GR[n]&&!EST[n]&&cofre)await guarda(n)}};
window.fetch=(a,b)=>{const n=String(a?.url||a).split('?')[0].split('/').pop(),L=P.arquivos[n];if(!L)return F(a,b);
 const prom=[];let i=0;const puxa=k=>{for(let j=k;j<Math.min(k+4,L.length);j++)if(!prom[j]){const h=L[j][0];prom[j]=CEDO[h]?CEDO[h].catch(()=>pedaco(h)):pedaco(h);delete CEDO[h]}};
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
