# Inhesta — Cloud na prática

Portal técnico pessoal de Luiz Inhesta, feito para GitHub Pages. HTML, CSS e JavaScript puro, sem servidor, dependências ou credenciais.

## Visualizar localmente

Abra `index.html` no navegador para visualizar o catálogo inicial. Para testar também a consulta ao GitHub, execute:

```bash
python -m http.server 8000
```

Abra http://localhost:8000. A consulta automática depende de acesso à API pública do GitHub e do limite de requisições anônimas. Não é necessário token. Caso a API não responda, o catálogo local continua funcional.

## Publicar

1. Clone seu repositório: `git clone https://github.com/luizinhesta/luizinhesta.github.io.git`.
2. Extraia o ZIP e copie **o conteúdo** de `blog-inhesta/` para a raiz do repositório clonado.
3. Mantenha eventuais arquivos `CNAME` e configurações existentes. Não sobrescreva outros arquivos sem revisar.
4. Confirme que `index.html`, `assets/` e `.nojekyll` estão na raiz.
5. Execute `git add .`, `git commit -m "Publica portal Cloud na prática"` e `git push origin main`.
6. Acompanhe Actions e visite https://luizinhesta.github.io/.

## Adicionar conteúdo

Edite `assets/catalogo.js`. Cada nova publicação tem título, tipo (projeto, artigo ou arquitetura), categoria, descrição, tags, URL HTTPS, origem e, opcionalmente, capa local em `assets/`. Use um identificador único.

O catálogo começa com um projeto público confirmado, sua documentação arquitetural e um link de artigo AWS Builder Center informado por Luiz. Não é um inventário completo dos artigos. Revise o texto e o link editorial antes de publicar. Para sincronizar mais repositórios, o portal consulta a API pública do GitHub quando servido por HTTP/HTTPS. A seleção de temas usa palavras-chave, portanto pode omitir projetos ou incluir projetos relacionados a outras clouds; ajuste `incluirRepositorios` e os critérios de `app.js` se necessário. Não são exibidos repositórios privados, arquivados ou forks. Nenhum token deve ser colocado em código estático.

## Domínio personalizado

Depois de testar a página, em Settings → Pages → Custom domain, informe `blog.inhesta.net`. No provedor DNS, crie ou atualize exclusivamente o CNAME do subdomínio `blog` apontando para `luizinhesta.github.io`. Verifique se o subdomínio não está sendo usado por outro serviço antes de alterar o DNS. Após validação, habilite HTTPS. O GitHub pode criar o arquivo CNAME automaticamente; o ZIP não inclui um CNAME para evitar mudar a configuração do domínio sem validação.

## Arquivos

- index.html — página principal
- assets/styles.css — responsividade, identidade visual, design
- assets/catalogo.js — catálogo editorial e configuração de repositórios
- assets/app.js — listagem, pesquisa, filtros e sincronização de repositórios
- assets/*.webp — capas editoriais geradas para este portal
- .nojekyll — publicação estática direta

Portal pessoal independente, sem afiliação oficial com AWS.
