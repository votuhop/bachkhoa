import {writeFile} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
const [adminEmail,contactEmail=adminEmail]=process.argv.slice(2);
if(!adminEmail||![adminEmail,contactEmail].every(v=>/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(v))){
  throw new Error('Usage: node scripts/prepare-production.mjs admin@company.vn [tls-contact@company.vn]');
}
const content=`ADMIN_EMAIL=${adminEmail}\nACME_EMAIL=${contactEmail}\nPOSTGRES_PASSWORD=${randomBytes(32).toString('hex')}\nADMIN_PASSWORD=${randomBytes(24).toString('base64url')}\nGOOGLE_MAPS_BROWSER_KEY=\nGOOGLE_MAP_ID=DEMO_MAP_ID\n`;
await writeFile('.env.production',content,{flag:'wx',mode:0o600});
console.log('Đã tạo .env.production với mật khẩu riêng. Không ghi đè file hiện có; không xuất mật khẩu ra log.');
