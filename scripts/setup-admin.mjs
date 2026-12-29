import fs from 'node:fs';
import readline from 'node:readline';
import { passwordHash } from '../server/portfolio-api.mjs';
// Run it in a terminal and it asks. On a server, supply the credentials through deployment secrets, never frontend VITE_* variables.
const ask = (question, hidden = false) => new Promise(done => {
  const line = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  if (hidden) line._writeToOutput = text => { if (text.startsWith(question)) process.stdout.write(question); };      // what is typed is not shown
  line.question(question, answer => { line.close(); if (hidden) process.stdout.write('\n'); done(answer); });
});
const ready = process.stdin.isTTY;
const username = process.env.ADMIN_USERNAME || (ready ? (await ask('Admin username: ')).trim() : ''), password = process.env.ADMIN_PASSWORD || (ready ? await ask('Password (at least 12 characters, not shown): ', true) : '');
if (!username || !password || password.length < 12) throw new Error('A username and a password of at least 12 characters are needed: type them here, or set ADMIN_USERNAME and ADMIN_PASSWORD.');
fs.mkdirSync('server', { recursive: true });
fs.writeFileSync('server/auth.local.json', JSON.stringify({ username, passwordHash: passwordHash(password) }), { mode: 0o600 });
console.log('Admin credential hash configured in ignored local storage. Restart the local server to use it.');
