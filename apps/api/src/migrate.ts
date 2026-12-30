import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createSql, type Sql } from './db';

/**
 * Aplica o schema.sql uma única vez, registrado em `schema_migrations`.
 * Migração é append-only: mudança de schema vira um arquivo novo, nunca
 * edição do já aplicado.
 */
const MIGRATIONS: Array<[name: string, file: string]> = [
  ['0001_schema', 'schema.sql'],
  ['0002_devices', '0002_devices.sql'],
  ['0003_auth', '0003_auth.sql'],
  ['0004_planned_entries', '0004_planned_entries.sql'],
  ['0005_interest', '0005_interest.sql'],
  ['0006_ai_usage', '0006_ai_usage.sql'],
  ['0007_chat_quota', '0007_chat_quota.sql'],
  ['0008_diagnosis', '0008_diagnosis.sql'],
  ['0009_chat_history', '0009_chat_history.sql'],
  ['0010_password_reset', '0010_password_reset.sql'],
  ['0011_weekly_summary', '0011_weekly_summary.sql'],
  ['0012_interest_lead', '0012_interest_lead.sql'],
  ['0013_admin', '0013_admin.sql'],
  ['0014_subscription', '0014_subscription.sql'],
  ['0015_plans', '0015_plans.sql'],
  ['0016_avatar', '0016_avatar.sql'],
  ['0017_company_phone', '0017_company_phone.sql'],
  ['0018_app_settings', '0018_app_settings.sql'],
  ['0019_token_expiry', '0019_token_expiry.sql'],
  ['0020_indexes', '0020_indexes.sql'],
  ['0021_segments', '0021_segments.sql'],
  ['0022_missing_info', '0022_missing_info.sql'],
  ['0023_cnpj', '0023_cnpj.sql'],
  ['0024_imports_classification', '0024_imports_classification.sql'],
  ['0025_fixed_cost_items', '0025_fixed_cost_items.sql'],
  ['0026_whatsapp', '0026_whatsapp.sql'],
  ['0027_market_benchmarks', '0027_market_benchmarks.sql'],
  ['0028_extraction', '0028_extraction.sql'],
  ['0029_partners', '0029_partners.sql'],
  ['0030_default_niche', '0030_default_niche.sql'],
  ['0031_specialist', '0031_specialist.sql'],
  ['0032_whatsapp_posse_e_arquivo', '0032_whatsapp_posse_e_arquivo.sql'],
  ['0033_whatsapp_um_toque', '0033_whatsapp_um_toque.sql'],
];

export async function migrate(sql: Sql): Promise<string[]> {
  await sql`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name       TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;

  const here = path.dirname(fileURLToPath(import.meta.url));
  const applied: string[] = [];

  for (const [name, file] of MIGRATIONS) {
    const [exists] = await sql`SELECT 1 FROM schema_migrations WHERE name = ${name}`;
    if (exists) continue;

    const ddl = readFileSync(path.join(here, '..', file), 'utf8');
    await sql.begin(async (tx) => {
      await tx.unsafe(ddl);
      await tx`INSERT INTO schema_migrations (name) VALUES (${name})`;
    });
    applied.push(name);
  }

  return applied;
}

// execução direta: `pnpm migrate`
const runDirectly = process.argv[1]?.replace(/\\/g, '/').endsWith('src/migrate.ts');
if (runDirectly) {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('Defina DATABASE_URL antes de migrar (veja .env.example).');
    process.exit(1);
  }
  const sql = createSql(url);
  const applied = await migrate(sql);
  console.log(applied.length ? `Migrações aplicadas: ${applied.join(', ')}` : 'Nada a migrar.');
  await sql.end();
}
