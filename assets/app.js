"use strict";
(() => {
 const config=window.BLOG_CONFIG;
 const $=id=>document.getElementById(id);
 const catalog=$("catalog"), search=$("search"), category=$("category"), empty=$("empty");
 const typeLabels={projeto:"Projeto",artigo:"Artigo",arquitetura:"Arquitetura"};
 let entries=[...config.publicacoes], activeType="todos";
 const normalized=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
 function element(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}
 function safeUrl(value){try{let u=new URL(value);return u.protocol==="https:"?u.href:null}catch{return null}}
 function link(url,text,cls){const a=element("a",cls,text);const valid=safeUrl(url);if(valid){a.href=valid;a.target="_blank";a.rel="noopener noreferrer"}return a;}

 // Capas dos projetos públicos: prioriza a primeira imagem editorial do README.
 const repositoryMeta=new Map(), coverPromises=new Map(), coverJobs=new WeakMap();
 const coverQueue=[];let activeCoverRequests=0;
 const coverObserver=typeof IntersectionObserver==="function"?new IntersectionObserver(items=>{
   for(const item of items)if(item.isIntersecting){coverObserver.unobserve(item.target);const job=coverJobs.get(item.target);if(job)job();}
 },{rootMargin:"180px"}):null;
 function queueCover(task){
   return new Promise((resolve,reject)=>{
     coverQueue.push(()=>{activeCoverRequests++;Promise.resolve().then(task).then(resolve,reject).finally(()=>{activeCoverRequests--;runCoverQueue();});});runCoverQueue();
   });
 }
 function runCoverQueue(){while(activeCoverRequests<4&&coverQueue.length)coverQueue.shift()();}
 function unescapeImage(value){
   return String(value||"").replace(/&amp;/gi,"&").replace(/&quot;/gi,'"').replace(/&#39;|&apos;/gi,"'").replace(/&lt;/gi,"<").replace(/&gt;/gi,">").replace(/\\([\\()[\]<> ])/g,"$1").trim();
 }
 function isBadge(src,alt,html){
   const value=(src+" "+(alt||"")).toLowerCase();
   if(/shields\.io|badgen\.net|badge\.fury\.io|github-readme-stats|github-readme-streak|streak-stats|komarev\.com|skillicons\.dev|simpleicons\.org|devicon|readme-typing-svg|github-profile-trophy|\/badge(?:s)?[/.?]|\/actions\/workflows\/[^ ]+\/badge\.svg|img\.shields|\/social\/followers/.test(value))return true;
   if(/\b(?:badge|badges|shields|build status|workflow status|github stats|top languages|profile views|visitor count|license badge)\b/i.test(alt||""))return true;
   const small=html&&html.match(/\b(?:height\s*=\s*["']?(\d+)|width\s*=\s*["']?(\d+))/i);
   return !!(small&&((small[1]&&Number(small[1])<=32)||(small[2]&&Number(small[2])<=64)));
 }
 function readmeImages(markdown){
   // Preserva a ordem de imagens Markdown, HTML e referências; ignora exemplos em código e comentários.
   const text=markdown.replace(/<!--[\s\S]*?-->/g,"").replace(/^[ \t]{0,3}(\x60{3,}|~{3,})[^\n]*\n[\s\S]*?^[ \t]{0,3}\1[ \t]*(?:\n|$)/gm,"").replace(/\x60+[^\n\x60]+\x60+/g,"");
   const refs=new Map();
   for(const m of text.matchAll(/^[ \t]{0,3}\[([^\]\n]+)\]:[ \t]*(?:<([^>\n]+)>|([^\s]+))/gm))refs.set(m[1].trim().toLowerCase(),m[2]||m[3]);
   const result=[];
   const pattern=/<img\b[^>]*>|!\[([^\]\n]*)\]\(\s*(?:<([^>\n]+)>|((?:\\.|[^\s()\\]|\([^()\n]*\))+))(?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?\s*\)|!\[([^\]\n]*)\](?:\[([^\]\n]*)\])?/gi;
   const attr=(tag,name)=>{const m=tag.match(new RegExp("\\s"+name+"\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s>]+))","i"));return m&&(m[1]??m[2]??m[3]);};
   for(const m of text.matchAll(pattern)){
     let src,alt,html;
     if(m[0].startsWith("<")){html=m[0];src=attr(html,"src");alt=attr(html,"alt");}
     else if(m[2]||m[3]){src=m[2]||m[3];alt=m[1];}
     else{alt=m[4];src=refs.get((m[5]||m[4]||"").trim().toLowerCase());}
     src=unescapeImage(src);if(!src||isBadge(src,alt,html))continue;
     result.push({src,alt:unescapeImage(alt)});
   }
   return result;
 }
 function readmeRoot(repo){
   return "https://raw.githubusercontent.com/"+encodeURIComponent(config.usuarioGithub)+"/"+encodeURIComponent(repo.name)+"/"+encodeURIComponent(repo.default_branch||"main")+"/";
 }
 function resolveReadmeImage(src,repo,path){
   try{
     const root=readmeRoot(repo);
     const raw=src.startsWith("//")?"https:"+src:src.startsWith("/")?root+src.replace(/^\/+/,""):src;
     const url=new URL(raw,root+path);
     if(url.protocol!=="https:"||url.username||url.password)return null;
     if(url.hostname==="github.com"&&/^\/[^/]+\/[^/]+\/(?:blob|raw)\//.test(url.pathname)){
       url.hostname="raw.githubusercontent.com";url.pathname=url.pathname.replace(/^(\/[^/]+\/[^/]+)\/(?:blob|raw)\//,"$1/");
       url.searchParams.delete("raw");
     }
     return url.href;
   }catch{return null}
 }
 async function fetchReadme(repo){
   // O caminho mais comum usa o serviço de arquivos raw, sem gastar uma chamada REST por projeto.
   const direct=await fetch(readmeRoot(repo)+"README.md",{signal:AbortSignal.timeout(7000)});
   if(direct.ok)return {text:await direct.text(),path:"README.md"};
   if(direct.status!==404)throw new Error("README indisponível");
   // A API encontra os READMEs não padronizados (nome/local alternativo).
   const response=await fetch("https://api.github.com/repos/"+encodeURIComponent(config.usuarioGithub)+"/"+encodeURIComponent(repo.name)+"/readme",{headers:{"Accept":"application/vnd.github+json"},signal:AbortSignal.timeout(7000)});
   if(response.status===404)return null;
   if(!response.ok)throw new Error("README indisponível");
   const data=await response.json();
   if(typeof data.path!=="string"||data.encoding!=="base64"||typeof data.content!=="string")return null;
   const bytes=Uint8Array.from(atob(data.content.replace(/\s/g,"")),c=>c.charCodeAt(0));
   return {text:new TextDecoder().decode(bytes),path:data.path};
 }
 function getReadmeCovers(repo){
   const cacheKey="inhesta:readme-cover:v1:"+config.usuarioGithub+"/"+repo.name+":"+(repo.default_branch||"main")+":"+(repo.pushed_at||"");
   if(coverPromises.has(cacheKey))return coverPromises.get(cacheKey);
   const promise=queueCover(async()=>{
     try{const cached=JSON.parse(localStorage.getItem(cacheKey));if(cached&&Date.now()<cached.expires&&Array.isArray(cached.images))return cached.images;}catch{}
     const readme=await fetchReadme(repo);
     const images=readme?readmeImages(readme.text).map(image=>({url:resolveReadmeImage(image.src,repo,readme.path),alt:image.alt})).filter(image=>image.url).slice(0,8):[];
     try{localStorage.setItem(cacheKey,JSON.stringify({expires:Date.now()+(images.length?24:2)*3600000,images}));}catch{}
     return images;
   }).catch(()=>[]);
   coverPromises.set(cacheKey,promise);return promise;
 }
 function useReadmeCover(cover,p){
   const repo=p.tipo==="projeto"&&p.repositorio&&repositoryMeta.get(p.repositorio.toLowerCase());
   if(!repo)return;
   const job=()=>getReadmeCovers(repo).then(images=>{
     const tryImage=index=>{
       if(!cover.isConnected||index>=images.length)return;
       const candidate=images[index],url=safeUrl(candidate.url);
       if(!url){tryImage(index+1);return;}
       const img=element("img");img.alt=candidate.alt||p.titulo;img.width=450;img.height=220;img.decoding="async";img.referrerPolicy="no-referrer";
       // Só troca a capa existente após a imagem carregar, preservando o fallback caso falhe.
       img.addEventListener("load",()=>{if(cover.isConnected&&cover.firstElementChild)cover.firstElementChild.replaceWith(img);},{once:true});
       img.addEventListener("error",()=>tryImage(index+1),{once:true});
       img.src=url;
     };
     tryImage(0);
   });
   if(coverObserver){coverJobs.set(cover,job);coverObserver.observe(cover);}
   else job();
 }

 function makeCard(p){
   const article=element("article","card");
   const cover=element("div","cover");
   if(p.capa && /^assets\/[\w.-]+\.(webp|png|jpg|jpeg)$/i.test(p.capa)){
     const img=element("img");img.src=p.capa;img.alt=p.alt||"";img.loading="lazy";img.width=450;img.height=220;cover.append(img);
   }else if(p.visual==="regions"){
     const graphic=element("div","cover-graphic");graphic.setAttribute("role","img");graphic.setAttribute("aria-label","Replicação bidirecional entre us-east-1 e sa-east-1");
     const regions=element("div","regions");regions.append(element("span","","us-east-1"),element("span","region-arrow","⇄"),element("span","","sa-east-1"));graphic.append(regions,element("small","graphic-caption","Active–active"));cover.append(graphic);
   }else{
     const graphic=element("div","cover-graphic repo-graphic");graphic.append(element("small","graphic-caption","Amazon Web Services"),element("strong","",p.categoria));cover.append(graphic);
   }
   cover.append(element("span","cover-label",typeLabels[p.tipo]||"Projeto"));
   const content=element("div","card-content");
   const h=element("h3");h.append(link(p.url,p.titulo));
   content.append(element("div","card-category",p.categoria),h,element("p","description",p.descricao));
   const tags=element("div","tags");(p.tags||[]).slice(0,4).forEach(t=>tags.append(element("span","",t)));
   const foot=element("div","card-footer");foot.append(element("span","",p.origem||"GitHub"),link(p.url,p.tipo==="artigo"?"Ler artigo ↗":p.tipo==="arquitetura"?"Ver detalhes ↗":"Ver projeto ↗"));
   content.append(tags,foot);article.append(cover,content);useReadmeCover(cover,p);return article;
 }
 function fillCategories(){
   const old=category.value;category.replaceChildren(new Option("Todas as categorias","todos"));[...new Set(entries.map(p=>p.categoria))].sort((a,b)=>a.localeCompare(b)).forEach(c=>category.add(new Option(c,c)));if([...category.options].some(o=>o.value===old))category.value=old;
 }
 function render(){
   const q=normalized(search.value.trim()), cat=category.value;
   const found=entries.filter(p=>(activeType==="todos"||activeType===p.tipo)&&(cat==="todos"||cat===p.categoria)&&(!q||normalized([p.titulo,p.descricao,p.categoria,...(p.tags||[])].join(" ")).includes(q)));
   if(coverObserver)coverObserver.disconnect();
   catalog.replaceChildren(...found.map(makeCard));empty.hidden=!!found.length;
   $("result-count").textContent=found.length+(found.length===1?" publicação":" publicações");
   document.querySelectorAll(".tab").forEach(b=>{const selected=b.dataset.type===activeType;b.classList.toggle("active",selected);b.setAttribute("aria-pressed",String(selected))});
   document.querySelectorAll(".nav-link[data-view]").forEach(a=>{const selected=a.dataset.view===activeType;a.classList.toggle("current",selected);if(selected)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current")});
 }
 function setType(t){activeType=t;category.value="todos";search.value="";render();}
 function applyHash(){
   if(location.hash==="#projetos"){setType("projeto");$("publicacoes").scrollIntoView();}
   else if(location.hash==="#artigos"){setType("artigo");$("publicacoes").scrollIntoView();}
   else if(location.hash==="#inicio")setType("todos");
 }
 document.querySelectorAll(".tab").forEach(b=>b.addEventListener("click",()=>setType(b.dataset.type)));
 search.addEventListener("input",render);category.addEventListener("change",render);
 $("clear-filters").addEventListener("click",()=>setType("todos"));
 const toggle=$("menu-toggle"),nav=$("main-nav");toggle.addEventListener("click",()=>{const open=nav.classList.toggle("open");toggle.setAttribute("aria-expanded",String(open))});
 nav.querySelectorAll("a").forEach(a=>a.addEventListener("click",()=>{nav.classList.remove("open");toggle.setAttribute("aria-expanded","false");if(a.dataset.view){setType(a.dataset.view);if(a.dataset.view!=="todos")$("publicacoes").scrollIntoView();}}));
 window.addEventListener("hashchange",applyHash);
 $("year").textContent=new Date().getFullYear();
 const matches=[
  ["Databases",/dynamodb|rds|aurora|elasticache|redshift|neptune/],
  ["Serverless",/lambda|serverless|step.functions|eventbridge|api.gateway|sns|sqs/],
  ["Containers",/fargate|\becs\b|\beks\b|ecr|elastic.beanstalk|kubernetes/],
  ["Networking",/route.53|route53|vpc|transit.gateway|cloudfront|\balb\b|\bnlb\b|direct.connect|vpn/],
  ["Storage",/\bs3\b|glacier|storage.gateway|aws.backup|transfer.family|efs|ebs/],
  ["Security",/waf|cognito|iam|kms|guardduty|secrets.manager|parameter.store|systems.manager/],
  ["DevOps",/terraform|cloudformation|codepipeline|codebuild|codedeploy|cdk|infra.as.code/],
  ["Observabilidade",/cloudwatch|cloudtrail|x.ray|observab/],
  ["Inteligência Artificial",/bedrock|sagemaker|\baws.ai\b/],
  ["Compute",/\bec2\b|auto.scaling|lightsail/]
 ];
 function formatName(name){return name.replace(/[-_]+/g," ")}
 function getCategory(s){const val=normalized(s.replace(/[-_]/g," "));return matches.find(([,re])=>re.test(val))?.[0]||"Cloud AWS";}
 function toPublication(repo){
   const corpus=[repo.name,repo.description,...(repo.topics||[])].join(" ");
   const isAWS=/\baws\b|amazon|cloudformation|cloudfront|dynamodb|fargate|serverless|route.?53|lambda|bedrock|awsbackup/i.test(corpus)||matches.slice(0,7).some(([c,re])=>c!=="DevOps"&&re.test(normalized(corpus.replace(/[-_]/g," "))))||config.incluirRepositorios.some(n=>n.toLowerCase()===repo.name.toLowerCase());
   if(repo.private!==false||repo.fork||repo.archived||!isAWS||!safeUrl(repo.html_url)||repo.name===config.usuarioGithub||repo.name.endsWith(".github.io"))return null;
   return {id:"repo-"+repo.id,tipo:"projeto",categoria:getCategory(corpus),titulo:formatName(repo.name),descricao:repo.description||"Explore o código, a documentação e os detalhes deste projeto no GitHub.",tags:(repo.topics||[]).slice(0,3),url:repo.html_url,repositorio:repo.name,origem:"GitHub"};
 }
 async function sync(){
   if(!config.sincronizarRepositorios||location.protocol==="file:"){$("sync-status").textContent="Catálogo local";return}
   $("sync-status").textContent="Consultando GitHub…";
   try{
     const aggregate=[];
     for(let page=1;page<=10;page++){
       const url="https://api.github.com/users/"+encodeURIComponent(config.usuarioGithub)+"/repos?type=owner&sort=updated&direction=desc&per_page=100&page="+page;
       const res=await fetch(url,{headers:{"Accept":"application/vnd.github+json"},signal:AbortSignal.timeout(7000)});
       if(!res.ok)throw new Error("HTTP "+res.status);
       const data=await res.json();if(!Array.isArray(data))throw new Error("Resposta inesperada");aggregate.push(...data);if(data.length<100)break;
     }
     for(const repo of aggregate)if(repo.private===false&&!repo.archived&&typeof repo.name==="string")repositoryMeta.set(repo.name.toLowerCase(),repo);
     const existing=new Set(entries.filter(p=>p.repositorio).map(p=>p.repositorio.toLowerCase()));
     const extra=aggregate.map(toPublication).filter(p=>p&&!existing.has(p.repositorio.toLowerCase()));entries=[...config.publicacoes,...extra];
     fillCategories();render();$("sync-status").textContent="GitHub sincronizado";
   }catch(err){$("sync-status").textContent="Catálogo local · GitHub indisponível";}
 }
 fillCategories();render();applyHash();sync();
})();
