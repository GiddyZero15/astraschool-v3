/**
 * A versão atual e o resumo do changelog, para a aba do criador.
 * O texto completo vive no CHANGELOG.md do repositório; aqui fica o resumo
 * que a tela mostra, em português e inglês, atualizado a cada versão.
 */

export const VERSAO_ATUAL = "3.5.0";

export const CRIADOR = {
  nome: "GiddyZero15 — Igor Lima Oliveira",
  papelPt: "Desenvolvedor solo",
  papelEn: "Solo developer",
  repositorio: "https://github.com/GiddyZero15/astraschool-v3",
  instalacao: "https://giddyzero15.github.io/astraschool-v3/baixar.html",
  app: "https://giddyzero15.github.io/astraschool-v3/",
  releases: "https://github.com/GiddyZero15/astraschool-v3/releases",
} as const;

export const NOVIDADES_DA_VERSAO: { pt: string[]; en: string[] } = {
  pt: [
    "Temas estruturais de verdade, nas cores originais: Social vira feed com doca flutuante, Material vira grade com trilho estreito de 116px, Fluent vira lista acrílica segmentada, Terminal vira janela com menu horizontal (abas no topo no celular) e Criador vira pôster com grade desencontrada. O tema Original continua idêntico.",
    "Capas das 9 áreas refeitas em SVG desenhado no app, com mais qualidade e sem imagem externa nem marca de terceiro; e a área do criador refeita como placa do criador: trilhos de listras azuis, fio neon roxo, fundo azul-marinho fixo e placa de assinatura de GiddyZero15 — Igor Lima Oliveira.",
    "GDZ — gerador vivo, só na área do criador: peça uma ferramenta, um bloco ou um plugin e ele cria, recria e apaga dentro de uma caixa isolada — abas dentro de abas, prévia viva e edição por conversa, celular e PC. Plugin nunca executa na prévia: ele é projeto para exportar e instalar fora.",
    "Motor do GDZ criado do zero (schema, sandbox e ciclo criar, validar, corrigir e recriar próprios), reaproveitando só a sua chave, a fila de motores com catálogo vivo, o cofre e a cota. Custo honesto avisado antes: de 1 a 3 rodadas por geração, com aviso quando a fila troca de motor; rede só com permissão explícita, por criação; exportar em .zip e importar de volta preserva a identidade da criação.",
    "Erros e legibilidade corrigidos: o botão primário que sumia no celular voltou, a análise do mercado saiu de 1,14:1 para 10,41:1 de contraste, gradientes e acentos ficaram em 4,5:1 ou mais, o foco de teclado ficou visível e dezenas de contrastes foram corrigidos nas telas e temas.",
    "Honestidade: o GDZ não cria o VS Code da Microsoft, não instala programa e não roda código fora da caixa; cada geração gasta pedido da sua cota. Nesta versão ainda não houve conferência por captura visual das telas novas, e a geração do GDZ ainda não foi testada com uma chave real.",
    "Nada foi cortado: Atlas e LIA seguem criando módulos do zero, o Cérebro e a fila de motores que se autorrecria continuam intactos, e tudo da v3.4.0 segue no lugar.",
  ],
  en: [
    "Truly structural themes, in the original colors: Social becomes a feed with a floating dock, Material becomes a grid with a narrow 116px rail, Fluent becomes a segmented acrylic list, Terminal becomes a window with a horizontal menu (top tabs on the phone) and Creator becomes a poster with an offset grid. The Original theme remains identical.",
    "Cover art for all 9 areas redone as SVG drawn inside the app, with higher quality and no external image or third-party brand; and the creator area rebuilt as a creator plate: blue-striped rails, a purple neon thread, a fixed navy background and a signature plate for GiddyZero15 — Igor Lima Oliveira.",
    "GDZ — a living generator, only in the creator area: ask for a tool, a block or a plugin and it creates, recreates and deletes inside an isolated box — tabs within tabs, a live preview and editing by conversation, phone and PC. A plugin never runs in the preview: it is a project to export and install outside.",
    "GDZ's engine was built from scratch (its own schema, sandbox and create, validate, fix and recreate cycle), reusing only your key, the live-catalog engine queue, the vault and the quota. Honest cost shown up front: 1 to 3 rounds per generation, with a notice when the queue switches engines; network only with explicit permission, per creation; exporting as .zip and importing back preserves the creation's identity.",
    "Bugs and readability fixed: the primary button that vanished on the phone is back, market analysis went from 1.14:1 to 10.41:1 contrast, gradients and accents are now at 4.5:1 or more, keyboard focus is visible and dozens of contrast issues were fixed across screens and themes.",
    "Honesty: GDZ does not create Microsoft's VS Code, does not install programs and does not run code outside the box; each generation spends a request from your quota. In this version the new screens have not yet been checked with visual screenshots, and GDZ generation has not yet been tested with a real key.",
    "Nothing was cut: Atlas and LIA still create modules from scratch, the Brain and the self-recreating engine queue remain intact, and everything from v3.4.0 is still in place.",
  ],
};
