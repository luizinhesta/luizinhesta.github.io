"use strict";
(() => {
 const config=window.BLOG_CONFIG;
 const $=id=>document.getElementById(id);
 const catalog=$("catalog"), search=$("search"), category=$("category"), empty=$("empty");
 let entries=[], activeType="todos", currentPage=1, publicProjects=[], documentEntries=[], discoveryPending=false;
 const PAGE_SIZE=9;
 const categoryNames=["Cloud AWS","Containers","Databases","DevOps","Inteligência Artificial","Networking","Observabilidade","Security","Serverless","Storage","Compute"];
 const categoriesOf=p=>p.categorias||[p.categoria];
 function applyManualCategories(manifest){
   // Até a criação da primeira lista, conserva a classificação anterior.
   // Após isso, somente a seleção manual determina a categoria.
   const mapped=manifest?.categories||{};
   for(const project of publicProjects){
     const names=Array.isArray(mapped[project.repositorio])?mapped[project.repositorio].filter(n=>categoryNames.includes(n)):[];
     project.categorias=names.length?[...new Set(names)]:["Sem categoria"];
     project.categoria=project.categorias.join(" · ");
   }
 }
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

 // Extrai o título e o primeiro parágrafo de apresentação sem interpretar HTML do README.
 function readmeText(markdown){
   const clean=markdown
     .replace(/^---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/,"")
     .replace(/<!--[\s\S]*?-->/g,"")
     .replace(/^[ \t]{0,3}(\x60{3,}|~{3,})[^\n]*\n[\s\S]*?^[ \t]{0,3}\1[ \t]*(?:\n|$)/gm,"\n")
     .replace(/<(script|style|table|details|picture|svg|pre)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,"\n");
   function plain(value){
     const s=String(value||"")
       .replace(/<img\b[^>]*>/gi,"")
       .replace(/!\[[^\]\n]*\]\(\s*(?:<[^>\n]+>|(?:\\.|[^\s()\\]|\([^()\n]*\))+)(?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?\s*\)/g,"")
       .replace(/!\[[^\]\n]*\](?:\[[^\]\n]*\])?/g,"")
       .replace(/\[([^\]\n]*)\]\((?:<[^>\n]+>|(?:[^()\n]|\([^()\n]*\))*)\)/g,"$1")
       .replace(/\[([^\]\n]+)\]\[[^\]\n]*\]/g,"$1")
       .replace(/<br\s*\/?>/gi," ")
       .replace(/<[^>]+>/g," ")
       .replace(/\*\*|__|~~|\x60/g,"")
       .replace(/(^|\s)[*_]([^\n]+?)[*_](?=\s|[.,;:!?]|$)/g,"$1$2");
     return unescapeImage(s).replace(/&nbsp;|&#160;/gi," ").replace(/\s+/g," ").trim();
   }
   const headings=[];
   for(const m of clean.matchAll(/^[ \t]{0,3}(#{1,6})[ \t]+(.+?)[ \t]*#*[ \t]*$/gm)){
     headings.push({level:m[1].length,title:plain(m[2]),index:m.index,end:m.index+m[0].length});
   }
   for(const m of clean.matchAll(/^[ \t]{0,3}([^\n#<][^\n]*)\r?\n[ \t]{0,3}(={2,}|-{2,})[ \t]*$/gm)){
     if(!/^[ \t]*[-*_|>]/.test(m[1]))headings.push({level:m[2][0]==="="?1:2,title:plain(m[1]),index:m.index,end:m.index+m[0].length});
   }
   for(const m of clean.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1\s*>/gi)){
     headings.push({level:Number(m[1]),title:plain(m[2]),index:m.index,end:m.index+m[0].length});
   }
   headings.sort((a,b)=>a.index-b.index);
   const heading=headings.find(h=>h.level===1&&h.title)||headings.find(h=>h.title);
   let body=clean.slice(heading?heading.end:0)
     .replace(/<h[1-6]\b[^>]*>[\s\S]*?<\/h[1-6]\s*>/gi,"\n\n")
     .replace(/<\/?(?:p|div|section|blockquote)\b[^>]*>/gi,"\n\n");
   const paragraphs=[];
   let lines=[];
   const flush=()=>{const value=plain(lines.join(" "));if(value)paragraphs.push(value);lines=[];};
   for(const line of body.split(/\r?\n/)){
     if(!line.trim()||/^[ \t]{0,3}(?:#{1,6}\s|[-*_]{3,}\s*$|[=-]{2,}\s*$|\[[^\]]+\]:|(?:[-+*]|\d+[.)])\s|[|]|!\[[^\]]*\]\s*$|<img\b)/i.test(line)){flush();continue;}
     if(/^[ \t]{0,3}<[^>]+>[ \t]*$/.test(line)){flush();continue;}
     lines.push(line.replace(/^[ \t]*>[ \t]?/,""));
   }
   flush();
   const summary=paragraphs.find(p=>p.length>=16&&p.split(/\s+/).length>=3&&!/^(?:https?:\/\/|sumário\b|table of contents\b|índice\b|contents\b)/i.test(p))||"";
   const limit=(s,n)=>s.length>n?s.slice(0,n-1).replace(/\s+\S*$/,"").trimEnd()+"…":s;
   return {title:limit(heading?.title||"",220),summary:limit(summary,360)};
 }


 function blogUrl(repo,path){
   const branch=(repo.default_branch||"main").split("/").map(encodeURIComponent).join("/");
   return "https://github.com/"+encodeURIComponent(config.usuarioGithub)+"/"+encodeURIComponent(repo.name)+"/blob/"+branch+"/"+path.split("/").map(encodeURIComponent).join("/");
 }
 function safePath(path){return typeof path==="string"&&path.length<300&&!path.startsWith("/")&&path.split("/").every(p=>p&&p!=="."&&p!=="..")&&/\.md$/i.test(path);}
 function readmeInfo(repo,readme){
   const images=readme?readmeImages(readme.text).map(image=>({url:resolveReadmeImage(image.src,repo,readme.path),alt:image.alt})).filter(image=>image.url).slice(0,8):[];
   return {...(readme?readmeText(readme.text):{title:"",summary:""}),path:readme?.path||"",images};
 }
 async function fetchDoc(repo,path){
   if(!safePath(path))return null;
   const res=await fetch(readmeRoot(repo)+path.split("/").map(encodeURIComponent).join("/"),{signal:AbortSignal.timeout(7000)});
   if(!res.ok)return null;
   return {text:await res.text(),path};
 }
 function getDetails(repo,path){
   const ready=repo.preparedDetails?.[path||repo.docPaths?.readme||""];
   if(ready&&Array.isArray(ready.images)&&typeof ready.title==="string")return Promise.resolve(ready);
   const key="inhesta:document:v4:"+config.usuarioGithub+"/"+repo.name+":"+(repo.default_branch||"main")+":"+(path||"README");
   const revision=repo.pushed_at||"";
   const promiseKey=key+":"+revision;
   if(coverPromises.has(promiseKey))return coverPromises.get(promiseKey);
   const promise=queueCover(async()=>{
     try{const cached=JSON.parse(localStorage.getItem(key));if(cached?.revision===revision&&Date.now()<cached.expires&&Array.isArray(cached.images)&&typeof cached.title==="string")return cached;}catch{}
     const result=path?await fetchDoc(repo,path):await fetchReadme(repo);
     const info=readmeInfo(repo,result);
     try{localStorage.setItem(key,JSON.stringify({...info,revision,expires:Date.now()+(info.path?24:2)*3600000}));}catch{}
     return info;
   }).catch(()=>({title:"",summary:"",path:"",images:[]}));
   coverPromises.set(promiseKey,promise);return promise;
 }
 function loadImage(images,stillActive,onReady,fallback,card=false){
   if(card)images=images.flatMap(i=>i.small&&/^assets\/capas\/[a-f0-9]{32}\.webp$/.test(i.small)?[{...i,url:i.small},i]:[i]);
   const attempt=i=>{
     if(!stillActive())return;
     if(i>=images.length){if(fallback)fallback();return;}
     const candidate=images[i],url=/^assets\/capas\/[a-f0-9]{32}\.webp$/.test(candidate.url)?"https://raw.githubusercontent.com/"+encodeURIComponent(config.usuarioGithub)+"/"+encodeURIComponent(config.usuarioGithub+".github.io")+"/main/"+candidate.url:safeUrl(candidate.url);
     if(!url){attempt(i+1);return;}
     const img=element("img");img.alt=candidate.alt||"";img.decoding="async";img.referrerPolicy="no-referrer";
     img.addEventListener("load",()=>{if(stillActive())onReady(img);},{once:true});
     img.addEventListener("error",()=>attempt(i+1),{once:true});img.src=url;
   };attempt(0);
 }
 function useDetails(cover,p,titleLink,description){
   const repo=repositoryMeta.get(p.repositorio.toLowerCase());if(!repo)return;
   const job=async()=>{
     if(!cover.isConnected)return;
     const readmePath=repo.docPaths?.readme||null;
     const docPath=p.path||readmePath;
     const info=await getDetails(repo,docPath);
     if(!cover.isConnected)return;
     if(info.title){p.readmeTitle=info.title;titleLink.textContent=info.title;titleLink.title=info.title;}
     if(info.summary){p.readmeSummary=info.summary;description.textContent=info.summary;description.title=info.summary;}
     const isDoc=p.tipo==="implantacao"||p.tipo==="arquitetura";
     if(p.tipo==="artigo"&&info.path){const url=blogUrl(repo,info.path);titleLink.href=url;}
     const active=()=>cover.isConnected;
     const setImage=img=>{if(cover.firstElementChild)cover.firstElementChild.replaceWith(img);};
     const fallback=isDoc?async()=>{const readme=await getDetails(repo,readmePath);loadImage(readme.images,active,setImage,null,true);}:null;
     loadImage(info.images,active,setImage,fallback,true);
   };
   if(coverObserver){coverJobs.set(cover,job);coverObserver.observe(cover);}else Promise.resolve().then(job);
 }
 function makeCard(p){
   const article=element("article","card"),cover=element("div","cover");
   const graphic=element("div","cover-graphic repo-graphic");
   graphic.append(element("small","graphic-caption","Amazon Web Services"),element("strong","",p.categoria));cover.append(graphic);
   cover.append(element("span","cover-label",p.origem||"GitHub"));
   const content=element("div","card-content"),h=element("h3"),titleLink=link(p.url,p.readmeTitle||p.titulo);titleLink.title=p.readmeTitle||p.titulo;h.append(titleLink);
   const description=element("p","description",p.readmeSummary||p.descricao);description.title=p.readmeSummary||p.descricao;
   content.append(element("div","card-category",p.categoria),h,description);
   const foot=element("div","card-footer"),actions=element("div","card-actions");
   const repo=repositoryMeta.get(p.repositorio.toLowerCase());
   const project=publicProjects.find(item=>item.repositorio===p.repositorio);
   actions.append(link(project?.url||p.url,"Ver projeto ↗"));
   for(const [kind,label] of [["arquitetura","Arquitetura"],["implantacao","Implantação"],["teste","Teste"]]){
     const path=repo?.docPaths?.[kind];
     if(repo&&safePath(path))actions.append(link(blogUrl(repo,path),label));
   }
   foot.append(actions);content.append(foot);article.append(cover,content);
   useDetails(cover,p,titleLink,description);return article;
 }
 function fillCategories(){
   const old=category.value;category.replaceChildren(new Option("Todas as categorias","todos"));[...new Set([...categoryNames,...entries.flatMap(categoriesOf)])].sort((a,b)=>a.localeCompare(b,"pt-BR")).forEach(c=>category.add(new Option(c,c)));if([...category.options].some(o=>o.value===old))category.value=old;
 }

 function renderPagination(total){
   const pagination=$("pagination"),pages=Math.max(1,Math.ceil(total/PAGE_SIZE));
   pagination.replaceChildren();pagination.hidden=pages<2;
   if(pages<2)return;
   const button=(label,page,disabled=false,current=false,aria="")=>{
     const b=element("button","pagination-button"+(current?" active":""),label);b.type="button";b.disabled=disabled;
     if(current)b.setAttribute("aria-current","page");if(aria)b.setAttribute("aria-label",aria);
     b.addEventListener("click",()=>{currentPage=page;render();$("publicacoes").scrollIntoView({behavior:"smooth",block:"start"});});
     return b;
   };
   pagination.append(button("← Anterior",currentPage-1,currentPage===1,false,"Página anterior"));
   const numbers=pages<=7?Array.from({length:pages},(_,i)=>i+1):[...new Set([1,pages,currentPage-1,currentPage,currentPage+1].filter(n=>n>=1&&n<=pages))].sort((a,b)=>a-b);
   let last=0;
   for(const n of numbers){
     if(last&&n-last>1)pagination.append(element("span","pagination-ellipsis","…"));
     pagination.append(button(String(n),n,false,n===currentPage,"Página "+n));last=n;
   }
   pagination.append(button("Próxima →",currentPage+1,currentPage===pages,false,"Próxima página"));
 }

 function render(){
   const q=normalized(search.value.trim()), cat=category.value;
   const found=entries.filter(p=>(activeType==="todos"?(p.tipo==="projeto"||p.tipo==="arquitetura"):activeType===p.tipo)&&(cat==="todos"||categoriesOf(p).includes(cat))&&(!q||normalized([p.repositorio,p.titulo,p.descricao,p.readmeTitle,p.readmeSummary,p.categoria,...(p.tags||[])].join(" ")).includes(q)));
   currentPage=Math.max(1,Math.min(currentPage,Math.ceil(found.length/PAGE_SIZE)||1));
   const start=(currentPage-1)*PAGE_SIZE,end=Math.min(start+PAGE_SIZE,found.length);
   if(coverObserver)coverObserver.disconnect();
   catalog.replaceChildren(...found.slice(start,end).map(makeCard));empty.hidden=!!found.length||discoveryPending;if(discoveryPending&&!found.length)$("result-count").textContent="Localizando publicações…";
   $("result-count").textContent=discoveryPending&&!found.length?"Localizando publicações…":found.length?`${start+1}–${end} de ${found.length} ${found.length===1?"publicação":"publicações"}`:"0 publicações";
   renderPagination(found.length);
   document.querySelectorAll(".tab").forEach(b=>{const selected=b.dataset.type===activeType;b.classList.toggle("active",selected);b.setAttribute("aria-pressed",String(selected))});
   document.querySelectorAll(".nav-link[data-view]").forEach(a=>{const selected=a.dataset.view===activeType;a.classList.toggle("current",selected);if(selected)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current")});
 }
 function setType(t){activeType=t;currentPage=1;category.value="todos";search.value="";render();}
 function applyHash(){
   if(location.hash==="#projetos"){setType("projeto");$("publicacoes").scrollIntoView();}
   else if(location.hash==="#artigos"){setType("artigo");$("publicacoes").scrollIntoView();}
   else if(location.hash==="#implantacoes"){setType("implantacao");$("publicacoes").scrollIntoView();}
   else if(location.hash==="#arquitetura"){setType("arquitetura");$("publicacoes").scrollIntoView();}
   else if(location.hash==="#inicio")setType("todos");
 }
 document.querySelectorAll(".tab").forEach(b=>b.addEventListener("click",()=>setType(b.dataset.type)));
 const resetPage=()=>{currentPage=1;render();};
 search.addEventListener("input",resetPage);category.addEventListener("change",resetPage);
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
   if(repo.private!==false||(repo.visibility&&repo.visibility!=="public")||repo.fork||!safeUrl(repo.html_url)||repo.name.toLowerCase()===config.usuarioGithub.toLowerCase()||repo.name.toLowerCase().endsWith(".github.io"))return null;
   return {id:"repo-"+repo.id,tipo:"projeto",categoria:getCategory(corpus),titulo:formatName(repo.name),descricao:repo.description||"Explore o código, a documentação e os detalhes deste projeto no GitHub.",tags:(repo.topics||[]).slice(0,3),url:repo.html_url,repositorio:repo.name,origem:"GitHub"};
 }

 function classifyPaths(paths){
   const chosen={};const score={};
   for(const path of paths){
     if(!safePath(path))continue;
     const base=normalized(path.split("/").at(-1).replace(/\.md$/i,"")).replace(/[_\s]+/g,"-");
     let type,priority=1;
     if(base==="readme"){type="readme";priority=8;}
     else if(/^(?:arquitetura|architecture)(?:[-(].*)?$/.test(base)){type="arquitetura";priority=base==="arquitetura"||base==="architecture"?8:3;}
     else if(/^(?:implantacao|deployment|deploy|implementation)(?:[-(].*)?$/.test(base)){type="implantacao";priority=base==="implantacao"||base==="deployment"?8:3;}
     else if(/^(?:testes?|tests?|testing)(?:[-(].*)?$/.test(base)){type="teste";priority=/^(?:testes?|tests?|testing)$/.test(base)?8:3;}
     else continue;
     if(path.split("/").length===1)priority+=4;else if(/^docs?\//i.test(path))priority+=3;else if(type==="readme"&&!/^\.github\//i.test(path))continue;
     if(!chosen[type]||priority>score[type]){chosen[type]=path;score[type]=priority;}
   }return chosen;
 }
 function addDocuments(repo,paths){
   const project=publicProjects.find(p=>p.repositorio===repo.name);if(!project)return;
   repo.docPaths=paths||{};
   for(const [kind,path] of Object.entries(paths||{})){
     if(!safePath(path)||!["readme","arquitetura","implantacao"].includes(kind))continue;
     const type=kind==="readme"?"artigo":kind,id=project.id+"-"+type;
     if(documentEntries.some(p=>p.id===id))continue;
     const title=kind==="readme"?project.titulo:(kind==="arquitetura"?"Arquitetura · ":"Implantação · ")+project.titulo;
     const info=repo.preparedDetails?.[path];
     documentEntries.push({...project,id,tipo:type,path,titulo:title,url:blogUrl(repo,path),descricao:kind==="readme"?project.descricao:"Documentação técnica deste projeto.",readmeTitle:info?.title||"",readmeSummary:info?.summary||""});
   }
 }
 function updateEntries(){
   // Mantém os projetos primeiro e os documentos agrupados, sem alterar a ordenação das páginas já abertas.
   const order=new Map(publicProjects.map((p,i)=>[p.repositorio,i]));
   documentEntries.sort((a,b)=>(order.get(a.repositorio)||0)-(order.get(b.repositorio)||0));
   entries=[...publicProjects,...documentEntries];fillCategories();render();
 }
 async function findPaths(repo){
   const cacheKey="inhesta:doc-paths:v2:"+config.usuarioGithub+"/"+repo.name,revision=repo.pushed_at||"";
   try{const cached=JSON.parse(localStorage.getItem(cacheKey));if(cached?.revision===revision&&Date.now()<cached.expires&&cached.paths)return cached.paths;}catch{}
   const response=await fetch("https://api.github.com/repos/"+encodeURIComponent(config.usuarioGithub)+"/"+encodeURIComponent(repo.name)+"/git/trees/"+encodeURIComponent(repo.default_branch||"main")+"?recursive=1",{headers:{"Accept":"application/vnd.github+json"},signal:AbortSignal.timeout(7000)});
   if(response.status===403||response.status===429)throw new Error("LIMIT");
   if(!response.ok)return {};
   const result=await response.json();const paths=classifyPaths((result.tree||[]).filter(i=>i.type==="blob").map(i=>i.path));
   try{localStorage.setItem(cacheKey,JSON.stringify({revision,expires:Date.now()+24*3600000,paths}));}catch{}
   return paths;
 }
 async function loadManifest(){
   try{
     const url="https://raw.githubusercontent.com/"+encodeURIComponent(config.usuarioGithub)+"/"+encodeURIComponent(config.usuarioGithub+".github.io")+"/main/assets/documentos.json";
     const res=await fetch(url,{signal:AbortSignal.timeout(6500),cache:"no-cache"});
     if(!res.ok)return null;return await res.json();
   }catch{return null;}
 }
 // Destaques são somente membros da lista Inspiração que ainda constam na consulta pública.
 let featured=[],featurePosition=0,featureTimer=null,featureVersion=0,featurePlaying=true;
 const feature=$("feature"),featureControls=$("feature-controls"),featureDots=$("feature-dots");
 const numberOfHighlights=4;
 function createFeatureLink(target,url,label){
   const safe=safeUrl(url);if(!safe){target.hidden=true;target.removeAttribute("href");return;}
   target.href=safe;target.textContent=label;target.hidden=false;
 }
 function drawFeature(){
   if(!featured.length){feature.hidden=true;return;}
   feature.hidden=false;
   const repo=featured[featurePosition],version=++featureVersion;
   const project=publicProjects.find(p=>p.repositorio===repo.name);if(!project)return;
   $("feature-title").textContent=project.titulo;$("feature-summary").textContent=project.descricao;
   const image=$("feature-image");image.replaceChildren();image.classList.add("feature-image-empty");image.setAttribute("aria-label","Projeto AWS");
   createFeatureLink($("feature-project"),project.url,"Explorar projeto ↗");
   const live=(config.linksAplicacoes||{})[repo.name];
   createFeatureLink($("feature-live"),live,"Abrir aplicação ↗");
   featureDots.replaceChildren();
   featured.forEach((item,i)=>{
     const dot=element("button","feature-dot"+(i===featurePosition?" active":""),"");dot.title="Destaque "+(i+1);dot.type="button";dot.setAttribute("aria-label","Destaque "+(i+1));if(i===featurePosition)dot.setAttribute("aria-current","true");
     dot.addEventListener("click",()=>{featurePosition=i;drawFeature();restartFeature();});featureDots.append(dot);
   });
   featureControls.hidden=featured.length<2;
   getDetails(repo,repo.docPaths?.readme||null).then(info=>{
     if(version!==featureVersion)return;
     $("feature-title").textContent=info.title||project.titulo;$("feature-summary").textContent=info.summary||project.descricao;
     loadImage(info.images,()=>version===featureVersion,img=>{image.replaceChildren(img);image.classList.remove("feature-image-empty");image.setAttribute("aria-label",img.alt||"Capa do projeto");});
   });
 }
 function nextFeature(delta){if(featured.length<2)return;featurePosition=(featurePosition+delta+featured.length)%featured.length;drawFeature();}
 function restartFeature(){
   if(featureTimer)clearInterval(featureTimer);
   if(featured.length>1&&featurePlaying&&!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)featureTimer=setInterval(()=>nextFeature(1),6500);
 }
 $("feature-prev").addEventListener("click",()=>{nextFeature(-1);restartFeature();});
 $("feature-next").addEventListener("click",()=>{nextFeature(1);restartFeature();});
 $("feature-pause").addEventListener("click",()=>{featurePlaying=!featurePlaying;$("feature-pause").textContent=featurePlaying?"Pausar":"Reproduzir";restartFeature();});
 function setHighlights(manifest){
   const names=Array.isArray(manifest?.featured)?manifest.featured:[];
   featured=[...new Set(names.filter(n=>typeof n==="string").map(n=>n.toLowerCase()))].map(n=>repositoryMeta.get(n)).filter(repo=>repo&&publicProjects.some(p=>p.repositorio===repo.name)).slice(0,numberOfHighlights);
   featurePosition=0;drawFeature();restartFeature();
 }
 function approvedPortfolio(manifest){
   if(manifest?.version!==3||manifest.portfolio_status!=="ok"||!Array.isArray(manifest.portfolio))return null;
   return new Set(manifest.portfolio.filter(n=>typeof n==="string").map(n=>n.toLowerCase()));
 }
 async function sync(){
   if(!config.sincronizarRepositorios||location.protocol==="file:"){$("sync-status").textContent="A consulta pública requer acesso pela web";return;}
   $("sync-status").textContent="Verificando repositórios públicos…";discoveryPending=true;
   try{
     const manifest=await loadManifest();
     const approved=approvedPortfolio(manifest);
     if(!approved){
       discoveryPending=false;render();
       $("sync-status").textContent="Não foi possível confirmar a lista github.io.";
       return;
     }
     if(!approved.size){
       discoveryPending=false;render();
       $("sync-status").textContent="Nenhum projeto público selecionado na lista github.io.";
       return;
     }
     const aggregate=[];
     for(let page=1;page<=10;page++){
       const url="https://api.github.com/users/"+encodeURIComponent(config.usuarioGithub)+"/repos?type=owner&sort=updated&direction=desc&per_page=100&page="+page;
       const res=await fetch(url,{headers:{"Accept":"application/vnd.github+json"},signal:AbortSignal.timeout(7000)});
       if(!res.ok)throw new Error("HTTP "+res.status);
       const data=await res.json();if(!Array.isArray(data))throw new Error("Resposta inesperada");aggregate.push(...data);if(data.length<100)break;
     }
     for(const repo of aggregate){
       if(typeof repo?.name!=="string"||!approved.has(repo.name.toLowerCase()))continue;
       const project=toPublication(repo);
       if(project){
         const item=manifest?.repos?.[repo.name];
         if(item&&item.pushed_at===(repo.pushed_at||"")&&item.branch===(repo.default_branch||"main")){repo.preparedDetails=item.details||{};repo.docPaths=item.paths||{}; const info=repo.preparedDetails[repo.docPaths.readme];if(info){project.readmeTitle=info.title;project.readmeSummary=info.summary;}}
         repositoryMeta.set(repo.name.toLowerCase(),repo);publicProjects.push(project);
       }
     }
     applyManualCategories(manifest);setHighlights(manifest);
     let remaining=[];
     for(const repo of repositoryMeta.values()){
       const item=manifest?.repos?.[repo.name];
       if(item&&item.pushed_at===(repo.pushed_at||"")&&item.paths)addDocuments(repo,item.paths);
       else remaining.push(repo);
     }
     updateEntries();
     // O índice é renovado por Actions. Apenas projetos novos/alterados são consultados no navegador.
     if(remaining.length){
       $("sync-status").textContent="Localizando documentos…";
       let index=0,limit=false;
       async function worker(){
         while(index<remaining.length&&!limit){
           const repo=remaining[index++];
           try{addDocuments(repo,await findPaths(repo));}
           catch(e){if(e.message==="LIMIT")limit=true;}
         }
       }
       await Promise.all(Array.from({length:Math.min(3,remaining.length)},worker));
       if(limit)$("sync-status").textContent="Índice parcial · limite do GitHub";
       else $("sync-status").textContent="GitHub sincronizado";
     }else $("sync-status").textContent="GitHub sincronizado";
     discoveryPending=false;updateEntries();
   }catch(err){
     // Falha fechada: nenhuma publicação de repositório sem confirmação de visibilidade.
     entries=[];publicProjects=[];documentEntries=[];repositoryMeta.clear();featured=[];feature.hidden=true;discoveryPending=false;render();
     $("sync-status").textContent="Não foi possível verificar os repositórios públicos.";
   }
 }
 fillCategories();render();applyHash();sync();
})();
