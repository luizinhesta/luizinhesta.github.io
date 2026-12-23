"use strict";
// Same Markdown rules as the browser fallback, run during catalog sync.
const config={usuarioGithub:"luizinhesta"};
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


 function readmeInfo(repo,readme){
   const images=readme?readmeImages(readme.text).map(image=>({url:resolveReadmeImage(image.src,repo,readme.path),alt:image.alt})).filter(image=>image.url).slice(0,8):[];
   return {...(readme?readmeText(readme.text):{title:"",summary:""}),path:readme?.path||"",images};
 }

const input=JSON.parse(require("fs").readFileSync(0,"utf8"));
process.stdout.write(JSON.stringify(readmeInfo(input.repo,input.readme)));
