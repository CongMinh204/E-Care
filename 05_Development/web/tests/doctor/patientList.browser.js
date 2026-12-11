/* eslint-disable no-unused-expressions -- This function is executed by the browser harness. */
async (browserPage) => {
  // Run with the browser harness. API requests, including writes, stay intercepted.
  const context = await browserPage.context().browser().newContext({
    viewport: { width: 1400, height: 1000 }, timezoneId: 'America/New_York',
  });
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  const checks = [];
  const errors = [];
  const requests = [];
  let phase = '';
  page.on('pageerror', error => errors.push(error.message));
  const basic = {
    age: 70, gender: 'Other', activeConditions: [], hasBookedToday: false,
    hasCriticalAlert: false, hasWarningAlert: false,
  };
  let patients = [
    { ...basic, patientId: 1, fullName: 'Nguyễn Văn An', patientCode: 'TEST-P001', phone: '0900009001',
      activeConditions: ['Tăng huyết áp', 'Đái tháo đường'], lastCompletedAt: '2026-12-08T08:00:00',
      hasCriticalAlert: true, hasWarningAlert: true, age: 74, gender: 'Male' },
    { ...basic, patientId: 2, fullName: 'Trần Thị Bình', patientCode: 'TEST-P002', phone: '0900009002',
      activeConditions: ['Rối loạn mỡ máu'], hasWarningAlert: true, age: 68, gender: 'Female' },
    { ...basic, patientId: 3, fullName: 'Lê Văn Cường', patientCode: 'TEST-P003', phone: '0900009003',
      hasBookedToday: true, nextBookedAt: '2026-12-12T09:00:00', age: 77, gender: 'Male' },
    { ...basic, patientId: 4, fullName: 'Phạm Thị Hòa', patientCode: 'TEST-P004', phone: '0900009004',
      lastCompletedAt: '2026-12-02T09:00:00', gender: 'Female' },
    { ...basic, patientId: 5, fullName: 'Đỗ Thị Mai', patientCode: 'TEST-P005', phone: '0900009005' },
    { ...basic, patientId: 6, fullName: 'Vũ Đức Phúc', patientCode: 'TEST-P006', phone: '0900009006' },
    ...Array.from({ length: 15 }, (_, index) => ({
      ...basic, patientId: index + 7, fullName: `Test patient ${index + 7}`, patientCode: `TEST-P0${index + 7}`,
    })),
  ];
  const alerts = {
    1: [
      { alertId: 101, patientId: 1, patientCode: 'TEST-P001', patientName: 'Nguyễn Văn An',
        title: 'Nhịp tim cao bất thường', message: 'Saved high heart rate alert', severity: 'Critical',
        state: 'Open', triggeredAt: '2026-12-12T00:30:00' },
      { alertId: 102, patientId: 1, patientCode: 'TEST-P001', patientName: 'Nguyễn Văn An',
        title: 'SpO₂ thấp', message: 'Saved low oxygen alert', severity: 'Warning',
        state: 'Acknowledged', triggeredAt: '2026-12-11T08:05:00' },
    ],
    2: [{ alertId: 201, patientId: 2, patientCode: 'TEST-P002', patientName: 'Trần Thị Bình',
      title: 'SpO₂ thấp của Bình', message: 'Another patient alert', severity: 'Warning',
      state: 'Open', triggeredAt: '2026-12-12T07:55:00' }],
  };
  let listStatus = 200;
  let alertStatus = 200;
  let delayPatientOne;
  let deferPatientOne = false;
  let delayResolve;
  let deferResolve = false;
  let watchCalls = 0;
  let watchAssigned = false;
  function check(condition, message) {
    if (!condition) throw new Error(message);
    checks.push(message);
  }
  await context.addInitScript(() => localStorage.setItem('ecare.token', 'fake-local-test-token'));
  await context.route('**/api/v1/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    requests.push({ path, method: request.method(), body: request.postData() });
    let payload = {};
    let status = 200;
    if (path === '/api/v1/auth/me') {
      payload = { userId: 4, fullName: 'Test doctor', role: 'DOCTOR', phone: '0900000000', email: null };
    } else if (path === '/api/v1/notifications') payload = { items: [], unreadCount: 0 };
    else if (path === '/api/v1/doctor/patients') { payload = patients; status = listStatus; }
    else if (/^\/api\/v1\/doctor\/patients\/\d+\/alerts/.test(path)) {
      const segments = path.split('/');
      const id = Number(segments[5]);
      const alertId = Number(segments[7]);
      if (id === 1 && deferPatientOne && !alertId) await new Promise(resolve => { delayPatientOne = resolve; });
      status = alertStatus;
      if (!alertId) payload = (alerts[id] ?? []).filter(alert => alert.state !== 'Resolved');
      else {
        const alert = (alerts[id] ?? []).find(alert => alert.alertId === alertId);
        if (!alert) status = 404;
        else {
          if (status === 200 && path.endsWith('/acknowledge')) alert.state = 'Acknowledged';
          if (status === 200 && path.endsWith('/resolve')) {
            if (deferResolve) await new Promise(resolve => { delayResolve = resolve; });
            alert.state = 'Resolved';
            alert.resolutionNote = request.postDataJSON().note;
            patients = patients.map(p => p.patientId === id ? {
              ...p, hasCriticalAlert: alerts[id].some(a => a.severity === 'Critical' && a.state !== 'Resolved'),
              hasWarningAlert: alerts[id].some(a => a.severity === 'Warning' && a.state !== 'Resolved'),
            } : p);
          }
          payload = alert;
        }
      }
    } else if (path === '/api/v1/patients') {
      payload = patients.map(p => ({ ...p, dateOfBirth: '1954-05-14', status: 'Active' }));
    } else if (/^\/api\/v1\/patients\/\d+$/.test(path)) {
      const id = Number(path.split('/').pop());
      const p = patients.find(p => p.patientId === id);
      payload = { ...p, userId: 9, dateOfBirth: '1954-05-14', status: 'Active',
        email: null, emergencyContact: null, healthBackground: null, responsibleDoctorId: 4 };
    } else if (path === '/api/v1/watch/dashboard') {
      watchCalls++;
      status = watchAssigned ? 200 : 404;
      payload = { patient: { patientId: 1, patientCode: 'TEST-P001', name: 'Nguyễn Văn An', age: 74 },
        online: true, fingerOn: true, updatedAt: Date.now(), openAlertCount: 1,
        heartRate: { value: 80 }, spo2: { value: 97 } };
    }
    else if (path === '/api/v1/watch/alerts') {
      watchCalls++;
      payload = [{ id: 501, type: 'HEART_RATE_HIGH', title: 'Cảnh báo từ đồng hồ', message: 'Live alert',
        severity: 'CRITICAL', status: 'OPEN', createdAt: '2026-12-12T08:00:00Z', note: null }];
    } else status = 404;
    await route.fulfill({
      status,
      json: status === 200 ? { success: true, message: 'Request successful', payload }
        : { success: false, code: status === 403 ? 'FORBIDDEN' : path.includes('/watch/') ? 'DEVICE_NOT_ASSIGNED'
          : status === 404 ? 'ALERT_NOT_FOUND' : 'INTERNAL_ERROR', message: 'Test failure' },
    });
  });
  async function openList() {
    await page.goto('http://127.0.0.1:5177/doctor/patients', { waitUntil: 'domcontentloaded', timeout: 15000 });
    await page.getByRole('heading', { name: 'Danh sách bệnh nhân', exact: true }).waitFor();
  }
  async function resetFilters() {
    await page.getByRole('button', { name: 'Xóa bộ lọc', exact: true }).click();
    await page.waitForFunction(() => document.querySelectorAll('tbody tr').length === 20);
  }
  try {
    await openList();
    await page.getByRole('button', { name: 'Xem hồ sơ', exact: true }).first().waitFor();
    check(JSON.stringify(await page.locator('table th').allTextContents())
      === JSON.stringify(['Bệnh nhân', 'Số điện thoại', 'Bệnh mạn tính', 'Khám bệnh', 'Cảnh báo', 'Thao tác']),
    'Shows the approved six columns rather than the old table');
    check(await page.locator('main .dr-avatar').count() === 0, 'No patient avatars in the list');
    check(watchCalls === 0, 'The patient list does not call the single-watch API');
    check(JSON.stringify((await page.locator('.dr-pl-name').allTextContents()).slice(0, 3))
      === JSON.stringify(['Nguyễn Văn An', 'Trần Thị Bình', 'Lê Văn Cường']),
    'Critical, Warning and today priorities are applied before pagination');
    check(await page.locator('tbody tr').count() === 20, 'The first page has exactly 20 of 21 patients');
    check(await page.getByText('Ổn định', { exact: true }).count() === 0, 'Missing alerts are never labeled stable');
    check(await page.locator('.dr-pl-alert').evaluateAll(elements => elements.every(element =>
      !/^\d/.test(element.textContent) && ['none', 'normal'].includes(getComputedStyle(element, '::before').content))),
    'Alert labels have neither counts nor dot pseudo-elements');
    check(await page.locator('.layout-header input').count() === 0, 'The existing owner-edited header remains without search');
    await page.screenshot({ path: '/tmp/opencode/ecare-patient-list-desktop.png', fullPage: true });
    const search = page.getByRole('searchbox', { name: 'Tìm bệnh nhân' });
    const exam = page.getByRole('combobox', { name: 'Tình trạng khám' });
    const alertFilter = page.getByRole('combobox', { name: 'Cảnh báo chưa giải quyết' });
    const today = page.getByRole('checkbox', { name: 'Có lịch hôm nay' });
    await page.getByRole('button', { name: 'Sau', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('.dr-pagination').textContent.includes('21–21'));
    check(await page.locator('tbody tr').count() === 1, 'Page two contains the remaining patient');
    await search.fill('do thi');
    await page.getByText('Đỗ Thị Mai', { exact: true }).waitFor();
    check(await page.locator('tbody tr').count() === 1 && !new URL(page.url()).searchParams.has('page'),
      'Unaccented search resets the second page before filtering');
    await search.fill('9001');
    await page.getByText('Nguyễn Văn An', { exact: true }).waitFor();
    check(await page.locator('tbody tr').count() === 1, 'Search matches phone numbers');
    await search.fill('test-p003');
    await page.getByText('Lê Văn Cường', { exact: true }).waitFor();
    check(await page.locator('tbody tr').count() === 1, 'Search matches patient codes without case sensitivity');
    await resetFilters();
    const firstRow = page.locator('tbody tr').first();
    const more = firstRow.getByRole('button', { name: /bệnh mạn tính khác/ });
    await more.hover();
    const tooltip = page.getByRole('tooltip');
    await tooltip.waitFor();
    check((await tooltip.innerText()).includes('Đái tháo đường'), 'Hovering +1 lists the remaining chronic condition');
    check(await tooltip.evaluate(el => {
      const bounds = el.getBoundingClientRect();
      return bounds.left >= 0 && bounds.right <= window.innerWidth;
    }), 'The tooltip is portaled outside the scrollable table and stays inside the viewport');
    await tooltip.hover();
    await page.waitForTimeout(350);
    check(await tooltip.isVisible(), 'The condition tooltip remains open while its content is hovered');
    await more.focus();
    await page.keyboard.press('Escape');
    await tooltip.waitFor({ state: 'hidden' });
    check(true, 'The condition tooltip supports focus and Escape');
    await more.click();
    await tooltip.waitFor();
    check(true, 'The condition tooltip also supports a click/tap');
    await search.click();
    await tooltip.waitFor({ state: 'hidden' });
    for (let repeat = 0; repeat < 5; repeat++) {
      phase = `repeat ${repeat}: hover`;
      await more.hover();
      await tooltip.waitFor();
      await more.focus();
      await page.keyboard.press('Escape');
      await tooltip.waitFor({ state: 'hidden' });
      phase = `repeat ${repeat}: click`;
      await more.click();
      await tooltip.waitFor();
      await search.click();
      await tooltip.waitFor({ state: 'hidden' });
    }
    check(true, 'Repeated hover, keyboard dismissal and click reopening keep the tooltip reliable');
    check(await today.evaluate(el => getComputedStyle(el).backgroundColor) === 'rgb(255, 255, 255)',
      'The unchecked today checkbox has a white background');
    await today.click();
    await page.waitForFunction(() => document.querySelector('.dr-pl-today input').checked);
    check(await today.evaluate(el => getComputedStyle(el).backgroundColor) === 'rgb(31, 95, 214)',
      'The checked today checkbox has the project blue background');
    await exam.selectOption('new');
    await page.waitForFunction(() => document.querySelector('select[aria-label="Tình trạng khám"]').value === 'new');
    check(await page.locator('tbody tr').count() === 1 && (await page.locator('tbody').innerText()).includes('Lê Văn Cường'),
      'Never-examined and today filters can be combined');
    await resetFilters();
    await alertFilter.selectOption('warning');
    await page.waitForFunction(() => document.querySelectorAll('tbody tr').length === 2);
    check(await page.locator('tbody tr').count() === 2, 'The Warning filter includes a patient who also has Critical');
    await resetFilters();
    const criticalBadge = page.getByRole('button', { name: 'Cảnh báo nghiêm trọng', exact: true });
    await criticalBadge.click();
    let modal = page.getByRole('dialog');
    await modal.getByRole('heading', { name: 'Cảnh báo chưa giải quyết — Nguyễn Văn An', exact: true }).waitFor();
    await modal.getByText('Nhịp tim cao bất thường', { exact: true }).waitFor();
    const beforeHidden = requests.filter(request => request.path === '/api/v1/doctor/patients'
      || request.path === '/api/v1/doctor/patients/1/alerts').length;
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.waitForTimeout(10_500);
    check(requests.filter(request => request.path === '/api/v1/doctor/patients'
      || request.path === '/api/v1/doctor/patients/1/alerts').length === beforeHidden,
    'Hidden-tab summaries and popup suspend their ten-second polling');
    const visibleSummary = page.waitForResponse(response => new URL(response.url()).pathname === '/api/v1/doctor/patients');
    const visiblePopup = page.waitForResponse(response => new URL(response.url()).pathname === '/api/v1/doctor/patients/1/alerts');
    await page.evaluate(() => {
      delete document.hidden;
      delete document.visibilityState;
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await Promise.all([visibleSummary, visiblePopup]);
    check(true, 'Returning to a visible tab refreshes summaries and the open popup');
    check((await modal.innerText()).includes('12/12/2026 · 00:30'), 'Popup time stays clinic-local in a New York browser');
    check(!(await modal.innerText()).includes('TEST-P001') && !(await modal.innerText()).includes('Đang mở:'),
      'Popup has the name but no patient code or explanatory status paragraphs');
    check(await modal.locator('.dr-pl-event-state').evaluateAll(elements => elements.every(element =>
      getComputedStyle(element).color === 'rgb(82, 98, 119)' && getComputedStyle(element).cursor === 'default')),
    'Open and acknowledged are neutral labels, not blue links');
    await page.screenshot({ path: '/tmp/opencode/ecare-patient-alert-popup.png', fullPage: false });
    await page.keyboard.press('Escape');
    await modal.waitFor({ state: 'hidden' });
    check(await criticalBadge.evaluate(el => el === document.activeElement), 'Closing the alert popup returns keyboard focus');
    alertStatus = 500;
    await criticalBadge.click();
    modal = page.getByRole('dialog');
    await modal.getByRole('alert').waitFor();
    check((await modal.innerText()).includes('Không tải được cảnh báo')
      && !(await modal.innerText()).includes('Không còn cảnh báo'),
    'A failed popup request stays an error instead of an empty result');
    alertStatus = 200;
    await modal.getByRole('button', { name: 'Thử lại', exact: true }).click();
    await modal.getByText('Nhịp tim cao bất thường', { exact: true }).waitFor();
    check(true, 'Popup retry recovers the same patient alerts');
    await page.keyboard.press('Escape');
    deferPatientOne = true;
    const oldRequest = page.waitForRequest(request => new URL(request.url()).pathname === '/api/v1/doctor/patients/1/alerts');
    await criticalBadge.click();
    await oldRequest;
    await page.keyboard.press('Escape');
    await page.locator('tbody tr').filter({ hasText: 'Trần Thị Bình' })
      .getByRole('button', { name: 'Cảnh báo cần chú ý', exact: true }).click();
    modal = page.getByRole('dialog');
    await modal.getByText('SpO₂ thấp của Bình', { exact: true }).waitFor();
    const oldReturned = page.waitForResponse(response => new URL(response.url()).pathname === '/api/v1/doctor/patients/1/alerts');
    deferPatientOne = false;
    delayPatientOne();
    await oldReturned;
    check((await modal.innerText()).includes('Trần Thị Bình') && !(await modal.innerText()).includes('Nhịp tim cao'),
      'A late previous-patient response cannot replace the new popup');
    await page.keyboard.press('Escape');
    await search.fill('nguyen van an');
    await criticalBadge.click();
    modal = page.getByRole('dialog');
    await modal.getByText('Nhịp tim cao bất thường', { exact: true }).waitFor();
    await modal.getByRole('button', { name: /Xem và xử lý/ }).first().click();
    await page.getByRole('heading', { name: 'Nhịp tim cao bất thường', exact: true }).waitFor();
    check(new URL(page.url()).searchParams.get('patientId') === '1'
      && new URL(page.url()).searchParams.get('alertId') === '101',
    'Processing opens the exact selected database patient and alert');
    check(watchCalls === 0, 'Database alert detail never falls back to watch endpoints');
    await page.getByRole('button', { name: 'Xác nhận đã nhận', exact: true }).click();
    await page.getByRole('button', { name: 'Xác nhận đã nhận', exact: true }).waitFor({ state: 'visible' });
    check(await page.getByRole('button', { name: 'Xác nhận đã nhận', exact: true }).isDisabled(),
      'Acknowledging a database alert updates its real state');
    await page.getByLabel('Ghi chú xử lý').fill('Followed up with patient');
    deferResolve = true;
    const saving = page.waitForRequest(request => new URL(request.url()).pathname.endsWith('/101/resolve'));
    await page.getByRole('button', { name: 'Đánh dấu đã xử lý', exact: true }).click();
    await saving;
    check(await page.getByRole('button', { name: 'Đánh dấu đã xử lý', exact: true }).isDisabled(),
      'A pending resolution cannot be submitted twice');
    check(await page.getByLabel('Ghi chú xử lý').isEditable() === false,
      'The note cannot be edited while its database resolution is being saved');
    deferResolve = false;
    delayResolve();
    await page.waitForResponse(response => new URL(response.url()).pathname.endsWith('/101/resolve'));
    check(requests.some(request => request.path === '/api/v1/doctor/patients/1/alerts/101/resolve'
      && JSON.parse(request.body).note === 'Followed up with patient'),
    'Resolution sends its note to the selected database endpoint');
    await page.getByRole('button', { name: '← Danh sách bệnh nhân', exact: true }).click();
    await search.waitFor();
    check(await search.inputValue() === 'nguyen van an', 'Returning from alert processing preserves list filters');
    await page.getByRole('button', { name: 'Cảnh báo cần chú ý', exact: true }).waitFor();
    check(await page.getByRole('button', { name: 'Cảnh báo nghiêm trọng', exact: true }).count() === 0,
      'Resolving an alert removes its priority badge when the list reloads');
    await resetFilters();
    for (const width of [1024, 720, 360]) {
      await page.setViewportSize({ width, height: 900 });
      check(await page.locator('.dr-patient-list').evaluate(el => {
        const bounds = el.getBoundingClientRect();
        return bounds.left >= 0 && bounds.right <= window.innerWidth;
      }), `The patient list stays inside a ${width}px viewport`);
      check(await search.evaluate(el => el.getBoundingClientRect().right <= window.innerWidth),
        `The search control stays reachable at ${width}px`);
      check(await page.getByRole('button', { name: 'Xóa bộ lọc', exact: true }).evaluate(el => {
        const bounds = el.getBoundingClientRect();
        const card = el.closest('.dr-patient-list').getBoundingClientRect();
        return bounds.right <= card.right && bounds.left >= card.left;
      }), `Filter controls are not clipped at ${width}px`);
    }
    await page.getByRole('button', { name: 'Cảnh báo cần chú ý', exact: true }).first().click();
    modal = page.getByRole('dialog');
    await modal.getByRole('button', { name: /Xem và xử lý/ }).first().waitFor();
    check(await modal.evaluate(el => {
      const bounds = el.getBoundingClientRect();
      return bounds.left >= 0 && bounds.right <= window.innerWidth
        && bounds.top >= 0 && bounds.bottom <= window.innerHeight;
    }), 'The alert popup fits a 360px screen');
    await page.keyboard.press('Tab');
    check(await modal.evaluate(el => el.contains(document.activeElement)), 'Native modal keeps keyboard focus inside');
    await page.screenshot({ path: '/tmp/opencode/ecare-patient-popup-mobile.png', fullPage: false });
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 1400, height: 1000 });
    listStatus = 500;
    await openList();
    await page.getByRole('alert').waitFor();
    check((await page.getByRole('alert').innerText()).includes('Không tải được danh sách'),
      'List failure is an explicit error, not a no-patients result');
    check(await page.locator('tbody').getByText('Không có cảnh báo', { exact: true }).count() === 0,
      'List failures do not create healthy-looking patient rows');
    listStatus = 200;
    await page.getByRole('button', { name: 'Thử lại', exact: true }).click();
    await page.getByRole('button', { name: 'Xem hồ sơ', exact: true }).first().waitFor();
    check(true, 'List retry recovers the real assigned summaries');
    await search.fill('no such patient');
    await page.getByText('Không có bệnh nhân phù hợp.', { exact: true }).waitFor();
    check((await page.locator('.dr-pagination').innerText()).includes('0–0 / 0'),
      'An empty filter result has a truthful zero range');
    await resetFilters();
    const originalPatients = patients;
    patients = [...patients, ...Array.from({ length: 100 }, (_, index) => ({
      ...basic, patientId: index + 100, fullName: `Extra patient ${index}`, patientCode: `EXTRA-${index}`,
    }))];
    await page.setViewportSize({ width: 360, height: 900 });
    await openList();
    await page.getByRole('button', { name: 'Sau', exact: true }).waitFor();
    check(await page.locator('.dr-pagination__pages').evaluate(el => {
      const card = el.closest('.dr-patient-list').getBoundingClientRect();
      return [...el.querySelectorAll('button')].every(button => {
        const bounds = button.getBoundingClientRect();
        return bounds.left >= card.left && bounds.right <= card.right;
      });
    }), 'All pagination controls remain reachable at 360px with seven pages');
    await page.setViewportSize({ width: 1400, height: 1000 });
    patients = [];
    await openList();
    await page.getByText('Chưa có bệnh nhân được phân công.', { exact: true }).waitFor();
    check((await page.locator('.dr-pagination').innerText()).includes('0–0 / 0'),
      'An empty assigned list is different from a failed request');
    patients = originalPatients;

    async function openAlert(patientId, alertId) {
      await page.goto(`http://127.0.0.1:5177/doctor/alerts?patientId=${patientId}&alertId=${alertId}`,
        { waitUntil: 'domcontentloaded', timeout: 15000 });
    }
    await openAlert(1, 101);
    await page.getByRole('heading', { name: 'Nhịp tim cao bất thường', exact: true }).waitFor();
    check(await page.getByLabel('Ghi chú xử lý').isEditable() === false
      && await page.getByRole('button', { name: 'Đánh dấu đã xử lý', exact: true }).isDisabled(),
    'A direct resolved-alert link still opens that alert as read-only');
    await openAlert(1, 999);
    await page.getByRole('alert').waitFor();
    check(await page.getByRole('heading', { name: 'SpO₂ thấp', exact: true }).count() === 0,
      'A missing selected alert never falls back to a different unresolved alert');
    for (const [patientId, alertId] of [['1', 'bad'], ['', '101'], ['-1', '101']]) {
      const before = requests.length;
      await openAlert(patientId, alertId);
      await page.getByText('Liên kết cảnh báo không hợp lệ.', { exact: true }).waitFor();
      check(!requests.slice(before).some(request => request.path.includes('/watch/')
        || request.path.includes('/doctor/patients/')),
      `Malformed DB link ${patientId}/${alertId} cannot select a live-watch alert`);
    }
    deferPatientOne = true;
    const oldDetailStarted = page.waitForRequest(request => new URL(request.url()).pathname === '/api/v1/doctor/patients/1/alerts');
    await openAlert(1, 102);
    await oldDetailStarted;
    await page.evaluate(() => {
      history.pushState({}, '', '/doctor/alerts?patientId=2&alertId=201');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    await page.getByRole('heading', { name: 'SpO₂ thấp của Bình', exact: true }).waitFor();
    const oldDetailReturned = page.waitForResponse(response => new URL(response.url()).pathname === '/api/v1/doctor/patients/1/alerts');
    deferPatientOne = false;
    delayPatientOne();
    await oldDetailReturned;
    check(await page.getByRole('heading', { name: 'SpO₂ thấp của Bình', exact: true }).count() === 1
      && await page.getByRole('heading', { name: 'SpO₂ thấp', exact: true }).count() === 0,
    'A late response cannot overwrite another DB alert selected in the same route');
    await page.getByLabel('Ghi chú xử lý').fill('Draft on the correct patient');
    const polled = page.waitForResponse(response => new URL(response.url()).pathname === '/api/v1/doctor/patients/2/alerts/201');
    await polled;
    check(await page.getByLabel('Ghi chú xử lý').inputValue() === 'Draft on the correct patient',
      'DB alert polling preserves the current resolution draft');
    alertStatus = 500;
    await page.getByRole('button', { name: 'Đánh dấu đã xử lý', exact: true }).click();
    await page.locator('.dr-detail .dr-msg--err').waitFor();
    check(await page.getByLabel('Ghi chú xử lý').inputValue() === 'Draft on the correct patient',
      'A failed resolution preserves its draft and keeps the selected alert');
    alertStatus = 200;
    await page.getByRole('button', { name: 'Đánh dấu đã xử lý', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Đánh dấu đã xử lý', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('.dr-detail__meta')?.textContent.includes('Đã xử lý'));
    check(await page.getByLabel('Ghi chú xử lý').inputValue() === 'Draft on the correct patient',
      'Resolution retry returns the saved note on the same DB alert');
    const callsAfterLeaving = requests.filter(request => request.path === '/api/v1/doctor/patients').length;
    await page.waitForTimeout(10_500);
    check(requests.filter(request => request.path === '/api/v1/doctor/patients').length === callsAfterLeaving,
      'Leaving the patient list stops summary polling');
    watchAssigned = true;
    await page.goto('http://127.0.0.1:5177/doctor/alerts', { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Cảnh báo từ đồng hồ', exact: true }).waitFor();
    check(watchCalls > 0, 'The existing no-query watch alert screen still works');
    check(errors.length === 0, 'No browser runtime errors');
    return { count: checks.length, checks, errors };
  } catch (error) {
    return { failure: error.message, phase,
      checks, errors, url: page.url(),
      checkbox: await page.getByRole('checkbox', { name: 'Có lịch hôm nay' }).isChecked().catch(() => null),
      tooltipState: await page.locator('.dr-pl-condition-more').first().getAttribute('aria-expanded').catch(() => null),
      text: await page.locator('main').innerText() };
  } finally {
    await context.close();
  }
}
