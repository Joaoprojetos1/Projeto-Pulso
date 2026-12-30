/**
 * Decisões da ponte, sem WhatsApp e sem rede: o que ler, o que ignorar e o que
 * pedir ao Ivo. Puro de propósito, para dar para testar.
 */

/** Mensagem parada na fila há mais que isso não é respondida ao ligar a ponte. */
export const IDADE_MAXIMA_S = 10 * 60;
/** Trava contra conversa sem fim com outro robô: respostas por contato em 10 min. */
export const MAXIMO_POR_JANELA = 30;
/** O mesmo teto do servidor: arquivo maior nem é baixado. */
export const MAXIMO_ARQUIVO = 15 * 1024 * 1024;
const JANELA_MS = 10 * 60_000;

const TIPOS = {
  audioMessage: 'audio',
  imageMessage: 'image',
  videoMessage: 'video',
  stickerMessage: 'sticker',
};

/** Só conversa individual: nunca grupo, status, canal ou lista. */
export function conversaIndividual(jid) {
  return typeof jid === 'string' && (jid.endsWith('@s.whatsapp.net') || jid.endsWith('@lid'));
}

/** 5531999990000:3@s.whatsapp.net -> 5531999990000 (null quando não é telefone). */
export function telefoneDoJid(jid) {
  const m = /^(\d{8,15})(?::\d+)?@s\.whatsapp\.net$/.exec(jid ?? '');
  return m ? m[1] : null;
}

/** Reação, confirmação de leitura e afins devolvem null: não pedem resposta. */
export function lerConteudo(conteudo) {
  if (!conteudo) return null;
  const texto = conteudo.conversation ?? conteudo.extendedTextMessage?.text;
  if (typeof texto === 'string' && texto.trim()) return { type: 'text', text: texto.trim().slice(0, 8000) };
  if (conteudo.documentMessage) {
    const { fileName, fileLength } = conteudo.documentMessage;
    return { type: 'document', text: null, filename: (fileName || 'arquivo').slice(0, 200), bytes: Number(fileLength ?? 0) };
  }
  for (const [chave, type] of Object.entries(TIPOS)) if (conteudo[chave]) return { type, text: null };
  return null;
}

/** O evento merece resposta? `agoraS` em segundos, como o WhatsApp manda. */
export function deveLer({ key, messageTimestamp }, tipoEvento, agoraS) {
  if (tipoEvento !== 'notify') return false; // 'append' é histórico
  if (!key?.id || key.fromMe) return false;
  if (!conversaIndividual(key.remoteJid)) return false;
  return agoraS - Number(messageTimestamp ?? agoraS) <= IDADE_MAXIMA_S;
}

export function criarFreio(maximo = MAXIMO_POR_JANELA) {
  const usos = new Map();
  return (quem, agora) => {
    const recentes = (usos.get(quem) ?? []).filter((t) => agora - t < JANELA_MS);
    if (recentes.length >= maximo) return false;
    recentes.push(agora);
    usos.set(quem, recentes);
    return true;
  };
}

/** Fala com o servidor do Ivo. O servidor gratuito hiberna: a espera é longa. */
async function chamar({ api, segredo, caminho = '', mensagem, fetchFn = fetch, limiteMs = 120_000 }) {
  const res = await fetchFn(`${api}/channels/whatsapp/bridge${caminho}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-bridge-secret': segredo },
    body: JSON.stringify(mensagem),
    signal: AbortSignal.timeout(limiteMs),
  });
  if (res.status === 404) throw new Error('a ponte está desligada no servidor (falta PULSO_WHATSAPP_BRIDGE_SECRET no Render)');
  if (res.status === 401) throw new Error('o segredo daqui é diferente do que está no Render');
  if (!res.ok) throw new Error(`o servidor respondeu ${res.status}`);
  return await res.json();
}

export const perguntarAoIvo = (opcoes) => chamar(opcoes);

/** Conta ao servidor em que número a ponte está, para o app abrir a conversa certa. */
export const avisarNumero = ({ numero, ...opcoes }) => chamar({ ...opcoes, caminho: '/hello', mensagem: { number: numero } });
