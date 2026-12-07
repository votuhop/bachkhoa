import {writeFile} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
const [hostname,adminEmail,contactEmail=adminEmail]=process.argv.slice(2);
const email=/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
if(!hostname||hostname.length>253||!hostname.includes('.')||!hostname.split('.').every(label=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))||![adminEmail,contactEmail].every(value=>typeof value==='string'&&email.test(value))){
 throw new Error('Usage: node scripts/prepare-staging.mjs demo.company.vn admin@company.vn [tls-contact@company.vn]');
}
const content=`STAGING_HOST=${hostname}\nADMIN_EMAIL=${adminEmail.toLowerCase()}\nACME_EMAIL=${contactEmail}\nPOSTGRES_PASSWORD=${randomBytes(32).toString('hex')}\nADMIN_PASSWORD=${randomBytes(24).toString('base64url')}\nGOOGLE_MAPS_BROWSER_KEY=\nGOOGLE_MAP_ID=DEMO_MAP_ID\n`;
await writeFile('.env.staging',content,{flag:'wx',mode:0o600});
console.log('Đã tạo .env.staging. Mật khẩu riêng nằm trong file quyền 0600; không ghi đè, không in ra log.');
