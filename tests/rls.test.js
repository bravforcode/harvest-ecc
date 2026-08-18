/* Harvest Trend · รู้ทันราคา — RLS policy contract guard (static, zero-dep)
   Reads the migration files and asserts the hardening invariants. */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');

let n = 0;
function ok(name, cond){
  n++;
  assert.ok(cond, 'FAIL: ' + name);
  console.log('  ✓ ' + name);
}

const MIG_DIR = path.join(__dirname, '..', 'supabase', 'migrations');
const files = fs.readdirSync(MIG_DIR).filter(f => f.endsWith('.sql')).sort();
const all = files.map(f => fs.readFileSync(path.join(MIG_DIR, f), 'utf8')).join('\n');

console.log('RLS hardening contract:');
ok('migration 0600 exists', files.includes('20260817060000_rls_hardening.sql'));
const m600 = fs.readFileSync(path.join(MIG_DIR, '20260817060000_rls_hardening.sql'), 'utf8');
ok('0600 forces RLS on price_reports', /price_reports force row level security/i.test(m600));
ok('0600 forces RLS on push_subs', /push_subs force row level security/i.test(m600));
ok('0600 forces RLS on watchlists', /watchlists force row level security/i.test(m600));
ok('0600 forces RLS on analytics_events', /analytics_events force row level security/i.test(m600));
ok('0600 restricts push_subs policies to authenticated', /push_subs_(select|update|delete)_own" on public\.push_subs to authenticated/i.test(m600));
ok('0600 documents security_invoker (no views)', /security_invoker/i.test(m600));
ok('push_subs policy columns indexed (0200)', /create index if not exists push_subs_user_id_idx/i.test(all));
ok('price_reports keeps anon insert (public data)', /insert own or anon/i.test(all));
ok('price_reports has no update/delete policies', !/create policy ".*" on public\.price_reports\s+for (update|delete)/i.test(all));
ok('watchlists has no client policies (server-managed)', !/create policy ".*" on public\.watchlists/i.test(all));
ok('analytics_events has no client policies (server-write)', !/create policy ".*" on public\.analytics_events/i.test(all));

console.log('\nRLS contract: ' + n + ' checks passed');
