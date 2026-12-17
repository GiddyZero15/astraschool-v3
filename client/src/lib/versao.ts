/**
 * A versão atual e o resumo do changelog, para a aba do criador.
 * O texto completo vive no CHANGELOG.md do repositório; aqui fica o resumo
 * que a tela mostra, em português e inglês, atualizado a cada versão.
 */

export const VERSAO_ATUAL = "3.4.0";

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
    "Seis temas que mudam o layout inteiro: Original, Social (inspirado em Meta), Material (inspirado em Google), Fluent (inspirado em Windows), Terminal (inspirado em Linux) e Criador, com listras azuis e neon roxo nas laterais — celular e PC.",
    "Seis áreas novas separadas e integráveis: Marketing, Conhecimentos Gerais, Economia, Educação Financeira, Administração e Linguagens (idiomas) — com capa, trilhas e projetos práticos, sem promessa de ganho e separando educação de recomendação.",
    "Perfil explícito do aluno no Cérebro da LIA: objetivo, tempo por dia, jeito de aprender e prazo — visível e corrigível, sem gastar pedido.",
    "Primeira abertura guiada para quem recebe o link: chave própria, instalar e primeiro módulo, sem travar quem já usa.",
    "Lembrete de backup: o app avisa quando faz tempo que você não exporta seus dados, sem gastar cota.",
    "Aba do criador com listras azuis: versão, quem criou, o que mudou e os links do projeto. E o Modo Criador — explorar tudo no potencial máximo que a sua chave permite, sem furar cota nem desbloquear modelo pago sem crédito.",
    "Legibilidade refeita (WCAG AA): tela do módulo do Atlas e Laboratório harmonizados, contraste, foco e toque conferidos em todos os temas.",
    "Nada foi cortado: Atlas e LIA seguem criando módulos do zero, layouts e camadas intactos.",
  ],
  en: [
    "Six themes that change the whole layout: Original, Social (Meta-inspired), Material (Google-inspired), Fluent (Windows-inspired), Terminal (Linux-inspired) and Creator, with blue stripes and purple neon on the sides — phone and PC.",
    "Six new separate, integrable areas: Marketing, General Knowledge, Economics, Financial Education, Business Administration and Languages — each with cover art, tracks and practical projects, no promised gains, education separated from investment advice.",
    "Explicit student profile in LIA's Brain: goal, minutes per day, learning style and deadline — visible and correctable, spending no requests.",
    "Guided first opening for people receiving the link: own key, install and first module, without blocking existing users.",
    "Backup reminder: the app warns when you have not exported your data for a while, spending no quota.",
    "Creator tab with blue stripes: version, who created it, what changed and project links. Plus Creator Mode — explore everything at the maximum potential your own key allows, without bypassing quota or unlocking paid models without credit.",
    "Readability redone (WCAG AA): Atlas module screen and Lab harmonized, contrast, focus and touch checked in every theme.",
    "Nothing was cut: Atlas and LIA still create modules from scratch, layouts and layers intact.",
  ],
};
