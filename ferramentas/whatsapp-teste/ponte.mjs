/**
 * PONTE DE TESTE do WhatsApp. Liga um número À PARTE (pelo QR code, como o
 * WhatsApp Web) ao mesmo cérebro do Ivo que atende o aplicativo.
 *
 * Só para teste: não é o canal oficial, contraria os termos do WhatsApp e o
 * número pode ser bloqueado. O canal de verdade é o da Meta, já no servidor.
 *
 * A sessão do QR code vale como senha do WhatsApp: fica FORA do repositório.
 * Nada de conteúdo nem telefone é escrito na tela ou em arquivo.
 */
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import makeWASocket, { DisconnectReason, downloadMediaMessage, normalizeMessageContent, useSqliteAuthState } from 'baileys';
import qrcode from 'qrcode-terminal';

import { avisarNumero, criarFreio, deveLer, lerConteudo, MAXIMO_ARQUIVO, perguntarAoIvo, telefoneDoJid } from './nucleo.mjs';

const API = (process.env.IVO_API_URL ?? 'https://pulso-api-9byl.onrender.com').replace(/\/$/, '');
const PASTA = process.env.IVO_PONTE_PASTA ?? path.join(homedir(), 'insumos-pulso', 'whatsapp-teste');
mkdirSync(PASTA, { recursive: true });

const arquivoSegredo = path.join(PASTA, 'segredo.txt');
if (!existsSync(arquivoSegredo)) writeFileSync(arquivoSegredo, randomBytes(32).toString('hex'));
const segredo = readFileSync(arquivoSegredo, 'utf8').trim();

const diga = (t) => console.log(`${new Date().toLocaleTimeString('pt-BR')}  ${t}`);
// a biblioteca escreveria telefone e conteúdo no log: calada
const mudo = { level: 'silent', child: () => mudo, trace() {}, debug() {}, info() {}, warn() {}, error() {} };

const { state, saveCreds, close } = await useSqliteAuthState({
  dbPath: path.join(PASTA, 'sessao.db'),
  driver: 'node:sqlite',
});

const podeResponder = criarFreio();
const ligados = new Set(); // quem o servidor já reconheceu: só esses veem "digitando"
let fila = Promise.resolve();
let tentativas = 0;
let lendoQr = false; // QR code na tela, esperando o celular
// tela limpa (com o histórico): um QR code vencido à vista seria lido por engano
const limparTela = () => process.stdout.write('\x1b[2J\x1b[3J\x1b[H');

const daqui = (nome) => readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), nome));

/** A cara do Ivo no número de teste. Mudou aqui, muda na próxima vez que ligar. */
const PERFIL = {
  nome: 'Ivo',
  recado: 'O conselheiro do seu negócio. seuivo.com.br',
  foto: daqui('perfil.jpg'), // 640x640
  // só existem em conta WhatsApp Business
  capa: daqui('capa.jpg'), // 1280x720; o rosto do perfil cobre a parte de baixo
  descricao:
    'Eu sou o Ivo. Leio o extrato do seu negócio, explico os números e aviso antes de o caixa apertar. Pergunte por aqui ou mande o seu extrato.',
  site: 'https://seuivo.com.br',
};
const arquivoPerfil = path.join(PASTA, 'perfil-aplicado.json');

/** Aplica só o que mudou desde a última vez. O que falhar tenta de novo ao religar. */
async function vestirPerfil(sock) {
  const feito = existsSync(arquivoPerfil) ? JSON.parse(readFileSync(arquivoPerfil, 'utf8')) : {};
  const aplicar = {
    // direto no protocolo: a função pronta da biblioteca exige um editor de imagem
    foto: () =>
      sock.query({
        tag: 'iq',
        attrs: { to: 's.whatsapp.net', type: 'set', xmlns: 'w:profile:picture' },
        content: [{ tag: 'picture', attrs: { type: 'image' }, content: PERFIL.foto }],
      }),
    recado: () => sock.updateProfileStatus(PERFIL.recado),
    nome: () => sock.updateProfileName(PERFIL.nome),
    capa: () => sock.updateCoverPhoto(PERFIL.capa),
    descricao: () => sock.updateBussinesProfile({ description: PERFIL.descricao }),
    site: () => sock.updateBussinesProfile({ websites: [PERFIL.site] }),
  };
  for (const [parte, mudar] of Object.entries(aplicar)) {
    const marca = createHash('sha256').update(PERFIL[parte]).digest('hex');
    if (feito[parte] === marca) continue;
    try {
      await mudar();
      feito[parte] = marca;
      writeFileSync(arquivoPerfil, JSON.stringify(feito));
      diga(`perfil: ${parte} no lugar`);
    } catch (e) {
      diga(`perfil: não consegui mudar ${parte} (${e.message})`);
    }
  }
}

async function atender(sock, msg) {
  const chat = msg.key.remoteJid;
  // o WhatsApp pode esconder o telefone atrás de um identificador (@lid)
  const telefone =
    telefoneDoJid(chat) ??
    telefoneDoJid(msg.key.remoteJidAlt) ??
    telefoneDoJid(await sock.signalRepository.lidMapping.getPNForLID(chat));
  if (!telefone) return diga('mensagem sem telefone identificável: ignorada');

  const conteudo = lerConteudo(normalizeMessageContent(msg.message));
  if (!conteudo) return;
  if (!podeResponder(telefone, Date.now())) return diga('muitas mensagens seguidas do mesmo contato: em pausa');

  const inicio = Date.now();
  if (ligados.has(telefone)) await sock.sendPresenceUpdate('composing', chat).catch(() => {});
  const { bytes = 0, ...campos } = conteudo;
  const mensagem = { from: telefone, id: msg.key.id, ...campos };
  let out = await perguntarAoIvo({ api: API, segredo, mensagem });
  // só baixa o arquivo depois que o servidor diz que o número é de cliente
  if (out.sendFile && bytes > MAXIMO_ARQUIVO) {
    out = { reply: 'Esse arquivo é grande demais para mandar por aqui. Envie pelo aplicativo, na aba Dados.' };
  } else if (out.sendFile) {
    const arquivo = await downloadMediaMessage(msg, 'buffer', {}, { logger: mudo, reuploadRequest: sock.updateMediaMessage });
    out = await perguntarAoIvo({ api: API, segredo, mensagem: { ...mensagem, contentBase64: arquivo.toString('base64') } });
  }
  if (!out.reply) return diga(out.linked === false ? 'número não cadastrado no Ivo: em silêncio' : 'nada a responder');
  ligados.add(telefone);
  await sock.sendMessage(chat, { text: out.reply });
  diga(`respondido (${conteudo.type}) em ${Math.round((Date.now() - inicio) / 1000)}s`);
}

function ligar() {
  const sock = makeWASocket({
    auth: state,
    logger: mudo,
    markOnlineOnConnect: false, // o celular continua recebendo as notificações
    syncFullHistory: false,
    shouldSyncHistoryMessage: () => false,
  });
  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', ({ connection, lastDisconnect, qr }) => {
    if (qr) {
      lendoQr = true;
      limparTela();
      console.log('No celular do número de TESTE: WhatsApp > Aparelhos conectados > Conectar aparelho\n');
      qrcode.generate(qr, { small: true });
      console.log(`\nQR code das ${new Date().toLocaleTimeString('pt-BR')}. Ele troca sozinho em segundos: deixe a câmera pronta antes.`);
    }
    if (connection === 'open') {
      tentativas = 0;
      if (lendoQr) limparTela();
      lendoQr = false;
      diga('conectado. Deixe esta janela aberta. Para parar: Ctrl+C');
      // espera a sincronização inicial, sem a qual o WhatsApp recusa trocar o nome
      setTimeout(() => void vestirPerfil(sock), 8000);
      const numero = telefoneDoJid(sock.user?.id);
      if (numero) avisarNumero({ api: API, segredo, numero }).catch((e) => diga(`não avisei o número ao servidor: ${e.message}`));
    }
    if (connection !== 'close') return;

    const codigo = lastDisconnect?.error?.output?.statusCode;
    const definitivo = {
      [DisconnectReason.loggedOut]: `o aparelho foi desconectado. Apague ${path.join(PASTA, 'sessao.db')} e ligue de novo para outro QR code.`,
      [DisconnectReason.forbidden]: 'o WhatsApp recusou este número (pode ter sido bloqueado). Não insista.',
      [DisconnectReason.connectionReplaced]: 'a ponte já está aberta em outra janela.',
    }[codigo];
    if (definitivo) {
      diga(definitivo);
      close();
      process.exit(1);
    }
    if (lendoQr && codigo === DisconnectReason.timedOut) {
      // ninguém leu a tempo: gera outros na hora, sem deixar o vencido na tela
      limparTela();
      diga('o QR code venceu, gerando outro...');
      return void setTimeout(ligar, 1000);
    }
    const espera = codigo === DisconnectReason.restartRequired ? 0 : Math.min(60, 2 ** ++tentativas) * 1000;
    diga(`conexão caiu (${codigo ?? 'sem código'}), religando`);
    setTimeout(ligar, espera);
  });

  sock.ev.on('messages.upsert', ({ messages, type }) => {
    for (const msg of messages) {
      if (!deveLer(msg, type, Date.now() / 1000)) continue;
      fila = fila.then(() => atender(sock, msg)).catch((e) => diga(`não consegui responder: ${e.message}`));
    }
  });
}

diga(`ponte de teste do Ivo, servidor ${API}`);
ligar();
