import { connect, disconnect } from './connect.js';
import { AdminUser, Role } from '../models/index.js';
import { hashPassword } from '../lib/crypto.js';
import { zEmail } from '../lib/util.js';

// Reads the password from the environment so that it does not end up in the shell's process list.
const [email, name = 'Store owner'] = process.argv.slice(2), password = process.env.ADMIN_PASSWORD;
if (!email || !password || password.length < 10 || !/[a-z]/i.test(password) || !/\d/.test(password)) { console.error('Usage: ADMIN_PASSWORD="at least 10 characters, with a letter and a number" npm run create-admin -w @glowora/api -- owner@example.com "Owner name"'); process.exit(1); }
await connect();
const role = await Role.findOne({ key: 'super_admin' }); if (!role) { console.error('Run the migrations first: npm run migrate'); process.exit(1); }
const e = zEmail.parse(email);
if (await AdminUser.exists({ email: e })) { console.error('A staff account with this email already exists'); process.exit(1); }
await AdminUser.create({ email: e, name, role: role._id, passwordHash: await hashPassword(password) });
console.log(`Created Super Admin ${e}. Sign in and turn on two-step verification under My account.`); await disconnect();
