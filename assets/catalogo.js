// Cadastre aqui apenas publicações que você deseja disponibilizar publicamente.
// Links externos devem usar HTTPS; as capas devem ficar em assets/.
window.BLOG_CONFIG = {
  usuarioGithub: "luizinhesta",
  sincronizarRepositorios: true,
  // Adicione repositórios públicos que não possuam AWS no nome/descrição.
  incluirRepositorios: [],
  publicacoes: [
    {
      id: "global-tables", tipo: "projeto", categoria: "Databases",
      titulo: "Amazon DynamoDB Global Tables",
      descricao: "Uma arquitetura multirregional para compartilhar catálogo, clientes e pedidos entre Estados Unidos e Brasil.",
      tags: ["DynamoDB", "Route 53", "Serverless"],
      url: "https://github.com/luizinhesta/Amazon-DynamoDB-Global-Tables",
      repositorio: "Amazon-DynamoDB-Global-Tables", origem: "GitHub",
      capa: "assets/global-tables.webp", alt: "Globo luminoso em um data center"
    },
    {
      id: "ssm-parameter-store", tipo: "artigo", categoria: "Security",
      titulo: "Systems Manager e Parameter Store",
      descricao: "Acesso sem SSH, automação e gerenciamento de segredos: uma abordagem para explorar a administração de infraestrutura na AWS.",
      tags: ["Systems Manager", "Parameter Store", "EC2"],
      url: "https://builder.aws.com/content/3LZgD4lNXgnUG0dMt4Q6nZwfnKQ/aws-systems-manager-e-parameter-store-acesso-sem-ssh-automacao-e-segredo",
      origem: "AWS Builder Center", capa: "assets/systems-manager.webp", alt: "Terminal em um ambiente de servidores"
    },
    {
      id: "global-tables-architecture", tipo: "arquitetura", categoria: "Networking",
      titulo: "Arquitetura multirregional: Virgínia e São Paulo",
      descricao: "Documentação da evolução single-region para active-active, com API Gateway, Lambda, DynamoDB e roteamento por latência.",
      tags: ["Multi-region", "API Gateway", "Lambda"],
      url: "https://github.com/luizinhesta/Amazon-DynamoDB-Global-Tables/blob/main/docs/ARQUITETURA.md",
      origem: "Documentação GitHub", visual: "regions"
    }
  ]
};
