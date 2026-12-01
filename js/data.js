/**
 * EcoXP • UFMS — Modelo de Dados Multi-Perfil (4 Painéis):
 * 1. Usuário Geral (user)
 * 2. Empresa Parceira (partner)
 * 3. Responsável pelo Recolhimento UFMS — Conferência Semanal (collector)
 * 4. Administrador (admin)
 */

window.ECOXP_DATA = (() => {
  const STORAGE_KEY = 'ecoxp_ufms_state_v3';
  const AI_CONFIG_KEY = 'ecoxp_ufms_ai_config_v1';
  const MAPS_KEY_STORAGE = 'ecoxp_ufms_gmaps_key_v1';

  const ROLES = {
    user: {
      id: 'user',
      label: 'Usuário Geral',
      shortLabel: 'Usuário',
      icon: 'person',
      color: '#4edea3',
      desc: 'Escaneie resíduos, descarte nos PEVs e troque EcoPts por produtos.'
    },
    partner: {
      id: 'partner',
      label: 'Empresa Parceira',
      shortLabel: 'Parceiro',
      icon: 'storefront',
      color: '#f59e0b',
      desc: 'Cadastre produtos/benefícios e valide cupons trocados pelos alunos.'
    },
    collector: {
      id: 'collector',
      label: 'Recolhimento UFMS',
      shortLabel: 'Coleta UFMS',
      icon: 'fact_check',
      color: '#4cd7f6',
      desc: 'Conferência semanal nos PEVs: valide entregas ou estorne pontos em caso de erro.'
    },
    admin: {
      id: 'admin',
      label: 'Administrador',
      shortLabel: 'ADM',
      icon: 'admin_panel_settings',
      color: '#adc6ff',
      desc: 'Gestão global, indicadores UFMS, empresas parceiras e configurações de IA.'
    }
  };

  const REJECTION_REASONS = [
    'Item físico divergente da categoria declarada no app',
    'Material proibido encontrado no PEV (ex.: lâmpada ou lixo comum)',
    'Item não localizado no coletor durante o recolhimento semanal',
    'Equipamento aparentemente funcional ou registro duplicado'
  ];

  const TEAM_MEMBERS = [
    { name: 'Rennan Baldutti', course: 'CST em Inteligência Artificial', campus: 'Câmpus Chapadão do Sul' },
    { name: 'Orleando Leite de Carvalho Dias', course: 'CST em Inteligência Artificial', campus: 'Polo Ponta Porã' },
    { name: 'Cleverson Henrique da Rocha Aquino', course: 'CST em Inteligência Artificial', campus: 'Câmpus Paranaíba' },
    { name: 'Juliana Coelho Pereira', course: 'Tecnologia da Informação', campus: 'Campo Grande' },
    { name: 'Karine Maria Lopes Pereira Fernandes', course: 'CST em Inteligência Artificial', campus: 'Polo Três Lagoas' }
  ];

  const DEFAULT_PARTNERS = [
    {
      id: 'partner-cafe',
      company: 'Café & Cantina Sustentável UFMS',
      cnpj: '12.345.678/0001-90',
      segment: 'Alimentação',
      campus: 'Todos os Câmpus UFMS',
      rewardTitle: 'Café Expresso ou Suco Natural (300ml)',
      rewardDesc: 'Apresente o cupom EcoXP no balcão da cantina participante.',
      pointsCost: 120,
      stock: 40,
      icon: 'local_cafe',
      color: '#4edea3',
      active: true
    },
    {
      id: 'partner-papelaria',
      company: 'Papelaria & Gráfica Acadêmica MS',
      cnpj: '23.456.789/0001-11',
      segment: 'Papelaria e Impressão',
      campus: 'Chapadão do Sul & CG',
      rewardTitle: 'Vale 25 Impressões ou Caderno Ecológico',
      rewardDesc: 'Válido para trabalhos acadêmicos ou cadernos reciclados.',
      pointsCost: 180,
      stock: 25,
      icon: 'menu_book',
      color: '#4cd7f6',
      active: true
    },
    {
      id: 'partner-tech',
      company: 'TechRepair Circular Informática',
      cnpj: '34.567.890/0001-22',
      segment: 'Tecnologia & Reparo',
      campus: 'Chapadão do Sul',
      rewardTitle: '20% OFF em Manutenção ou Cabo USB-C',
      rewardDesc: 'Incentivo ao reparo e extensão da vida útil de eletrônicos.',
      pointsCost: 260,
      stock: 15,
      icon: 'build',
      color: '#adc6ff',
      active: true
    },
    {
      id: 'partner-ecobag',
      company: 'EcoStore Universitária Parceira',
      cnpj: '45.678.901/0001-33',
      segment: 'Produtos Sustentáveis',
      campus: 'Rede Multi-Câmpus UFMS',
      rewardTitle: 'Copo Reutilizável ou Ecobag EcoXP',
      rewardDesc: 'Retirada mediante validação de cupom em pontos parceiros.',
      pointsCost: 350,
      stock: 18,
      icon: 'shopping_bag',
      color: '#f59e0b',
      active: true
    }
  ];

  const CATEGORIES = {
    pilhas: {
      id: 'pilhas',
      name: 'Pilhas e Baterias',
      shortName: 'Pilhas & Baterias',
      icon: 'battery_charging_full',
      color: '#f59e0b',
      badgeBg: 'rgba(245, 158, 11, 0.16)',
      points: 50,
      co2Kg: 0.18,
      waterLiters: 800,
      accepted: true,
      hazardLevel: 'ALTO',
      hazardTitle: 'Risco Químico e Metais Pesados',
      hazardText: 'Contém zinco, cádmio, lítio ou mercúrio. Nunca descarte em lixo comum ou reciclável convencional.',
      checklist: [
        'Isole os polos com fita adesiva se for bateria de lítio ou 9V.',
        'Se estiver estufada/vazando, entregue ao monitor ambiental (não coloque no coletor comum).',
        'Deposite no PEV de Pilhas e Baterias da UFMS.'
      ]
    },
    placas: {
      id: 'placas',
      name: 'Placas Eletrônicas e Componentes',
      shortName: 'Placas & Hardware',
      icon: 'memory',
      color: '#4edea3',
      badgeBg: 'rgba(78, 222, 163, 0.16)',
      points: 120,
      co2Kg: 0.65,
      waterLiters: 1200,
      accepted: true,
      hazardLevel: 'ALTO',
      hazardTitle: 'Risco Toxicológico Alto',
      hazardText: 'Placas de circuito contêm solda com chumbo e cobre. Destino obrigatório: logística reversa.',
      checklist: [
        'Remova a bateria CMOS (pilha moeda) e separe junto às pilhas.',
        'Não quebre capacitores nem queime a placa.',
        'Deposite no PEV de Eletroeletrônicos da UFMS.'
      ]
    },
    perifericos: {
      id: 'perifericos',
      name: 'Teclados, Mouses e Periféricos',
      shortName: 'Periféricos',
      icon: 'mouse',
      color: '#4cd7f6',
      badgeBg: 'rgba(76, 215, 246, 0.16)',
      points: 65,
      co2Kg: 0.35,
      waterLiters: 420,
      accepted: true,
      hazardLevel: 'MODERADO',
      hazardTitle: 'Plástico ABS + Placa Interna',
      hazardText: 'Contém circuito interno não aceito na coleta seletiva comum.',
      checklist: [
        'Confirme que não há possibilidade de reparo ou doação.',
        'Retire pilhas internas (em dispositivos sem fio).',
        'Deposite no PEV de Eletroeletrônicos.'
      ]
    },
    cabos: {
      id: 'cabos',
      name: 'Cabos, Fontes e Carregadores',
      shortName: 'Cabos & Carregadores',
      icon: 'cable',
      color: '#adc6ff',
      badgeBg: 'rgba(173, 198, 255, 0.16)',
      points: 40,
      co2Kg: 0.22,
      waterLiters: 280,
      accepted: true,
      hazardLevel: 'BAIXO',
      hazardTitle: 'Recuperação de Cobre e PVC',
      hazardText: 'Fios e carregadores danificados retornam à cadeia industrial por logística reversa.',
      checklist: [
        'Enrole o cabo para facilitar a triagem.',
        'Não corte nem queime o revestimento plástico.',
        'Deposite no PEV de Eletroeletrônicos.'
      ]
    },
    celulares: {
      id: 'celulares',
      name: 'Celulares e Pequenos Portáteis',
      shortName: 'Celulares',
      icon: 'smartphone',
      color: '#34d399',
      badgeBg: 'rgba(52, 211, 153, 0.16)',
      points: 100,
      co2Kg: 0.55,
      waterLiters: 1100,
      accepted: true,
      hazardLevel: 'ALTO',
      hazardTitle: 'Bateria de Lítio & Proteção de Dados',
      hazardText: 'Exige cuidado com a bateria interna e remoção de dados pessoais (LGPD).',
      checklist: [
        'Remova chip SIM, cartão SD e restaure para padrão de fábrica se ligar.',
        'Não perfure a tela nem force a bateria.',
        'Entregue no PEV autorizado UFMS com QR Code.'
      ]
    },
    lampadas: {
      id: 'lampadas',
      name: 'Lâmpadas (Fluorescentes / LED)',
      shortName: 'Lâmpadas (Proibido)',
      icon: 'lightbulb',
      color: '#ef4444',
      badgeBg: 'rgba(239, 68, 68, 0.20)',
      points: 0,
      co2Kg: 0,
      waterLiters: 0,
      accepted: false,
      hazardLevel: 'PROIBIDO NO PEV',
      hazardTitle: 'Material NÃO Aceito neste Coletor',
      hazardText: 'Conforme aviso do PEV (Green Eletron), lâmpadas contêm mercúrio/vidro frágil e NÃO podem ser descartadas no coletor de eletroeletrônicos.',
      checklist: [
        'NÃO deposite no PEV de eletroeletrônicos para evitar quebra e contaminação.',
        'Embrulhe intacta em papelão ou embalagem original.',
        'Leve a um ponto exclusivo da rede Reciclus ou manutenção predial.'
      ]
    },
    outro: {
      id: 'outro',
      name: 'Outro Resíduo Eletroeletrônico',
      shortName: 'Outro Eletrônico',
      icon: 'devices_other',
      color: '#adc6ff',
      badgeBg: 'rgba(173, 198, 255, 0.16)',
      points: 45,
      co2Kg: 0.25,
      waterLiters: 350,
      accepted: true,
      hazardLevel: 'CONFERÊNCIA MANUAL',
      hazardTitle: 'Item não identificado automaticamente pela IA',
      hazardText: 'A IA não reconheceu este objeto entre os itens cadastrados. Digite abaixo qual equipamento eletrônico está descartando para conferência semanal da UFMS.',
      checklist: [
        'Confirme que se trata de um item eletroeletrônico (não deposite lâmpadas ou lixo comum).',
        'Informe o nome do produto no campo abaixo para ajudar na triagem.',
        'O registro passará pela conferência semanal do responsável UFMS.'
      ]
    }
  };

  const CAMPUSES = {
    cpcs: {
      id: 'cpcs',
      shortName: 'CPCS • Chapadão do Sul',
      fullName: 'UFMS — Chapadão do Sul',
      city: 'Chapadão do Sul - MS',
      challengeTitle: 'Meta Piloto CPCS 2026.2',
      goalTarget: 100,
      initialValidated: 68,
      partner: 'Green Eletron / Cooperativa Parceira (Piloto)',
      mapBlocks: [
        { x: 14, y: 18, w: 30, h: 18, label: 'Bloco Central' },
        { x: 56, y: 15, w: 32, h: 20, label: 'Labs TI & Agro' },
        { x: 16, y: 58, w: 28, h: 20, label: 'Biblioteca' },
        { x: 58, y: 60, w: 30, h: 18, label: 'Convivência' }
      ],
      userPos: { x: 46, y: 48 },
      center: { lat: -18.7731, lng: -52.6177 },
      points: [
        { id: 'cpcs-central', code: 'UFMS-CPCS-01', name: 'PEV Bloco Administrativo', location: 'CPCS • Hall Principal (Térreo)', address: 'Rod. MS-306, Km 105 — Chapadão do Sul - MS', lat: -18.7731, lng: -52.6177, distance: '95m', hours: '07:00 às 22:00', status: 'Aberto', capacity: 38, capacityLabel: 'Disponível', x: 29, y: 28, accepts: ['pilhas', 'cabos', 'perifericos', 'placas', 'celulares'], responsible: 'Responsável Recolhimento CPCS', partner: 'Green Eletron / Parceria Local' },
        { id: 'cpcs-labs', code: 'UFMS-CPCS-02', name: 'PEV Laboratórios de TI', location: 'CPCS • Corredor de Laboratórios', address: 'UFMS CPCS — Bloco de Laboratórios, Chapadão do Sul - MS', lat: -18.7725, lng: -52.6169, distance: '180m', hours: '07:30 às 21:30', status: 'Aberto', capacity: 52, capacityLabel: 'Moderado', x: 72, y: 26, accepts: ['placas', 'perifericos', 'cabos', 'pilhas'], responsible: 'Técnico de Laboratório CPCS', partner: 'Triagem eletrônica piloto' },
        { id: 'cpcs-bib', code: 'UFMS-CPCS-03', name: 'PEV Biblioteca CPCS', location: 'CPCS • Hall de Leitura', address: 'UFMS CPCS — Biblioteca, Chapadão do Sul - MS', lat: -18.7737, lng: -52.6183, distance: '240m', hours: '07:30 às 21:00', status: 'Aberto', capacity: 24, capacityLabel: 'Livre', x: 30, y: 68, accepts: ['pilhas', 'cabos', 'celulares'], responsible: 'Equipe Biblioteca CPCS', partner: 'Pilhas e pequenos portáteis' }
      ],
      rankings: {
        mensal: [
          { unit: 'CST Inteligência Artificial', short: 'IA • UFMS', points: 4820, deposits: 312 },
          { unit: 'Engenharia Florestal', short: 'ENG. FLOR.', points: 3940, deposits: 258 },
          { unit: 'Agronomia', short: 'AGRO CPCS', points: 2890, deposits: 194 }
        ],
        geral: [
          { unit: 'UFMS Chapadão do Sul', short: 'CPCS', points: 18450, deposits: 1248 },
          { unit: 'Cidade Universitária (CG)', short: 'CG', points: 16920, deposits: 1120 },
          { unit: 'UFMS Ponta Porã', short: 'CPPP', points: 12340, deposits: 842 }
        ]
      }
    },
    cg: {
      id: 'cg',
      shortName: 'CG • Cidade Universitária',
      fullName: 'UFMS — Campo Grande',
      city: 'Campo Grande - MS',
      challengeTitle: 'Meta Cidade Universitária 2026.2',
      goalTarget: 100,
      initialValidated: 68,
      partner: 'Green Eletron / Cooperativa Recicla MS',
      mapBlocks: [
        { x: 12, y: 14, w: 30, h: 18, label: 'FACOM' },
        { x: 56, y: 14, w: 30, h: 18, label: 'FAENG' },
        { x: 12, y: 58, w: 28, h: 18, label: 'Rest. Univ.' },
        { x: 52, y: 60, w: 34, h: 18, label: 'Biblioteca Central' }
      ],
      userPos: { x: 45, y: 45 },
      center: { lat: -20.5023, lng: -54.6132 },
      points: [
        { id: 'cg-facom', code: 'UFMS-FAC-04', name: 'PEV FACOM — Hall Bloco 1', location: 'Faculdade de Computação • Térreo', address: 'Av. Costa e Silva, FACOM — Campo Grande - MS', lat: -20.5015, lng: -54.6134, distance: '140m', hours: '07:00 às 22:00', status: 'Aberto', capacity: 42, capacityLabel: 'Disponível', x: 27, y: 23, accepts: ['pilhas', 'cabos', 'perifericos', 'placas', 'celulares'], responsible: 'Responsável Recolhimento FACOM', partner: 'Green Eletron / Cooperativa' },
        { id: 'cg-faeng', code: 'UFMS-FAE-02', name: 'PEV FAENG — Engenharias', location: 'Faculdade de Engenharias • Corredor A', address: 'Av. Costa e Silva, FAENG — Campo Grande - MS', lat: -20.5032, lng: -54.6119, distance: '350m', hours: '07:00 às 22:00', status: 'Aberto', capacity: 18, capacityLabel: 'Livre', x: 71, y: 23, accepts: ['pilhas', 'placas', 'cabos', 'perifericos'], responsible: 'Técnico FAENG', partner: 'Acondicionamento de baterias' },
        { id: 'cg-ru', code: 'UFMS-RU-01', name: 'PEV Restaurante Universitário', location: 'RU • Entrada Principal', address: 'Cidade Universitária, RU — Campo Grande - MS', lat: -20.5008, lng: -54.6149, distance: '480m', hours: '07:00 às 20:00', status: 'Aberto', capacity: 67, capacityLabel: 'Moderado', x: 26, y: 67, accepts: ['pilhas', 'cabos', 'celulares'], responsible: 'Gestão Ambiental Procids', partner: 'Alto fluxo estudantil' }
      ],
      rankings: {
        mensal: [
          { unit: 'FACOM — Computação', short: 'FACOM', points: 4820, deposits: 312 },
          { unit: 'FAENG — Engenharias', short: 'FAENG', points: 3940, deposits: 258 },
          { unit: 'INBIO — Biociências', short: 'INBIO', points: 2890, deposits: 194 }
        ],
        geral: [
          { unit: 'Cidade Universitária (CG)', short: 'CG', points: 24500, deposits: 1620 },
          { unit: 'UFMS Chapadão do Sul', short: 'CPCS', points: 18450, deposits: 1248 },
          { unit: 'UFMS Três Lagoas', short: 'CPTL', points: 14210, deposits: 910 }
        ]
      }
    },
    cppp: {
      id: 'cppp',
      shortName: 'CPPP • Ponta Porã',
      fullName: 'UFMS — Ponta Porã',
      city: 'Ponta Porã - MS',
      challengeTitle: 'Meta Piloto CPPP 2026.2',
      goalTarget: 80,
      initialValidated: 54,
      partner: 'Parceria Piloto Fronteira',
      mapBlocks: [
        { x: 14, y: 18, w: 34, h: 20, label: 'Bloco Acadêmico' },
        { x: 56, y: 20, w: 30, h: 20, label: 'Labs TI' },
        { x: 30, y: 60, w: 40, h: 20, label: 'Biblioteca CPPP' }
      ],
      userPos: { x: 48, y: 48 },
      center: { lat: -22.5535, lng: -55.7163 },
      points: [
        { id: 'cppp-bloco', code: 'UFMS-CPPP-01', name: 'PEV Bloco Acadêmico CPPP', location: 'Ponta Porã • Hall Principal', address: 'Rua Itibiré Vieira, s/n — Ponta Porã - MS', lat: -22.5535, lng: -55.7163, distance: '110m', hours: '07:00 às 22:00', status: 'Aberto', capacity: 35, capacityLabel: 'Disponível', x: 31, y: 28, accepts: ['pilhas', 'cabos', 'perifericos', 'placas', 'celulares'], responsible: 'Responsável Recolhimento CPPP', partner: 'Rede UFMS Sustentável' },
        { id: 'cppp-bib', code: 'UFMS-CPPP-02', name: 'PEV Biblioteca CPPP', location: 'Entrada da Biblioteca', address: 'UFMS CPPP — Biblioteca, Ponta Porã - MS', lat: -22.5541, lng: -55.7157, distance: '240m', hours: '07:30 às 21:00', status: 'Aberto', capacity: 22, capacityLabel: 'Livre', x: 50, y: 70, accepts: ['pilhas', 'cabos', 'celulares'], responsible: 'Equipe Biblioteca CPPP', partner: 'Pilhas e Portáteis' }
      ],
      rankings: {
        mensal: [
          { unit: 'Ciência da Computação', short: 'CC CPPP', points: 3650, deposits: 228 },
          { unit: 'CST Inteligência Artificial', short: 'IA • Polo', points: 3120, deposits: 196 },
          { unit: 'Pedagogia', short: 'PED CPPP', points: 2180, deposits: 144 }
        ],
        geral: [
          { unit: 'UFMS Chapadão do Sul', short: 'CPCS', points: 18450, deposits: 1248 },
          { unit: 'Cidade Universitária (CG)', short: 'CG', points: 16920, deposits: 1120 },
          { unit: 'UFMS Ponta Porã', short: 'CPPP', points: 12340, deposits: 842 }
        ]
      }
    },
    cptl: {
      id: 'cptl',
      shortName: 'CPTL • Três Lagoas',
      fullName: 'UFMS — Três Lagoas',
      city: 'Três Lagoas - MS',
      challengeTitle: 'Meta Piloto CPTL 2026.2',
      goalTarget: 100,
      initialValidated: 61,
      partner: 'Cooperativa Parceira Três Lagoas',
      mapBlocks: [
        { x: 14, y: 18, w: 32, h: 20, label: 'Unidade II' },
        { x: 56, y: 18, w: 30, h: 20, label: 'Engenharias' },
        { x: 28, y: 60, w: 44, h: 20, label: 'Biblioteca CPTL' }
      ],
      userPos: { x: 48, y: 48 },
      center: { lat: -20.7852, lng: -51.7204 },
      points: [
        { id: 'cptl-u2', code: 'UFMS-CPTL-01', name: 'PEV Unidade II — Hall Central', location: 'CPTL • Bloco de Ensino', address: 'Av. Ranulpho Marques Leal, 3484 — Três Lagoas - MS', lat: -20.7852, lng: -51.7204, distance: '120m', hours: '07:00 às 22:00', status: 'Aberto', capacity: 44, capacityLabel: 'Disponível', x: 30, y: 28, accepts: ['pilhas', 'cabos', 'perifericos', 'placas', 'celulares'], responsible: 'Responsável Recolhimento CPTL', partner: 'Green Eletron / Parceria Local' }
      ],
      rankings: {
        mensal: [
          { unit: 'Sistemas de Informação', short: 'SI CPTL', points: 4210, deposits: 274 },
          { unit: 'Engenharia de Produção', short: 'EP CPTL', points: 3680, deposits: 230 },
          { unit: 'CST Inteligência Artificial', short: 'IA • Polo', points: 2940, deposits: 186 }
        ],
        geral: [
          { unit: 'UFMS Chapadão do Sul', short: 'CPCS', points: 18450, deposits: 1248 },
          { unit: 'Cidade Universitária (CG)', short: 'CG', points: 16920, deposits: 1120 },
          { unit: 'UFMS Três Lagoas', short: 'CPTL', points: 14210, deposits: 910 }
        ]
      }
    },
    cpar: {
      id: 'cpar',
      shortName: 'CPAR • Paranaíba',
      fullName: 'UFMS — Paranaíba',
      city: 'Paranaíba - MS',
      challengeTitle: 'Meta Piloto CPAR 2026.2',
      goalTarget: 80,
      initialValidated: 49,
      partner: 'Parceria Piloto Paranaíba',
      mapBlocks: [
        { x: 16, y: 18, w: 32, h: 20, label: 'Prédio Central' },
        { x: 56, y: 18, w: 30, h: 20, label: 'Lab Informática' },
        { x: 28, y: 60, w: 42, h: 20, label: 'Biblioteca CPAR' }
      ],
      userPos: { x: 48, y: 48 },
      center: { lat: -19.6776, lng: -51.1981 },
      points: [
        { id: 'cpar-central', code: 'UFMS-CPAR-01', name: 'PEV Prédio Central CPAR', location: 'Paranaíba • Hall de Entrada', address: 'Av. Pedro Pedrossian, 725 — Paranaíba - MS', lat: -19.6776, lng: -51.1981, distance: '105m', hours: '07:00 às 22:00', status: 'Aberto', capacity: 29, capacityLabel: 'Livre', x: 32, y: 28, accepts: ['pilhas', 'cabos', 'perifericos', 'placas', 'celulares'], responsible: 'Responsável Recolhimento CPAR', partner: 'Rede UFMS Sustentável' }
      ],
      rankings: {
        mensal: [
          { unit: 'CST Inteligência Artificial', short: 'IA • CPAR', points: 3420, deposits: 216 },
          { unit: 'Administração', short: 'ADM CPAR', points: 2840, deposits: 182 },
          { unit: 'Psicologia', short: 'PSI CPAR', points: 2310, deposits: 149 }
        ],
        geral: [
          { unit: 'UFMS Chapadão do Sul', short: 'CPCS', points: 18450, deposits: 1248 },
          { unit: 'Cidade Universitária (CG)', short: 'CG', points: 16920, deposits: 1120 },
          { unit: 'UFMS Paranaíba', short: 'CPAR', points: 9850, deposits: 645 }
        ]
      }
    }
  };

  function makeItemSvgDataUrl(title, accent, bg1, bg2, shapeSvg) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${bg1}"/><stop offset="100%" stop-color="${bg2}"/></linearGradient>
        <radialGradient id="glow" cx="50%" cy="48%" r="48%"><stop offset="0%" stop-color="${accent}" stop-opacity="0.30"/><stop offset="100%" stop-color="${accent}" stop-opacity="0"/></radialGradient>
      </defs>
      <rect width="640" height="400" fill="url(#g)"/><rect width="640" height="400" fill="url(#glow)"/>
      ${shapeSvg}
      <text x="320" y="372" fill="#dae2fd" opacity="0.55" font-family="sans-serif" font-size="13" text-anchor="middle" letter-spacing="2">${title}</text>
    </svg>`;
    return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg);
  }

  const DEMO_PRESETS = [
    {
      id: 'preset-pilha', label: 'Pilha AA', chipIcon: 'battery_charging_full',
      itemName: 'Pilha Alcalina AA / Célula de Lítio', categoryId: 'pilhas', confidence: 97.4,
      imageUrl: makeItemSvgDataUrl('AMOSTRA • PILHAS E BATERIAS', '#f59e0b', '#0c162b', '#1b1a14',
        `<g transform="translate(190,105)"><rect x="20" y="25" width="220" height="110" rx="18" fill="#1e293b" stroke="#f59e0b" stroke-width="4"/><rect x="240" y="54" width="22" height="52" rx="6" fill="#f59e0b"/><rect x="36" y="40" width="90" height="80" rx="10" fill="#f59e0b" opacity="0.88"/><text x="81" y="92" fill="#0b1326" font-family="sans-serif" font-weight="800" font-size="34" text-anchor="middle">AA</text><path d="M185 52 L162 84 H184 L172 114 L212 76 H188 Z" fill="#4edea3"/></g>`)
    },
    {
      id: 'preset-placa', label: 'Placa-Mãe', chipIcon: 'memory',
      itemName: 'Placa Eletrônica / Circuito Impresso', categoryId: 'placas', confidence: 96.8,
      imageUrl: makeItemSvgDataUrl('AMOSTRA • HARDWARE', '#4edea3', '#071422', '#0a2925',
        `<g transform="translate(175,75)"><rect x="10" y="10" width="270" height="205" rx="16" fill="#0d3b32" stroke="#4edea3" stroke-width="3.5"/><rect x="95" y="65" width="96" height="96" rx="10" fill="#131b2e" stroke="#4cd7f6" stroke-width="3"/><path d="M95 90 H45 V50 M95 130 H35 V175 M191 95 H245 V45 M191 135 H255 V185" stroke="#4edea3" stroke-width="3" fill="none"/><circle cx="45" cy="50" r="6" fill="#4cd7f6"/><circle cx="245" cy="45" r="6" fill="#4cd7f6"/></g>`)
    },
    {
      id: 'preset-mouse', label: 'Mouse', chipIcon: 'mouse',
      itemName: 'Mouse Óptico Quebrado + Cabo USB', categoryId: 'perifericos', confidence: 95.2,
      imageUrl: makeItemSvgDataUrl('AMOSTRA • PERIFÉRICOS', '#4cd7f6', '#091224', '#12263a',
        `<g transform="translate(230,68)"><rect x="28" y="30" width="124" height="190" rx="60" fill="#171f33" stroke="#4cd7f6" stroke-width="4"/><line x1="90" y1="30" x2="90" y2="108" stroke="#4cd7f6" stroke-width="2.5" opacity="0.7"/><line x1="28" y1="108" x2="152" y2="108" stroke="#4cd7f6" stroke-width="2.5" opacity="0.7"/><rect x="81" y="56" width="18" height="34" rx="9" fill="#4edea3"/></g>`)
    },
    {
      id: 'preset-cabo', label: 'Carregador', chipIcon: 'cable',
      itemName: 'Carregador USB-C Danificado', categoryId: 'cabos', confidence: 94.6,
      imageUrl: makeItemSvgDataUrl('AMOSTRA • CABOS', '#adc6ff', '#0b1326', '#182342',
        `<g transform="translate(150,90)"><rect x="30" y="55" width="90" height="86" rx="14" fill="#1e293b" stroke="#adc6ff" stroke-width="3.5"/><path d="M120 98 C190 98 180 36 240 36 C300 36 290 154 230 154 C190 154 205 104 285 104" stroke="#4cd7f6" stroke-width="7" fill="none" stroke-linecap="round"/><rect x="284" y="88" width="44" height="32" rx="7" fill="#1e293b" stroke="#4edea3" stroke-width="3"/></g>`)
    },
    {
      id: 'preset-lampada', label: 'Lâmpada (Proibido)', chipIcon: 'warning',
      itemName: 'Lâmpada Fluorescente Compacta', categoryId: 'lampadas', confidence: 98.1,
      imageUrl: makeItemSvgDataUrl('ALERTA • NÃO ACEITO NO PEV', '#ef4444', '#1c0a12', '#2b0d14',
        `<g transform="translate(230,55)"><path d="M90 22 C44 22 18 58 18 96 C18 128 42 146 54 174 H126 C138 146 162 128 162 96 C162 58 136 22 90 22 Z" fill="#2d1720" stroke="#ef4444" stroke-width="4"/><rect x="58" y="176" width="64" height="16" rx="5" fill="#94a3b8"/><circle cx="90" cy="96" r="40" fill="none" stroke="#ef4444" stroke-width="5"/><line x1="62" y1="68" x2="118" y2="124" stroke="#ef4444" stroke-width="5" stroke-linecap="round"/></g>`)
    }
  ];

  function createDefaultState() {
    return {
      acceptedTerms: false,
      tourCompleted: false,
      role: 'user', // 'user' | 'partner' | 'collector' | 'admin'
      user: {
        name: 'Juliana Coelho',
        rga: '0000.0000.000-0',
        course: 'Tecnologia da Informação',
        campusId: 'cpcs'
      },
      points: 480,
      xpInLevel: 70,
      level: 3,
      levelTitle: 'Guardião Tech',
      validatedCountBonus: 0,
      co2Kg: 14.2,
      waterLiters: 4200,
      categoryCounts: {
        pilhas: 29,
        cabos: 18,
        perifericos: 12,
        placas: 6,
        celulares: 3,
        outro: 2
      },
      partners: JSON.parse(JSON.stringify(DEFAULT_PARTNERS)),
      redeemedCoupons: [
        {
          code: 'ECO-CAFE-42',
          company: 'Café & Cantina Sustentável UFMS',
          rewardTitle: 'Café Expresso ou Suco Natural (300ml)',
          userName: 'Juliana Coelho',
          cost: 120,
          date: '27/11/2026 16:10',
          used: false
        }
      ],
      // Fila semanal de entregas para conferência do responsável pelo recolhimento da UFMS
      deposits: [
        {
          id: 'dep-101',
          protocol: 'ECOXP-2026-0912',
          date: '28/11/2026 10:25',
          weekLabel: 'Semana 48 (24/11 a 30/11)',
          userName: 'Juliana Coelho',
          userCourse: 'Tecnologia da Informação',
          isCurrentUser: true,
          item: 'Mouse Óptico Quebrado + Cabo USB',
          categoryId: 'perifericos',
          pointCode: 'UFMS-CPCS-01',
          pointName: 'PEV Bloco Administrativo',
          points: 65,
          photoUrl: DEMO_PRESETS[2].imageUrl,
          status: 'pending', // 'pending' | 'approved' | 'rejected'
          rejectionReason: '',
          auditedAt: ''
        },
        {
          id: 'dep-102',
          protocol: 'ECOXP-2026-0908',
          date: '27/11/2026 15:40',
          weekLabel: 'Semana 48 (24/11 a 30/11)',
          userName: 'Lucas Santana',
          userCourse: 'CST Inteligência Artificial',
          isCurrentUser: false,
          item: 'Placa-Mãe Legada DDR3',
          categoryId: 'placas',
          pointCode: 'UFMS-CPCS-02',
          pointName: 'PEV Laboratórios de TI',
          points: 120,
          photoUrl: DEMO_PRESETS[1].imageUrl,
          status: 'pending',
          rejectionReason: '',
          auditedAt: ''
        },
        {
          id: 'dep-103',
          protocol: 'ECOXP-2026-0895',
          date: '26/11/2026 09:15',
          weekLabel: 'Semana 48 (24/11 a 30/11)',
          userName: 'Juliana Coelho',
          userCourse: 'Tecnologia da Informação',
          isCurrentUser: true,
          item: 'Pilhas Alcalinas AA (4x)',
          categoryId: 'pilhas',
          pointCode: 'UFMS-CPCS-01',
          pointName: 'PEV Bloco Administrativo',
          points: 50,
          photoUrl: DEMO_PRESETS[0].imageUrl,
          status: 'approved',
          rejectionReason: '',
          auditedAt: '27/11/2026 17:30'
        }
      ],
      staffNotifications: [], // Alertas enviados ao ADM e ao Coletor UFMS ao ler QR Code e enviar foto
      userAlerts: [] // Avisos de estorno ou validação semanal para o usuário geral
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultState();
      const parsed = JSON.parse(raw);
      return Object.assign(createDefaultState(), parsed);
    } catch (e) {
      return createDefaultState();
    }
  }

  function saveState(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {}
  }

  function resetState() {
    const fresh = createDefaultState();
    saveState(fresh);
    return fresh;
  }

  function loadAIConfig() {
    try {
      const raw = localStorage.getItem(AI_CONFIG_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return {
      provider: 'gemini',
      apiKey: '',
      model: 'gemini-2.5-flash',
      proxyUrl: './api/ai.php',
      openaiBaseUrl: 'https://api.openai.com/v1'
    };
  }

  function saveAIConfig(cfg) {
    try {
      localStorage.setItem(AI_CONFIG_KEY, JSON.stringify(cfg));
    } catch (e) {}
  }

  function loadMapsKey() {
    try {
      return localStorage.getItem(MAPS_KEY_STORAGE) || '';
    } catch (e) {
      return '';
    }
  }

  function saveMapsKey(key) {
    try {
      localStorage.setItem(MAPS_KEY_STORAGE, String(key || '').trim());
    } catch (e) {}
  }

  return {
    ROLES,
    REJECTION_REASONS,
    TEAM_MEMBERS,
    DEFAULT_PARTNERS,
    CATEGORIES,
    CAMPUSES,
    DEMO_PRESETS,
    loadState,
    saveState,
    resetState,
    loadAIConfig,
    saveAIConfig,
    loadMapsKey,
    saveMapsKey
  };
})();
