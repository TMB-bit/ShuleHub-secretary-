const crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: require('path').join(__dirname, '.env.local') });

const URL = process.env.VITE_SUPABASE_URL;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
const OWNER = 'b86f0150-6327-4a8a-83de-fd74455fdb89';
const SCHOOL = '11111111-1111-1111-1111-111111111111';

async function hash(password) {
  const salt = crypto.randomBytes(16);
  const bits = crypto.pbkdf2Sync(password, salt, 310000, 32, 'sha256');
  return { salt: salt.toString('base64'), hash: bits.toString('base64') };
}

async function main() {
  const admin = createClient(URL, SERVICE, { auth: { persistSession: false } });
  const staff = [
    { name: 'Juma Adinani', pass: 'Juma@2026!', branch: '22222222-2222-2222-2222-222222222222' },
    { name: 'Mwajuma Juma', pass: 'Mwajuma@2026!', branch: '33333333-3333-3333-3333-333333333333' },
    { name: 'Khalidi Juma', pass: 'Khalidi@2026!', branch: '44444444-4444-4444-4444-444444444444' },
  ];
  for (const s of staff) {
    const { data: acc, error: e1 } = await admin.from('staff_accounts').insert({
      owner_user_id: OWNER, school_id: SCHOOL, branch_id: s.branch,
      role: 'secretary', display_name: s.name, status: 'active',
      created_by: OWNER,
    }).select('id, login_number').single();
    if (e1) { console.log('❌', s.name, e1.message); continue; }
    const { salt, hash: h } = await hash(s.pass);
    const lookup = crypto.createHmac('sha256', SERVICE).update(s.pass).digest('hex');
    const { error: e2 } = await admin.from('staff_credentials').insert({
      staff_id: acc.id, password_lookup_hash: lookup, password_hash: h, password_salt: salt,
    });
    if (e2) { console.log('❌', s.name, e2.message); continue; }
    console.log('✅', s.name, '| login:', acc.login_number, '| pass:', s.pass);
  }
}
main().catch(console.error);
