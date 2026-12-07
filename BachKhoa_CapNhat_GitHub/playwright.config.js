import {defineConfig} from '@playwright/test';
export default defineConfig({testDir:'tests',testMatch:['ui.spec.js','google.spec.js','extracts.spec.js','extract-upload.spec.js'],workers:1,use:{baseURL:'http://127.0.0.1:3000',headless:true,launchOptions:{executablePath:'/usr/bin/chromium',args:['--no-sandbox']},screenshot:'only-on-failure'},reporter:'list'});
