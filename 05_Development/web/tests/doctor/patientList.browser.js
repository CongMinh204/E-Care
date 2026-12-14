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
  let releaseRecord;
  let holdRecord = true;
  let vitals = { spo2: 99 };
  page.on('pageerror', error => errors.push(error.message));
  const basic = {
    age: 70, gender: 'Other', activeConditions: [], hasBookedToday: false,
    hasCriticalAlert: false, hasWarningAlert: false,
  };
  let patients = [
    { ...basic, patientId: 1, fullName: 'Nguyễn Văn An', patientCode: 'TEST-P001', phone: '0900009001',
      activeConditions: ['Tăng huyết áp', 'Đái tháo đường'], lastCompletedAppointmentId: 18, lastCompletedAt: '2026-12-08T08:00:00',
      hasOpenAlert: true, hasAcknowledgedAlert: true, hasCriticalAlert: true, hasWarningAlert: true, age: 74, gender: 'Male' },
    { ...basic, patientId: 2, fullName: 'Trần Thị Bình', patientCode: 'TEST-P002', phone: '0900009002',
      activeConditions: ['Rối loạn mỡ máu'], hasWarningAlert: true, age: 68, gender: 'Female' },
    { ...basic, patientId: 3, fullName: 'Lê Văn Cường', patientCode: 'TEST-P003', phone: '0900009003',
      hasBookedToday: true, waitingScheduledAt: '2026-12-12T09:00:00', nextBookedAt: '2026-12-12T09:00:00', age: 77, gender: 'Male' },
    { ...basic, patientId: 4, fullName: 'Phạm Thị Hòa', patientCode: 'TEST-P004', phone: '0900009004',
      lastCompletedAppointmentId: 24, lastCompletedAt: '2026-12-02T09:00:00', gender: 'Female' },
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
  let failReview = true;
  let failReminder = true;
  const reminders = [];
  let listStatus = 200;
  let alertStatus = 200;
  let delayPatientOne;
  let deferPatientOne = false;
  let delayResolve;
  let deferResolve = false;
  let videoStatus = 'PENDING';
  let videoInvitations = 0;
  let watchCalls = 0;
  let watchAssigned = false;
  function check(condition, message) {
    if (!condition) throw new Error(message);
    checks.push(message);
  }
  await context.addInitScript(() => {
    localStorage.setItem('ecare.token', 'fake-local-test-token');
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      value: async () => { throw new DOMException('Test permission denied', 'NotAllowedError'); }, writable: true, configurable: true,
    });
  });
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
    else if (path.endsWith('/video-calls') && request.method() === 'POST') {
      videoStatus = 'PENDING'; videoInvitations++; status = 201;
      payload = { invitationId: 'jitsi-test', patientId: 1, doctorName: 'Test doctor', status: videoStatus,
        invitationExpiresAt: new Date(Date.now() + 60000).toISOString(), roomExpiresAt: new Date(Date.now() + 7200000).toISOString(),
        roomUrl: 'https://meet.jit.si/ecare-0123456789abcdef0123456789abcdef' };
    } else if (path === '/api/v1/video-calls/jitsi-test') {
      if (request.method() === 'DELETE') videoStatus = 'CANCELLED';
      payload = { invitationId: 'jitsi-test', patientId: 1, doctorName: 'Test doctor', status: videoStatus,
        invitationExpiresAt: new Date(Date.now() + 60000).toISOString(), roomExpiresAt: new Date(Date.now() + 7200000).toISOString(),
        ...(['PENDING', 'ACCEPTED'].includes(videoStatus) ? { roomUrl: 'https://meet.jit.si/ecare-0123456789abcdef0123456789abcdef' } : {}) };
    }
    else if (path.endsWith('/appointment-reminders') && request.method() === 'POST') {
      if (failReminder) {
        failReminder = false;
        status = 500;
      } else {
        reminders.push({ path, ...request.postDataJSON() });
        status = 201;
        payload = { notificationId: 51, content: 'Test notification' };
      }
    }
    else if (path.startsWith('/api/v1/doctor/patients/1/review')) {
      const patient = patients.find(p => p.patientId === 1);
      const body = request.postDataJSON();
      const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
      if (failReview) {
        status = 500;
        failReview = false;
      } else if (request.method() === 'DELETE') {
        payload = { reviewId: patient.review.reviewId };
        delete patient.review;
      } else {
        const review = patient.review ?? { reviewId: 71, version: -1, appointmentId: 18,
          visitAt: patient.lastCompletedAt, pinnedAt: today + 'T10:00:00' };
        if (!patient.review) status = 201;
        if (request.method() === 'PUT') review.note = body.note;
        if (path.endsWith('/complete')) review.completedAt = today + 'T11:00:00';
        if (path.endsWith('/reopen')) delete review.completedAt;
        review.version++;
        patient.review = review;
        payload = review;
      }
    }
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
    } else if (path.endsWith('/medical-record')) {
      const patientId = Number(path.split('/')[4]);
      if (patientId === 1 && holdRecord) await new Promise(resolve => { releaseRecord = resolve; });
      if (patientId === 3) status = 404;
      payload = { patientId, allergies: 'Allergy ' + patientId, chronicConditions: [], appointments: [] };
    } else if (path.endsWith('/vitals/latest')) {
      const patientId = Number(path.split('/')[4]);
      payload = patientId === 2 ? { patientId, measuredAt: '2025-04-01T12:14:00', ...vitals } : null;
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
      json: status < 300 ? { success: true, message: 'Request successful', payload }
        : { success: false, code: status === 403 ? 'FORBIDDEN' : path.includes('/watch/') ? 'DEVICE_NOT_ASSIGNED'
          : status === 404 ? 'ALERT_NOT_FOUND' : 'INTERNAL_ERROR', message: 'Test failure' },
    });
  });
  async function openList() {
    await page.goto('http://127.0.0.1:5177/doctor/patients', { waitUntil: 'domcontentloaded', timeout: 15000 });
    await page.getByRole('heading', { name: 'Danh sách bệnh nhân', exact: true }).waitFor();
  }
  async function showAll() {
    await page.locator('.layout-header .ag-tools button').click();
    await page.waitForFunction(() => document.querySelectorAll('.ag-rows button').length === 5);
  }
  try {
    await openList();
    await page.getByRole('button', { name: 'Xem hồ sơ', exact: true }).first().waitFor();
    const rows = page.locator('.ag-rows button');
    check(await page.locator('.layout-header .layout-search input').isVisible(), 'Search stays in header');
    check(await page.locator('.layout-header .ag-tools button').innerText() === 'Tất cả (21)', 'Real assigned count in header');
    check(await page.locator('.ag-tasks section').nth(2).locator('h3').innerText() === 'Rà soát hôm nay', 'Review column retained');
    check(await page.locator('.dr-pl-filters, [aria-label="Bộ lọc"], .ag-filter-button').count() === 0,
      'No filter panel or filter toggle in the patient list');
    check(await page.locator('.ag-body .link').filter({ hasText: 'Xem hồ sơ' }).count() === 1, 'Profile link beside medical record');
    const action = name => page.getByRole('button', { name, exact: true });
    check(await action('Gọi điện').isVisible() && await action('Gọi video').isVisible(), 'Video beside SIM call');
    await action('Gọi video').click();
    const video = page.getByRole('dialog', { name: /Gọi video/ });
    const roomLink = video.getByRole('link', { name: 'Mở phòng Jitsi', exact: true });
    await roomLink.waitFor();
    check(videoInvitations === 1, 'StrictMode creates one Jitsi invitation');
    check(await roomLink.getAttribute('target') === '_blank', 'Jitsi opens in a separate browser tab');
    check((await roomLink.getAttribute('rel')).includes('noopener'), 'Jitsi link isolates its opener');
    check(await video.getByRole('button', { name: 'Nghe máy' }).count() === 0, 'Doctor cannot simulate patient answer');
    check(await video.locator('video').count() === 0, 'E-Care does not capture media');
    videoStatus = 'ACCEPTED';
    await video.getByText('Bệnh nhân đã bấm tham gia.', { exact: true }).waitFor();
    check(await video.getByRole('button', { name: 'Hủy lời mời' }).count() === 0, 'Accepted room cannot be cancelled from E-Care');
    await video.getByRole('button', { name: 'Đóng', exact: true }).last().click();
    check(!requests.some(r => r.path === '/api/v1/video-calls/jitsi-test' && r.method === 'DELETE'), 'Closing accepted invitation does not end the room');
    await action('Ghim rà soát').click();
    check(await page.locator('dialog input').count() === 0, 'Today only, no date or time fields');
    const note = page.getByLabel('Ghi chú (không bắt buộc)');
    await note.fill('Test follow-up');
    const savePin = page.locator('dialog').getByRole('button', { name: 'Ghim rà soát' });
    await savePin.click();
    await page.locator('dialog [role=alert]').waitFor();
    check(await note.inputValue() === 'Test follow-up', 'Failed save preserves draft');
    await savePin.click();
    await action('Cần rà soát 1').waitFor();
    check(await action('Cần rà soát 1').isVisible(), 'Pin updates pending count');
    await action('Nhắc tái khám').click();
    await page.getByLabel('Nội dung nhắc').fill('Test reminder');
    const date = await page.getByLabel('Ngày tái khám dự kiến').inputValue();
    await action('Gửi lời nhắc').click();
    await page.locator('dialog [role=alert]').waitFor();
    check(await page.getByLabel('Nội dung nhắc').inputValue() === 'Test reminder', 'Failed reminder keeps the note');
    await action('Gửi lời nhắc').click();
    await page.getByText('Đã gửi lời nhắc qua E-Care.').waitFor();
    check(reminders.length === 1 && reminders[0].path.endsWith('/1/appointment-reminders')
      && reminders[0].date === date && reminders[0].bookedAt === null && reminders[0].note === 'Test reminder',
      'Suggested date and note are sent to the patient without SMS');
    await action('Đóng').last().click();
    check(await rows.count() === 5, 'Five real patients on the first page');
    check(watchCalls === 0, 'No single-watch fallback');
    await page.getByText('Chưa có số đo', { exact: true }).waitFor();
    check(!requests.some(r => r.path.endsWith('/medical-record') && !r.path.includes('/1/')), 'Only selected patient loaded');
    await rows.nth(1).click();
    await page.getByText('Allergy 2').waitFor();
    await page.getByText('01/04/2025 · 12:14').waitFor();
    const delayed = page.waitForResponse(r => r.url().endsWith('/1/medical-record'));
    holdRecord = false;
    releaseRecord();
    await delayed;
    check(await page.getByText('Allergy 2').isVisible(), 'Stale details ignored');
    const readings = page.locator('.ag-reading');
    check(await readings.first().locator('span').count() === 0, 'Missing heart rate has no status');
    vitals = { heartRate: 135, spo2: 93 };
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await readings.first().getByText('135').waitFor();
    check(await readings.first().locator('.red').count() === 1, 'High pulse is highlighted red');
    check(await readings.last().locator('.orange').count() === 1, 'Low SpO2 is highlighted orange');
    vitals = { heartRate: 120, spo2: 94 };
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await readings.last().getByText('94').waitFor();
    check(await readings.locator('.green').count() === 2, 'Exact thresholds are not exceeded');
    async function poll() {
      const response = page.waitForResponse(r => r.url().endsWith('/doctor/patients'));
      await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      await response;
    }
    await action('Cần rà soát 1').click();
    await action('Xem hồ sơ').click();
    await action('← Danh sách').click();
    await page.getByText('Test follow-up', { exact: true }).waitFor();
    check(await action('Sửa ghim').isVisible(), 'Pin survives profile navigation');
    const second = patients.find(p => p.patientId === 4);
    second.review = { ...patients[0].review, reviewId: 72, appointmentId: 24,
      visitAt: second.lastCompletedAt, note: 'Next chart', pinnedAt: patients[0].review.pinnedAt.slice(0, 11) + '11:30:00' };
    await poll();
    await action('Cần rà soát 2').waitFor();
    await page.locator('.ag-footer').getByRole('button', { name: 'Đã rà soát' }).click();
    await page.getByText('Next chart').waitFor();
    check(await action('Cần rà soát 1').isVisible(), 'Completion selects the next patient');
    delete second.review;
    await poll();
    await action('Cần rà soát 0').waitFor();
    await action('Đã rà soát 1').click();
    await action('Mở lại rà soát').click();
    await action('Cần rà soát 1').click();
    await action('Sửa ghim').click();
    await note.fill('Edited note');
    await action('Lưu thay đổi').click();
    await page.getByText('Edited note').waitFor();
    await page.reload();
    await page.getByText('Edited note').waitFor();
    check(await action('Cần rà soát 1').isVisible(), 'Edited pin survives reload');
    await action('Bỏ ghim').click();
    await action('Cần rà soát 0').waitFor();
    check(await action('Cần rà soát 0').isVisible(), 'Review, reopen and remove update the list');
    await showAll();
    await rows.nth(1).click();
    await page.getByText('Allergy 2').waitFor();
    const beforeReorder = patients;
    patients = patients.map(p => p.patientId > 3 ? { ...p, hasCriticalAlert: true } : p);
    await poll();
    await rows.filter({ hasText: 'Test patient' }).first().waitFor();
    check(await page.getByText('Allergy 2').isVisible(), 'Poll keeps selected ID across pages');
    patients = beforeReorder;
    await poll();
    await rows.filter({ hasText: 'Trần Thị Bình' }).waitFor();
    const profile = page.getByRole('button', { name: 'Xem hồ sơ', exact: true });
    await profile.hover();
    check(await profile.evaluate(b => getComputedStyle(b).color !== getComputedStyle(b).backgroundColor),
      'Profile button has readable hover text');
    await profile.click();
    await page.getByRole('button', { name: '← Danh sách', exact: true }).click();
    await page.getByText('Allergy 2').waitFor();
    await page.getByRole('button', { name: /^Chờ khám/ }).click();
    await page.waitForFunction(() => document.querySelectorAll('.ag-rows button').length === 1);
    check(await rows.count() === 1 && (await rows.innerText()).includes('Cường'), 'Checked-in queue');
    await page.getByText('Chưa có hồ sơ y tế.', { exact: true }).waitFor();
    check(await action('Nhắc lịch khám').isVisible() && await action('Ghim rà soát').count() === 0,
      'First visit allows appointment reminders but no chart review');
    await action('Nhắc lịch khám').click();
    check(await page.locator('dialog input[type=date]').count() === 0, 'Booked time is read only');
    await action('Gửi lời nhắc').click();
    await page.getByText('Đã gửi lời nhắc qua E-Care.').waitFor();
    check(reminders.length === 2 && reminders[1].path.endsWith('/3/appointment-reminders')
      && reminders[1].bookedAt === patients[2].nextBookedAt && reminders[1].date === patients[2].nextBookedAt.slice(0, 10),
      'First visit reminder uses the booking');
    await action('Đóng').last().click();
    await page.getByRole('button', { name: 'Gọi điện' }).click();
    await page.getByRole('dialog').waitFor();
    patients = patients.filter(p => p.patientId !== 3);
    await poll();
    await page.getByRole('dialog').waitFor({ state: 'detached' });
    check(await page.locator('.ag-panel').count() === 0, 'Reassignment closes calls and clears details');
    patients = beforeReorder;
    await poll();
    await showAll();
    await page.goto('http://127.0.0.1:5177/doctor/patients?live=1');
    await rows.first().waitFor();
    await page.reload();
    await rows.first().waitFor();
    check(await rows.count() === 5, 'Legacy query and reload use live layout');
    const search = page.getByRole('searchbox', { name: 'Tìm bệnh nhân' });
    await page.getByRole('button', { name: 'Sau', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('.dr-pagination').textContent.includes('6–10'));
    check(await page.locator('.ag-rows button').count() === 5, 'Page two contains five patients');
    await search.fill('do thi');
    await rows.getByText('Đỗ Thị Mai', { exact: true }).waitFor();
    check(await page.locator('.ag-rows button').count() === 1 && !new URL(page.url()).searchParams.has('page'),
      'Unaccented search resets the second page before filtering');
    await search.fill('9001');
    await rows.getByText('Nguyễn Văn An', { exact: true }).waitFor();
    check(await page.locator('.ag-rows button').count() === 1, 'Search matches phone numbers');
    await search.fill('test-p003');
    await rows.getByText('Lê Văn Cường', { exact: true }).waitFor();
    check(await page.locator('.ag-rows button').count() === 1, 'Search matches patient codes without case sensitivity');
    await showAll();
    await page.getByText('Tăng huyết áp · Đái tháo đường').waitFor();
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
    await rows.filter({ hasText: 'Trần Thị Bình' }).click();
    await page.getByRole('button', { name: 'Cảnh báo cần chú ý', exact: true }).click();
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
    await showAll();
    for (const width of [1024, 720, 360]) {
      await page.setViewportSize({ width, height: 900 });
      check(await page.locator('.dr-patient-list').evaluate(el => {
        const bounds = el.getBoundingClientRect();
        return bounds.left >= 0 && bounds.right <= window.innerWidth;
      }), `The patient list stays inside a ${width}px viewport`);
      check(await search.evaluate(el => el.getBoundingClientRect().right <= window.innerWidth),
        `The search control stays reachable at ${width}px`);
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
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 1400, height: 1000 });
    listStatus = 500;
    await openList();
    await page.getByRole('alert').waitFor();
    check((await page.getByRole('alert').innerText()).includes('Không tải được danh sách'),
      'List failure is an explicit error, not a no-patients result');
    check(await page.locator('.ag-rows').getByText('Không có cảnh báo', { exact: true }).count() === 0,
      'List failures do not create healthy-looking patient rows');
    listStatus = 200;
    await page.getByRole('button', { name: 'Thử lại', exact: true }).click();
    await page.getByRole('button', { name: 'Xem hồ sơ', exact: true }).first().waitFor();
    check(true, 'List retry recovers the real assigned summaries');
    await search.fill('no such patient');
    await page.getByText('Không có bệnh nhân phù hợp.', { exact: true }).waitFor();
    check((await page.locator('.dr-pagination').innerText()).includes('0–0 / 0'),
      'An empty filter result has a truthful zero range');
    await showAll();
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
    }), 'All pagination controls remain reachable at 360px with many pages');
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
    return { failure: error.message,
      checks, errors, url: page.url(),
      text: await page.locator('body').innerText() };
  } finally {
    await context.close();
  }
}
