/**
 * EcoXP • UFMS — Camada de Inteligência Artificial Real (Gemini / OpenAI / Proxy PHP)
 * com Fallback Inteligente Local para garantir 100% de estabilidade na apresentação.
 *
 * Princípios de IA Responsável (Edital Hackathon UFMS):
 * - Transparência: sempre informa quando a resposta vem de IA em nuvem vs. base local.
 * - Supervisão Humana: classificações visuais são sugestões sujeitas à confirmação do usuário/monitor.
 * - Anti-Alucinação: EcoBot ancorado estritamente na PNRS (Lei 12.305/2010) e nos pontos cadastrados.
 * - Privacidade (LGPD): fotos de resíduos são enviadas somente sob ação explícita e não são armazenadas em servidores externos pelo app.
 */

window.ECOXP_AI = (() => {
  const { CATEGORIES, loadAIConfig } = window.ECOXP_DATA;

  function buildCampusContext(campus) {
    const pts = campus.points
      .map((p) => `- ${p.name} (Código: ${p.code}, Local: ${p.location}, Horário: ${p.hours}, Ocupação: ${p.capacity}%, Aceita: ${p.accepts.join(', ')})`)
      .join('\n');
    return `Câmpus ativo: ${campus.fullName} (${campus.city}).\nPontos de Entrega Voluntária (PEV) cadastrados no piloto:\n${pts}`;
  }

  function getActiveModeLabel(cfg) {
    if (!cfg || cfg.provider === 'offline') return { live: false, label: 'Base Local Validada' };
    if (cfg.provider === 'proxy') return { live: true, label: `Gemini Proxy (${cfg.model || 'gemini-2.5-flash'})` };
    if (cfg.provider === 'gemini' && cfg.apiKey && cfg.apiKey.trim()) {
      return { live: true, label: `Gemini Live (${cfg.model || 'gemini-2.5-flash'})` };
    }
    if (cfg.provider === 'openai' && cfg.apiKey && cfg.apiKey.trim()) {
      return { live: true, label: `OpenAI Live (${cfg.model || 'gpt-4o-mini'})` };
    }
    return { live: false, label: 'Base Local Validada (sem API Key)' };
  }

  async function callGeminiDirect(cfg, payload) {
    const model = (cfg.model || 'gemini-2.5-flash').trim();
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cfg.apiKey.trim())}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Gemini HTTP ${res.status}: ${errText.slice(0, 180)}`);
    }
    const json = await res.json();
    const text = json?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
    if (!text) throw new Error('Resposta vazia da API Gemini.');
    return text;
  }

  async function callProxy(cfg, payload) {
    const res = await fetch(cfg.proxyUrl || './api/ai.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: cfg.model || 'gemini-2.5-flash', payload })
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Proxy HTTP ${res.status}: ${errText.slice(0, 180)}`);
    }
    const json = await res.json();
    const text = json?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
    if (!text) throw new Error('Resposta vazia do Proxy de IA.');
    return text;
  }

  async function callOpenAICompatible(cfg, messages) {
    const base = (cfg.openaiBaseUrl || 'https://api.openai.com/v1').replace(/\/$/, '');
    const res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey.trim()}`
      },
      body: JSON.stringify({
        model: cfg.model || 'gpt-4o-mini',
        messages,
        temperature: 0.25
      })
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`OpenAI HTTP ${res.status}: ${errText.slice(0, 180)}`);
    }
    const json = await res.json();
    const text = json?.choices?.[0]?.message?.content || '';
    if (!text) throw new Error('Resposta vazia da API OpenAI.');
    return text;
  }

  function extractJson(text) {
    const cleaned = text.replace(/```json/gi, '').replace(/```/g, '').trim();
    const first = cleaned.indexOf('{');
    const last = cleaned.lastIndexOf('}');
    if (first === -1 || last === -1) throw new Error('JSON não encontrado na resposta.');
    return JSON.parse(cleaned.slice(first, last + 1));
  }

  /**
   * 1. VISÃO COMPUTACIONAL: Classificação assistida de resíduos eletroeletrônicos
   */
  async function analyzeWasteImage(dataUrl, campus, fallbackHint = null) {
    const cfg = loadAIConfig();
    const mode = getActiveModeLabel(cfg);

    // Se a imagem for SVG (preset) ou modo offline, usa classificação determinística imediata (ou Gemini se for foto real)
    const isRasterImage = typeof dataUrl === 'string' && /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(dataUrl);

    if (mode.live && isRasterImage) {
      try {
        const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
        const mimeType = match[1];
        const base64Data = match[2];

        const systemPrompt = `Você é o módulo de visão computacional do EcoXP • UFMS, plataforma universitária de descarte consciente de resíduos eletroeletrônicos (e-lixo).
Analise a imagem enviada pelo estudante e retorne EXCLUSIVAMENTE um JSON válido (sem markdown, sem texto extra) com as chaves:
{
  "identified": true,
  "itemName": "Nome claro do objeto identificado em português",
  "categoryId": "pilhas | placas | perifericos | cabos | celulares | lampadas | outro",
  "confidence": 92.5,
  "accepted": true,
  "hazardLevel": "BAIXO | MODERADO | ALTO | PROIBIDO NO PEV | CONFERÊNCIA MANUAL",
  "hazardTitle": "Título curto do risco ambiental/técnico",
  "hazardText": "Explicação concisa e educativa (máx 2 frases) sobre composição e cuidado",
  "checklist": ["Passo prático 1", "Passo prático 2", "Passo prático 3"],
  "limitationNote": "Aviso breve lembrando que a análise visual é uma sugestão e não detecta componentes internos ocultos."
}
REGRAS CRÍTICAS DE SEGURANÇA E TRANSPARÊNCIA:
1. Se for lâmpada fluorescente/LED/incandescente: identified = true, categoryId = "lampadas", accepted = false, hazardLevel = "PROIBIDO NO PEV" (PEV Green Eletron não aceita lâmpadas!).
2. Se for bateria inchada/danificada: identified = true, categoryId = "pilhas", hazardLevel = "ALTO", orientar entrega ao monitor ambiental em recipiente antichamas/vermiculita.
3. Se você NÃO conseguir identificar claramente um dos itens cadastrados (pilhas, placas, periféricos, cabos, celulares ou lâmpadas) — por exemplo foto escura, ambiente/parede, objeto desconhecido ou outro eletrônico fora da lista — retorne: identified = false, categoryId = "outro", accepted = true, confidence = 45, itemName = "", hazardLevel = "CONFERÊNCIA MANUAL", hazardTitle = "Item não identificado automaticamente", hazardText = "Não foi possível identificar este objeto entre os itens cadastrados. Digite abaixo o que você está descartando."
4. Nunca invente locais fora deste contexto:
${buildCampusContext(campus)}`;

        let rawText = '';
        if (cfg.provider === 'gemini' || cfg.provider === 'proxy') {
          const payload = {
            contents: [
              {
                role: 'user',
                parts: [
                  { text: systemPrompt },
                  { inlineData: { mimeType, data: base64Data } }
                ]
              }
            ],
            generationConfig: {
              temperature: 0.2,
              responseMimeType: 'application/json'
            }
          };
          rawText = cfg.provider === 'proxy'
            ? await callProxy(cfg, payload)
            : await callGeminiDirect(cfg, payload);
        } else if (cfg.provider === 'openai') {
          rawText = await callOpenAICompatible(cfg, [
            { role: 'system', content: systemPrompt },
            {
              role: 'user',
              content: [
                { type: 'text', text: 'Classifique este item para descarte no EcoXP UFMS em JSON.' },
                { type: 'image_url', image_url: { url: dataUrl } }
              ]
            }
          ]);
        }

        const parsed = extractJson(rawText);
        const cat = CATEGORIES[parsed.categoryId] || CATEGORIES.outro;
        const accepted = typeof parsed.accepted === 'boolean' ? parsed.accepted : cat.accepted;
        const conf = Math.min(99.5, Math.max(20, Number(parsed.confidence) || 88));
        const identified = typeof parsed.identified === 'boolean' ? parsed.identified : (cat.id !== 'outro' && conf >= 65);

        return {
          source: 'live',
          identified,
          providerLabel: mode.label,
          itemName: identified ? (parsed.itemName || cat.name) : '',
          categoryId: identified ? cat.id : 'outro',
          confidence: conf,
          accepted,
          points: accepted ? (identified ? cat.points : CATEGORIES.outro.points) : 0,
          waterLiters: accepted ? cat.waterLiters : 0,
          co2Kg: accepted ? cat.co2Kg : 0,
          hazardLevel: parsed.hazardLevel || cat.hazardLevel,
          hazardTitle: parsed.hazardTitle || cat.hazardTitle,
          hazardText: parsed.hazardText || cat.hazardText,
          checklist: Array.isArray(parsed.checklist) && parsed.checklist.length ? parsed.checklist.slice(0, 3) : cat.checklist,
          limitationNote: parsed.limitationNote || 'Classificação assistida por visão computacional. Uma fotografia não identifica com segurança todos os componentes internos; confirme ou ajuste antes de descartar.'
        };
      } catch (err) {
        console.warn('[EcoXP AI Vision] Fallback acionado:', err.message);
        return buildLocalVisionResult(fallbackHint, `Identificação Manual (API indisponível)`, isRasterImage);
      }
    }

    return buildLocalVisionResult(fallbackHint, mode.live ? 'Preset Demonstrativo Local' : (isRasterImage ? 'Identificação Manual' : 'Amostra Demonstrativa'), isRasterImage);
  }

  function buildLocalVisionResult(hint, providerLabel, isRealPhoto = false) {
    // Se for uma foto real (câmera/upload) sem API Vision ativa ou sem preset conhecido, NÃO chuta "pilhas": pede ao usuário para digitar!
    if (isRealPhoto && !hint) {
      const cat = CATEGORIES.outro;
      return {
        source: 'local',
        identified: false,
        providerLabel,
        itemName: '',
        categoryId: 'outro',
        confidence: 42.0,
        accepted: true,
        points: cat.points,
        waterLiters: cat.waterLiters,
        co2Kg: cat.co2Kg,
        hazardLevel: cat.hazardLevel,
        hazardTitle: cat.hazardTitle,
        hazardText: cat.hazardText,
        checklist: cat.checklist,
        limitationNote: 'Não foi possível identificar automaticamente este item entre os modelos cadastrados. Digite abaixo o que você está descartando ou selecione uma categoria.'
      };
    }

    const catId = hint?.categoryId || 'pilhas';
    const cat = CATEGORIES[catId] || CATEGORIES.pilhas;
    return {
      source: 'local',
      identified: true,
      providerLabel,
      itemName: hint?.itemName || cat.name,
      categoryId: cat.id,
      confidence: hint?.confidence || 96.4,
      accepted: cat.accepted,
      points: cat.accepted ? cat.points : 0,
      waterLiters: cat.accepted ? cat.waterLiters : 0,
      co2Kg: cat.accepted ? cat.co2Kg : 0,
      hazardLevel: cat.hazardLevel,
      hazardTitle: cat.hazardTitle,
      hazardText: cat.hazardText,
      checklist: cat.checklist,
      limitationNote: 'Classificação assistida sujeita à confirmação humana. Uma imagem não permite identificar com 100% de certeza componentes químicos internos.'
    };
  }

  /**
   * 2. ECOBOT IA: Assistente Ambiental Inteligente ancorado em base validada (PNRS + UFMS)
   */
  async function askEcoBot(userMessage, history, campus, userState) {
    const cfg = loadAIConfig();
    const mode = getActiveModeLabel(cfg);

    if (mode.live) {
      try {
        const systemInstruction = `Você é o EcoBot UFMS, assistente virtual ambiental do aplicativo EcoXP (Hackathon do Núcleo de Formação Cidadã da UFMS 2026.2 — Equipe Skylia).
REGRAS OBRIGATÓRIAS (IA Ética e Sem Alucinação):
1. Responda em português do Brasil, de forma clara, educativa, acolhedora e objetiva (máx. 110 palavras).
2. Utilize APENAS informações ambientais confiáveis da Política Nacional de Resíduos Sólidos (Lei nº 12.305/2010 — PNRS Art. 33, logística reversa) e os pontos de coleta reais do piloto abaixo. NÃO invente horários, salas, telefones ou prêmios fora desta lista.
3. Escopo do EcoXP: exclusivamente resíduos eletroeletrônicos (pilhas e baterias, cabos e carregadores, teclados/mouses/periféricos, placas eletrônicas e celulares/pequenos portáteis).
4. Lâmpadas fluorescentes ou LED NÃO são aceitas no PEV de eletroeletrônicos (como sinalizado no coletor Green Eletron); oriente encaminhar à rede Reciclus ou manutenção predial.
5. Baterias estufadas/vazando apresentam risco de combustão química: nunca jogar no coletor comum; orientar entrega ao monitor ambiental/técnico em recipiente antichamas (vermiculita).
6. Gamificação ética: a pontuação (40 a 120 EcoPts) só é liberada após leitura do QR Code no PEV + foto de comprovação + validação pelo responsável, e o app NÃO incentiva o descarte de equipamentos ainda funcionais (priorizar reuso/reparo).
7. Privacidade (LGPD): informe sempre que solicitado que o app não armazena fotos pessoais nem dados sensíveis fora da finalidade acadêmica/ambiental.

CONTEXTO DO USUÁRIO:
- Usuário: ${userState.user.name} (${userState.user.course})
- Saldo atual: ${userState.points} EcoPts (Nível ${userState.level})
- ${buildCampusContext(campus)}

Se identificar um risco crítico (bateria estufada, vazamento, mercúrio/lâmpada), comece a resposta com "[ALERTA] ".`;

        let replyText = '';
        if (cfg.provider === 'gemini' || cfg.provider === 'proxy') {
          const contents = [];
          (history || []).slice(-6).forEach((m) => {
            contents.push({
              role: m.role === 'user' ? 'user' : 'model',
              parts: [{ text: m.text }]
            });
          });
          contents.push({ role: 'user', parts: [{ text: userMessage }] });

          const payload = {
            systemInstruction: { parts: [{ text: systemInstruction }] },
            contents,
            generationConfig: { temperature: 0.3, maxOutputTokens: 320 }
          };
          replyText = cfg.provider === 'proxy'
            ? await callProxy(cfg, payload)
            : await callGeminiDirect(cfg, payload);
        } else if (cfg.provider === 'openai') {
          const msgs = [{ role: 'system', content: systemInstruction }];
          (history || []).slice(-6).forEach((m) => {
            msgs.push({ role: m.role === 'user' ? 'user' : 'assistant', content: m.text });
          });
          msgs.push({ role: 'user', content: userMessage });
          replyText = await callOpenAICompatible(cfg, msgs);
        }

        const isAlert = replyText.trim().startsWith('[ALERTA]');
        const cleanText = replyText.replace(/^\[ALERTA\]\s*/i, '').trim();

        return {
          source: 'live',
          providerLabel: mode.label,
          text: cleanText,
          isAlert,
          citation: 'PNRS (Lei 12.305/2010 • Art. 33) • Base UFMS'
        };
      } catch (err) {
        console.warn('[EcoXP EcoBot] Fallback acionado:', err.message);
        return buildLocalBotReply(userMessage, campus, `Base Local (API indisponível)`);
      }
    }

    return buildLocalBotReply(userMessage, campus, 'Base Validada PNRS/UFMS');
  }

  function buildLocalBotReply(msg, campus, providerLabel) {
    const q = msg.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const mainPoint = campus.points[0];

    if (q.includes('inchad') || q.includes('estufad') || q.includes('vazando') || q.includes('notebook')) {
      return {
        source: 'local',
        providerLabel,
        isAlert: true,
        text: `Baterias estufadas ou vazando apresentam risco real de combustão química e liberação de gases tóxicos. NÃO deposite no coletor comum. Leve cuidadosamente até o monitor ambiental ou técnico de laboratório no ${mainPoint.name} (${campus.shortName}) para acondicionamento isolado (ex.: recipiente antichamas com vermiculita).`,
        recommendation: `Protocolo de Segurança • ${mainPoint.responsible}`,
        citation: 'PNRS Art. 33 • Segurança Química UFMS'
      };
    }

    if (q.includes('lampada') || q.includes('fluorescente') || q.includes('mercurio')) {
      return {
        source: 'local',
        providerLabel,
        isAlert: true,
        text: `Lâmpadas fluorescentes ou LED NÃO são aceitas nos coletores de eletroeletrônicos (conforme aviso expresso no PEV Green Eletron), pois a quebra libera vapor de mercúrio e contamina toda a carga. Embrulhe intacta em papelão e encaminhe a um ponto específico da rede Reciclus ou à manutenção predial da UFMS.`,
        recommendation: 'Fluxo Exclusivo: Logística Reversa de Lâmpadas (Reciclus)',
        citation: 'Acordo Setorial de Lâmpadas • PNRS'
      };
    }

    if (q.includes('pilha') || q.includes('bateria')) {
      return {
        source: 'local',
        providerLabel,
        isAlert: false,
        text: `Pilhas comuns, alcalinas e baterias portáteis contêm metais pesados (zinco, manganês, cádmio, lítio) que contaminam solo e lençol freático se forem ao lixo comum. No câmpus ${campus.shortName}, você pode descartá-las no ${mainPoint.name} (${mainPoint.location}, ${mainPoint.hours}). Dica: isole os polos de baterias de lítio ou 9V com fita adesiva.`,
        recommendation: `${mainPoint.name} • Código ${mainPoint.code} (+50 EcoPts após validação)`,
        citation: 'Resolução CONAMA 401/2008 • PNRS'
      };
    }

    if (q.includes('carregador') || q.includes('cabo') || q.includes('fio') || q.includes('fonte')) {
      return {
        source: 'local',
        providerLabel,
        isAlert: false,
        text: `Sim! Cabos USB, fontes e carregadores quebrados são aceitos nos PEVs da UFMS. Eles possuem cobre reciclável e placas internas que voltam à economia circular. Antes de descartar, verifique se o item realmente não tem reparo, enrole o cabo e registre o descarte via QR Code no ${mainPoint.name} (+40 EcoPts).`,
        recommendation: `Aceito em todos os PEVs de ${campus.shortName}`,
        citation: 'PNRS Art. 33 • Logística Reversa de Eletroeletrônicos'
      };
    }

    if (q.includes('teclado') || q.includes('mouse') || q.includes('plastico') || q.includes('periferico') || q.includes('logistica')) {
      return {
        source: 'local',
        providerLabel,
        isAlert: false,
        text: `Após a coleta na UFMS, os resíduos seguem para parceiros habilitados de logística reversa (como cooperativas locais e gestoras como a Green Eletron). O equipamento passa por manufatura reversa: o plástico ABS é triturado para reinserção industrial, cabos viram cobre secundário e placas de circuito seguem para recuperação especializada de metais.`,
        recommendation: `Parceria planejada: ${campus.partner}`,
        citation: 'Decreto nº 10.240/2020 • Logística Reversa'
      };
    }

    if (q.includes('trocar') || q.includes('parceir') || q.includes('cupom') || q.includes('produto') || q.includes('empresa')) {
      return {
        source: 'local',
        providerLabel,
        isAlert: false,
        text: `Seus EcoPts podem ser trocados por produtos e descontos reais (como café/suco, impressões, cadernos ecológicos e reparo de eletrônicos) na aba "Parceiros". Além disso, empresas e comércios locais podem se cadastrar diretamente na aba "Parceiros → Cadastrar Empresa" para oferecer benefícios e receber o Selo Economia Circular UFMS!`,
        recommendation: 'Acesse a aba Parceiros para resgatar ou cadastrar empresa',
        citation: 'Clube de Benefícios EcoXP • UFMS'
      };
    }

    if (q.includes('ponto') || q.includes('pontuac') || q.includes('xp') || q.includes('fraude') || q.includes('validar')) {
      return {
        source: 'local',
        providerLabel,
        isAlert: false,
        text: `A pontuação do EcoXP varia por categoria e risco ambiental: Cabos (+40 pts), Pilhas (+50 pts), Periféricos (+65 pts), Celulares (+100 pts) e Placas (+120 pts). Para evitar fraudes, os pontos NÃO são liberados apenas com a foto: exigem leitura do QR Code no PEV físico, registro fotográfico e auditoria do responsável pelo ponto. Nunca incentivamos descartar aparelhos ainda funcionais!`,
        recommendation: 'Validação físico-digital anti-fraude ativa',
        citation: 'Regulamento Piloto EcoXP • UFMS'
      };
    }

    if (q.includes('privacidade') || q.includes('lgpd') || q.includes('dados') || q.includes('celular')) {
      return {
        source: 'local',
        providerLabel,
        isAlert: false,
        text: `Seguimos a LGPD (Lei 13.709/2018): coletamos apenas identificação acadêmica mínima para pontuação e métricas agregadas por curso/câmpus. Ao descartar celulares ou HDs, sempre remova chip SIM/cartão SD e faça restauração de fábrica antes da entrega. As classificações por IA são transparentes e sempre passam por confirmação humana.`,
        recommendation: 'Governança Ética & LGPD — Transparência de IA',
        citation: 'LGPD • Diretrizes Éticas Hackathon UFMS'
      };
    }

    if (q.includes('onde') || q.includes('local') || q.includes('ecoponto') || q.includes('horario')) {
      const list = campus.points.slice(0, 3).map((p) => `${p.name} (${p.hours})`).join('; ');
      return {
        source: 'local',
        providerLabel,
        isAlert: false,
        text: `No câmpus ${campus.shortName}, os pontos planejados do projeto-piloto são: ${list}. Você pode conferir o mapa completo, distância e categorias aceitas na aba "Ecopontos" abaixo.`,
        recommendation: `Mais próximo: ${mainPoint.name} (${mainPoint.distance})`,
        citation: 'Mapa Piloto UFMS • Não inventamos locais fora da base'
      };
    }

    return {
      source: 'local',
      providerLabel,
      isAlert: false,
      text: `Posso ajudar com dúvidas sobre descarte de pilhas, baterias inchadas, carregadores, celulares, periféricos, lâmpadas (não aceitas no PEV), logística reversa, pontuação e localização dos pontos em ${campus.shortName}. Para itens específicos, você também pode fotografar na aba "Scanner IA"!`,
      recommendation: `Base validada PNRS + Piloto ${campus.shortName}`,
      citation: 'EcoBot UFMS • Assistente Ambiental'
    };
  }

  /**
   * 3. Teste de conexão com a API configurada
   */
  async function testConnection() {
    const cfg = loadAIConfig();
    if (cfg.provider === 'offline') {
      return { ok: true, message: 'Modo Local Validado ativo (100% offline, pronto para palco sem internet).' };
    }
    if (cfg.provider === 'proxy') {
      const res = await fetch(cfg.proxyUrl || './api/ai.php', { method: 'GET' });
      const data = await res.json();
      if (data.configured) {
        return { ok: true, message: `Proxy PHP ativo! Modelo: ${data.model}.` };
      }
      return { ok: false, message: 'Proxy PHP encontrado, mas GEMINI_API_KEY está vazia no arquivo .env.' };
    }
    if (!cfg.apiKey || !cfg.apiKey.trim()) {
      return { ok: false, message: 'Informe sua API Key antes de testar a conexão.' };
    }
    try {
      if (cfg.provider === 'gemini') {
        const text = await callGeminiDirect(cfg, {
          contents: [{ role: 'user', parts: [{ text: 'Responda apenas: EcoXP Gemini OK' }] }]
        });
        return { ok: true, message: `Conexão Gemini Live validada! Resposta: "${text.trim().slice(0, 50)}"` };
      }
      const text = await callOpenAICompatible(cfg, [
        { role: 'user', content: 'Responda apenas: EcoXP OpenAI OK' }
      ]);
      return { ok: true, message: `Conexão OpenAI Live validada! Resposta: "${text.trim().slice(0, 50)}"` };
    } catch (err) {
      return { ok: false, message: `Falha na conexão: ${err.message}` };
    }
  }

  return {
    getActiveModeLabel,
    analyzeWasteImage,
    askEcoBot,
    testConnection
  };
})();
