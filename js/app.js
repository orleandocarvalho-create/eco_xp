/**
 * EcoXP • UFMS — Controlador Multi-Perfil (4 Painéis):
 * 1. Usuário Geral (user)
 * 2. Empresa Parceira (partner)
 * 3. Responsável pelo Recolhimento UFMS — Conferência Semanal e Estorno (collector)
 * 4. Administrador (admin — inclui gestão global e API de IA discreta)
 */

(() => {
  const {
    ROLES,
    REJECTION_REASONS,
    TEAM_MEMBERS,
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
  } = window.ECOXP_DATA;

  const AI = window.ECOXP_AI;

  let state = loadState();
  let currentView = state.acceptedTerms ? getDefaultViewForRole(state.role) : 'welcome';
  let currentRankPeriod = 'mensal';
  let collectorFilter = 'pending';
  let pendingRejectId = null;
  let pendingProductId = null; // produto escolhido no catálogo da página inicial
  let selectedPointId = null;
  let mapSatelliteMode = false;
  let gmapInstance = null;
  let gmapMarkers = [];
  let gmapDirectionsRenderer = null;
  let gmapsScriptLoaded = false;
  let cameraStream = null;
  let valCameraStream = null;
  let deferredInstallPrompt = null;
  let pwaDismissed = false;
  let tourStepIdx = 0;

  let scanSession = {
    itemName: DEMO_PRESETS[0].itemName,
    categoryId: DEMO_PRESETS[0].categoryId,
    confidence: DEMO_PRESETS[0].confidence,
    accepted: true,
    imageUrl: DEMO_PRESETS[0].imageUrl
  };

  let validationSession = {
    qrVerified: false,
    pevCode: '',
    pevName: '',
    photoReady: false,
    photoUrl: '',
    itemName: '',
    categoryId: 'pilhas',
    accepted: true,
    lastEarnedPoints: 0,
    lastProtocol: ''
  };

  let chatHistory = [
    {
      role: 'model',
      isAlert: false,
      text: 'Olá! Sou o EcoBot UFMS. Posso orientar sobre descarte de pilhas, baterias inchadas, lâmpadas (proibidas no PEV), troca de EcoPts e LGPD. Como posso ajudar?',
      citation: 'PNRS (Lei 12.305/2010) • Base Validada UFMS',
      time: 'Agora'
    }
  ];

  // Menus específicos de cada um dos 4 painéis
  const ROLE_NAVS = {
    user: [
      { view: 'inicio', label: 'Início', icon: 'home', tourMob: '', tourDesk: '' },
      { view: 'scanner', label: 'Scanner IA', icon: 'document_scanner', tourMob: 'tour-mob-scanner', tourDesk: 'tour-desk-scanner' },
      { view: 'descarte', label: 'Descarte', icon: 'location_on', tourMob: 'tour-mob-descarte', tourDesk: 'tour-desk-descarte' },
      { view: 'trocas', label: 'Trocar', icon: 'redeem', tourMob: 'tour-mob-trocas', tourDesk: 'tour-desk-trocas' },
      { view: 'comunidade', label: 'EcoBot', icon: 'smart_toy', tourMob: 'tour-mob-comunidade', tourDesk: 'tour-desk-comunidade' }
    ],
    partner: [
      { view: 'partner-home', label: 'Painel Parceiro', icon: 'storefront' },
      { view: 'partner-register', label: 'Cadastrar Benefício', icon: 'add_business' },
      { view: 'partner-coupons', label: 'Validar Cupons', icon: 'confirmation_number' }
    ],
    collector: [
      { view: 'collector-weekly', label: 'Conferência Semanal', icon: 'fact_check' }
    ],
    admin: [
      { view: 'admin-overview', label: 'Visão Geral', icon: 'analytics' },
      { view: 'admin-partners', label: 'Parceiros', icon: 'storefront' },
      { view: 'admin-settings', label: 'Configurações IA', icon: 'tune' }
    ]
  };

  const VIEW_TITLES = {
    welcome: 'Bem-vindo',
    inicio: 'Início',
    scanner: 'Scanner IA',
    descarte: 'Descarte UFMS',
    trocas: 'Trocar EcoPts',
    comunidade: 'EcoBot & Ranking',
    'partner-home': 'Painel da Empresa',
    'partner-register': 'Cadastrar Benefício',
    'partner-coupons': 'Validar Cupons',
    'collector-weekly': 'Recolhimento Semanal UFMS',
    'admin-overview': 'Administração • Visão Geral',
    'admin-partners': 'Administração • Parceiros',
    'admin-settings': 'Administração • Configurações IA'
  };

  const TOUR_STEPS = [
    {
      targetId: 'tour-target-balance',
      desktopTargetId: 'tour-target-balance',
      title: '1. Seu Saldo de EcoPts',
      desc: 'Seus pontos sobem ao registrar descartes e podem ser trocados por produtos reais. Fique atento também ao status da conferência semanal da UFMS.'
    },
    {
      targetId: 'tour-mob-scanner',
      desktopTargetId: 'tour-desk-scanner',
      title: '2. Scanner com Inteligência Artificial',
      desc: 'Fotografe o resíduo ou teste uma amostra. A IA identifica o material, bloqueia itens proibidos (como lâmpadas) e pede sua confirmação.'
    },
    {
      targetId: 'tour-mob-descarte',
      desktopTargetId: 'tour-desk-descarte',
      title: '3. Mapa PEVs & Registro via QR Code',
      desc: 'Localize o coletor físico na UFMS e leia o QR Code. Sua entrega vai para a conferência semanal do responsável pelo recolhimento.'
    },
    {
      targetId: 'tour-mob-trocas',
      desktopTargetId: 'tour-desk-trocas',
      title: '4. Trocar Pontos por Produtos',
      desc: 'Resgate cupons de descontos e produtos cadastrados pelas empresas parceiras da rede EcoXP.'
    },
    {
      targetId: 'tour-mob-comunidade',
      desktopTargetId: 'tour-desk-comunidade',
      title: '5. EcoBot IA & Rankings UFMS',
      desc: 'Tire dúvidas ambientais com o EcoBot baseado na PNRS e acompanhe o ranking do seu câmpus.'
    }
  ];

  const $ = (id) => document.getElementById(id);

  function getDefaultViewForRole(role) {
    if (role === 'partner') return 'partner-home';
    if (role === 'collector') return 'collector-weekly';
    if (role === 'admin') return 'admin-overview';
    return 'inicio';
  }

  function getCampus() {
    return CAMPUSES[state.user.campusId] || CAMPUSES.cpcs;
  }

  function showToast(msg, icon = 'check_circle') {
    const toast = $('eco-toast');
    if (!toast) return;
    $('toast-msg').textContent = msg;
    $('toast-icon').textContent = icon;
    toast.classList.add('show');
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => toast.classList.remove('show'), 3000);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatTimeNow() {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  /* ========================================================================
   * RENDERIZAÇÃO DE NAVEGAÇÃO POR PERFIL & TROCA DE PAINEL
   * ====================================================================== */
  function renderRoleNavigation() {
    const role = ROLES[state.role] || ROLES.user;
    const navItems = ROLE_NAVS[state.role] || ROLE_NAVS.user;

    // Badge do perfil no cabeçalho
    const badge = $('header-role-badge');
    badge.textContent = role.shortLabel;
    badge.style.color = role.color;
    badge.style.backgroundColor = `${role.color}22`;

    // Desktop Top Nav
    const deskNav = $('desktop-nav');
    deskNav.innerHTML = navItems
      .map(
        (item) => `
      <button type="button" ${item.tourDesk ? `id="${item.tourDesk}"` : ''} data-nav="${item.view}" class="desk-nav-item ${currentView === item.view ? 'active' : ''} px-3.5 py-2 rounded-xl text-xs font-semibold text-on-surface-variant hover:text-on-surface flex items-center gap-1.5 transition-colors">
        <span class="material-symbols-outlined text-[18px]">${item.icon}</span>
        <span>${item.label}</span>
      </button>`
      )
      .join('');

    // Mobile Bottom Nav
    const mobGrid = $('mobile-nav-grid');
    mobGrid.className = `grid h-16 px-1`;
    mobGrid.style.gridTemplateColumns = `repeat(${navItems.length}, minmax(0, 1fr))`;
    mobGrid.innerHTML = navItems
      .map(
        (item) => `
      <button type="button" ${item.tourMob ? `id="${item.tourMob}"` : ''} data-nav="${item.view}" class="nav-item ${currentView === item.view ? 'active' : ''} flex flex-col items-center justify-center gap-0.5 text-on-surface-variant">
        <span class="nav-icon-wrap w-10 h-7 rounded-full flex items-center justify-center">
          <span class="material-symbols-outlined text-[20px]">${item.icon}</span>
        </span>
        <span class="text-[10px] font-semibold truncate max-w-full px-1">${item.label}</span>
      </button>`
      )
      .join('');

    // Bind cliques nos novos botões
    document.querySelectorAll('#desktop-nav [data-nav], #mobile-nav-grid [data-nav]').forEach((btn) => {
      btn.addEventListener('click', () => navigateTo(btn.dataset.nav));
    });
  }

  function switchRole(newRole, skipTermsCheck = false) {
    if (!ROLES[newRole]) return;
    if (!skipTermsCheck && !state.acceptedTerms) {
      if (!$('welcome-accept-check').checked) {
        showToast('Aceite os Termos de Uso, Privacidade e LGPD para continuar.', 'warning');
        return;
      }
      state.acceptedTerms = true;
    }
    state.role = newRole;
    saveState(state);
    closeSheet('sheet-roles');
    closeSheet('sheet-menu');
    const targetView = getDefaultViewForRole(newRole);
    navigateTo(targetView);
    showToast(`Painel ativo: ${ROLES[newRole].label}`, ROLES[newRole].icon);

    if (newRole === 'user' && !state.tourCompleted) {
      startTour();
    }
  }

  function renderRolesSwitcherSheet() {
    $('roles-switcher-list').innerHTML = Object.values(ROLES)
      .map((r) => {
        const isCurrent = state.role === r.id;
        return `
          <button type="button" data-pick-role="${r.id}" class="w-full p-3.5 rounded-xl ${isCurrent ? 'clean-card-emerald' : 'bg-surface-high/80 hover:bg-surface-highest'} text-left flex items-center justify-between gap-3 transition-colors">
            <div class="flex items-center gap-3 min-w-0">
              <div class="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0" style="background:${r.color}22; color:${r.color}">
                <span class="material-symbols-outlined text-[22px]">${r.icon}</span>
              </div>
              <div class="min-w-0">
                <div class="flex items-center gap-2">
                  <span class="text-xs font-bold text-on-surface">${r.label}</span>
                  ${isCurrent ? '<span class="px-1.5 py-0.5 rounded bg-primary/20 text-primary text-[9px] font-bold">ATIVO</span>' : ''}
                </div>
                <span class="text-[11px] text-on-surface-variant block truncate">${r.desc}</span>
              </div>
            </div>
            <span class="material-symbols-outlined text-on-surface-variant text-[18px]">chevron_right</span>
          </button>`;
      })
      .join('');

    $('roles-switcher-list').querySelectorAll('[data-pick-role]').forEach((btn) => {
      btn.addEventListener('click', () => switchRole(btn.dataset.pickRole, true));
    });
  }

  function navigateTo(view) {
    if (!VIEW_TITLES[view]) view = getDefaultViewForRole(state.role);
    if (currentView === 'scanner' && view !== 'scanner') stopCamera();
    if (currentView === 'descarte' && view !== 'descarte') stopValCamera();
    if (view !== 'descarte') pendingProductId = null;
    currentView = view;

    const isWelcome = view === 'welcome';
    $('app-header').classList.toggle('hidden', isWelcome);
    $('app-nav').classList.toggle('hidden', isWelcome);
    $('app-main').classList.toggle('welcome-mode', isWelcome);
    $('app-footer').classList.toggle('welcome-footer', isWelcome);

    if (!isWelcome) renderRoleNavigation();

    document.querySelectorAll('.view-section').forEach((sec) => {
      sec.classList.toggle('active', sec.id === `view-${view}`);
    });

    $('header-title').textContent = VIEW_TITLES[view];
    window.scrollTo({ top: 0, behavior: 'instant' });

    if (view === 'inicio') renderDashboard();
    if (view === 'descarte') {
      renderMapView();
      renderValidationView();
    }
    if (view === 'trocas') renderStoreView();
    if (view === 'comunidade') {
      renderChat();
      renderRanking();
    }
    if (view === 'partner-home') renderPartnerPortal();
    if (view === 'partner-coupons') renderPartnerCouponsView();
    if (view === 'collector-weekly') renderCollectorView();
    if (view === 'admin-overview') renderAdminOverview();
    if (view === 'admin-partners') renderAdminPartners();
    if (view === 'admin-settings') fillAISettingsForm();
  }

  /* ========================================================================
   * TELA INICIAL & DOCUMENTOS LEGAIS (RODAPÉ + BOAS-VINDAS)
   * ====================================================================== */
  function renderWelcomeTeam() {
    $('welcome-team-list').innerHTML = TEAM_MEMBERS.map(
      (m) => `
      <div class="bg-surface-lowest/70 rounded-xl p-2.5 border border-white/5">
        <span class="text-xs font-bold text-on-surface block truncate">${escapeHtml(m.name)}</span>
        <span class="text-[10px] text-on-surface-variant block truncate">${escapeHtml(m.course)} • <strong class="text-secondary">${escapeHtml(m.campus)}</strong></span>
      </div>`
    ).join('');
  }

  function openLegalModal(type) {
    if (type === 'terms') {
      $('legal-title').textContent = 'Termos de Uso — EcoXP • UFMS';
      $('legal-body').innerHTML = `
        <p><strong class="text-on-surface">1. Objeto:</strong> O EcoXP é um protótipo universitário criado pela Equipe Skylia para o Hackathon do Núcleo de Formação Cidadã da UFMS (2026.2), voltado ao incentivo do descarte correto de resíduos eletroeletrônicos.</p>
        <p><strong class="text-on-surface">2. Regras de Descarte (PNRS):</strong> Aceitamos pilhas, baterias portáteis, cabos, carregadores, periféricos, placas e celulares. Conforme aviso no coletor físico, <strong>lâmpadas não são aceitas</strong> no PEV de eletroeletrônicos.</p>
        <p><strong class="text-on-surface">3. Auditoria Semanal e Estorno:</strong> Pontos gerados no QR Code passam por conferência física semanal pelo responsável da UFMS. Caso seja constatado erro ou divergência, os EcoPts correspondentes serão removidos do saldo do usuário.</p>
        <p><strong class="text-on-surface">4. Consumo Consciente:</strong> Não incentivamos o descarte de aparelhos ainda funcionais; priorize sempre o reuso ou reparo.</p>`;
    } else if (type === 'privacy') {
      $('legal-title').textContent = 'Política de Privacidade';
      $('legal-body').innerHTML = `
        <p><strong class="text-on-surface">1. Coleta Mínima:</strong> Utilizamos apenas nome, curso/câmpus e histórico de descartes necessários para pontuação, conferência semanal e troca de cupons em empresas parceiras.</p>
        <p><strong class="text-on-surface">2. Imagens do Scanner IA:</strong> As fotografias de resíduos são processadas somente sob ação explícita do usuário para classificação assistida e não são divulgadas publicamente.</p>
        <p><strong class="text-on-surface">3. Dados de Empresas Parceiras:</strong> Informações comerciais (nome, CNPJ, oferta e contato) destinam-se exclusivamente à vitrine de benefícios EcoXP.</p>`;
    } else if (type === 'lgpd') {
      $('legal-title').textContent = 'Conformidade LGPD (Lei nº 13.709/2018)';
      $('legal-body').innerHTML = `
        <p><strong class="text-on-surface">Transparência e Consentimento:</strong> O tratamento de dados no EcoXP observa os princípios de finalidade, necessidade, segurança e transparência previstos na LGPD.</p>
        <p><strong class="text-on-surface">Direitos do Titular:</strong> O usuário pode consultar seus registros, revisar a supervisão humana na IA e solicitar exclusão/reset dos dados locais a qualquer momento.</p>
        <p><strong class="text-on-surface">Proteção em Dispositivos Descartados:</strong> Antes de descartar celulares ou computadores, remova chips e realize a restauração de fábrica para proteger seus dados pessoais.</p>`;
    } else {
      $('legal-title').textContent = 'Direitos Autorais & Equipe Desenvolvedora';
      $('legal-body').innerHTML = `
        <p><strong class="text-on-surface">© 2026 EcoXP • Equipe Skylia — UFMS.</strong> Todos os direitos autorais resguardados aos estudantes autores, conforme item 10.2 e 11.1 do Edital nº 01/2026-PROGRAD-PROECE-PROCIDS-AGINOVA-AGEAD/UFMS.</p>
        <p><strong class="text-on-surface">Autores (Equipe Skylia):</strong><br/>• Rennan Baldutti (CST em Inteligência Artificial — Chapadão do Sul)<br/>• Orleando Leite de Carvalho Dias (CST em Inteligência Artificial — Ponta Porã)<br/>• Cleverson Henrique da Rocha Aquino (CST em Inteligência Artificial — Paranaíba)<br/>• Juliana Coelho Pereira (Tecnologia da Informação — Campo Grande)<br/>• Karine Maria Lopes Pereira Fernandes (CST em Inteligência Artificial — Três Lagoas)</p>`;
    }
    openSheet('sheet-legal');
  }

  /* ========================================================================
   * TOUR INTERATIVO DE TOOLTIPS (PRIMEIRO ACESSO DO USUÁRIO)
   * ====================================================================== */
  function startTour() {
    if (state.role !== 'user') {
      state.role = 'user';
      saveState(state);
    }
    navigateTo('inicio');
    tourStepIdx = 0;
    $('tour-overlay').classList.add('open');
    setTimeout(renderTourStep, 120);
  }

  function closeTour(markDone = true) {
    $('tour-overlay').classList.remove('open');
    if (markDone) {
      state.tourCompleted = true;
      saveState(state);
    }
  }

  function renderTourStep() {
    const step = TOUR_STEPS[tourStepIdx];
    const isDesktop = window.innerWidth >= 768;
    const target = $(isDesktop && step.desktopTargetId ? step.desktopTargetId : step.targetId);
    const spot = $('tour-spotlight');
    const tip = $('tour-tooltip');
    if (!target) return;

    const rect = target.getBoundingClientRect();
    const pad = 6;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    const top = Math.max(8, rect.top - pad);
    const left = Math.max(8, rect.left - pad);
    const width = Math.min(vw - 16, rect.width + pad * 2);
    const height = rect.height + pad * 2;

    spot.style.top = `${top}px`;
    spot.style.left = `${left}px`;
    spot.style.width = `${width}px`;
    spot.style.height = `${height}px`;

    $('tour-step-badge').textContent = `Passo ${tourStepIdx + 1} de ${TOUR_STEPS.length}`;
    $('tour-title').textContent = step.title;
    $('tour-desc').textContent = step.desc;
    $('btn-tour-prev').style.visibility = tourStepIdx === 0 ? 'hidden' : 'visible';
    $('btn-tour-next').textContent = tourStepIdx === TOUR_STEPS.length - 1 ? 'Concluir' : 'Próximo';

    const tipWidth = Math.min(360, vw - 32);
    const clampedLeft = Math.max(16, Math.min(vw - tipWidth - 16, left + width / 2 - tipWidth / 2));
    tip.style.left = `${clampedLeft}px`;

    if (top > vh * 0.55) {
      tip.style.top = 'auto';
      tip.style.bottom = `${vh - top + 14}px`;
    } else {
      tip.style.bottom = 'auto';
      tip.style.top = `${Math.min(vh - 200, top + height + 14)}px`;
    }
  }

  /* ========================================================================
   * PAINEL 1: USUÁRIO GERAL
   * ====================================================================== */
  function renderDashboard() {
    const campus = getCampus();
    $('dash-campus-select').value = campus.id;
    $('dash-user-name').textContent = state.user.name.split(' ')[0];
    $('dash-points').textContent = state.points.toLocaleString('pt-BR');
    $('dash-level-text').textContent = `Nível ${state.level} • ${state.levelTitle}`;
    $('dash-xp-text').textContent = `${state.xpInLevel} / 100 XP`;
    $('dash-xp-bar').style.width = `${Math.min(100, state.xpInLevel)}%`;

    const approvedCount = state.deposits.filter((d) => d.status === 'approved').length;
    const total = campus.initialValidated + state.validatedCountBonus;
    const pct = Math.min(100, Math.round((total / campus.goalTarget) * 100));
    $('dash-challenge-title').textContent = campus.challengeTitle;
    $('dash-challenge-pct').textContent = `${pct}%`;
    $('dash-challenge-bar').style.width = `${pct}%`;
    $('dash-challenge-count').textContent = `${total} de ${campus.goalTarget} descartes (${approvedCount} auditados)`;
    $('dash-co2').textContent = `${state.co2Kg.toFixed(1)} kg CO₂ est.`;

    // Alertas de estorno / auditoria semanal para o usuário
    const alertsBox = $('user-audit-alerts');
    if (state.userAlerts.length) {
      alertsBox.innerHTML = state.userAlerts
        .slice(0, 3)
        .map(
          (al, idx) => `
        <div class="${al.type === 'rejected' ? 'clean-card-danger' : 'clean-card-emerald'} rounded-2xl p-3.5 flex items-start justify-between gap-3">
          <div class="flex items-start gap-2.5 min-w-0">
            <span class="material-symbols-outlined text-[20px] ${al.type === 'rejected' ? 'text-error' : 'text-primary'} mt-0.5">${al.type === 'rejected' ? 'error' : 'verified'}</span>
            <div class="text-xs">
              <strong class="block ${al.type === 'rejected' ? 'text-red-200' : 'text-primary'}">${escapeHtml(al.title)}</strong>
              <p class="text-on-surface/90 mt-0.5">${escapeHtml(al.message)}</p>
            </div>
          </div>
          <button type="button" data-dismiss-alert="${idx}" class="text-on-surface-variant hover:text-on-surface flex-shrink-0">
            <span class="material-symbols-outlined text-[17px]">close</span>
          </button>
        </div>`
        )
        .join('');
      alertsBox.querySelectorAll('[data-dismiss-alert]').forEach((b) => {
        b.addEventListener('click', () => {
          state.userAlerts.splice(Number(b.dataset.dismissAlert), 1);
          saveState(state);
          renderDashboard();
        });
      });
    } else {
      alertsBox.innerHTML = '';
    }

    // Lista de descartes do próprio usuário com status semanal
    const myDeps = state.deposits.filter((d) => d.isCurrentUser).slice(0, 4);
    $('user-deposits-status-list').innerHTML = myDeps.length
      ? myDeps
          .map((d) => {
            const stMap = {
              pending: { cls: 'bg-amber-500/20 text-amber-300', label: 'Em conferência semanal', pts: `+${d.points} pts` },
              approved: { cls: 'bg-primary/20 text-primary', label: 'Validado UFMS', pts: `+${d.points} pts` },
              rejected: { cls: 'bg-red-500/25 text-red-200', label: 'Estornado (Erro)', pts: `-${d.points} pts` }
            };
            const st = stMap[d.status] || stMap.pending;
            return `
              <div class="bg-surface-lowest/75 rounded-xl p-2.5 border border-white/5 space-y-1">
                <div class="flex items-center justify-between gap-2 text-xs">
                  <span class="font-bold text-on-surface truncate">${escapeHtml(d.item)}</span>
                  <span class="font-bold flex-shrink-0 ${d.status === 'rejected' ? 'text-error line-through' : 'text-primary'}">${st.pts}</span>
                </div>
                <div class="flex items-center justify-between gap-2">
                  <span class="text-[10px] text-on-surface-variant">${d.pointCode} • ${d.date}</span>
                  <span class="px-2 py-0.5 rounded-full text-[9px] font-bold ${st.cls}">${st.label}</span>
                </div>
                ${d.status === 'rejected' && d.rejectionReason ? `<p class="text-[10px] text-error pt-0.5">Motivo: ${escapeHtml(d.rejectionReason)}</p>` : ''}
              </div>`;
          })
          .join('')
      : `<p class="text-xs text-on-surface-variant">Nenhum descarte registrado ainda.</p>`;
  }

  /* SCANNER IA */
  function initScannerPresets() {
    const container = $('scanner-presets');
    container.innerHTML = DEMO_PRESETS.map(
      (preset, idx) => `
      <button type="button" data-preset-id="${preset.id}" class="preset-chip px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap flex items-center gap-1 border transition-all ${
        idx === 0 ? 'bg-primary text-on-primary border-primary font-bold'
          : preset.categoryId === 'lampadas' ? 'bg-error-container/35 text-error border-error/30'
          : 'bg-surface-high text-on-surface border-white/10'
      }">
        <span class="material-symbols-outlined text-[15px]">${preset.chipIcon}</span>
        <span>${preset.label}</span>
      </button>`
    ).join('');

    container.querySelectorAll('.preset-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = DEMO_PRESETS.find((p) => p.id === btn.dataset.presetId);
        if (!preset) return;
        stopCamera();
        highlightPresetChip(preset.id);
        runWasteAnalysis(preset.imageUrl, preset, false);
      });
    });

    runWasteAnalysis(DEMO_PRESETS[0].imageUrl, DEMO_PRESETS[0], false);
  }

  function highlightPresetChip(activeId) {
    document.querySelectorAll('.preset-chip').forEach((btn) => {
      const preset = DEMO_PRESETS.find((p) => p.id === btn.dataset.presetId);
      const isAct = btn.dataset.presetId === activeId;
      btn.className = isAct
        ? `preset-chip px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap flex items-center gap-1 border ${preset.categoryId === 'lampadas' ? 'bg-red-500 text-white border-red-400' : 'bg-primary text-on-primary border-primary'}`
        : `preset-chip px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap flex items-center gap-1 border ${preset.categoryId === 'lampadas' ? 'bg-error-container/35 text-error border-error/30' : 'bg-surface-high text-on-surface border-white/10'}`;
    });
  }

  async function toggleCamera() {
    if (cameraStream) { stopCamera(); return; }
    if (!navigator.mediaDevices?.getUserMedia) {
      showToast('Use "Enviar Foto" ou os exemplos acima.', 'warning');
      return;
    }
    try {
      cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      const video = $('scanner-video');
      video.srcObject = cameraStream;
      video.classList.remove('hidden');
      $('scanner-preview-img').classList.add('hidden');
      $('btn-camera-label').textContent = 'Fechar';
      $('btn-capture-frame').classList.remove('hidden');
    } catch (e) {
      showToast('Sem permissão de câmera. Use "Enviar Foto" ou os presets.', 'warning');
    }
  }

  function stopCamera() {
    if (cameraStream) {
      cameraStream.getTracks().forEach((t) => t.stop());
      cameraStream = null;
    }
    const video = $('scanner-video');
    if (video) { video.srcObject = null; video.classList.add('hidden'); }
    $('scanner-preview-img')?.classList.remove('hidden');
    $('btn-camera-label').textContent = 'Abrir Câmera';
    $('btn-capture-frame')?.classList.add('hidden');
  }

  function captureCameraFrame() {
    const video = $('scanner-video');
    const canvas = $('scanner-canvas');
    if (!video || !cameraStream) return;
    const w = Math.min(720, video.videoWidth || 640);
    const h = Math.round((w / (video.videoWidth || 640)) * (video.videoHeight || 480));
    canvas.width = w; canvas.height = h;
    canvas.getContext('2d').drawImage(video, 0, 0, w, h);
    stopCamera();
    highlightPresetChip('');
    runWasteAnalysis(canvas.toDataURL('image/jpeg', 0.82), null, true);
  }

  function handleFileUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    stopCamera();
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = $('scanner-canvas');
        const maxDim = 768;
        let w = img.width, h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) { h = Math.round((h * maxDim) / w); w = maxDim; }
          else { w = Math.round((w * maxDim) / h); h = maxDim; }
        }
        canvas.width = w; canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        highlightPresetChip('');
        runWasteAnalysis(canvas.toDataURL('image/jpeg', 0.82), null, true);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  }

  async function runWasteAnalysis(imageUrl, hint) {
    $('scanner-preview-img').src = imageUrl;
    $('scanner-loading').classList.remove('hidden');
    const result = await AI.analyzeWasteImage(imageUrl, getCampus(), hint);
    $('scanner-loading').classList.add('hidden');
    scanSession = { itemName: result.itemName, categoryId: result.categoryId, confidence: result.confidence, accepted: result.accepted, imageUrl };
    renderDiagnosisUI(result);
  }

  function renderDiagnosisUI(result) {
    const cat = CATEGORIES[result.categoryId] || CATEGORIES.outro;
    const isBlocked = !result.accepted;
    const isCustom = cat.id === 'outro' || result.identified === false;

    $('hud-confidence').textContent = isCustom ? 'Manual' : `${Number(result.confidence).toFixed(1)}%`;
    $('diag-title').textContent = result.itemName || (isCustom ? 'Descreva o resíduo abaixo' : cat.name);
    $('diag-category-override').value = cat.id;

    const customWrap = $('diag-custom-item-wrap');
    customWrap.classList.toggle('hidden', !isCustom);
    if (isCustom && !$('diag-custom-item-input').value.trim()) {
      $('diag-custom-item-input').value = '';
      setTimeout(() => $('diag-custom-item-input').focus(), 100);
    }

    const card = $('scanner-diagnosis-card');
    const badge = $('diag-badge');
    const hBox = $('diag-hazard-box');
    const hIcon = $('diag-hazard-icon');
    const hTitle = $('diag-hazard-title');
    const ctaBtn = $('btn-scanner-find-point');
    const ctaTxt = $('btn-scanner-cta-text');

    if (isBlocked) {
      card.className = 'clean-card-danger rounded-2xl p-5 space-y-3.5';
      badge.className = 'px-2.5 py-1 rounded-full text-xs font-bold bg-red-500/25 text-red-200 flex-shrink-0';
      badge.textContent = 'PROIBIDO NO PEV';
      hBox.className = 'rounded-xl p-3 bg-red-950/70 border border-red-500/45 flex items-start gap-2.5';
      hIcon.textContent = 'block';
      hIcon.className = 'material-symbols-outlined text-red-400 text-[20px] flex-shrink-0 mt-0.5';
      hTitle.className = 'block text-xs font-bold text-red-300';
      $('diag-reuse-wrap').classList.add('hidden');
      ctaBtn.className = 'w-full py-3.5 px-4 rounded-2xl bg-surface-high border border-secondary/35 text-secondary font-display font-bold text-sm flex items-center justify-center gap-2';
      ctaTxt.textContent = 'Perguntar ao EcoBot onde descartar';
    } else {
      card.className = 'clean-card rounded-2xl p-5 space-y-3.5';
      badge.className = 'px-2.5 py-1 rounded-full text-xs font-bold bg-primary/15 text-primary flex-shrink-0';
      badge.textContent = `+${result.points} EcoPts`;
      hBox.className = 'rounded-xl p-3 bg-amber-500/12 border border-amber-500/30 flex items-start gap-2.5';
      hIcon.textContent = isCustom ? 'edit_note' : 'warning';
      hIcon.className = 'material-symbols-outlined text-amber-400 text-[20px] flex-shrink-0 mt-0.5';
      hTitle.className = 'block text-xs font-bold text-amber-300';
      $('diag-reuse-wrap').classList.remove('hidden');
      ctaBtn.className = 'w-full py-3.5 px-4 rounded-2xl bg-primary text-on-primary font-display font-bold text-sm flex items-center justify-center gap-2 shadow-lg';
      ctaTxt.textContent = 'Ir para Ecoponto no Câmpus';
    }

    hTitle.textContent = result.hazardTitle;
    $('diag-hazard-text').textContent = result.hazardText;
    $('diag-checklist').innerHTML = result.checklist
      .map((s, i) => `<li class="flex items-start gap-2"><span class="text-primary font-bold">${i + 1}.</span><span>${escapeHtml(s)}</span></li>`)
      .join('');
  }

  /* DESCARTE (GOOGLE MAPS REAL + QR CODE) */
  function switchDescarteTab(tab) {
    const isMap = tab === 'mapa';
    $('subview-mapa').classList.toggle('hidden', !isMap);
    $('subview-qr').classList.toggle('hidden', isMap);
    $('tab-btn-mapa').className = isMap ? 'py-2.5 rounded-lg text-xs font-bold bg-primary text-on-primary transition-all' : 'py-2.5 rounded-lg text-xs font-bold text-on-surface-variant transition-all';
    $('tab-btn-qr').className = !isMap ? 'py-2.5 rounded-lg text-xs font-bold bg-primary text-on-primary transition-all' : 'py-2.5 rounded-lg text-xs font-bold text-on-surface-variant transition-all';
  }

  function ensureGoogleMapsScript(apiKey) {
    return new Promise((resolve, reject) => {
      if (window.google && window.google.maps) return resolve();
      if (gmapsScriptLoaded) return reject(new Error('Google Maps já tentado'));
      gmapsScriptLoaded = true;
      const script = document.createElement('script');
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&language=pt-BR&region=BR`;
      script.async = true;
      script.defer = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('Falha ao carregar Google Maps API'));
      document.head.appendChild(script);
    });
  }

  function renderGoogleMapsJS(campus, activePt) {
    const canvas = $('google-map-canvas');
    const embed = $('google-map-embed');
    canvas.classList.remove('hidden');
    embed.classList.add('hidden');

    const mapTypeId = mapSatelliteMode ? google.maps.MapTypeId.HYBRID : google.maps.MapTypeId.ROADMAP;
    if (!gmapInstance) {
      gmapInstance = new google.maps.Map(canvas, {
        center: { lat: activePt.lat, lng: activePt.lng },
        zoom: 17,
        mapTypeId,
        disableDefaultUI: false,
        streetViewControl: false
      });
      gmapDirectionsRenderer = new google.maps.DirectionsRenderer({
        map: gmapInstance,
        suppressMarkers: false
      });
    } else {
      gmapInstance.setMapTypeId(mapTypeId);
      gmapInstance.panTo({ lat: activePt.lat, lng: activePt.lng });
      gmapInstance.setZoom(17);
    }

    // Limpa marcadores antigos e plota todos os PEVs do câmpus
    gmapMarkers.forEach((m) => m.setMap(null));
    gmapMarkers = campus.points.map((p) => {
      const marker = new google.maps.Marker({
        position: { lat: p.lat, lng: p.lng },
        map: gmapInstance,
        title: `${p.name} (${p.code})`,
        animation: p.id === activePt.id ? google.maps.Animation.BOUNCE : null
      });
      marker.addListener('click', () => {
        selectedPointId = p.id;
        renderMapView();
      });
      return marker;
    });
  }

  function renderGoogleMapsEmbed(activePt) {
    const canvas = $('google-map-canvas');
    const embed = $('google-map-embed');
    canvas.classList.add('hidden');
    embed.classList.remove('hidden');

    const tParam = mapSatelliteMode ? 'k' : 'm';
    const nextSrc = `https://maps.google.com/maps?q=${activePt.lat},${activePt.lng}&hl=pt-BR&z=17&t=${tParam}&output=embed`;
    if (embed.dataset.currentSrc !== nextSrc) {
      embed.src = nextSrc;
      embed.dataset.currentSrc = nextSrc;
    }
  }

  function renderMapView() {
    const campus = getCampus();
    $('map-campus-pill').textContent = campus.shortName;
    $('map-type-label').textContent = mapSatelliteMode ? 'Mapa' : 'Satélite';
    if (!selectedPointId || !campus.points.some((p) => p.id === selectedPointId)) selectedPointId = campus.points[0].id;
    const pt = campus.points.find((p) => p.id === selectedPointId) || campus.points[0];

    // Usa Google Maps JS API se chave configurada no ADM; caso contrário usa Google Maps Real interativo (embed)
    const mapsKey = loadMapsKey();
    if (mapsKey) {
      ensureGoogleMapsScript(mapsKey)
        .then(() => renderGoogleMapsJS(campus, pt))
        .catch(() => renderGoogleMapsEmbed(pt));
    } else {
      renderGoogleMapsEmbed(pt);
    }

    $('pt-distance').textContent = `${pt.distance} de você`;
    $('pt-code-badge').textContent = pt.code;
    $('pt-name').textContent = pt.name;
    $('pt-location').textContent = `${pt.location} • ${pt.hours}`;
    $('pt-address').innerHTML = `<span class="material-symbols-outlined text-[14px]">location_on</span><span>${escapeHtml(pt.address || campus.city)}</span>`;
    $('pt-capacity-text').textContent = `${pt.capacity}% (${pt.capacityLabel})`;
    $('pt-capacity-bar').style.width = `${pt.capacity}%`;
    $('pt-accepts-chips').innerHTML = pt.accepts.map((cid) => CATEGORIES[cid] ? `<span class="px-2.5 py-1 rounded-md bg-surface-high text-[10px] font-medium text-on-surface">${CATEGORIES[cid].shortName}</span>` : '').join('');

    $('map-points-list').innerHTML = campus.points
      .map((p) => `<button type="button" data-list-pt="${p.id}" class="w-full text-left p-3 rounded-xl flex items-center justify-between ${p.id === pt.id ? 'clean-card-emerald' : 'clean-card'}"><div class="min-w-0"><span class="text-xs font-bold text-on-surface block truncate">${p.name}</span><span class="text-[10px] text-on-surface-variant block truncate">${p.location} • ${p.distance}</span></div><span class="text-[11px] font-bold text-primary flex-shrink-0 ml-2">${p.capacity}%</span></button>`)
      .join('');
    $('map-points-list').querySelectorAll('[data-list-pt]').forEach((b) => {
      b.addEventListener('click', () => { selectedPointId = b.dataset.listPt; renderMapView(); });
    });
  }

  function openGoogleMapsRoute() {
    const campus = getCampus();
    const pt = campus.points.find((p) => p.id === selectedPointId) || campus.points[0];
    if (!pt) return;

    // Se Google Maps JS API ativa + geolocalização disponível, tenta traçar rota no próprio mapa
    if (window.google && window.google.maps && gmapDirectionsRenderer && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const svc = new google.maps.DirectionsService();
          svc.route(
            {
              origin: { lat: pos.coords.latitude, lng: pos.coords.longitude },
              destination: { lat: pt.lat, lng: pt.lng },
              travelMode: google.maps.TravelMode.WALKING
            },
            (res, status) => {
              if (status === 'OK') {
                gmapDirectionsRenderer.setDirections(res);
                showToast(`Rota a pé traçada até ${pt.name}!`, 'directions_walk');
              } else {
                window.open(`https://www.google.com/maps/dir/?api=1&destination=${pt.lat},${pt.lng}&travelmode=walking`, '_blank', 'noopener');
              }
            }
          );
        },
        () => {
          window.open(`https://www.google.com/maps/dir/?api=1&destination=${pt.lat},${pt.lng}&travelmode=walking`, '_blank', 'noopener');
        }
      );
      return;
    }

    window.open(`https://www.google.com/maps/dir/?api=1&destination=${pt.lat},${pt.lng}&travelmode=walking`, '_blank', 'noopener');
    showToast(`Abrindo rota no Google Maps para ${pt.name}...`, 'directions_walk');
  }

  /* ========================================================================
   * FLUXO NO PONTO DE COLETA: 1. QR CODE (NOTIFICA ADM & COLETOR) -> 2. CÂMERA/FOTO -> 3. PARABÉNS & COMPARTILHAR
   * ====================================================================== */
  function initValDemoPhotos() {
    const wrap = $('val-demo-photos');
    if (!wrap) return;
    wrap.innerHTML = DEMO_PRESETS.map(
      (p) => `
      <button type="button" data-val-demo="${p.id}" class="px-2.5 py-1 rounded-full text-[10px] font-semibold whitespace-nowrap border transition-colors ${
        p.categoryId === 'lampadas'
          ? 'bg-error-container/35 text-error border-error/30'
          : 'bg-surface-high hover:bg-surface-highest text-on-surface border-white/10'
      }">
        ${p.label}
      </button>`
    ).join('');

    wrap.querySelectorAll('[data-val-demo]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!validationSession.qrVerified) return;
        const preset = DEMO_PRESETS.find((p) => p.id === btn.dataset.valDemo);
        if (!preset) return;
        stopValCamera();
        processValPhoto(preset.imageUrl, preset);
      });
    });
  }

  function updateQrStepper(step) {
    const activeCls = 'rounded-xl p-2.5 bg-primary/15 border border-primary/40 text-xs font-bold text-primary';
    const doneCls = 'rounded-xl p-2.5 bg-primary text-on-primary text-xs font-bold';
    const idleCls = 'rounded-xl p-2.5 bg-surface-low border border-white/10 text-xs font-semibold text-on-surface-variant';
    $('qr-stepper-1').className = step === 1 ? activeCls : doneCls;
    $('qr-stepper-2').className = step === 2 ? activeCls : step > 2 ? doneCls : idleCls;
    $('qr-stepper-3').className = step === 3 ? doneCls : idleCls;
  }

  function renderValidationView() {
    initValDemoPhotos();
    if (!validationSession.qrVerified) {
      resetQrPendingState();
    } else {
      updateValidationPreview();
    }
  }

  function selectedProduct() {
    return window.ECOXP_CATALOG.byId($('val-product-select').value) || null;
  }

  function selectProduct(productId) {
    const item = window.ECOXP_CATALOG.byId(productId);
    $('val-product-select').value = item ? item.id : '_outro';
    $('val-category-select').value = item ? item.cat : 'outro';
  }

  function pointsFor(cat) {
    const item = selectedProduct();
    return item ? item.points : cat.points;
  }

  function updateValidationPreview() {
    const catId = $('val-category-select').value;
    const cat = CATEGORIES[catId] || CATEGORIES.outro;
    validationSession.categoryId = cat.id;

    const product = selectedProduct();
    const isCustom = !product;
    $('val-custom-item-wrap').classList.toggle('hidden', !isCustom);

    const typed = $('val-custom-item-input').value.trim();
    const label = product ? product.name : (typed || 'Digite o nome do item acima...');

    $('val-item-label').textContent = label;
    $('val-points-preview').textContent = `+${pointsFor(cat)} EcoPts`;

    // Atualiza botão de confirmação quando já leu QR e enviou foto
    if (validationSession.qrVerified && validationSession.photoReady && validationSession.accepted) {
      const btn = $('btn-confirm-deposit');
      if (isCustom && typed.length < 3) {
        btn.disabled = true;
        btn.className = 'w-full py-4 rounded-2xl bg-surface-highest text-outline font-display font-bold text-sm flex items-center justify-center gap-2 cursor-not-allowed';
        btn.innerHTML = '<span class="material-symbols-outlined text-[20px]">edit_note</span><span>Digite o que está descartando para confirmar</span>';
      } else {
        btn.disabled = false;
        btn.className = 'w-full py-4 rounded-2xl bg-gradient-to-r from-primary to-primary-container text-on-primary font-display font-bold text-sm flex items-center justify-center gap-2 shadow-xl hover:brightness-105 cursor-pointer';
        btn.innerHTML = `<span class="material-symbols-outlined text-[20px]">check_circle</span><span>Confirmar Descarte & Ganhar +${pointsFor(cat)} EcoPts</span>`;
      }
    }
  }

  function resetQrPendingState() {
    stopValCamera();
    validationSession = {
      qrVerified: false,
      pevCode: '',
      pevName: '',
      photoReady: false,
      photoUrl: '',
      itemName: '',
      categoryId: 'pilhas',
      accepted: true,
      lastEarnedPoints: 0,
      lastProtocol: ''
    };
    updateQrStepper(1);

    $('qr-laser-bar').classList.remove('hidden');
    $('qr-pending-ui').classList.remove('hidden');
    $('qr-verified-ui').classList.add('hidden');
    $('qr-verified-ui').classList.remove('flex');
    $('qr-notified-banner').classList.add('hidden');
    $('qr-status-pill').textContent = 'Aguardando QR';
    $('qr-status-pill').className = 'text-xs font-bold text-amber-400';

    // Bloqueia Etapa 2 (Foto) até ler o QR Code
    $('val-photo-card').classList.add('opacity-60', 'pointer-events-none');
    $('val-photo-pill').textContent = 'Bloqueado';
    $('val-photo-pill').className = 'text-xs font-bold text-outline';
    $('val-photo-preview').classList.add('hidden');
    $('val-camera-placeholder').classList.remove('hidden');
    $('val-photo-analyzing').classList.add('hidden');
    $('val-photo-result').classList.add('hidden');

    $('val-receipt-card').classList.add('hidden');
    const btn = $('btn-confirm-deposit');
    btn.disabled = true;
    btn.classList.remove('hidden');
    btn.className = 'w-full py-4 rounded-2xl bg-surface-highest text-outline font-display font-bold text-sm flex items-center justify-center gap-2 cursor-not-allowed';
    btn.innerHTML = '<span class="material-symbols-outlined text-[20px]">lock</span><span>Leia o QR e envie a foto para confirmar</span>';
  }

  function pushStaffNotification(title, message, pevCode) {
    if (!Array.isArray(state.staffNotifications)) state.staffNotifications = [];
    state.staffNotifications.unshift({
      id: `notif-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      title,
      message,
      pevCode,
      time: `${new Date().toLocaleDateString('pt-BR')} ${formatTimeNow()}`,
      readByCollector: false,
      readByAdmin: false
    });
    state.staffNotifications = state.staffNotifications.slice(0, 10);
    saveState(state);
  }

  function showQrVerifiedState(code, name) {
    validationSession.qrVerified = true;
    validationSession.pevCode = code;
    validationSession.pevName = name;
    updateQrStepper(2);

    $('qr-laser-bar').classList.add('hidden');
    $('qr-pending-ui').classList.add('hidden');
    $('qr-verified-ui').classList.remove('hidden');
    $('qr-verified-ui').classList.add('flex');
    $('qr-verified-name').textContent = name;
    $('qr-verified-code').textContent = code;
    $('qr-notified-banner').classList.remove('hidden');
    $('qr-status-pill').textContent = 'Check-in OK';
    $('qr-status-pill').className = 'text-xs font-bold text-primary';
    $('input-pev-code').value = code;

    // 1. Dispara aviso imediato para ADM e Coletor Responsável UFMS
    pushStaffNotification(
      `Novo produto chegando em ${name} (${code})`,
      `${state.user.name} (${state.user.course}) acabou de ler o QR Code do ponto de coleta e está fotografando o item descartado.`,
      code
    );

    // 2. Desbloqueia Etapa 2 e tenta abrir a câmera automaticamente
    $('val-photo-card').classList.remove('opacity-60', 'pointer-events-none');
    $('val-photo-pill').textContent = 'Envie a foto';
    $('val-photo-pill').className = 'text-xs font-bold text-secondary';

    showToast('QR Code lido! ADM e Coletor UFMS notificados. Abrindo câmera...', 'notifications_active');
    openValCamera(true);
  }

  async function openValCamera(silentOnFail = false) {
    if (valCameraStream) {
      stopValCamera();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      if (!silentOnFail) showToast('Câmera indisponível — use "Enviar Foto" ou uma foto de demonstração.', 'info');
      return;
    }
    try {
      valCameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      const video = $('val-camera-video');
      video.srcObject = valCameraStream;
      video.classList.remove('hidden');
      $('val-camera-placeholder').classList.add('hidden');
      $('val-photo-preview').classList.add('hidden');
      $('btn-val-cam-label').textContent = 'Fechar';
      $('btn-val-snap').classList.remove('hidden');
    } catch (err) {
      if (!silentOnFail) {
        showToast('Sem permissão de câmera — use "Enviar Foto" ou uma foto de demonstração.', 'info');
      }
    }
  }

  function stopValCamera() {
    if (valCameraStream) {
      valCameraStream.getTracks().forEach((t) => t.stop());
      valCameraStream = null;
    }
    const video = $('val-camera-video');
    if (video) {
      video.srcObject = null;
      video.classList.add('hidden');
    }
    $('btn-val-cam-label').textContent = 'Abrir Câmera';
    $('btn-val-snap')?.classList.add('hidden');
  }

  function captureValCameraPhoto() {
    const video = $('val-camera-video');
    const canvas = $('val-camera-canvas');
    if (!video || !valCameraStream) return;
    const w = Math.min(720, video.videoWidth || 640);
    const h = Math.round((w / (video.videoWidth || 640)) * (video.videoHeight || 480));
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d').drawImage(video, 0, 0, w, h);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    stopValCamera();
    processValPhoto(dataUrl, null);
  }

  function handleValFileUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    stopValCamera();
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = $('val-camera-canvas');
        const maxDim = 768;
        let w = img.width, h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) { h = Math.round((h * maxDim) / w); w = maxDim; }
          else { w = Math.round((w * maxDim) / h); h = maxDim; }
        }
        canvas.width = w; canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        processValPhoto(canvas.toDataURL('image/jpeg', 0.82), null);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  }

  async function processValPhoto(imageUrl, hint) {
    $('val-camera-placeholder').classList.add('hidden');
    $('val-photo-preview').src = imageUrl;
    $('val-photo-preview').classList.remove('hidden');
    $('val-photo-analyzing').classList.remove('hidden');
    $('val-photo-result').classList.add('hidden');

    const res = await AI.analyzeWasteImage(imageUrl, getCampus(), hint);
    $('val-photo-analyzing').classList.add('hidden');
    $('val-photo-result').classList.remove('hidden');

    validationSession.photoReady = true;
    validationSession.photoUrl = imageUrl;
    validationSession.itemName = res.itemName || '';
    validationSession.categoryId = res.categoryId;
    validationSession.accepted = res.accepted;
    validationSession.identified = res.identified !== false;

    const btn = $('btn-confirm-deposit');
    const eligBox = $('val-eligibility-box');
    const eligIcon = $('val-eligibility-icon');
    const eligTitle = $('val-eligibility-title');
    const eligDesc = $('val-eligibility-desc');

    if (!res.accepted) {
      $('val-photo-pill').textContent = 'Item Proibido';
      $('val-photo-pill').className = 'text-xs font-bold text-error';
      eligBox.className = 'rounded-xl p-3.5 bg-red-950/75 border border-red-500/50 flex items-start gap-2.5';
      eligIcon.textContent = 'block';
      eligIcon.className = 'material-symbols-outlined text-red-400 text-[22px] flex-shrink-0 mt-0.5';
      eligTitle.textContent = 'Este item NÃO pode ser descartado neste PEV!';
      eligTitle.className = 'block text-red-300';
      eligDesc.textContent = res.hazardText;
      $('val-category-wrap').classList.add('hidden');

      btn.disabled = true;
      btn.className = 'w-full py-4 rounded-2xl bg-error-container/60 text-error font-display font-bold text-sm flex items-center justify-center gap-2 cursor-not-allowed';
      btn.innerHTML = '<span class="material-symbols-outlined text-[20px]">block</span><span>Descarte bloqueado (material não aceito)</span>';
      return;
    }

    const cat = CATEGORIES[res.categoryId] || CATEGORIES.outro;
    $('val-category-wrap').classList.remove('hidden');
    const chosen = pendingProductId
      || (validationSession.identified ? window.ECOXP_CATALOG.DEFAULT_BY_CATEGORY[cat.id] : null);
    selectProduct(chosen);

    if (!chosen) {
      $('val-photo-pill').textContent = 'Informe o Item';
      $('val-photo-pill').className = 'text-xs font-bold text-amber-400';
      eligBox.className = 'rounded-xl p-3.5 bg-amber-500/15 border border-amber-500/40 flex items-start gap-2.5';
      eligIcon.textContent = 'edit_note';
      eligIcon.className = 'material-symbols-outlined text-amber-400 text-[22px] flex-shrink-0 mt-0.5';
      eligTitle.textContent = 'Item não identificado automaticamente pela IA';
      eligTitle.className = 'block text-amber-300';
      eligDesc.textContent = 'Digite abaixo o produto eletrônico que você está descartando (ou escolha uma das categorias cadastradas).';
      $('val-custom-item-input').value = '';
      updateValidationPreview();
      setTimeout(() => $('val-custom-item-input').focus(), 120);
      return;
    }

    $('val-photo-pill').textContent = 'Foto Validada ✓';
    $('val-photo-pill').className = 'text-xs font-bold text-primary';
    eligBox.className = 'rounded-xl p-3.5 bg-primary/15 border border-primary/35 flex items-start gap-2.5';
    eligIcon.textContent = 'verified';
    eligIcon.className = 'material-symbols-outlined text-primary text-[22px] flex-shrink-0 mt-0.5';
    eligTitle.textContent = `Pode ser descartado! Você ganhará +${pointsFor(cat)} EcoPts`;
    eligTitle.className = 'block text-primary';
    eligDesc.textContent = `${selectedProduct().name} aprovado para depósito no ${validationSession.pevName}. Confirme abaixo para concluir.`;

    updateValidationPreview();
  }

  function confirmDeposit() {
    if (!validationSession.qrVerified || !validationSession.photoReady || !validationSession.accepted) return;
    const catId = $('val-category-select').value;
    const cat = CATEGORIES[catId] || CATEGORIES.outro;
    const customTyped = $('val-custom-item-input').value.trim();
    const product = selectedProduct();
    const pts = pointsFor(cat);
    if (!product && customTyped.length < 3) {
      showToast('Digite o que você está descartando antes de confirmar.', 'edit_note');
      $('val-custom-item-input').focus();
      return;
    }
    const itemLabel = product ? product.name : customTyped;
    validationSession.itemName = itemLabel;

    state.points += pts;
    state.xpInLevel += Math.round(pts * 0.6);
    if (state.xpInLevel >= 100) {
      state.level += 1;
      state.xpInLevel -= 100;
      state.levelTitle = 'Engenheiro Circular';
    }
    state.validatedCountBonus += 1;
    state.co2Kg = Number((state.co2Kg + cat.co2Kg).toFixed(2));
    state.waterLiters += cat.waterLiters;
    state.categoryCounts[catId] = (state.categoryCounts[catId] || 0) + 1;

    const protocol = `ECOXP-2026-${Math.floor(1000 + Math.random() * 9000)}`;
    state.deposits.unshift({
      id: `dep-${Date.now()}`,
      protocol,
      date: `${new Date().toLocaleDateString('pt-BR')} ${formatTimeNow()}`,
      weekLabel: 'Semana 48 (24/11 a 30/11)',
      userName: state.user.name,
      userCourse: state.user.course,
      isCurrentUser: true,
      item: itemLabel,
      categoryId: catId,
      pointCode: validationSession.pevCode,
      pointName: validationSession.pevName,
      points: pts,
      photoUrl: validationSession.photoUrl,
      status: 'pending',
      rejectionReason: '',
      auditedAt: ''
    });

    // Atualiza notificação para ADM e Coletor com foto e item concluído
    pushStaffNotification(
      `Foto recebida: ${itemLabel} (${validationSession.pevCode})`,
      `${state.user.name} concluiu o descarte (${protocol}, +${pts} EcoPts). Foto anexada para conferência semanal.`,
      validationSession.pevCode
    );

    validationSession.lastEarnedPoints = pts;
    pendingProductId = null;
    validationSession.lastProtocol = protocol;
    updateQrStepper(3);

    $('btn-confirm-deposit').classList.add('hidden');
    $('val-receipt-card').classList.remove('hidden');
    $('receipt-congrats').textContent = `Parabéns, ${state.user.name.split(' ')[0]}!`;
    $('receipt-points').textContent = `+${pts} EcoPts ganhos!`;
    $('receipt-meta').textContent = `Pode realizar o descarte com segurança no ${validationSession.pevName}. Protocolo ${protocol} (+${cat.co2Kg.toFixed(2)} kg CO₂ evitados). Enviado para conferência semanal UFMS.`;
    showToast(`Parabéns! +${pts} EcoPts creditados!`, 'celebration');
  }

  function buildShareAttitudeText() {
    const campus = getCampus();
    const pts = validationSession.lastEarnedPoints || 50;
    const item = validationSession.itemName || 'resíduo eletroeletrônico';
    return `Acabei de descartar corretamente (${item}) no PEV da ${campus.fullName} usando o EcoXP e ganhei +${pts} EcoPts! 🌱♻️\n\nPequenas atitudes geram grande impacto ambiental e ainda rendem produtos nas empresas parceiras. Bora participar também! #EcoXP #UFMS #EconomiaCircular`;
  }

  async function shareAttitudeNative() {
    const text = buildShareAttitudeText();
    if (navigator.share) {
      try {
        await navigator.share({ title: 'EcoXP • UFMS — Atitude Sustentável', text });
        showToast('Obrigado por inspirar seus colegas!', 'share');
        return;
      } catch (e) {}
    }
    try {
      await navigator.clipboard.writeText(text);
      showToast('Mensagem copiada! Cole no grupo da turma ou redes sociais.', 'content_copy');
    } catch (e) {
      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
    }
  }

  /* VITRINE DE TROCAS DO USUÁRIO */
  function renderStoreView() {
    $('store-points-balance').textContent = `${state.points.toLocaleString('pt-BR')} EcoPts`;
    $('coupons-count').textContent = state.redeemedCoupons.length;

    const activePartners = state.partners.filter((p) => p.active !== false);
    $('partners-rewards-list').innerHTML = activePartners
      .map((p) => {
        const canAfford = state.points >= p.pointsCost && p.stock > 0;
        return `
          <div class="clean-card rounded-2xl p-4 flex flex-col justify-between gap-3">
            <div class="flex items-start gap-3">
              <div class="w-10 h-10 rounded-xl bg-surface-high flex items-center justify-center flex-shrink-0" style="color:${p.color || '#4edea3'}">
                <span class="material-symbols-outlined text-[22px]">${p.icon || 'redeem'}</span>
              </div>
              <div class="min-w-0">
                <span class="text-[10px] font-bold uppercase tracking-wider text-secondary block truncate">${escapeHtml(p.company)}</span>
                <h4 class="font-display text-sm font-bold text-on-surface mt-0.5">${escapeHtml(p.rewardTitle)}</h4>
                <p class="text-xs text-on-surface-variant mt-1">${escapeHtml(p.rewardDesc)}</p>
              </div>
            </div>
            <div class="flex items-center justify-between pt-3 border-t border-white/5">
              <div>
                <span class="font-display text-sm font-extrabold text-primary block">${p.pointsCost} EcoPts</span>
                <span class="text-[10px] text-on-surface-variant">${escapeHtml(p.campus)} • ${p.stock} disp.</span>
              </div>
              <button type="button" data-redeem-id="${p.id}" ${canAfford ? '' : 'disabled'} class="px-4 py-2 rounded-xl text-xs font-bold ${canAfford ? 'bg-primary text-on-primary shadow hover:brightness-105' : 'bg-surface-high text-outline cursor-not-allowed'}">
                ${p.stock <= 0 ? 'Esgotado' : canAfford ? 'Trocar' : 'Pontos insuf.'}
              </button>
            </div>
          </div>`;
      })
      .join('');

    $('partners-rewards-list').querySelectorAll('[data-redeem-id]').forEach((b) => {
      b.addEventListener('click', () => redeemReward(b.dataset.redeemId));
    });
  }

  function redeemReward(partnerId) {
    const partner = state.partners.find((p) => p.id === partnerId);
    if (!partner || state.points < partner.pointsCost || partner.stock <= 0) return;

    state.points -= partner.pointsCost;
    partner.stock -= 1;
    const code = `ECO-${Math.random().toString(36).substring(2, 6).toUpperCase()}-${Math.floor(10 + Math.random() * 89)}`;
    state.redeemedCoupons.unshift({
      code,
      company: partner.company,
      rewardTitle: partner.rewardTitle,
      userName: state.user.name,
      cost: partner.pointsCost,
      date: `${new Date().toLocaleDateString('pt-BR')} ${formatTimeNow()}`,
      used: false
    });
    saveState(state);
    renderStoreView();
    showToast(`Cupom ${code} gerado!`, 'redeem');
    renderCouponsSheet();
    openSheet('sheet-coupons');
  }

  function renderCouponsSheet() {
    $('my-coupons-list').innerHTML = state.redeemedCoupons.length
      ? state.redeemedCoupons
          .map(
            (c) => `
          <div class="${c.used ? 'clean-card opacity-75' : 'clean-card-emerald'} rounded-xl p-3.5 space-y-1.5">
            <div class="flex items-center justify-between text-[10px]">
              <span class="font-bold uppercase text-primary">${escapeHtml(c.company)}</span>
              <span class="text-on-surface-variant">${c.date}</span>
            </div>
            <h4 class="text-xs font-bold text-on-surface">${escapeHtml(c.rewardTitle)}</h4>
            <div class="flex items-center justify-between bg-surface-lowest rounded-lg px-3 py-2 mt-1">
              <span class="font-mono text-sm font-extrabold tracking-widest text-secondary">${c.code}</span>
              <span class="text-[10px] font-bold ${c.used ? 'text-on-surface-variant' : 'text-primary'}">${c.used ? 'Utilizado' : `Ativo • -${c.cost} pts`}</span>
            </div>
          </div>`
          )
          .join('')
      : `<p class="text-xs text-on-surface-variant text-center py-6">Nenhum cupom resgatado ainda.</p>`;
  }

  /* ECOBOT & RANKING */
  function switchCommunityTab(tab) {
    const isBot = tab === 'ecobot';
    $('subview-ecobot').classList.toggle('hidden', !isBot);
    $('subview-ranking').classList.toggle('hidden', isBot);
    $('tab-btn-ecobot').className = isBot ? 'py-2.5 rounded-lg text-xs font-bold bg-secondary text-on-secondary transition-all' : 'py-2.5 rounded-lg text-xs font-bold text-on-surface-variant transition-all';
    $('tab-btn-ranking').className = !isBot ? 'py-2.5 rounded-lg text-xs font-bold bg-primary text-on-primary transition-all' : 'py-2.5 rounded-lg text-xs font-bold text-on-surface-variant transition-all';
  }

  function renderChat() {
    const container = $('chat-messages');
    container.innerHTML = chatHistory
      .map((m) =>
        m.role === 'user'
          ? `<div class="flex justify-end pl-10"><div class="bg-surface-high text-on-surface rounded-2xl rounded-tr-sm px-3.5 py-2.5 max-w-[85%]"><p class="text-xs leading-relaxed">${escapeHtml(m.text)}</p></div></div>`
          : `<div class="flex justify-start pr-6"><div class="${m.isAlert ? 'clean-card-danger' : 'bg-surface-lowest/80 border border-white/5'} rounded-2xl rounded-tl-sm p-3.5 space-y-1.5 max-w-full"><p class="text-xs text-on-surface leading-relaxed">${escapeHtml(m.text)}</p><span class="block text-[10px] text-on-surface-variant">${escapeHtml(m.citation || 'Base PNRS • UFMS')}</span></div></div>`
      )
      .join('');
    container.scrollTop = container.scrollHeight;
  }

  async function sendChatMessage(text) {
    const clean = text.trim();
    if (!clean) return;
    chatHistory.push({ role: 'user', text: clean, time: formatTimeNow() });
    renderChat();

    const container = $('chat-messages');
    const typing = document.createElement('div');
    typing.className = 'flex justify-start';
    typing.innerHTML = `<div class="bg-surface-lowest rounded-2xl px-4 py-3 flex gap-1.5"><span class="typing-dot"></span><span class="typing-dot"></span><span class="typing-dot"></span></div>`;
    container.appendChild(typing);
    container.scrollTop = container.scrollHeight;

    const reply = await AI.askEcoBot(clean, chatHistory.slice(0, -1), getCampus(), state);
    typing.remove();
    chatHistory.push({ role: 'model', text: reply.text, isAlert: reply.isAlert, citation: reply.citation, time: formatTimeNow() });
    renderChat();
  }

  function renderRanking() {
    const campus = getCampus();
    const list = (campus.rankings[currentRankPeriod] || campus.rankings.mensal).map((item, i) => ({
      ...item,
      points: i === 0 ? item.points + state.validatedCountBonus * 50 : item.points
    }));
    $('rank-campus-label').textContent = currentRankPeriod === 'geral' ? 'Multi-Câmpus' : campus.shortName;
    const [first, second, third] = list;
    $('rank-podium-grid').innerHTML = `
      <div class="text-center"><span class="text-xs font-bold text-on-surface block truncate">${second.short}</span><div class="mt-1.5 bg-surface-high rounded-t-xl py-3 px-1"><span class="text-xs font-bold text-secondary">2º • ${second.points}</span></div></div>
      <div class="text-center"><span class="material-symbols-outlined text-primary text-[26px]">emoji_events</span><span class="text-xs font-extrabold text-primary block truncate">${first.short}</span><div class="mt-1.5 bg-primary/20 border-t border-primary/40 rounded-t-xl py-4 px-1"><span class="text-sm font-extrabold text-primary">1º • ${first.points}</span></div></div>
      <div class="text-center"><span class="text-xs font-bold text-on-surface block truncate">${third.short}</span><div class="mt-1.5 bg-surface-high rounded-t-xl py-2.5 px-1"><span class="text-xs font-bold text-tertiary">3º • ${third.points}</span></div></div>`;

    $('community-feed-list').innerHTML = state.deposits
      .filter((d) => d.status !== 'rejected')
      .slice(0, 4)
      .map(
        (d) => `
      <div class="clean-card rounded-xl p-3 flex items-center justify-between text-xs">
        <div class="min-w-0">
          <span class="font-bold text-on-surface block truncate">${escapeHtml(d.item)}</span>
          <span class="text-[10px] text-on-surface-variant">${escapeHtml(d.userName)} • ${d.pointCode}</span>
        </div>
        <span class="font-bold text-primary flex-shrink-0 ml-2">+${d.points} pts</span>
      </div>`
      )
      .join('');
  }

  /* ========================================================================
   * PAINEL 2: EMPRESA PARCEIRA
   * ====================================================================== */
  function renderPartnerPortal() {
    renderPartnerSeals();
    $('partner-kpi-offers').textContent = state.partners.length;
    $('partner-kpi-coupons').textContent = state.redeemedCoupons.length;
    $('partner-kpi-used').textContent = state.redeemedCoupons.filter((c) => c.used).length;

    $('partner-portal-offers').innerHTML = state.partners
      .map(
        (p) => `
      <div class="clean-card rounded-2xl p-4 space-y-2.5">
        <div class="flex items-center justify-between">
          <span class="text-[10px] font-bold uppercase text-amber-400">${escapeHtml(p.segment)}</span>
          <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${p.active !== false ? 'bg-primary/15 text-primary' : 'bg-surface-high text-outline'}">${p.active !== false ? 'Ativo' : 'Pausado'}</span>
        </div>
        <h4 class="font-display text-sm font-bold text-on-surface">${escapeHtml(p.rewardTitle)}</h4>
        <p class="text-xs text-on-surface-variant">${escapeHtml(p.company)} • ${escapeHtml(p.campus)}</p>
        <div class="flex items-center justify-between text-xs pt-2 border-t border-white/5">
          <strong class="text-primary">${p.pointsCost} EcoPts</strong>
          <span class="text-on-surface-variant">Estoque: ${p.stock}</span>
        </div>
      </div>`
      )
      .join('');
  }

  function handlePartnerRegistration(e) {
    e.preventDefault();
    const company = $('partner-company').value.trim();
    const cnpj = $('partner-cnpj').value.trim();
    const segment = $('partner-segment').value;
    const campus = $('partner-campus').value;
    const rewardTitle = $('partner-reward').value.trim();
    const pointsCost = Math.max(20, parseInt($('partner-cost').value, 10) || 150);
    const stock = Math.max(1, parseInt($('partner-stock').value, 10) || 20);
    const contact = $('partner-contact').value.trim();

    const iconMap = {
      'Alimentação': 'local_cafe',
      'Papelaria e Impressão': 'menu_book',
      'Tecnologia & Reparo': 'build',
      'Venda de Eletrônicos': 'devices',
      'Produtos Sustentáveis': 'shopping_bag',
      'Serviços & Cultura': 'local_activity'
    };

    state.partners.unshift({
      id: `partner-${Date.now()}`,
      company, cnpj, segment, campus, rewardTitle,
      rewardDesc: `Benefício cadastrado pela empresa parceira (${segment}). Contato: ${contact}.`,
      pointsCost, stock,
      sellsElectronics: segment === 'Venda de Eletrônicos',
      icon: iconMap[segment] || 'storefront',
      color: '#4edea3',
      active: true
    });
    saveState(state);
    e.target.reset();
    $('partner-cost').value = 150;
    $('partner-stock').value = 20;
    navigateTo('partner-home');
    showToast(`Empresa "${company}" publicada na vitrine dos estudantes!`, 'add_business');
  }

  function renderPartnerCouponsView() {
    $('partner-coupons-list').innerHTML = state.redeemedCoupons.length
      ? state.redeemedCoupons
          .map(
            (c) => `
          <div class="clean-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <span class="font-mono text-sm font-extrabold text-secondary">${c.code}</span>
                <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${c.used ? 'bg-surface-high text-on-surface-variant' : 'bg-primary/15 text-primary'}">${c.used ? 'Já utilizado' : 'Disponível'}</span>
              </div>
              <p class="text-xs font-bold text-on-surface mt-1">${escapeHtml(c.rewardTitle)}</p>
              <p class="text-[11px] text-on-surface-variant">${escapeHtml(c.userName || 'Estudante UFMS')} • ${c.date}</p>
            </div>
            ${
              c.used
                ? ''
                : `<button type="button" data-use-coupon="${c.code}" class="px-3.5 py-2 rounded-xl bg-primary text-on-primary text-xs font-bold">Dar Baixa</button>`
            }
          </div>`
          )
          .join('')
      : `<p class="text-xs text-on-surface-variant">Nenhum cupom emitido ainda.</p>`;

    $('partner-coupons-list').querySelectorAll('[data-use-coupon]').forEach((b) => {
      b.addEventListener('click', () => markCouponUsed(b.dataset.useCoupon));
    });
  }

  function markCouponUsed(code) {
    const clean = code.trim().toUpperCase();
    const coupon = state.redeemedCoupons.find((c) => c.code.toUpperCase() === clean);
    if (!coupon) {
      showToast(`Cupom "${clean}" não encontrado.`, 'warning');
      return;
    }
    if (coupon.used) {
      showToast(`Cupom ${clean} já foi utilizado anteriormente.`, 'info');
      return;
    }
    coupon.used = true;
    saveState(state);
    renderPartnerCouponsView();
    showToast(`Cupom ${clean} validado e baixado com sucesso!`, 'check_circle');
  }

  function renderStaffNotifications(containerId, roleKey) {
    const box = $(containerId);
    if (!box) return;
    const field = roleKey === 'admin' ? 'readByAdmin' : 'readByCollector';
    const unread = (state.staffNotifications || []).filter((n) => !n[field]);
    if (!unread.length) {
      box.innerHTML = '';
      return;
    }
    box.innerHTML = unread
      .slice(0, 3)
      .map(
        (n) => `
      <div class="clean-card-emerald rounded-2xl p-3.5 flex items-start justify-between gap-3">
        <div class="flex items-start gap-2.5 min-w-0">
          <span class="material-symbols-outlined text-primary text-[20px] flex-shrink-0 mt-0.5">notifications_active</span>
          <div class="text-xs min-w-0">
            <strong class="text-primary block">${escapeHtml(n.title)}</strong>
            <p class="text-on-surface/90 mt-0.5">${escapeHtml(n.message)}</p>
            <span class="text-[10px] text-on-surface-variant">${n.time}</span>
          </div>
        </div>
        <button type="button" data-read-notif="${n.id}" data-read-role="${roleKey}" class="text-on-surface-variant hover:text-on-surface flex-shrink-0">
          <span class="material-symbols-outlined text-[17px]">close</span>
        </button>
      </div>`
      )
      .join('');

    box.querySelectorAll('[data-read-notif]').forEach((b) => {
      b.addEventListener('click', () => {
        const item = (state.staffNotifications || []).find((x) => x.id === b.dataset.readNotif);
        if (item) {
          item[b.dataset.readRole === 'admin' ? 'readByAdmin' : 'readByCollector'] = true;
          saveState(state);
          renderStaffNotifications(containerId, roleKey);
        }
      });
    });
  }

  /* ========================================================================
   * PAINEL 3: RESPONSÁVEL PELO RECOLHIMENTO UFMS (CONFERÊNCIA SEMANAL)
   * ====================================================================== */
  function renderCollectorView() {
    renderStaffNotifications('collector-live-alerts', 'collector');
    const pending = state.deposits.filter((d) => d.status === 'pending').length;
    const approved = state.deposits.filter((d) => d.status === 'approved').length;
    const rejected = state.deposits.filter((d) => d.status === 'rejected').length;

    $('col-kpi-pending').textContent = pending;
    $('col-kpi-approved').textContent = approved;
    $('col-kpi-rejected').textContent = rejected;

    document.querySelectorAll('.col-filter-btn').forEach((btn) => {
      const act = btn.dataset.colFilter === collectorFilter;
      btn.className = act
        ? 'col-filter-btn px-3.5 py-1.5 rounded-full text-xs font-bold bg-primary text-on-primary'
        : 'col-filter-btn px-3.5 py-1.5 rounded-full text-xs font-semibold bg-surface-high text-on-surface-variant';
    });

    const list = collectorFilter === 'all' ? state.deposits : state.deposits.filter((d) => d.status === collectorFilter);

    $('collector-queue-list').innerHTML = list.length
      ? list
          .map((d) => {
            const cat = CATEGORIES[d.categoryId] || CATEGORIES.perifericos;
            const statusChip =
              d.status === 'pending'
                ? '<span class="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-bold">Aguardando Conferência</span>'
                : d.status === 'approved'
                ? '<span class="px-2.5 py-0.5 rounded-full bg-primary/20 text-primary text-[10px] font-bold">Validado</span>'
                : '<span class="px-2.5 py-0.5 rounded-full bg-red-500/25 text-red-200 text-[10px] font-bold">Estornado (Erro)</span>';

            return `
              <div class="${d.status === 'rejected' ? 'clean-card-danger' : 'clean-card'} rounded-2xl p-4 space-y-3">
                <div class="flex items-start justify-between gap-2.5">
                  <div class="flex items-start gap-3 min-w-0">
                    ${d.photoUrl ? `<img src="${d.photoUrl}" alt="Foto do item" class="w-14 h-14 rounded-xl object-cover border border-white/10 flex-shrink-0 bg-surface-lowest" />` : ''}
                    <div class="min-w-0">
                      <span class="font-mono text-[10px] text-secondary">${d.protocol} • ${d.pointCode}</span>
                      <h4 class="font-display text-sm font-bold text-on-surface mt-0.5 truncate">${escapeHtml(d.item)}</h4>
                      <p class="text-[11px] text-on-surface-variant truncate">${escapeHtml(d.userName)} (${escapeHtml(d.userCourse)})</p>
                    </div>
                  </div>
                  ${statusChip}
                </div>

                <div class="flex items-center justify-between text-xs bg-surface-lowest/75 rounded-xl px-3 py-2">
                  <span class="text-on-surface-variant">${cat.shortName} • ${d.date}</span>
                  <strong class="${d.status === 'rejected' ? 'text-error line-through' : 'text-primary'}">+${d.points} EcoPts</strong>
                </div>

                ${
                  d.status === 'pending'
                    ? `<div class="grid grid-cols-2 gap-2.5 pt-1">
                        <button type="button" data-approve-dep="${d.id}" class="py-2.5 px-3 rounded-xl bg-primary text-on-primary text-xs font-bold flex items-center justify-center gap-1 hover:brightness-105">
                          <span class="material-symbols-outlined text-[17px]">check_circle</span> Validar Entrega
                        </button>
                        <button type="button" data-reject-dep="${d.id}" class="py-2.5 px-3 rounded-xl bg-error-container/75 hover:bg-error-container text-error text-xs font-bold flex items-center justify-center gap-1">
                          <span class="material-symbols-outlined text-[17px]">undo</span> Apontar Erro
                        </button>
                      </div>`
                    : `<p class="text-[11px] text-on-surface-variant">
                        ${d.status === 'approved' ? `Conferido fisicamente em ${d.auditedAt || 'hoje'}. Pontos confirmados.` : `<strong class="text-error">Pontos estornados (-${d.points} EcoPts):</strong> ${escapeHtml(d.rejectionReason)}`}
                      </p>`
                }
              </div>`;
          })
          .join('')
      : `<div class="col-span-full clean-card rounded-2xl p-8 text-center text-xs text-on-surface-variant">Nenhum item nesta categoria de conferência.</div>`;

    $('collector-queue-list').querySelectorAll('[data-approve-dep]').forEach((b) => {
      b.addEventListener('click', () => approveDeposit(b.dataset.approveDep));
    });
    $('collector-queue-list').querySelectorAll('[data-reject-dep]').forEach((b) => {
      b.addEventListener('click', () => openRejectModal(b.dataset.rejectDep));
    });
  }

  function approveDeposit(depId) {
    const dep = state.deposits.find((d) => d.id === depId);
    if (!dep || dep.status !== 'pending') return;
    dep.status = 'approved';
    dep.auditedAt = `${new Date().toLocaleDateString('pt-BR')} ${formatTimeNow()}`;
    if (dep.isCurrentUser) {
      state.userAlerts.unshift({
        type: 'approved',
        title: `Entrega validada pela UFMS (${dep.protocol})`,
        message: `Seu descarte de "${dep.item}" foi conferido no recolhimento semanal. +${dep.points} EcoPts confirmados!`
      });
    }
    saveState(state);
    renderCollectorView();
    showToast(`Entrega ${dep.protocol} validada na conferência semanal!`, 'verified');
  }

  function openRejectModal(depId) {
    const dep = state.deposits.find((d) => d.id === depId);
    if (!dep) return;
    pendingRejectId = depId;
    $('reject-summary-text').innerHTML = `Protocolo <strong class="text-on-surface">${dep.protocol}</strong> — <strong>${escapeHtml(dep.item)}</strong> entregue por <strong>${escapeHtml(dep.userName)}</strong>. Ao confirmar, <strong class="text-error">${dep.points} EcoPts serão removidos</strong> do saldo do usuário.`;
    $('reject-reason-select').innerHTML = REJECTION_REASONS.map((r) => `<option value="${escapeHtml(r)}">${escapeHtml(r)}</option>`).join('');
    openSheet('sheet-reject-deposit');
  }

  function confirmRejectDeposit() {
    const dep = state.deposits.find((d) => d.id === pendingRejectId);
    if (!dep || dep.status !== 'pending') return;
    const reason = $('reject-reason-select').value;

    dep.status = 'rejected';
    dep.rejectionReason = reason;
    dep.auditedAt = `${new Date().toLocaleDateString('pt-BR')} ${formatTimeNow()}`;

    // Estorna automaticamente os pontos que já haviam sido gerados para o usuário!
    if (dep.isCurrentUser) {
      state.points = Math.max(0, state.points - dep.points);
      state.validatedCountBonus = Math.max(0, state.validatedCountBonus - 1);
      state.userAlerts.unshift({
        type: 'rejected',
        title: `Estorno na Conferência Semanal (-${dep.points} EcoPts)`,
        message: `O registro "${dep.item}" (${dep.protocol}) apresentou erro na validação física: ${reason}. Os ${dep.points} EcoPts foram removidos do seu saldo.`
      });
    }
    saveState(state);
    closeSheet('sheet-reject-deposit');
    renderCollectorView();
    showToast(`Erro registrado! ${dep.points} EcoPts removidos do usuário.`, 'undo');
  }

  /* ========================================================================
   * PAINEL 4: ADMINISTRADOR (ADM)
   * ====================================================================== */
  function renderAdminOverview() {
    renderStaffNotifications('admin-live-alerts', 'admin');
    const campus = getCampus();
    $('adm-kpi-total').textContent = campus.initialValidated + state.validatedCountBonus;
    $('adm-kpi-pending').textContent = state.deposits.filter((d) => d.status === 'pending').length;
    $('adm-kpi-rejected').textContent = state.deposits.filter((d) => d.status === 'rejected').length;
    $('adm-kpi-partners').textContent = state.partners.filter((p) => p.active !== false).length;

    const entries = Object.entries(state.categoryCounts);
    const maxVal = Math.max(1, ...entries.map(([, v]) => v));
    $('mgr-category-bars').innerHTML = entries
      .map(([cid, count]) => {
        const c = CATEGORIES[cid];
        if (!c) return '';
        return `<div class="space-y-1"><div class="flex justify-between text-xs"><span class="text-on-surface">${c.shortName}</span><span class="font-bold">${count} un.</span></div><div class="w-full h-2 rounded-full bg-surface-lowest overflow-hidden"><div class="h-full rounded-full" style="width:${Math.round((count / maxVal) * 100)}%; background:${c.color}"></div></div></div>`;
      })
      .join('');
  }

  function sealButtons(p, admin) {
    const btn = (attr, icon, label, cls) => `<button type="button" ${attr}="${p.id}" class="px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 ${cls}"><span class="material-symbols-outlined text-[15px]">${icon}</span>${label}</button>`;
    const on = 'bg-primary/15 text-primary';
    const off = 'bg-surface-high text-on-surface-variant';
    if (!p.seal) {
      return admin
        ? btn('data-seal-issue', 'workspace_premium', 'Emitir Selo Verde', on) + btn('data-seal-electro', p.sellsElectronics ? 'check_box' : 'check_box_outline_blank', 'Vende eletrônicos', off)
        : '<span class="text-[11px] text-on-surface-variant">Aguardando emissão pela administração</span>';
    }
    return `<span class="text-[11px] font-bold text-primary">${window.ECOXP_SELO.code(p)}</span>`
      + btn('data-seal-cert', 'workspace_premium', 'Certificado', on)
      + btn('data-seal-poster', 'qr_code_2', 'Cartaz com QR', on)
      + (admin ? btn('data-seal-electro', p.sellsElectronics ? 'check_box' : 'check_box_outline_blank', 'Vende eletrônicos', off) : '');
  }

  function bindSealButtons(container, rerender) {
    const find = (el, attr) => state.partners.find((x) => x.id === el.getAttribute(attr));
    container.querySelectorAll('[data-seal-issue]').forEach((b) => b.addEventListener('click', () => {
      const p = find(b, 'data-seal-issue');
      p.seal = { issuedAt: new Date().toISOString() };
      saveState(state); rerender();
      showToast(`Selo Verde emitido para ${p.company}.`, 'workspace_premium');
    }));
    container.querySelectorAll('[data-seal-electro]').forEach((b) => b.addEventListener('click', () => {
      const p = find(b, 'data-seal-electro');
      p.sellsElectronics = !p.sellsElectronics;
      saveState(state); rerender();
    }));
    const printer = (attr, fn) => container.querySelectorAll(`[${attr}]`).forEach((b) => b.addEventListener('click', () => {
      if (!fn(find(b, attr))) showToast('Permita popups no navegador para abrir o documento.', 'warning');
    }));
    printer('data-seal-cert', (p) => window.ECOXP_SELO.certificate(p));
    printer('data-seal-poster', (p) => window.ECOXP_SELO.poster(p));
  }

  function renderPartnerSeals() {
    const box = $('partner-seal-list');
    box.innerHTML = state.partners.map((p) => `<div class="rounded-xl bg-surface-lowest/75 p-3 flex flex-wrap items-center justify-between gap-2"><span class="text-xs font-bold text-on-surface">${escapeHtml(p.company)}</span><div class="flex flex-wrap items-center gap-1.5">${sealButtons(p, false)}</div></div>`).join('');
    bindSealButtons(box, renderPartnerSeals);
  }

  function renderAdminPartners() {
    $('admin-partners-list').innerHTML = state.partners
      .map(
        (p) => `
      <div class="clean-card rounded-2xl p-4 space-y-3">
       <div class="flex items-center justify-between gap-3">
        <div class="min-w-0">
          <span class="text-[10px] font-bold uppercase text-secondary">${escapeHtml(p.company)}</span>
          <h4 class="text-sm font-bold text-on-surface truncate">${escapeHtml(p.rewardTitle)}</h4>
          <span class="text-xs text-on-surface-variant">${p.pointsCost} EcoPts • Estoque: ${p.stock} • CNPJ: ${escapeHtml(p.cnpj)}</span>
        </div>
        <button type="button" data-toggle-partner="${p.id}" class="px-3 py-1.5 rounded-xl text-xs font-bold flex-shrink-0 ${p.active !== false ? 'bg-primary/15 text-primary' : 'bg-surface-high text-on-surface-variant'}">
          ${p.active !== false ? 'Ativo' : 'Pausado'}
        </button>
       </div>
       <div class="flex flex-wrap items-center gap-1.5 pt-2 border-t border-white/5">${sealButtons(p, true)}</div>
      </div>`
      )
      .join('');
    bindSealButtons($('admin-partners-list'), renderAdminPartners);

    $('admin-partners-list').querySelectorAll('[data-toggle-partner]').forEach((b) => {
      b.addEventListener('click', () => {
        const p = state.partners.find((x) => x.id === b.dataset.togglePartner);
        if (!p) return;
        p.active = p.active === false;
        saveState(state);
        renderAdminPartners();
        showToast(`${p.company}: ${p.active ? 'Ativada' : 'Pausada'} na vitrine.`, 'storefront');
      });
    });
  }

  function exportCSV() {
    const rows = [
      ['Protocolo', 'Data', 'Usuario', 'Item', 'Categoria', 'PEV', 'Pontos', 'Status', 'Motivo_Erro'],
      ...state.deposits.map((d) => [d.protocol, d.date, d.userName, d.item, d.categoryId, d.pointCode, d.points, d.status, d.rejectionReason || '-'])
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ecoxp-ufms-auditoria-${state.user.campusId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Relatório CSV de auditoria exportado!', 'download');
  }

  function buildPartnerInviteMessage(companyName) {
    const campus = getCampus();
    const saudacao = companyName ? `Olá, equipe da ${companyName}!` : 'Olá! Tudo bem?';
    return `${saudacao}

Gostaríamos de convidar sua empresa para fazer parte da Rede de Parceiros do *EcoXP • UFMS*, iniciativa de economia circular desenvolvida por estudantes da Universidade Federal de Mato Grosso do Sul (Equipe Skylia).

*Como funciona a parceria?*
• Estudantes, professores e servidores descartam corretamente resíduos eletroeletrônicos (pilhas, cabos, periféricos e placas) nos pontos da UFMS (${campus.fullName}) com conferência semanal.
• Cada descarte validado gera *EcoPts*, que os usuários trocam por descontos ou produtos em empresas parceiras locais.

*Benefícios para sua empresa:*
✅ Selo *Empresa Amiga da Economia Circular • UFMS*
✅ Divulgação gratuita na vitrine do aplicativo para toda a comunidade acadêmica
✅ Atração de novos clientes com validação simples de cupom no balcão
✅ Alinhamento às metas ESG e aos ODS 11, 12 e 13 da ONU

Quer ser parceiro do EcoXP? Basta responder esta mensagem ou cadastrar seu benefício diretamente na plataforma EcoXP!

Atenciosamente,
Coordenação EcoXP • UFMS (Equipe Skylia)`;
  }

  function openInvitePartnerModal() {
    $('invite-company-name').value = '';
    $('invite-whatsapp').value = '';
    $('invite-message-text').value = buildPartnerInviteMessage('');
    openSheet('sheet-invite-partner');
  }

  function generateInvitePDF() {
    const company = $('invite-company-name').value.trim() || 'Empresa Convidada';
    const message = $('invite-message-text').value.trim();
    const campus = getCampus();
    const win = window.open('', '_blank', 'width=840,height=920');
    if (!win) {
      showToast('Permita popups no navegador para gerar o PDF de convite.', 'warning');
      return;
    }
    const htmlBody = escapeHtml(message).replace(/\*(.*?)\*/g, '<strong>$1</strong>').replace(/\n/g, '<br/>');
    win.document.write(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"/><title>Convite de Parceria — EcoXP UFMS</title>
      <style>
        body{font-family:Inter,Arial,sans-serif;color:#0f172a;margin:0;padding:42px;line-height:1.65;background:#fff}
        .header{display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #10b981;padding-bottom:18px;margin-bottom:28px}
        .brand{font-size:28px;font-weight:800;color:#064e3b;letter-spacing:-0.5px}
        .sub{font-size:12px;color:#047857;font-weight:700;text-transform:uppercase;letter-spacing:1px}
        .meta{text-align:right;font-size:12px;color:#475569}
        .badge{display:inline-block;background:#ecfdf5;color:#065f46;border:1px solid #10b981;padding:6px 14px;border-radius:999px;font-size:12px;font-weight:700;margin-bottom:16px}
        h1{font-size:22px;margin:0 0 18px;color:#0f172a}
        .content{font-size:14px;color:#1e293b;background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:24px}
        .footer{margin-top:34px;padding-top:14px;border-top:1px solid #cbd5e1;font-size:11px;color:#64748b;display:flex;justify-content:space-between}
        @media print{body{padding:20px}}
      </style></head><body>
      <div class="header">
        <div><div class="brand">EcoXP • UFMS</div><div class="sub">Economia Circular & Descarte Tecnológico Inteligente</div></div>
        <div class="meta"><strong>Carta Convite Oficial</strong><br/>${escapeHtml(campus.fullName)}<br/>Emitido em ${new Date().toLocaleDateString('pt-BR')}</div>
      </div>
      <span class="badge">Rede de Empresas Parceiras • Selo Sustentável UFMS</span>
      <h1>Convite de Parceria — ${escapeHtml(company)}</h1>
      <div class="content">${htmlBody}</div>
      <div class="footer">
        <span>© 2026 EcoXP • UFMS — Desenvolvido pela Equipe Skylia</span>
        <span>Hackathon Núcleo de Formação Cidadã UFMS 2026.2</span>
      </div>
      <script>window.onload=function(){setTimeout(function(){window.print();},250);};</script>
    </body></html>`);
    win.document.close();
    showToast('Carta convite aberta para salvar em PDF!', 'picture_as_pdf');
  }

  function handleAdminAddPartner(e) {
    e.preventDefault();
    const company = $('adm-p-company').value.trim();
    const cnpj = $('adm-p-cnpj').value.trim();
    const segment = $('adm-p-segment').value;
    const campus = $('adm-p-campus').value;
    const rewardTitle = $('adm-p-reward').value.trim();
    const pointsCost = Math.max(20, parseInt($('adm-p-cost').value, 10) || 150);
    const stock = Math.max(1, parseInt($('adm-p-stock').value, 10) || 25);

    const iconMap = {
      'Alimentação': 'local_cafe',
      'Papelaria e Impressão': 'menu_book',
      'Tecnologia & Reparo': 'build',
      'Venda de Eletrônicos': 'devices',
      'Produtos Sustentáveis': 'shopping_bag',
      'Serviços & Cultura': 'local_activity'
    };

    state.partners.unshift({
      id: `partner-${Date.now()}`,
      company, cnpj, segment, campus, rewardTitle,
      rewardDesc: `Benefício cadastrado pela Administração EcoXP (${segment}).`,
      pointsCost, stock,
      sellsElectronics: segment === 'Venda de Eletrônicos',
      icon: iconMap[segment] || 'storefront',
      color: '#4edea3',
      active: true
    });
    saveState(state);
    e.target.reset();
    $('adm-p-cost').value = 150;
    $('adm-p-stock').value = 25;
    closeSheet('sheet-adm-add-partner');
    renderAdminPartners();
    showToast(`Empresa "${company}" adicionada e ativa na vitrine!`, 'add_business');
  }

  function fillAISettingsForm() {
    const cfg = loadAIConfig();
    const status = AI.getActiveModeLabel(cfg);
    $('adm-ai-status-badge').textContent = status.label;
    $('ai-provider').value = cfg.provider || 'gemini';
    $('ai-apikey').value = cfg.apiKey || '';
    $('ai-model').value = cfg.model || 'gemini-2.5-flash';
    $('ai-openai-url').value = cfg.openaiBaseUrl || 'https://api.openai.com/v1';
    $('ai-test-result').classList.add('hidden');
    toggleAIProviderFields();

    const mKey = loadMapsKey();
    $('maps-apikey').value = mKey;
    $('adm-maps-status-badge').textContent = mKey ? 'Google Maps JS API Ativa' : 'Google Maps Embed Ativo';
  }

  function toggleAIProviderFields() {
    const p = $('ai-provider').value;
    $('ai-key-group').classList.toggle('hidden', p === 'offline' || p === 'proxy');
    $('ai-model-group').classList.toggle('hidden', p === 'offline');
    $('ai-openai-url-group').classList.toggle('hidden', p !== 'openai');
  }

  /* ========================================================================
   * MODAIS & BINDINGS
   * ====================================================================== */
  function openSheet(id) {
    if (id === 'sheet-coupons') renderCouponsSheet();
    if (id === 'sheet-roles') renderRolesSwitcherSheet();
    $(id)?.classList.add('open');
  }

  function closeSheet(id) {
    $(id)?.classList.remove('open');
  }

  function bindEvents() {
    // Rodapé & links legais
    document.querySelectorAll('[data-legal]').forEach((b) => {
      b.addEventListener('click', () => openLegalModal(b.dataset.legal));
    });

    // Entrada pelos 4 painéis na Tela Inicial
    document.querySelectorAll('[data-enter-role]').forEach((b) => {
      b.addEventListener('click', () => switchRole(b.dataset.enterRole, false));
    });

    // Header
    $('btn-brand-home').addEventListener('click', () => navigateTo(getDefaultViewForRole(state.role)));
    $('btn-switch-role').addEventListener('click', () => openSheet('sheet-roles'));
    $('btn-open-menu').addEventListener('click', () => openSheet('sheet-menu'));

    $('menu-item-roles').addEventListener('click', () => { closeSheet('sheet-menu'); openSheet('sheet-roles'); });
    $('menu-item-tour').addEventListener('click', () => { closeSheet('sheet-menu'); startTour(); });
    $('menu-item-welcome').addEventListener('click', () => { closeSheet('sheet-menu'); navigateTo('welcome'); });

    document.querySelectorAll('[data-close-sheet]').forEach((b) => {
      b.addEventListener('click', () => closeSheet(b.dataset.closeSheet));
    });
    document.querySelectorAll('.sheet-backdrop').forEach((bg) => {
      bg.addEventListener('click', (e) => { if (e.target === bg) closeSheet(bg.id); });
    });
    document.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.addEventListener('click', () => navigateTo(btn.dataset.nav));
    });

    // Tour
    $('btn-replay-tour').addEventListener('click', startTour);
    $('btn-tour-skip').addEventListener('click', () => closeTour(true));
    $('btn-tour-prev').addEventListener('click', () => { if (tourStepIdx > 0) { tourStepIdx -= 1; renderTourStep(); } });
    $('btn-tour-next').addEventListener('click', () => {
      if (tourStepIdx < TOUR_STEPS.length - 1) { tourStepIdx += 1; renderTourStep(); }
      else { closeTour(true); showToast('Pronto! Explore o EcoXP.', 'eco'); }
    });
    window.addEventListener('resize', () => { if ($('tour-overlay').classList.contains('open')) renderTourStep(); });

    // Usuário Geral
    $('dash-campus-select').addEventListener('change', (e) => {
      state.user.campusId = e.target.value;
      selectedPointId = null;
      saveState(state); renderDashboard();
      showToast(`Câmpus: ${getCampus().shortName}`, 'location_on');
    });
    $('btn-dash-exchange').addEventListener('click', () => navigateTo('trocas'));
    $('btn-dash-validate').addEventListener('click', () => { navigateTo('descarte'); switchDescarteTab('qr'); });

    // Scanner IA
    $('btn-toggle-camera').addEventListener('click', toggleCamera);
    $('btn-capture-frame').addEventListener('click', captureCameraFrame);
    $('input-upload-waste').addEventListener('change', handleFileUpload);
    $('diag-category-override').addEventListener('change', () => {
      const cat = CATEGORIES[$('diag-category-override').value];
      if (!cat) return;
      const typed = $('diag-custom-item-input').value.trim();
      const itemName = cat.id === 'outro' ? typed : cat.name;
      scanSession = { ...scanSession, categoryId: cat.id, itemName, accepted: cat.accepted };
      renderDiagnosisUI({ source: 'local', identified: cat.id !== 'outro', itemName, categoryId: cat.id, confidence: cat.id === 'outro' ? 50 : 100, accepted: cat.accepted, points: cat.points, hazardTitle: cat.hazardTitle, hazardText: cat.hazardText, checklist: cat.checklist });
    });
    $('diag-custom-item-input').addEventListener('input', (e) => {
      const val = e.target.value.trim();
      scanSession.itemName = val || 'Outro Resíduo Eletroeletrônico';
      $('diag-title').textContent = val || 'Descreva o resíduo abaixo';
    });
    $('btn-scanner-find-point').addEventListener('click', () => {
      if (!scanSession.accepted) {
        navigateTo('comunidade'); switchCommunityTab('ecobot');
        sendChatMessage('Onde devo descartar uma lâmpada fluorescente?');
        return;
      }
      if (!$('diag-confirm-broken').checked) {
        showToast('Se o item ainda funciona, priorize reuso ou doação!', 'eco');
        return;
      }
      navigateTo('descarte'); switchDescarteTab('mapa');
    });

    // Descarte
    $('tab-btn-mapa').addEventListener('click', () => switchDescarteTab('mapa'));
    $('tab-btn-qr').addEventListener('click', () => switchDescarteTab('qr'));
    $('btn-show-pev-photo').addEventListener('click', () => openSheet('sheet-pev-photo'));
    $('btn-toggle-map-type').addEventListener('click', () => { mapSatelliteMode = !mapSatelliteMode; renderMapView(); });
    $('btn-map-route').addEventListener('click', openGoogleMapsRoute);
    $('btn-map-validate').addEventListener('click', () => { resetQrPendingState(); switchDescarteTab('qr'); });
    $('btn-simulate-qr').addEventListener('click', () => {
      const pt = getCampus().points.find((p) => p.id === selectedPointId) || getCampus().points[0];
      showQrVerifiedState(pt.code, pt.name);
      showToast(`QR ${pt.code} reconhecido!`, 'qr_code_2');
    });
    $('btn-apply-pev-code').addEventListener('click', () => {
      const code = $('input-pev-code').value.trim().toUpperCase();
      if (code.length < 4) { showToast('Código inválido.', 'warning'); return; }
      const pt = getCampus().points.find((p) => p.code.toUpperCase() === code) || getCampus().points[0];
      showQrVerifiedState(code, pt.name);
    });
    $('val-product-select').addEventListener('change', () => {
      selectProduct($('val-product-select').value);
      updateValidationPreview();
    });
    $('val-custom-item-input').addEventListener('input', updateValidationPreview);
    $('btn-val-open-camera').addEventListener('click', () => openValCamera(false));
    $('btn-val-snap').addEventListener('click', captureValCameraPhoto);
    $('input-val-photo-file').addEventListener('change', handleValFileUpload);
    $('btn-confirm-deposit').addEventListener('click', confirmDeposit);
    $('btn-val-new-flow').addEventListener('click', resetQrPendingState);
    $('btn-share-attitude').addEventListener('click', shareAttitudeNative);
    $('btn-share-whatsapp').addEventListener('click', () => {
      window.open(`https://wa.me/?text=${encodeURIComponent(buildShareAttitudeText())}`, '_blank', 'noopener');
      showToast('Abrindo WhatsApp para compartilhar sua atitude!', 'chat');
    });

    // Trocas & Cupons
    $('btn-show-my-coupons').addEventListener('click', () => openSheet('sheet-coupons'));

    // Comunidade
    $('tab-btn-ecobot').addEventListener('click', () => switchCommunityTab('ecobot'));
    $('tab-btn-ranking').addEventListener('click', () => switchCommunityTab('ranking'));
    document.querySelectorAll('.rank-period-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        currentRankPeriod = btn.dataset.rankPeriod;
        document.querySelectorAll('.rank-period-btn').forEach((b) => {
          b.className = b === btn ? 'rank-period-btn px-3.5 py-1.5 rounded-full text-xs font-bold bg-surface-lowest text-primary' : 'rank-period-btn px-3.5 py-1.5 rounded-full text-xs font-semibold text-on-surface-variant';
        });
        renderRanking();
      });
    });
    $('chat-form').addEventListener('submit', (e) => { e.preventDefault(); const v = $('chat-input').value; $('chat-input').value = ''; sendChatMessage(v); });
    document.querySelectorAll('.quick-prompt-btn').forEach((b) => b.addEventListener('click', () => sendChatMessage(b.textContent)));

    // Empresa Parceira
    $('partner-register-form').addEventListener('submit', handlePartnerRegistration);
    $('partner-coupon-form').addEventListener('submit', (e) => {
      e.preventDefault();
      markCouponUsed($('partner-coupon-input').value);
      $('partner-coupon-input').value = '';
    });

    // Coletor UFMS (Conferência Semanal)
    document.querySelectorAll('.col-filter-btn').forEach((b) => {
      b.addEventListener('click', () => { collectorFilter = b.dataset.colFilter; renderCollectorView(); });
    });
    $('btn-confirm-reject').addEventListener('click', confirmRejectDeposit);
    $('btn-close-weekly-batch').addEventListener('click', () => {
      const okCount = state.deposits.filter((d) => d.status === 'approved').length;
      const pendCount = state.deposits.filter((d) => d.status === 'pending').length;
      if (pendCount > 0) {
        showToast(`Ainda há ${pendCount} entrega(s) pendente(s) de conferência nesta semana.`, 'warning');
        return;
      }
      showToast(`Lote semanal encerrado com ${okCount} entrega(s) pronta(s) para logística reversa!`, 'local_shipping');
    });

    // ADM
    $('btn-export-csv').addEventListener('click', exportCSV);
    $('btn-adm-add-partner').addEventListener('click', () => openSheet('sheet-adm-add-partner'));
    $('adm-add-partner-form').addEventListener('submit', handleAdminAddPartner);
    $('btn-adm-invite-partner').addEventListener('click', openInvitePartnerModal);
    $('invite-company-name').addEventListener('input', (e) => {
      $('invite-message-text').value = buildPartnerInviteMessage(e.target.value.trim());
    });
    $('btn-invite-whatsapp').addEventListener('click', () => {
      const phone = $('invite-whatsapp').value.replace(/\D/g, '');
      const fullPhone = phone ? (phone.startsWith('55') ? phone : `55${phone}`) : '';
      const msg = encodeURIComponent($('invite-message-text').value.trim());
      const url = fullPhone ? `https://wa.me/${fullPhone}?text=${msg}` : `https://wa.me/?text=${msg}`;
      window.open(url, '_blank', 'noopener');
      showToast('Abrindo convite no WhatsApp...', 'chat');
    });
    $('btn-invite-pdf').addEventListener('click', generateInvitePDF);
    $('btn-invite-copy').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText($('invite-message-text').value.trim());
        showToast('Mensagem de convite copiada!', 'content_copy');
      } catch (err) {
        $('invite-message-text').select();
        document.execCommand('copy');
        showToast('Mensagem de convite copiada!', 'content_copy');
      }
    });
    $('maps-settings-form').addEventListener('submit', (e) => {
      e.preventDefault();
      saveMapsKey($('maps-apikey').value.trim());
      gmapInstance = null;
      gmapsScriptLoaded = false;
      fillAISettingsForm();
      showToast('Chave do Google Maps salva!', 'map');
    });
    $('ai-provider').addEventListener('change', toggleAIProviderFields);
    $('ai-settings-form').addEventListener('submit', (e) => {
      e.preventDefault();
      saveAIConfig({
        provider: $('ai-provider').value,
        apiKey: $('ai-apikey').value.trim(),
        model: $('ai-model').value.trim() || 'gemini-2.5-flash',
        proxyUrl: './api/ai.php',
        openaiBaseUrl: $('ai-openai-url').value.trim() || 'https://api.openai.com/v1'
      });
      fillAISettingsForm();
      showToast('Configurações de IA salvas (ADM)!', 'tune');
    });
    $('btn-test-ai').addEventListener('click', async () => {
      saveAIConfig({
        provider: $('ai-provider').value,
        apiKey: $('ai-apikey').value.trim(),
        model: $('ai-model').value.trim() || 'gemini-2.5-flash',
        proxyUrl: './api/ai.php',
        openaiBaseUrl: $('ai-openai-url').value.trim() || 'https://api.openai.com/v1'
      });
      const box = $('ai-test-result');
      box.className = 'rounded-xl p-3 text-xs bg-surface-high text-secondary';
      box.textContent = 'Testando conexão...';
      box.classList.remove('hidden');
      const res = await AI.testConnection();
      box.className = res.ok ? 'rounded-xl p-3 text-xs bg-primary/15 text-primary' : 'rounded-xl p-3 text-xs bg-error-container/60 text-error';
      box.textContent = res.message;
      $('adm-ai-status-badge').textContent = AI.getActiveModeLabel(loadAIConfig()).label;
    });
    $('btn-admin-reset-demo').addEventListener('click', () => {
      state = resetState();
      selectedPointId = null;
      resetQrPendingState();
      navigateTo('welcome');
      showToast('Demo resetada para a tela inicial!', 'restart_alt');
    });

    // Popup de instalação PWA (fechável)
    const dismissPwaPopup = () => {
      pwaDismissed = true;
      $('pwa-install-popup')?.classList.remove('open');
    };
    $('btn-dismiss-pwa').addEventListener('click', dismissPwaPopup);
    $('btn-later-pwa').addEventListener('click', dismissPwaPopup);
    $('btn-install-pwa').addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      dismissPwaPopup();
    });
  }

  function registerPWA() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1' || location.hostname.endsWith('.test'))) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      if (!pwaDismissed) {
        setTimeout(() => {
          if (!pwaDismissed && deferredInstallPrompt) {
            $('pwa-install-popup')?.classList.add('open');
          }
        }, 1200);
      }
    });
  }

  function init() {
    renderWelcomeTeam();
    window.ECOXP_CATALOG.fillSelect($('val-product-select'));
    document.querySelectorAll('[data-catalog]').forEach((root) => {
      window.ECOXP_CATALOG.mount(root);
      root.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-product]');
        if (!btn) return;
        if (root.dataset.catalog === 'welcome') {
          showToast('Escolha o painel Usuário para registrar este item.', 'person');
          return;
        }
        pendingProductId = btn.dataset.product;
        navigateTo('descarte');
        switchDescarteTab('qr');
        resetQrPendingState();
        showToast(`${window.ECOXP_CATALOG.byId(pendingProductId).name}: leia o QR do PEV e envie a foto.`, 'qr_code_scanner');
      });
    });
    initScannerPresets();
    bindEvents();
    navigateTo(currentView);
    registerPWA();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
