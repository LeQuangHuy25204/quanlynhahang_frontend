import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const BASE_URL = process.env.TEST_BASE_URL || 'https://quanlynhahang-app-production.up.railway.app';
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const OUT_DIR = 'd:\\quanlynhahang-main\\test-screenshots';

const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900, isMobile: false },
  { name: 'mobile', width: 390, height: 844, isMobile: true },
];

const ACTORS = [
  {
    actor: 'Guest',
    login: null,
    pages: [
      { key: '01_guest_qr', path: '/customer/qr' },
      { key: '02_guest_join', path: '/customer/join' },
    ],
  },
  {
    actor: 'Waiter',
    login: { username: 'waiter1', password: '123456' },
    pages: [
      { key: '03_waiter_tables', path: '/staff/tables' },
      { key: '04_waiter_orders', path: '/staff/orders' },
      { key: '05_waiter_attendance_checkin', path: '/staff/attendance' },
      { key: '06_waiter_attendance_calendar', path: '/staff/attendance', clickText: 'Đăng ký lịch làm' },
      { key: '07_waiter_attendance_payroll', path: '/staff/attendance', clickText: 'Bảng lương của tôi' },
      { key: '08_waiter_profile', path: '/staff/profile' },
    ],
  },
  {
    actor: 'Kitchen',
    login: { username: 'kitchen1', password: '123456' },
    pages: [
      { key: '09_kitchen_board', path: '/kitchen' },
      { key: '10_kitchen_attendance', path: '/staff/attendance' },
    ],
  },
  {
    actor: 'Cashier',
    login: { username: 'cashier1', password: '123456' },
    pages: [
      { key: '11_cashier_board', path: '/cashier' },
      { key: '12_cashier_attendance', path: '/staff/attendance' },
    ],
  },
  {
    actor: 'RestaurantAdmin',
    login: { username: 'admin1', password: '123456' },
    pages: [
      { key: '13_admin_dashboard', path: '/admin' },
      { key: '14_admin_tables', path: '/admin/tables' },
      { key: '15_admin_menu', path: '/admin/menu' },
      { key: '16_admin_options', path: '/admin/options' },
      { key: '17_admin_inventory', path: '/admin/inventory' },
      { key: '18_admin_assets', path: '/admin/assets' },
      { key: '19_admin_attendance_calendar', path: '/admin/attendance' },
      { key: '20_admin_attendance_records', path: '/admin/attendance', clickText: 'Bảng chấm công' },
      { key: '21_admin_attendance_payroll', path: '/admin/attendance', clickText: 'Tính lương' },
      { key: '22_admin_staff', path: '/admin/staff' },
      { key: '23_admin_promotions', path: '/admin/promotions' },
      { key: '24_admin_settings', path: '/admin/config' },
      { key: '25_admin_activity_logs', path: '/admin/logs' },
    ],
  },
];

for (const vp of VIEWPORTS) {
  fs.mkdirSync(path.join(OUT_DIR, vp.name), { recursive: true });
}

const browser = await chromium.launch({
  executablePath: CHROME_PATH,
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

const report = [];
let hasFailure = false;

try {
  for (const vp of VIEWPORTS) {
    console.log(`\n=== KIỂM TRA GIAO DIỆN: ${vp.name.toUpperCase()} (${vp.width}x${vp.height}) ===`);
    for (const actorSpec of ACTORS) {
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        isMobile: vp.isMobile,
        hasTouch: vp.isMobile,
      });
      const page = await context.newPage();

      try {
        if (actorSpec.login) {
          await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle', timeout: 30000 });
          await page.fill('input[placeholder*="tên đăng nhập" i], input[name="username"], input[type="text"]', actorSpec.login.username);
          await page.fill('input[type="password"]', actorSpec.login.password);
          await Promise.all([
            page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 15000 }),
            page.click('button[type="submit"]'),
          ]);
          await page.waitForTimeout(600);
        }

        for (const p of actorSpec.pages) {
          await page.goto(`${BASE_URL}${p.path}`, { waitUntil: 'networkidle', timeout: 30000 });
          await page.waitForTimeout(700);
          if (p.clickText) {
            const btn = page.getByRole('button', { name: new RegExp(p.clickText, 'i') }).first();
            if (await btn.isVisible().catch(() => false)) {
              await btn.click();
              await page.waitForTimeout(700);
            }
          }

          const check = await page.evaluate(() => {
            const docOverflow = document.documentElement.scrollWidth - window.innerWidth;
            const hasErrorBoundary = document.body.innerText.includes('Đã xảy ra lỗi giao diện');
            const has404 = document.body.innerText.includes('404 - Không tìm thấy trang');
            return {
              scrollWidth: document.documentElement.scrollWidth,
              innerWidth: window.innerWidth,
              docOverflow,
              hasErrorBoundary,
              has404,
            };
          });

          const shotPath = path.join(OUT_DIR, vp.name, `${p.key}.png`);
          await page.screenshot({ path: shotPath, fullPage: false });

          const passed = !check.hasErrorBoundary && !check.has404 && check.docOverflow <= 2;
          if (!passed) hasFailure = true;

          report.push({
            viewport: vp.name,
            actor: actorSpec.actor,
            page: p.key,
            overflowPx: check.docOverflow,
            errorBoundary: check.hasErrorBoundary,
            status: passed ? 'PASS' : 'FAIL',
            screenshot: shotPath,
          });
          console.log(`[${passed ? 'PASS' : 'FAIL'}] ${vp.name.padEnd(7)} | ${actorSpec.actor.padEnd(15)} | ${p.key.padEnd(32)} | overflow=${check.docOverflow}px`);
        }

        // Nếu đang ở mobile và là Admin/Staff, test mở thử Sidebar drawer xem có bị lỗi không
        if (vp.isMobile && actorSpec.actor === 'RestaurantAdmin') {
          const menuBtn = page.locator('header button, div.md\\:hidden button').last();
          if (await menuBtn.isVisible().catch(() => false)) {
            await menuBtn.click();
            await page.waitForTimeout(350);
            await page.screenshot({ path: path.join(OUT_DIR, 'mobile', '26_admin_mobile_drawer.png') });
            console.log('[PASS] mobile  | RestaurantAdmin | 26_admin_mobile_drawer           | drawer opened');
          }
        }
      } catch (err) {
        hasFailure = true;
        console.error(`[ERROR] ${vp.name} | ${actorSpec.actor}:`, err.message);
      } finally {
        await context.close();
      }
    }
  }
} finally {
  await browser.close();
}

fs.writeFileSync(path.join(OUT_DIR, 'report.json'), JSON.stringify(report, null, 2), 'utf8');
console.log(`\nTổng số ảnh đã chụp: ${report.length} (+ drawer) tại ${OUT_DIR}`);
if (hasFailure) {
  process.exitCode = 1;
}
