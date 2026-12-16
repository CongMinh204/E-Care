/* eslint-disable no-unused-expressions -- This function is executed by the browser harness. */
async (browserPage) => {
  // Run in an isolated, disposable browser tab on the web dev server's login page.
  // The real components run against intercepted API calls; no application DB writes occur.
  await browserPage.evaluate(() => {
    const NativeDate = Date;
    const fixedNow = NativeDate.parse('2026-12-12T00:30:00Z');
    class TestDate extends NativeDate {
      constructor(...args) { super(...(args.length ? args : [window.__overviewTest?.clock ?? fixedNow])); }
      static now() { return window.__overviewTest?.clock ?? fixedNow; }
    }
    window.Date = TestDate;
    const state = {
      requests: [], unexpected: [], errors: [], clock: fixedNow, watchPatient: 7,
      vitalsStatus: 200, adherenceStatus: 200, appointmentStatus: 200,
      pendingOnly: false, emptyAdherence: false, emptyVitals: false, emptyAppointments: false,
      defer: false, release: null,
    };
    window.__overviewTest = state;
    window.addEventListener('error', event => state.errors.push(event.message));
    const appointment = (id, start, extra = {}) => ({
      appointmentId: id, start, end: start.slice(0, 11) + '11:30:00',
      status: 'Booked', checkInTime: null, patientId: 7, patientCode: 'TEST-P007',
      patientName: 'Nguyễn Văn An', patientPhone: '0900009007',
      doctorId: 4, doctorName: 'Trần Minh', ...extra,
    });
    window.fetch = async (input, options = {}) => {
      const url = new URL(String(input), location.origin);
      const path = url.pathname;
      state.requests.push({ path, query: url.search, method: options.method || 'GET' });
      if (!path.startsWith('/api/v1/') || (options.method && options.method !== 'GET' && path !== '/api/v1/auth/login')) {
        state.unexpected.push(path); throw new Error(`Unexpected request: ${path}`);
      }
      const user = { userId: 4, fullName: 'Trần Minh', role: 'DOCTOR', phone: '0900000000', email: null };
      let payload;
      let status = 200;
      if (path === '/api/v1/auth/login') payload = { token: 'fake-overview-token', user };
      else if (path === '/api/v1/auth/me') payload = user;
      else if (path === '/api/v1/notifications') payload = { items: [], unreadCount: 0 };
      else if (path === '/api/v1/doctor/patients') payload = [7, 8].map(patientId => ({
        patientId, patientCode: `TEST-P00${patientId}`, fullName: patientId === 7 ? 'Nguyễn Văn An' : 'Trần Thị Bình',
        gender: patientId === 7 ? 'Male' : 'Female', age: 72, activeConditions: [],
        hasBookedToday: false, hasCriticalAlert: false, hasWarningAlert: false,
      }));
      else if (/^\/api\/v1\/patients\/\d+$/.test(path)) {
        const patientId = Number(path.split('/').pop());
        payload = { patientId, userId: patientId + 10, patientCode: `TEST-P00${patientId}`,
          fullName: patientId === 7 ? 'Nguyễn Văn An' : 'Trần Thị Bình',
          gender: patientId === 7 ? 'Male' : 'Female', dateOfBirth: '1954-12-12',
          phone: '0900009007', email: null, address: null, emergencyContact: null,
          healthBackground: null, responsibleDoctorId: 4, responsibleDoctorName: 'Trần Minh', status: 'Active' };
      } else if (path === '/api/v1/watch/dashboard') {
        payload = { patient: { patientId: state.watchPatient, patientCode: 'TEST-P007', name: 'Nguyễn Văn An', age: 72 },
          online: false, fingerOn: false, updatedAt: null, heartRate: { value: 0 }, spo2: { value: 0 },
          openAlertCount: 0 };
      } else if (path === '/api/v1/watch/vitals/history') {
        payload = { points: state.emptyVitals ? [] : [{ t: NativeDate.parse('2026-12-10T00:05:00Z'),
          v: url.searchParams.get('metric') === 'hr' ? 78 : 97 }] };
      } else if (path.endsWith('/medication-adherence')) {
        const patientId = Number(path.split('/')[4]);
        if (state.adherenceStatus === 0) throw new TypeError('Failed to fetch');
        status = state.adherenceStatus;
        payload = { patientId, from: url.searchParams.get('from'), to: url.searchParams.get('to'),
          totalDoses: state.pendingOnly ? state.emptyAdherence ? 0 : 3 : 93,
          takenDoses: state.pendingOnly ? 0 : patientId === 7 ? 79 : 8,
          missedDoses: state.pendingOnly ? 0 : patientId === 7 ? 11 : 2,
          pendingDoses: state.emptyAdherence ? 0 : 3, adherenceRate: state.pendingOnly ? 0 : patientId === 7 ? 87.78 : 80 };
        if (state.defer && patientId === 7) await new Promise(resolve => { state.release = resolve; });
      } else if (path === '/api/v1/doctor/appointments') {
        status = state.appointmentStatus;
        payload = { today: '2026-12-12', todayTotal: 2, todayCheckedIn: 0, todayCompleted: 0,
          items: state.emptyAppointments ? [] : [appointment(72, '2026-12-13T08:00:00'),
            appointment(71, '2026-12-12T10:30:00'), appointment(70, '2026-12-12T07:00:00'),
            appointment(80, '2026-12-12T08:00:00', { patientId: 8 })] };
      } else if (/^\/api\/v1\/doctor\/appointments\/\d+$/.test(path)) {
        payload = { ...appointment(Number(path.split('/').pop()), '2026-12-12T10:30:00'),
          findings: null, conclusion: null, frequencyNote: null, suggestedReexamDate: null,
          gender: 'Male', dateOfBirth: '1954-12-12' };
      } else if (path.endsWith('/prescriptions')) payload = [];
      else if (path.endsWith('/medical-record')) payload = { medicalRecordId: 1, patientId: 7,
        chronicConditions: [], appointments: [], allergies: null, pastDiagnoses: null };
      else if (path.endsWith('/vitals/latest-exam')) {
        status = state.vitalsStatus;
        const patientId = Number(path.split('/')[4]);
        payload = state.emptyVitals ? null : { patientId, heartRate: 78, spo2: 97,
          measuredAt: '2026-12-10T07:05:00' };
      }
      else { state.unexpected.push(path); status = 500; }
      return Response.json(status === 200 ? { success: true, message: 'Request successful', payload }
        : { success: false, code: status === 404 ? 'DEVICE_NOT_ASSIGNED' : 'INTERNAL_ERROR', message: 'Test failure' }, { status });
    };
    // Keep polling deterministic and callable from the test without real ten-second waits.
    const nativeSetInterval = window.setInterval;
    const nativeClearInterval = window.clearInterval;
    state.timers = new Map();
    window.setInterval = (callback, delay, ...args) => {
      if (delay !== 10000) return nativeSetInterval(callback, delay, ...args);
      const id = nativeSetInterval(() => {}, 3600000);
      state.timers.set(id, () => callback(...args));
      return id;
    };
    window.clearInterval = id => { state.timers.delete(id); nativeClearInterval(id); };
    state.refresh = () => document.dispatchEvent(new Event('visibilitychange'));
  });
  await browserPage.evaluate(() => {
    const fields = document.querySelectorAll('input');
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    for (const field of fields) {
      if (field.type === 'checkbox') continue;
      setValue.call(field, field.type === 'password' ? 'fake-test-password' : '0900000000');
      field.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });
  await browserPage.evaluate(() => document.querySelector('form').requestSubmit());
  return await browserPage.evaluate(async () => {
    const state = window.__overviewTest;
    const checks = [];
    const skipped = [];
    const wait = async predicate => {
      const deadline = performance.now() + 5000;
      while (!predicate()) {
        if (performance.now() > deadline) throw new Error('Timed out waiting for overview: ' + document.body.innerText.slice(-800));
        await new Promise(resolve => setTimeout(resolve, 20));
      }
    };
    const check = (value, name) => { if (!value) throw new Error(name); checks.push(name); };
    const click = text => {
      const button = [...document.querySelectorAll('button')].find(node => node.textContent.trim().replace(/\s*→$/, '') === text);
      if (!button) throw new Error('Missing button: ' + text);
      button.click();
    };
    const navigate = path => { history.pushState({}, '', path); dispatchEvent(new PopStateEvent('popstate')); };
    const card = key => document.querySelector(`[aria-labelledby="overview-${key}"]`);
    await wait(() => location.pathname === '/doctor/patients');
    navigate('/doctor/patients/7');
    await wait(() => card('adherence')?.textContent.includes('88'));
    check(document.querySelectorAll('.dr-overview > section').length === 3, 'three overview cards');
    check(!document.querySelector('.dr-overview').textContent.match(/Huyết áp|Nhiệt độ|Thông tin cá nhân|Bình thường/), 'no duplicate profile, unsupported vitals or invented classification');
    check(card('vitals').textContent.includes('78') && card('vitals').textContent.includes('97'), 'saved readings from the medical-record API');
    check(!card('vitals').textContent.includes('Đo lúc'), 'omits the measurement timestamp in overview');
    check(card('vitals').textContent.includes('Chỉ số lần khám gần nhất'), 'labels examination readings explicitly');
    check(!card('adherence').textContent.includes('30 ngày ·'), 'omits the adherence date range line');
    check(card('adherence').textContent.includes('79') && card('adherence').textContent.includes('11'), 'backend adherence counts');
    check(state.requests.some(r => r.query.includes('from=2026-11-13T00%3A00%3A00') && r.query.includes('to=2026-12-12T23%3A59%3A59')), 'exact inclusive thirty-day range');
    check(card('appointment').textContent.includes('10:30') && !card('appointment').textContent.includes('Tái khám định kỳ'), 'upcoming clinic appointment without invented reason');
    check(document.querySelector('.dr-phead').textContent.includes('72 tuổi'), 'identity subtitle uses clinic-local age');
    check(!state.requests.some(r => /care-plans|watch\/|prescriptions|medicines/.test(r.path)), 'overview does not depend on a connected or assigned watch');
    check(state.requests.filter(r => r.path === '/api/v1/patients/7').length <= 2, 'overview does not refetch the parent profile');
    click('Hồ sơ y tế');
    await wait(() => document.querySelector('.mrf-form'));
    check(!document.querySelector('.dr-record-vitals'), 'medical-record tab omits the separate latest-vitals card');
    click('Tổng quan'); await wait(() => card('adherence')?.textContent.includes('88'));

    state.adherenceStatus = 500; state.refresh();
    await wait(() => card('adherence').querySelector('[role="alert"]'));
    check(card('vitals').textContent.includes('78') && card('appointment').textContent.includes('10:30'), 'one failed request leaves other cards usable');
    state.adherenceStatus = 200; state.pendingOnly = true; click('Thử lại thống kê');
    await wait(() => card('adherence').textContent.includes('Chưa có dữ liệu tuân thủ'));
    check(!card('adherence').textContent.includes('0%'), 'Pending-only doses do not imply zero adherence');
    state.emptyAdherence = true; state.refresh();
    await wait(() => [...card('adherence').querySelectorAll('.dr-overview-count strong')]
      .every(node => node.textContent === '0'));
    check(card('adherence').textContent.includes('Chưa có dữ liệu tuân thủ'), 'no-dose adherence stays empty rather than zero percent');
    state.pendingOnly = false; state.emptyAdherence = false; state.adherenceStatus = 0; state.refresh();
    await wait(() => card('adherence').querySelector('[role="alert"]'));
    check(true, 'network failure is distinct from empty adherence');
    state.adherenceStatus = 200;
    state.pendingOnly = false; state.watchPatient = 8; state.refresh();
    await new Promise(resolve => setTimeout(resolve, 20));
    check(card('vitals').textContent.includes('78'), 'saved values remain available when the watch belongs to another patient');
    state.watchPatient = 7; state.vitalsStatus = 500; state.refresh();
    await wait(() => card('vitals').querySelector('[role="alert"]'));
    state.vitalsStatus = 200; state.emptyVitals = true; click('Thử lại chỉ số');
    await wait(() => card('vitals').textContent.includes('Chưa có số đo khi khám'));
    state.vitalsStatus = 403; state.refresh();
    await wait(() => card('vitals').querySelector('[role="alert"]'));
    check(true, 'forbidden saved readings are an error instead of an empty reading');
    state.vitalsStatus = 200;
    state.emptyVitals = false; state.emptyAppointments = true; state.refresh();
    await wait(() => card('appointment').textContent.includes('Chưa có lịch khám sắp tới'));
    state.emptyAppointments = false; state.appointmentStatus = 500; state.refresh();
    await wait(() => card('appointment').querySelector('[role="alert"]'));
    state.appointmentStatus = 200; click('Thử lại lịch khám');
    await wait(() => card('appointment').textContent.includes('10:30'));

    state.defer = true; state.refresh();
    await wait(() => typeof state.release === 'function');
    const pendingRequests = state.requests.filter(row => row.path === '/api/v1/patients/7/medication-adherence').length;
    state.refresh(); state.refresh();
    await new Promise(resolve => setTimeout(resolve, 20));
    check(state.requests.filter(row => row.path === '/api/v1/patients/7/medication-adherence').length === pendingRequests,
      'polling does not overlap an in-flight adherence request');
    navigate('/doctor/patients/8');
    await wait(() => card('adherence')?.textContent.includes('80'));
    state.release(); state.defer = false;
    await new Promise(resolve => setTimeout(resolve, 50));
    check(card('adherence').textContent.includes('80') && !card('adherence').textContent.includes('88%'), 'late old-patient result cannot overwrite new patient');
    navigate('/doctor/patients/7');
    await wait(() => card('adherence')?.textContent.includes('88'));
    click('Xem đơn thuốc');
    await wait(() => document.querySelector('.dr-rx-page'));
    check(!document.querySelector('.dr-overview'), 'prescription link changes real tab');
    check(state.timers.size === 0, 'overview polling stops on tab change');
    click('Tổng quan'); await wait(() => card('adherence')?.textContent.includes('88'));
    const hiddenDescriptor = Object.getOwnPropertyDescriptor(document, 'hidden');
    if (!hiddenDescriptor || hiddenDescriptor.configurable) {
      const beforeHidden = state.requests.length;
      Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      state.refresh(); for (const refresh of state.timers.values()) refresh();
      await new Promise(resolve => setTimeout(resolve, 20));
      check(state.requests.length === beforeHidden, 'hidden page pauses overview requests');
      if (hiddenDescriptor) Object.defineProperty(document, 'hidden', hiddenDescriptor);
      else delete document.hidden;
    } else skipped.push('Preview fixes document.hidden; visibility simulation is unavailable in this harness.');
    state.clock = Date.parse('2026-12-12T17:30:00Z'); state.refresh();
    await wait(() => state.requests.some(r => r.query.includes('from=2026-11-14T00%3A00%3A00') && r.query.includes('to=2026-12-13T23%3A59%3A59')));
    check(!card('adherence').textContent.includes('30 ngày ·'), 'date range stays hidden across clinic midnight');
    await wait(() => card('appointment').textContent.includes('08:00'));
    check(card('appointment').textContent.includes('Hôm nay'), 'appointment label follows the refreshed clinic date');
    state.clock = Date.parse('2026-12-12T00:30:00Z'); state.refresh();
    await wait(() => card('appointment').textContent.includes('10:30'));
    click('Kết quả khám'); await wait(() => !document.querySelector('.dr-overview'));
    check(document.querySelector('.dr-tab--on').textContent === 'Kết quả khám', 'appointment shortcut selects exam results');
    click('Ngưỡng cảnh báo'); await wait(() => document.querySelector('.coming-soon'));
    check(!document.body.innerText.includes('Kế hoạch chăm sóc'), 'threshold entry does not mount care plans');
    click('Tổng quan'); await wait(() => card('appointment')?.textContent.includes('10:30'));
    click('Mở buổi khám'); await wait(() => location.pathname === '/doctor/appointments/71');
    check(true, 'opens the displayed appointment');
    navigate('/doctor/patients/7'); await wait(() => card('vitals')?.textContent.includes('78'));
    click('Xem kết quả khám'); await wait(() => document.querySelector('.dr-tab--on')?.textContent === 'Kết quả khám');
    check(true, 'examination vital shortcut selects exam results');
    click('Tổng quan'); await wait(() => card('adherence')?.textContent.includes('88'));
    check(state.unexpected.length === 0, 'all application API calls intercepted without unexpected requests');
    check(state.errors.length === 0, 'no browser runtime errors');
    return { checks, skipped, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, requests: state.requests.length };
  });
}
