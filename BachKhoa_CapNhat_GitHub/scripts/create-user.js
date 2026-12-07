import {pool,COMPANY} from '../server/db.js';
import bcrypt from 'bcryptjs';
import {randomUUID} from 'node:crypto';
const [email,name,role='viewer']=process.argv.slice(2);
const password=process.env.NEW_USER_PASSWORD;
if(!email||!name||!['admin','editor','viewer'].includes(role)||!password||password.length<12){console.error('Set NEW_USER_PASSWORD (12+ chars); run: node --env-file=.env scripts/create-user.js email "Name" [viewer|editor|admin]');process.exitCode=1;}else{await pool.query('INSERT INTO users VALUES($1,$2,$3,$4,$5,$6)',[randomUUID(),COMPANY,email.toLowerCase(),await bcrypt.hash(password,12),name,role]);console.log('Đã tạo tài khoản.');}await pool.end();
