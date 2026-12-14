/* eslint-disable no-unused-expressions -- Executed by the Playwright browser harness. */
async (browserPage) => {
  const context = await browserPage.context().browser().newContext({ viewport: { width: 1400, height: 1000 } });
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  const results = [];
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  let held = [];
  let holdPoll = false;
  let profileFailed = false;
  const alerts = [
    { alertId: 101, patientId: 1, patientCode: 'TEST-P001', patientName: 'Test Patient',
      title: 'Critical database alert', message: 'Critical details', severity: 'Critical', state: 'Open',
      triggeredAt: '2026-12-12T08:00:00' },
    { alertId: 102, patientId: 1, patientCode: 'TEST-P001', patientName: 'Test Patient',
      title: 'Warning database alert', message: 'Warning details', severity: 'Warning', state: 'Open',
      triggeredAt: '2026-12-12T07:00:00' },
  ];
  await context.addInitScript(() => localStorage.setItem('ecare.token', 'fake-local-test-token'));
  await context.route('**/api/v1/**', async route => {
    const path = new URL(route.request().url()).pathname;
    let payload = {};
    if (path === '/api/v1/auth/me') {
      payload = { userId: 4, fullName: 'Test doctor', role: 'DOCTOR', phone: '0900000000', email: null };
    } else if (path === '/api/v1/notifications') payload = { items: [], unreadCount: 0 };
    else if (path === '/api/v1/patients/1') {
      if (profileFailed) {
        await route.fulfill({ status: 500, json: { success: false, code: 'INTERNAL_ERROR', message: 'Test failure' } });
        return;
      }
      payload = { patientId: 1, patientCode: 'TEST-P001', fullName: 'Test Patient', phone: '0900009001' };
    } else if (path === '/api/v1/doctor/patients/1/alerts') {
      payload = alerts.filter(alert => alert.state !== 'Resolved');
    } else if (path.startsWith('/api/v1/doctor/patients/1/alerts/')) {
      const alert = alerts.find(alert => alert.alertId === Number(path.split('/')[7]));
      if (path.endsWith('/resolve')) {
        alert.state = 'Resolved';
        alert.resolutionNote = route.request().postDataJSON().note;
      }
      payload = alert;
    }
    const snapshot = structuredClone(payload);
    if (holdPoll && route.request().method() === 'GET' && path.startsWith('/api/v1/doctor/patients/1/alerts')) {
      await new Promise(resolve => { held.push(resolve); });
    }
    await route.fulfill({ json: { success: true, message: 'Request successful', payload: snapshot } });
  });
  async function openAlert(id) {
    await page.goto(`http://127.0.0.1:5177/doctor/alerts?patientId=1&alertId=${id}`,
      { waitUntil: 'domcontentloaded', timeout: 15000 });
    await page.getByRole('heading', { name: id === 101 ? 'Critical database alert' : 'Warning database alert', exact: true }).waitFor();
  }
  try {
    try {
      await openAlert(101);
      const listPoll = page.waitForRequest(request => new URL(request.url()).pathname === '/api/v1/doctor/patients/1/alerts');
      const detailPoll = page.waitForRequest(request => new URL(request.url()).pathname === '/api/v1/doctor/patients/1/alerts/101');
      holdPoll = true;
      await Promise.all([listPoll, detailPoll]);
      await page.getByLabel('Ghi chú xử lý').fill('Saved despite a delayed old poll');
      holdPoll = false;
      await page.getByRole('button', { name: 'Đánh dấu đã xử lý', exact: true }).click();
      await page.waitForFunction(() => document.querySelector('.dr-detail__meta')?.textContent.includes('Đã xử lý'));
      const returned = page.waitForResponse(response => new URL(response.url()).pathname === '/api/v1/doctor/patients/1/alerts/101');
      held.splice(0).forEach(resolve => resolve());
      await returned;
      await page.waitForTimeout(150);
      const readOnly = await page.getByLabel('Ghi chú xử lý').isEditable() === false;
      const disabled = await page.getByRole('button', { name: 'Đánh dấu đã xử lý', exact: true }).isDisabled();
      const note = await page.getByLabel('Ghi chú xử lý').inputValue();
      if (!readOnly || !disabled || note !== 'Saved despite a delayed old poll') {
        throw new Error('A pre-mutation GET overwrote the saved Resolved state or note');
      }
      results.push({ test: 'Mutation invalidates older polls', passed: true });
    } catch (error) {
      results.push({ test: 'Mutation invalidates older polls', passed: false, failure: error.message });
    } finally {
      holdPoll = false;
      held.splice(0).forEach(resolve => resolve());
    }

    try {
      alerts[0].state = 'Open';
      delete alerts[0].resolutionNote;
      await openAlert(101);
      await page.getByLabel('Ghi chú xử lý').fill('Draft for alert A');
      await page.locator('.dr-list__item').filter({ hasText: 'Warning database alert' }).click();
      await page.getByRole('heading', { name: 'Warning database alert', exact: true }).waitFor();
      await page.getByLabel('Ghi chú xử lý').fill('Draft for alert B');
      await page.locator('.dr-list__item').filter({ hasText: 'Critical database alert' }).click();
      await page.getByRole('heading', { name: 'Critical database alert', exact: true }).waitFor();
      if (await page.getByLabel('Ghi chú xử lý').inputValue() !== 'Draft for alert A') {
        throw new Error('Switching between alerts discarded the earlier alert draft');
      }
      await page.locator('.dr-list__item').filter({ hasText: 'Warning database alert' }).click();
      await page.getByRole('heading', { name: 'Warning database alert', exact: true }).waitFor();
      if (await page.getByLabel('Ghi chú xử lý').inputValue() !== 'Draft for alert B') {
        throw new Error('The second alert draft was not kept separate');
      }
      results.push({ test: 'Per-alert drafts survive selection changes', passed: true });
    } catch (error) {
      results.push({ test: 'Per-alert drafts survive selection changes', passed: false, failure: error.message });
    }
    try {
      profileFailed = true;
      await openAlert(101);
      await page.getByText('Không tải được số điện thoại.', { exact: true }).waitFor();
      if (await page.getByText('Chưa có SĐT', { exact: true }).count()) {
        throw new Error('A failed contact lookup was shown as missing data');
      }
      profileFailed = false;
      await page.getByRole('button', { name: 'Thử lại số điện thoại', exact: true }).click();
      await page.locator('a[href="tel:0900009001"]').waitFor();
      results.push({ test: 'Failed contact lookup is explicit and retryable', passed: true });
    } catch (error) {
      results.push({ test: 'Failed contact lookup is explicit and retryable', passed: false, failure: error.message });
    }
    return { results, errors };
  } finally {
    holdPoll = false;
    held.splice(0).forEach(resolve => resolve());
    await context.close();
  }
}
