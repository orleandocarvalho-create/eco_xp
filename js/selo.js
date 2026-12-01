/**
 * EcoXP — Selo Verde (certificado) e cartaz com QR Code para empresas parceiras.
 * Gera páginas imprimíveis em A4 (salvar em PDF pelo navegador). Sem servidor.
 * Aviso: é reconhecimento do projeto EcoXP (protótipo UFMS), não certificação oficial
 * e não substitui o selo de nenhuma gestora de logística reversa.
 */
(() => {
  const PAGES_URL = 'https://orleandocarvalho-create.github.io/eco_xp/';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function appUrl(partner) {
    const base = /^https?:/.test(location.protocol) ? location.origin + location.pathname.replace(/index\.html$/, '') : PAGES_URL;
    return `${base}?origem=cartaz-${encodeURIComponent(partner.id)}`;
  }

  function qrSvg(text) {
    const qr = window.qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount();
    let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + 4} ${r + 4}h1v1h-1z`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + 8} ${n + 8}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#064e3b"/></svg>`;
  }

  const sealSvg = (size) => `<svg width="${size}" height="${size}" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
    <circle cx="60" cy="60" r="57" fill="#ecfdf5" stroke="#10b981" stroke-width="4"/>
    <circle cx="60" cy="60" r="47" fill="none" stroke="#10b981" stroke-width="1.5" stroke-dasharray="3 4"/>
    <g transform="translate(0,-5)"><path d="M60 28c-17 5-26 20-24 36 2 14 13 22 25 22 15 0 26-12 25-30-1-14-9-24-26-28z" fill="#10b981"/>
    <path d="M58 82c0-16 6-30 18-40M58 66c-5-3-9-8-11-14" stroke="#ecfdf5" stroke-width="3.5" fill="none" stroke-linecap="round"/></g>
    <text x="60" y="99" text-anchor="middle" font-family="Arial,sans-serif" font-size="9" font-weight="800" fill="#064e3b">ECOXP</text></svg>`;

  function code(partner) {
    let h = 0;
    for (const ch of `${partner.id}${partner.cnpj}`) h = (h * 31 + ch.charCodeAt(0)) % 9000;
    return `ECOXP-VERDE-${String(h + 1000)}`;
  }

  const sellsElectronics = (p) => p.sellsElectronics === true;

  function open(title, html) {
    const win = window.open('', '_blank', 'width=900,height=1000');
    if (!win) return false;
    win.document.write(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"/><title>${esc(title)}</title>
      <style>@page{size:A4 ${title.startsWith('Cartaz') ? 'portrait' : 'landscape'};margin:0}
      *{box-sizing:border-box}body{margin:0;font-family:Inter,Arial,sans-serif;color:#0f172a;background:#fff}
      .page{width:100%;min-height:100vh;padding:36px 48px;display:flex;flex-direction:column;align-items:center;text-align:center;border:10px solid #10b981}
      .brand{font-weight:800;color:#064e3b;letter-spacing:-.5px}.muted{color:#475569}.small{font-size:11px;color:#64748b;line-height:1.5}
      @media print{.page{border-width:8px}}</style></head><body>${html}
      <script>window.onload=function(){setTimeout(function(){window.print();},350);};<\/script></body></html>`);
    win.document.close();
    return true;
  }

  function certificate(p) {
    const issued = p.seal && p.seal.issuedAt ? new Date(p.seal.issuedAt) : new Date();
    const until = new Date(issued); until.setFullYear(until.getFullYear() + 1);
    const fmt = (d) => d.toLocaleDateString('pt-BR');
    const role = sellsElectronics(p)
      ? 'por divulgar o descarte correto de eletroeletrônicos aos seus clientes e apoiar a economia circular no comércio local'
      : 'por apoiar o descarte consciente de eletroeletrônicos e a economia circular no comércio local';
    return open(`Certificado Selo Verde — ${p.company}`, `<div class="page" style="justify-content:space-between">
      <div><div class="brand" style="font-size:26px">EcoXP • UFMS</div><div class="small" style="text-transform:uppercase;letter-spacing:2px;color:#047857;font-weight:700">Economia circular e descarte tecnológico</div></div>
      <div>${sealSvg(120)}
        <h1 style="font-size:34px;margin:10px 0 6px;color:#064e3b">Certificado de Parceiro Verde</h1>
        <p class="muted" style="font-size:15px;margin:0">Reconhecemos que</p>
        <h2 style="font-size:30px;margin:8px 0 2px">${esc(p.company)}</h2>
        <p class="small" style="margin:0 0 12px">CNPJ ${esc(p.cnpj)} • ${esc(p.segment)}</p>
        <p class="muted" style="font-size:15px;max-width:640px;margin:0 auto">aderiu à plataforma EcoXP ${role}.</p></div>
      <div style="width:100%;display:flex;justify-content:space-between;align-items:flex-end;gap:20px">
        <div style="text-align:left;flex:1" class="small"><strong>Código:</strong> ${code(p)}<br><strong>Emitido em:</strong> ${fmt(issued)}<br><strong>Válido até:</strong> ${fmt(until)}</div>
        <div style="width:110px;flex:none">${qrSvg(appUrl(p))}</div>
        <div style="text-align:right;flex:1" class="small"><strong>Equipe Skylia</strong><br>Hackathon Núcleo de Formação Cidadã • UFMS 2026.2</div></div>
      <p class="small" style="margin:10px 0 0">Reconhecimento do projeto EcoXP (protótipo acadêmico). Não é certificação oficial nem substitui licenças, obrigações legais ou o selo de gestoras de logística reversa.</p></div>`);
  }

  function poster(p) {
    const seller = sellsElectronics(p);
    const head = seller ? 'Trocou de aparelho?<br>Não jogue o antigo no lixo.' : 'Eletrônico velho<br>não é lixo comum.';
    const sub = seller
      ? 'Descarte celulares, pilhas, cabos e carregadores em um ponto de coleta, ganhe pontos e troque por benefícios no comércio local.'
      : 'Descarte do jeito certo, ganhe pontos e troque por benefícios no comércio local.';
    return open(`Cartaz EcoXP — ${p.company}`, `<div class="page" style="justify-content:space-between">
      <div>${sealSvg(110)}<div class="brand" style="font-size:22px;margin-top:6px">EcoXP • Parceiro Verde</div></div>
      <h1 style="font-size:46px;line-height:1.1;margin:0;color:#064e3b">${head}</h1>
      <p class="muted" style="font-size:20px;max-width:560px;margin:0">${sub}</p>
      <div style="width:340px;padding:12px;border:6px solid #10b981;border-radius:20px">${qrSvg(appUrl(p))}</div>
      <div><div style="font-size:24px;font-weight:800">Aponte a câmera e comece</div><div class="small" style="margin-top:6px;font-size:13px">Ou acesse: ${esc(appUrl(p).split('?')[0])}</div></div>
      <div class="small">${esc(p.company)} apoia o descarte consciente • Projeto EcoXP, protótipo UFMS (Hackathon 2026.2)<br>Confira no app o que cada ponto de coleta aceita e o tamanho permitido.</div></div>`);
  }

  window.ECOXP_SELO = { certificate, poster, code, sellsElectronics };
})();
