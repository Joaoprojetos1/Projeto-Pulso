import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { test } from 'node:test';

import { criarFreio, deveLer, lerConteudo, perguntarAoIvo, telefoneDoJid } from './nucleo.mjs';

const msg = (key = {}, messageTimestamp = 1000) => ({
  key: { id: 'a', fromMe: false, remoteJid: '5531999990000@s.whatsapp.net', ...key },
  messageTimestamp,
});

test('lê só mensagem nova, de outra pessoa, em conversa individual', () => {
  assert.equal(deveLer(msg(), 'notify', 1000), true);
  assert.equal(deveLer(msg({ remoteJid: '123@lid' }), 'notify', 1000), true);
  assert.equal(deveLer(msg(), 'append', 1000), false);
  assert.equal(deveLer(msg({ fromMe: true }), 'notify', 1000), false);
  assert.equal(deveLer(msg({ remoteJid: '123@g.us' }), 'notify', 1000), false);
  assert.equal(deveLer(msg({ remoteJid: 'status@broadcast' }), 'notify', 1000), false);
  assert.equal(deveLer(msg({ remoteJid: '1@newsletter' }), 'notify', 1000), false);
  assert.equal(deveLer(msg(), 'notify', 1000 + 601), false);
});

test('telefone sai do endereço, com ou sem aparelho; @lid não é telefone', () => {
  assert.equal(telefoneDoJid('5531999990000:3@s.whatsapp.net'), '5531999990000');
  assert.equal(telefoneDoJid('123456789012@lid'), null);
  assert.equal(telefoneDoJid(null), null);
});

test('texto, resposta citada, áudio e reação', () => {
  assert.deepEqual(lerConteudo({ conversation: ' oi ' }), { type: 'text', text: 'oi' });
  assert.deepEqual(lerConteudo({ extendedTextMessage: { text: 'e agora?' } }), { type: 'text', text: 'e agora?' });
  assert.deepEqual(lerConteudo({ audioMessage: {} }), { type: 'audio', text: null });
  assert.deepEqual(lerConteudo({ documentMessage: { fileName: 'extrato.ofx', fileLength: 900 } }), {
    type: 'document', text: null, filename: 'extrato.ofx', bytes: 900,
  });
  assert.equal(lerConteudo({ reactionMessage: { text: '👍' } }), null);
  assert.equal(lerConteudo(undefined), null);
});

test('freio por contato, que solta com o tempo', () => {
  const pode = criarFreio(2);
  assert.deepEqual([pode('x', 0), pode('x', 1), pode('x', 2), pode('y', 2)], [true, true, false, true]);
  assert.equal(pode('x', 11 * 60_000), true);
});

test('fala com o servidor no formato que a rota espera, e explica a recusa', async () => {
  let recebido;
  let status = 200;
  const srv = createServer((req, res) => {
    let corpo = '';
    req.on('data', (p) => (corpo += p));
    req.on('end', () => {
      recebido = { url: req.url, segredo: req.headers['x-bridge-secret'], corpo: JSON.parse(corpo) };
      res.writeHead(status, { 'content-type': 'application/json' }).end('{"reply":"certo"}');
    });
  });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  const api = `http://127.0.0.1:${srv.address().port}`;
  const mensagem = { from: '5531999990000', id: 'a', type: 'text', text: 'oi' };
  try {
    assert.deepEqual(await perguntarAoIvo({ api, segredo: 's', mensagem }), { reply: 'certo' });
    assert.deepEqual(recebido, { url: '/channels/whatsapp/bridge', segredo: 's', corpo: mensagem });
    status = 401;
    await assert.rejects(perguntarAoIvo({ api, segredo: 's', mensagem }), /segredo/);
    status = 404;
    await assert.rejects(perguntarAoIvo({ api, segredo: 's', mensagem }), /desligada/);
  } finally {
    srv.close();
  }
});
