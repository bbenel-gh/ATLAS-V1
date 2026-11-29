/**
 * One-time set-up for safeguarding alerts on a Supabase project (runbook S27,
 * D-65). Usage: npm run alert:setup
 *
 * Saves alert-admin's address in Vault (atlas_alert_admin_url), so the pg_cron
 * job made by 20261129120000_safeguarding_alerts.sql can call it every minute.
 * A migration cannot know the project's address, so this step is separate.
 * Then it lists which Edge secrets alert-admin needs and whether each is set
 * (names only, never values): RESEND_API_KEY, SAFEGUARDING_EMAIL, ALERT_FROM.
 *
 * atlas-dev only (assertAtlasDev). For production, Bright runs the same SQL by hand.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { runCliSql } from './lib/cliSql.ts';
import { assertAtlasDev, parseEnvFile, sqlText as t } from './lib/devTarget.ts';

const root = join(import.meta.dirname, '..');
const env = parseEnvFile(readFileSync(join(root, '.env'), 'utf8'));
const linkedRefPath = join(root, 'supabase', '.temp', 'project-ref');
const ref = assertAtlasDev({
  supabaseUrl: env.EXPO_PUBLIC_SUPABASE_URL,
  linkedRef: existsSync(linkedRefPath) ? readFileSync(linkedRefPath, 'utf8') : undefined,
});
const fnUrl = `${(env.EXPO_PUBLIC_SUPABASE_URL ?? '').replace(/\/$/, '')}/functions/v1/alert-admin`;

runCliSql(root, ref, `do $$
begin
  if exists (select 1 from vault.secrets where name = 'atlas_alert_admin_url') then
    perform vault.update_secret((select id from vault.secrets where name = 'atlas_alert_admin_url'), ${t(fnUrl)});
  else
    perform vault.create_secret(${t(fnUrl)}, 'atlas_alert_admin_url', 'S27: alert-admin address for pg_cron');
  end if;
end $$;`, 'write');
const job = runCliSql(root, ref, `select jobname, schedule, active from cron.job where jobname = 'atlas-safeguarding-alerts';`, 'read');
console.log(`Vault: atlas_alert_admin_url = ${fnUrl}`);
console.log(`Cron:  ${job.length === 1 ? `${String(job[0]?.schedule)} (active: ${String(job[0]?.active)})` : 'MISSING, run the migration first'}`);

const list = spawnSync(`npx supabase secrets list --project-ref ${ref} --output json`, { cwd: root, shell: true, encoding: 'utf8' });
const names = new Set([...(list.stdout ?? '').matchAll(/"name":\s*"([A-Z0-9_]+)"/g)].map((m) => m[1]));
for (const n of ['RESEND_API_KEY', 'SAFEGUARDING_EMAIL', 'ALERT_FROM']) {
  console.log(`Secret ${n}: ${names.has(n) ? 'set' : n === 'ALERT_FROM' ? 'not set (uses onboarding@resend.dev)' : 'NOT SET: alerts are kept and retried, but no email can go'}`);
}
