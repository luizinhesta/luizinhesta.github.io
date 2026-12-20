# Inhesta — Cloud na prática

Portal estático de Luiz Inhesta, hospedado em GitHub Pages, sem banco de dados ou tokens no navegador.

## Publicações

- **Tudo:** projetos próprios públicos selecionados na [lista `github.io`](https://github.com/stars/luizinhesta/lists/github-io) e seus documentos.
- **Artigos:** arquivos README.md dos repositórios públicos.
- **Implantações:** arquivos IMPLANTACAO.md, IMPLANTACAO-AWS.md (e variantes de nome).
- **Arquitetura:** arquivos ARQUITETURA.md, ARCHITECTURE.md (e variantes).
- O Action sincroniza a lista `github.io`; em cada visita o site cruza a seleção com os repositórios que continuam públicos. O catálogo não volta a exibir tudo se a lista estiver vazia, indisponível ou ainda não sincronizada. Repositórios privados, forks, repositório do perfil e o próprio site continuam excluídos.
- Até nove cards por página; os documentos e as imagens são carregados somente quando necessários.
- O índice de caminhos dos arquivos é gerado pelo workflow de sincronização.

## Categorias escolhidas no GitHub

Crie listas **públicas** de estrelas em [Stars](https://github.com/luizinhesta?tab=stars) com os seguintes nomes:

- Cloud AWS
- Containers
- Databases
- DevOps
- Inteligência Artificial
- Networking
- Observabilidade
- Security
- Serverless
- Storage
- Compute

Marque cada repositório nas listas desejadas pelo menu da estrela. O filtro de categorias e o texto abaixo da capa usam a seleção das listas; projetos em várias listas aparecem em cada filtro, sem duplicar o card. Artigos, implantações e arquiteturas herdam as categorias do seu repositório. Repositórios aprovados sem categoria aparecem como **Sem categoria**. As listas github.io, Inspiração, My stack e Future ideas não são tratadas como categorias. Em caso de indisponibilidade na leitura, apenas categorias confirmadas são mostradas.

As listas são consultadas pelo mesmo workflow dos destaques, a cada 15 minutos (sujeito aos atrasos de agendamento do GitHub). Nenhuma lista precisa ser preenchida com repositórios privados.

## Destaques

No GitHub, marque até quatro repositórios próprios e públicos na lista de estrelas **Inspiração** (Inspiration). A automação consulta a lista pública, mantém só projetos públicos da conta aprovados na lista `github.io` e seleciona os quatro primeiros da ordem exibida pela lista. Não utiliza estrelas fora dessa lista. Não havendo destaques públicos, o carrossel é ocultado.

O workflow **Sincronizar catálogo público** roda a cada 15 minutos e pode ser executado manualmente na aba Actions. Não requer token pessoal; o token temporário do workflow é usado apenas no runner para gerar o índice. O navegador não recebe credenciais. A leitura da lista de estrelas usa a página pública do GitHub, pois não há uma API de listas de estrelas documentada. Se o GitHub mudar o HTML ou ocultar a lista, a sincronização pode precisar de ajuste.

Se quiser disponibilizar um link direto para uma aplicação em execução na AWS, preencha `linksAplicacoes` em `assets/catalogo.js` com o nome exato do repositório e a URL HTTPS da aplicação.

## Visualizar localmente

Execute `python -m http.server 8000` e acesse http://localhost:8000. A consulta à API precisa de conexão com internet.

## Domínio

O GitHub Pages continua configurado normalmente. Para usar um domínio personalizado, configure-o nas configurações Pages e no seu DNS sem alterar registros de outros serviços.

Portal pessoal independente, sem afiliação oficial com AWS.
