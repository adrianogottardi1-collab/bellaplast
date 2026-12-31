/**
 * Configuração centralizada do site BellaPlast — Piso Estético 3D.
 * Altere apenas este arquivo para atualizar preço por m², telefones,
 * Instagram, cores disponíveis, depoimentos ou fotos do portfólio.
 */
window.BELLAPLAST_CONFIG = {
  brand: {
    name: 'BellaPlast',
    tagline: 'Piso Estético 3D',
    city: 'Piraquara/PR',
    instagramHandle: '@bella__plast',
    instagramUrl: 'https://www.instagram.com/bella__plast?evlk=M2UyYWR2aTB5bG96',
  },

  contacts: {
    whatsapp1: {
      label: 'WhatsApp 1',
      role: 'Atendimento e Orçamentos',
      display: '(41) 99102-0174',
      digits: '5541991020174',
      url: 'https://wa.me/5541991020174',
    },
    whatsapp2: {
      label: 'WhatsApp 2',
      role: 'Orçamentos',
      display: '(44) 99117-5323',
      digits: '5544991175323',
      url: 'https://wa.me/5544991175323',
    },
  },

  product: {
    tileWidthCm: 33,
    tileLengthCm: 33,
    tileThicknessCm: 1.4,
    tileSizeMeters: 0.33,
    /**
     * PREÇO POR M²:
     * Defina um número (ex.: 89.90) para exibir o valor em R$ e calcular o
     * orçamento estimado automaticamente no simulador e no WhatsApp.
     * Enquanto permanecer null, o site exibe "Consulte o valor no WhatsApp" / "Valor sob consulta".
     */
    pricePerSqm: null,
    colors: [
      { id: 'preto', name: 'Preto', hex: '#1d2025', checkColor: '#ffffff' },
      { id: 'amarelo', name: 'Amarelo', hex: '#f4c41c', checkColor: '#141518' },
      { id: 'verde', name: 'Verde', hex: '#38d42f', checkColor: '#0c160b' },
      { id: 'cinza', name: 'Cinza', hex: '#9ba1ab', checkColor: '#141518' },
      { id: 'branco', name: 'Branco', hex: '#f1f3f6', checkColor: '#141518' },
      { id: 'azul', name: 'Azul', hex: '#1d6ce0', checkColor: '#ffffff' },
      { id: 'vermelho', name: 'Vermelho', hex: '#e52525', checkColor: '#ffffff' },
    ],
  },

  portfolio: [
    {
      id: '01-garagem-preto-amarelo',
      src: 'assets/images/01-garagem-preto-amarelo.jpg',
      title: 'Garagem Preto & Amarelo',
      caption: 'Layout personalizado com base preta, moldura amarela e destaque central.',
      category: 'Residencial',
      tags: ['Residencial', 'Automotivo'],
    },
    {
      id: '02-verde-cinza-detalhe',
      src: 'assets/images/02-verde-cinza-detalhe.jpg',
      title: 'Detalhe 3D Verde & Cinza',
      caption: 'Textura 3D drenante com encaixe firme e escoamento imediato de água.',
      category: 'Automotivo',
      tags: ['Automotivo'],
    },
    {
      id: '03-academia-verde-preto',
      src: 'assets/images/03-academia-verde-preto.jpg',
      title: 'Academia Verde & Preto',
      caption: 'Padrão xadrez de alto impacto visual e excelente aderência para treinos.',
      category: 'Academia',
      tags: ['Academia'],
    },
    {
      id: '04-bmw-verde-preto',
      src: 'assets/images/04-bmw-verde-preto.jpg',
      title: 'Estética Automotiva BMW',
      caption: 'Box premium com base preta e destaque em verde vibrante BellaPlast.',
      category: 'Automotivo',
      tags: ['Automotivo'],
    },
    {
      id: '05-estetica-azul-cinza',
      src: 'assets/images/05-estetica-azul-cinza.jpg',
      title: 'Estética Automotiva Azul & Cinza',
      caption: 'Divisão de boxes de detalhamento com faixas azuis sobre base cinza.',
      category: 'Automotivo',
      tags: ['Automotivo'],
    },
    {
      id: '06-carro-vermelho-verde-preto',
      src: 'assets/images/06-carro-vermelho-verde-preto.jpg',
      title: 'Boxes de Lavagem Preto & Verde',
      caption: 'Área molhada com drenagem contínua, mantendo o box limpo e seguro.',
      category: 'Automotivo',
      tags: ['Automotivo'],
    },
    {
      id: '07-playground-verde',
      src: 'assets/images/07-playground-verde.jpg',
      title: 'Playground Infantil Verde',
      caption: 'Área externa recreativa com piso modular colorido, confortável e drenante.',
      category: 'Playground',
      tags: ['Playground'],
    },
    {
      id: '08-garagem-preto-vermelho',
      src: 'assets/images/08-garagem-preto-vermelho.jpg',
      title: 'Garagem Preto & Vermelho',
      caption: 'Garagem residencial com acabamento esportivo em preto e moldura vermelha.',
      category: 'Residencial',
      tags: ['Residencial', 'Automotivo'],
    },
    {
      id: '09-placa-preta-produto',
      src: 'assets/images/09-placa-preta-produto.jpg',
      title: 'Placa Modular 33×33×1,4 cm',
      caption: 'Estrutura vazada em 3D com travas macho e fêmea de encaixe rápido.',
      category: 'Produto',
      tags: ['Produto'],
    },
  ],

  /**
   * Depoimentos de exemplo — substitua pelos relatos reais dos seus clientes
   * do Instagram @bella__plast ou Google Avaliações quando desejar.
   */
  testimonials: [
    {
      quote: 'Montamos dois boxes de lavagem no sábado de manhã sem parar o estúdio. A drenagem segurou perfeitamente e o visual chamou a atenção de todos os clientes.',
      author: 'Rafael M.',
      context: 'Estética Automotiva · Piraquara/PR',
    },
    {
      quote: 'Fizemos o desenho da garagem pelo simulador, mandamos no WhatsApp e chegou tudo certinho nas cores preto e vermelho. Encaixe super firme para SUV.',
      author: 'Carlos H.',
      context: 'Garagem Residencial · Região Metropolitana',
    },
    {
      quote: 'Instalamos na área externa do playground. Depois da chuva a água escoa na hora e as crianças brincam sem poça nem escorregão.',
      author: 'Fernanda S.',
      context: 'Espaço Kids & Playground · Paraná',
    },
  ],
};
