// Fotografa o app em demonstração para o site (site/img), em 2x. Uso:
// node ferramentas/telas-do-app.mjs https://seuivo.com.br/app PASTA "inicio|390|844|/?demo=1" "aviso|390|844|/?demo=1|Você está recebendo mais devagar" "conversa|390|844|/?demo=1|Pergunte ao Ivo;Quando meu caixa zera?" "origem|390|870|/?demo=1|De onde vem a estimativa"
// Cada cena: nome|largura|altura|rota|ações separadas por ';' (texto a tocar, ou >pergunta para digitar)
import { spawn } from 'node:child_process';
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const [base, pasta, ...cenas] = process.argv.slice(2);
const perfil = mkdtempSync(path.join(tmpdir(), 'ivo-foto-'));
const porta = +(process.env.PORTA ?? 9333);
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', `--remote-debugging-port=${porta}`, `--user-data-dir=${perfil}`, '--hide-scrollbars', '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  let abas;
  for (let i = 0; i < 40 && !abas; i++) { await dormir(250); abas = await fetch(`http://127.0.0.1:${porta}/json`).then((r) => r.json()).catch(() => null); }
  const ws = new WebSocket(abas.find((a) => a.type === 'page').webSocketDebuggerUrl);
  await new Promise((r) => { ws.onopen = r; });
  let id = 0; const espera = new Map(); const erros = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) { espera.get(m.id)?.(m.result ?? m.error); espera.delete(m.id); }
    if (m.method === 'Runtime.exceptionThrown') erros.push(m.params.exceptionDetails.exception?.description?.slice(0, 300) ?? 'erro');
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') erros.push(m.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 300));
  };
  const cmd = (method, params = {}) => new Promise((r) => { espera.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  await cmd('Runtime.enable'); await cmd('Page.enable');
  const js = async (expression) => (await cmd('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.value;
  for (const c of cenas) {
    const [nome, w, h, rota, acoes = ''] = c.split('|');
    await cmd('Emulation.setDeviceMetricsOverride', { width: +w, height: +h, deviceScaleFactor: 2, mobile: +w < 700 });
    await cmd('Page.navigate', { url: base + rota });
    for (let i = 0; i < 160; i++) { await dormir(250); if ((await js('document.body?.innerText.length')) > 40) break; }
    await dormir(2200);
    for (const a of acoes.split(';').filter(Boolean)) {
      if (a.startsWith('>')) {
        await js(`document.querySelector('input,textarea').focus()`);
        await cmd('Input.insertText', { text: a.slice(1) });
        await cmd('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
        await cmd('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
      } else if (a.startsWith('v')) {
        await js(`[...document.querySelectorAll('div')].filter(d=>d.scrollHeight>d.clientHeight+20&&getComputedStyle(d).overflowY!=='visible'&&d.clientWidth>200).forEach(d=>d.scrollTop=${+a.slice(1)})`);
      } else {
        const p = await js(`(()=>{const e=[...document.querySelectorAll('div,span,a')].filter(x=>x.innerText?.trim()===${JSON.stringify(a)}&&x.getBoundingClientRect().width>0).pop();if(!e)return null;e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
        if (!p) { console.log(`${nome}: não achei "${a}"`); continue; }
        for (const type of ['mousePressed', 'mouseReleased']) await cmd('Input.dispatchMouseEvent', { type, x: p[0], y: p[1], button: 'left', clickCount: 1 });
      }
      await dormir(1100);
    }
    const largo = await js('document.documentElement.scrollWidth - innerWidth');
    const { data } = await cmd('Page.captureScreenshot', { format: 'png' });
    writeFileSync(path.join(pasta, `${nome}.png`), Buffer.from(data, 'base64'));
    console.log(nome, await js('location.pathname'), `sobra lateral ${largo}`, erros.length ? `ERROS: ${[...new Set(erros)].slice(0, 3).join(' | ')}` : 'sem erros');
    erros.length = 0;
  }
  ws.close();
} finally {
  chrome.kill(); await dormir(800);
  try { rmSync(perfil, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch {}
}
