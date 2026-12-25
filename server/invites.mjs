import { SPECIAL_ROSTER, deriveInviteKey } from './roster.mjs';

const secret = process.env.NEST_SECRET || 'nest-local-dev-secret-change-in-render';
const frontend = (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/+$/, '');

console.log('\n🎄 Christmas at Nest — Private Personal Invite Links');
console.log('   (DM each link privately to that friend. Once they open it, their character');
console.log('    locks permanently to their browser cache so nobody else can claim it!)\n');

for (const [uid, info] of Object.entries(SPECIAL_ROSTER)) {
  const key = deriveInviteKey(uid, secret);
  console.log(`  ${info.label.padEnd(14)} (${info.characterId.padEnd(13)})`);
  console.log(`    UID:  ${uid}`);
  console.log(`    Key:  ${key}`);
  console.log(`    Link: ${frontend}/?uid=${uid}&key=${key}\n`);
}
