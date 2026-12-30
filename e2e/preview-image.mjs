// Makes public/preview.png, the picture shown when the link is shared.
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const p = await b.newPage();
await p.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1.5 });
await p.goto((process.env.URL ?? 'http://localhost:5195/') + '#/team/FER/issues?view=board');
await p.waitForSelector('.card.active');
await new Promise((r) => setTimeout(r, 400));
await p.screenshot({ path: 'public/preview.png' });
await b.close();
