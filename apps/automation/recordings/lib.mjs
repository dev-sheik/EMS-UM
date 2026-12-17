// Helpers that make a Playwright recording easy to follow: a visible mouse pointer, a click ripple,
// and a caption bar at the bottom that says what is being done.
import { chromium } from '@playwright/test';

export const BASE = 'http://localhost:5174';
const OVERLAY = () => {
  const mk = () => {
    if (document.getElementById('rec-cursor')) return;
    const style = document.createElement('style');
    style.textContent = `
      #rec-cursor{position:fixed;z-index:2147483647;left:0;top:0;width:26px;height:26px;pointer-events:none;transition:transform .05s linear}
      .rec-ripple{position:fixed;z-index:2147483646;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:50%;border:3px solid #f59e0b;pointer-events:none;animation:rec-r .55s ease-out forwards}
      @keyframes rec-r{to{transform:scale(3.2);opacity:0}}
      #rec-caption{position:fixed;z-index:2147483647;left:50%;bottom:22px;transform:translateX(-50%);max-width:80%;padding:10px 22px;border-radius:8px;
        background:rgba(20,50,95,.93);color:#fff;font:600 19px/1.35 'IBM Plex Sans',system-ui,sans-serif;text-align:center;pointer-events:none;opacity:0;transition:opacity .2s}
      #rec-caption.on{opacity:1}`;
    document.head.appendChild(style);
    const c = document.createElement('div');
    c.id = 'rec-cursor';
    c.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26"><path d="M3 2l7 19 2.6-7.4L20 11z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    document.body.appendChild(c);
    const cap = document.createElement('div');
    cap.id = 'rec-caption';
    document.body.appendChild(cap);
    document.addEventListener('mousemove', (e) => { c.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; }, true);
    document.addEventListener('mousedown', (e) => {
      const r = document.createElement('div');
      r.className = 'rec-ripple'; r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px';
      document.body.appendChild(r); setTimeout(() => r.remove(), 700);
    }, true);
  };
  if (document.body) mk(); else document.addEventListener('DOMContentLoaded', mk);
};

export async function startRecording(browser, dir, name) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir, size: { width: 1280, height: 720 } } });
  await context.addInitScript(OVERLAY);
  const page = await context.newPage();
  const wait = (ms) => page.waitForTimeout(ms);
  const rec = {
    page, name, wait,
    async say(text, ms = 1800) {
      await page.evaluate((t) => { const c = document.getElementById('rec-caption'); if (c) { c.textContent = t; c.classList.add('on'); } }, text);
      await wait(ms);
    },
    async hush() { await page.evaluate(() => document.getElementById('rec-caption')?.classList.remove('on')); },
    /** Moves the pointer to the element, then clicks it. */
    async click(locator, caption) {
      if (caption) await rec.say(caption, 900);
      await locator.scrollIntoViewIfNeeded();
      const box = await locator.boundingBox();
      if (!box) throw new Error('Nothing to click');
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 25 });
      await wait(450);
      await locator.click();
      await wait(700);
    },
    async type(locator, text, caption) {
      if (caption) await rec.say(caption, 700);
      await rec.click(locator);
      await locator.fill('');
      await locator.pressSequentially(text, { delay: 70 });
      await wait(400);
    },
    /** Moves the pointer to an element without clicking, while a caption explains it. */
    async point(locator, caption) {
      await rec.say(caption, 500);
      const box = await locator.boundingBox();
      if (box) await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 25 });
      await wait(1500);
    },
    async pick(locator, label, caption) {
      if (caption) await rec.say(caption, 700);
      const box = await locator.boundingBox();
      if (box) await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 25 });
      await wait(400);
      await locator.selectOption(label);
      await wait(700);
    },
    async finish() {
      await rec.hush(); await wait(800);
      const video = page.video();
      await page.context().close();
      return video;
    },
  };
  return rec;
}

export async function signIn(rec) {
  const { page } = rec;
  await page.goto(`${BASE}/login`);
  await page.getByLabel('Login ID').fill('admin');
  await page.getByLabel('Password').fill('E2e-admin-password-1');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL(/\/$/);
}

export { chromium };
