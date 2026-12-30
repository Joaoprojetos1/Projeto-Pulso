/**
 * Gera o app do navegador e troca a cópia em site/app (que o site publica em
 * seuivo.com.br/app). Uso, na raiz do projeto: pnpm publicar-app
 *
 * Exporta primeiro para uma pasta temporária e CONFERE antes de trocar: se o
 * endereço base sair errado, o app publicado abriria em branco. Não faz commit.
 */
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = '/app';
const mobile = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const destino = path.join(mobile, '..', '..', 'site', 'app');
const saida = mkdtempSync(path.join(tmpdir(), 'ivo-web-'));

try {
  const r = spawnSync(
    process.execPath,
    // --clear: o endereço base fica gravado no cache; sem limpar, vem o antigo
    [path.join('node_modules', 'expo', 'bin', 'cli'), 'export', '--platform', 'web', '--clear', '--output-dir', saida],
    { cwd: mobile, stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, PULSO_WEB_BASE: BASE } },
  );
  if (r.status !== 0) throw new Error(`a exportação falhou (código ${r.status})`);

  const paginas = readdirSync(saida, { recursive: true }).filter((f) => String(f).endsWith('.html'));
  if (paginas.length < 10) throw new Error(`só ${paginas.length} páginas geradas`);
  for (const p of paginas) {
    const html = readFileSync(path.join(saida, String(p)), 'utf8');
    const programa = html.match(/src="([^"]*\/entry-[^"]+\.js)"/)?.[1];
    if (!programa?.startsWith(`${BASE}/`)) throw new Error(`${p}: endereço base errado (${programa ?? 'sem programa'})`);
    if (!existsSync(path.join(saida, programa.slice(BASE.length)))) throw new Error(`${p}: aponta para arquivo que não existe`);
  }

  rmSync(destino, { recursive: true, force: true });
  cpSync(saida, destino, { recursive: true });
  console.log(`site/app trocado: ${paginas.length} páginas conferidas. Falta: git add -f -A site/app, commit e push.`);
} finally {
  rmSync(saida, { recursive: true, force: true });
}
