/* eslint-disable no-unused-expressions -- This function is executed by the browser harness. */
// Run on an isolated Vite page. All API requests are intercepted with synthetic data.
async () => {
  const { default: React } = await import('/node_modules/.vite/deps/react.js');
  const { default: ReactDOM } = await import('/node_modules/.vite/deps/react-dom_client.js');
  const { default: ChronicConditionsTab } = await import('/src/doctor/ChronicConditionsTab.tsx');
  const originalFetch = window.fetch.bind(window);
  const originalRoot = document.getElementById('root');
  if (originalRoot) originalRoot.style.display = 'none';
  const container = document.createElement('div');
  container.className = 'dr-page';
  container.style.cssText = 'padding:20px;box-sizing:border-box;min-width:0;';
  document.body.append(container);
  const root = ReactDOM.createRoot(container);
  const checks = [], requests = [], errors = [];
  const onError = event => errors.push(event.message);
  window.addEventListener('error', onError);
  const pause = () => new Promise(resolve => setTimeout(resolve, 40));
  const wait = async predicate => {
    for (let i = 0; i < 125; i++) { if (predicate()) return; await pause(); }
    throw new Error('Timed out: ' + predicate.toString());
  };
  const check = (value, label) => { if (!value) throw new Error(label); checks.push(label); };
  const button = label => [...container.querySelectorAll('button')].find(item => item.textContent.trim() === label);
  const dialog = () => container.querySelector('dialog[open]');
  const setValue = async (id, value) => {
    const input = container.querySelector(id);
    const proto = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype
      : input instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(input, value);
    input.dispatchEvent(new Event(input instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
    await pause();
  };
  const submit = async () => { dialog().querySelector('form').requestSubmit(); await pause(); };
  const profile = { patientId: 7, patientCode: 'TEST-7', fullName: 'Nguyễn Văn An', responsibleDoctorName: 'Test Doctor' };
  const condition = (id, severity = 'Nhẹ', status = 'Active') => ({ conditionId: id, medicalRecordId: 50,
    conditionName: 'Bệnh thử ' + id, diagnosedDate: '2020-01-01', severity, status, notes: null });
  let rows = [condition(6, null, 'Resolved'), condition(2, 'Moderate'), condition(1, 'Mild'),
    condition(5, 'Nhẹ', 'Resolved'), condition(3, 'Severe'), condition(4)];
  rows.find(item => item.conditionId === 2).notes = 'Ghi chú dưới tên bệnh';
  let recordId = 50, readStatus = 200, writeStatus = 200, writeCode = 'FORBIDDEN';
  let holdRead = false, holdWrite = false, releaseRead, releaseWrite;
  const success = payload => Response.json({ success: true, payload });
  const failure = (status, code) => Response.json({ success: false, code }, { status });
  window.fetch = async (input, init) => {
    const url = new URL(typeof input === 'string' ? input : input.url, location.origin);
    if (!url.pathname.startsWith('/api/')) return originalFetch(input, init);
    const method = init?.method || 'GET';
    const body = init?.body ? JSON.parse(init.body) : null;
    requests.push({ path: url.pathname, method, body });
    if (url.pathname.endsWith('/medical-record') && method === 'GET') {
      const payload = { medicalRecordId: recordId, patientId: 7, chronicConditions: rows, appointments: [] };
      if (holdRead) {
        holdRead = false;
        return new Promise(resolve => { releaseRead = () => resolve(success(payload)); });
      }
      return readStatus === 200 ? success(payload) : failure(readStatus, readStatus === 404 ? 'NOT_FOUND' : 'FORBIDDEN');
    }
    if (url.pathname.endsWith('/chronic-conditions') && method === 'POST' || /\/chronic-conditions\/\d+$/.test(url.pathname) && method === 'PUT') {
      if (writeStatus !== 200) return failure(writeStatus, writeCode);
      const id = method === 'POST' ? Math.max(0, ...(rows ?? []).map(item => item.conditionId)) + 1 : Number(url.pathname.split('/').pop());
      const result = { ...condition(id), ...body, status: body.status ?? 'Active' };
      rows = method === 'POST' ? [...(rows ?? []), result] : rows.map(item => item.conditionId === id ? result : item);
      if (holdWrite) { holdWrite = false; return new Promise(resolve => { releaseWrite = () => resolve(success(result)); }); }
      return success(result);
    }
    if (/\/api\/v1\/patients\/\d+$/.test(url.pathname)) return success(profile);
    if (url.pathname.endsWith('/vitals/latest')) return success(null);
    if (url.pathname.includes('/watch/')) return failure(404, 'DEVICE_NOT_ASSIGNED');
    if (url.pathname.endsWith('/prescriptions')) return success([]);
    return failure(404, 'NOT_FOUND');
  };
  let mountKey = 0;
  const mount = async (extra = {}) => {
    root.render(React.createElement(ChronicConditionsTab, { key: ++mountKey, patientId: '7', profile,
      profileLoading: false, profileError: '', onRetryProfile: () => {}, ...extra }));
    await wait(() => container.querySelector('.dr-conditions'));
    await pause();
  };
  const openAdd = async () => { button('Thêm bệnh').focus(); button('Thêm bệnh').click(); await wait(dialog); };
  const close = async label => { button(label).click(); await wait(() => !dialog()); };

  try {
    await mount();
    await wait(() => container.querySelectorAll('tbody tr').length === 5);
    check([...container.querySelectorAll('th')].map(item => item.textContent).join('|') === 'Tên bệnh|Ngày chẩn đoán|Mức độ|Trạng thái|Thao tác', 'approved five-column table');
    check([...container.querySelectorAll('tbody tr strong')].map(item => item.textContent).join('|') === [1, 2, 3, 4, 5].map(id => 'Bệnh thử ' + id).join('|'), 'sorts condition IDs before stable five-row pagination');
    check(container.querySelector('.dr-condition-note')?.parentElement.textContent.includes('Bệnh thử 2'), 'notes appear beneath the condition name');
    check(container.querySelector('.dr-conditions-summary').textContent === '6 bệnh · 4 đang theo dõi · 2 đã ổn định', 'counts include all pages and both statuses');
    for (const label of ['Nhẹ', 'Vừa', 'Nặng']) check(container.querySelector('tbody').textContent.includes(label), 'Vietnamese legacy severity: ' + label);
    check(!container.querySelector('tbody').textContent.includes('Moderate'), 'table hides the raw legacy code');
    button('2').click(); await pause();
    check(container.querySelectorAll('tbody tr').length === 1 && container.innerText.includes('Bệnh thử 6'), 'last page contains remaining row');
    check(container.querySelector('tbody').textContent.includes('Chưa rõ mức độ'), 'unknown severity retains management placeholder');
    check(!container.querySelector('tbody').textContent.includes('Chưa có ghi chú'), 'empty notes have no placeholder');
    container.querySelector('[aria-label="Sửa bệnh Bệnh thử 6"]').click(); await wait(dialog);
    await setValue('#cc-notes', 'Ghi chú mới'); await submit(); await wait(() => !dialog());
    check(button('2').classList.contains('dr-pg--on'), 'edit retains the current page');
    button('1').click(); await pause();
    container.querySelector('[aria-label="Sửa bệnh Bệnh thử 2"]').click(); await wait(dialog);
    check(container.querySelector('#cc-name').value === 'Bệnh thử 2' && container.querySelector('#cc-date').value === '2020-01-01', 'edit preloads name and date');
    check(container.querySelector('#cc-status').value === 'Active' && container.querySelector('#cc-notes').value === 'Ghi chú dưới tên bệnh', 'edit preloads notes and status');
    check(container.querySelector('#cc-severity').selectedOptions[0].textContent === 'Vừa', 'edit translates Moderate');
    await setValue('#cc-notes', 'Chỉ đổi ghi chú'); await submit(); await wait(() => !dialog());
    check(requests.at(-1).body.severity === 'Moderate', 'notes-only edit preserves raw Moderate');

    await openAdd();
    check(container.querySelector('#cc-severity').value === 'Nhẹ' && !container.querySelector('#cc-status'), 'add defaults to mild and has no status input');
    await submit(); check(dialog().textContent.includes('Vui lòng nhập tên'), 'add requires a name');
    await setValue('#cc-name', '123'); await submit(); check(dialog().textContent.includes('chữ cái'), 'name requires letters');
    await setValue('#cc-name', 'A'.repeat(201)); await submit(); check(dialog().textContent.includes('200 ký tự'), 'name length is validated');
    await setValue('#cc-name', 'Bệnh mới'); await submit(); check(dialog().textContent.includes('Vui lòng chọn ngày'), 'add requires a date');
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
    check(container.querySelector('#cc-date').max === today, 'date maximum uses Vietnam timezone');
    await setValue('#cc-date', today); await submit();
    await wait(() => !dialog());
    check(requests.at(-1).body.diagnosedDate === today, 'today in Vietnam is accepted even when browser timezone differs');
    await openAdd(); await setValue('#cc-name', 'Bệnh mới khác');
    await setValue('#cc-date', '2099-01-01'); await submit(); check(dialog().textContent.includes('tương lai'), 'future diagnosis is rejected');
    await setValue('#cc-date', today);
    await setValue('#cc-notes', '123'); await submit(); check(dialog().textContent.includes('Ghi chú phải chứa chữ'), 'notes require letters');
    await setValue('#cc-notes', 'A'.repeat(2001)); await submit(); check(dialog().textContent.includes('2000 ký tự'), 'notes length is validated');
    await setValue('#cc-notes', 'Ghi chú mới');
    await setValue('#cc-name', '  bỆNH thử 1  '); const beforeDuplicate = requests.length; await submit();
    check(dialog().textContent.includes('đang được theo dõi rồi') && requests.length === beforeDuplicate, 'trimmed case-insensitive Active duplicate is blocked locally');
    await setValue('#cc-name', 'Bệnh mới khác'); writeStatus = 409; writeCode = 'DUPLICATE_CHRONIC_CONDITION';
    await submit(); await wait(() => dialog().textContent.includes('đang được theo dõi rồi'));
    check(container.querySelector('#cc-name').value === 'Bệnh mới khác' && container.querySelector('#cc-notes').value === 'Ghi chú mới', 'server conflict preserves draft');
    writeStatus = 403; writeCode = 'FORBIDDEN'; await submit();
    await wait(() => dialog().textContent.includes('quyền'));
    check(!dialog().textContent.includes('Chưa có bệnh'), 'write 403 stays a permission error');
    writeStatus = 200; await submit(); await wait(() => !dialog());
    check(button('2').classList.contains('dr-pg--on') && container.querySelector('tbody').textContent.includes('Bệnh mới khác'), 'add selects the final page');
    check(requests.filter(item => item.method === 'POST').at(-1).body.status === undefined && rows.at(-1).status === 'Active', 'creation remains Active without sending status');

    for (const label of ['Hủy', 'Đóng', 'Escape']) {
      await openAdd();
      if (label === 'Đóng') container.querySelector('[aria-label="Đóng"]').click();
      else if (label === 'Escape') dialog().dispatchEvent(new Event('cancel', { cancelable: true }));
      else button(label).click();
      await wait(() => !dialog());
      check(document.activeElement === button('Thêm bệnh'), label + ' restores opener focus');
    }
    await openAdd(); await setValue('#cc-name', 'Bệnh chờ lưu'); await setValue('#cc-date', today);
    holdWrite = true; await submit(); await wait(() => releaseWrite);
    const beforeBusy = requests.length;
    await submit();
    dialog().dispatchEvent(new Event('cancel', { cancelable: true })); await pause();
    check(requests.length === beforeBusy && dialog() && container.querySelector('#cc-name').disabled
      && container.querySelector('[aria-label="Đóng"]').disabled && button('Hủy').disabled, 'busy blocks duplicate writes, editing and dismissal');
    const releaseBusy = releaseWrite; releaseWrite = null; releaseBusy(); await wait(() => !dialog());

    rows = [{ ...condition(1, 'Moderate'), diagnosedDate: null }]; await mount(); await wait(() => container.querySelector('tbody tr'));
    container.querySelector('[aria-label="Sửa bệnh Bệnh thử 1"]').click(); await wait(dialog);
    await setValue('#cc-status', 'Resolved'); await submit(); await wait(() => !dialog());
    check(requests.at(-1).body.diagnosedDate === null && requests.at(-1).body.status === 'Resolved', 'historical nullable date can be retained while updating status');

    recordId = null; rows = null; await mount(); await wait(() => container.innerText.includes('Chưa có bệnh mạn tính'));
    check(!container.querySelector('table'), 'null list renders a successful empty state');
    rows = undefined; await mount(); await wait(() => container.innerText.includes('Chưa có bệnh mạn tính'));
    check(!container.querySelector('table'), 'missing list renders a successful empty state');
    const beforeFirst = requests.length;
    await openAdd(); await setValue('#cc-name', 'Bệnh đầu tiên'); await setValue('#cc-date', today); await submit(); await wait(() => !dialog());
    check(requests.slice(beforeFirst).filter(item => item.method !== 'GET').every(item => item.method === 'POST' && item.path.endsWith('/chronic-conditions')), 'first creation uses only the existing POST without record PUT');
    await wait(() => container.querySelector('tbody')?.textContent.includes('Bệnh đầu tiên'));

    for (const status of [403, 404, 500]) {
      readStatus = status; await mount(); await wait(() => container.querySelector('[role="alert"]'));
      check(!container.innerText.includes('Chưa có bệnh mạn tính') && button('Thêm bệnh').disabled, 'read ' + status + ' stays an error with editing disabled');
      readStatus = 200; button('Thử lại').click(); await wait(() => container.querySelector('tbody'));
      check(container.innerText.includes('Bệnh đầu tiên'), 'retry recovers from read ' + status);
    }
    await mount({ profileLoading: true }); await wait(() => container.querySelector('tbody'));
    check(button('Thêm bệnh').disabled, 'profile loading guards edits');
    let retries = 0;
    await mount({ profile: null, profileError: 'Không tải được hồ sơ', onRetryProfile: () => retries++ });
    await wait(() => container.querySelector('[role="alert"]'));
    button('Thử lại thông tin bệnh nhân').click();
    check(retries === 1 && button('Thêm bệnh').disabled, 'parent profile error and retry are preserved');

    rows = [condition(1)]; holdRead = true; releaseRead = null; await mount(); await wait(() => releaseRead);
    rows = [{ ...condition(2), conditionName: 'Bệnh bệnh nhân mới' }];
    await mount({ patientId: '8', profile: { ...profile, patientId: 8 } }); await wait(() => container.innerText.includes('Bệnh bệnh nhân mới'));
    releaseRead(); await pause();
    check(!container.innerText.includes('Bệnh thử 1'), 'stale read cannot overwrite a different patient');

    await openAdd(); await setValue('#cc-name', 'Bệnh lưu muộn'); await setValue('#cc-date', today);
    holdWrite = true; releaseWrite = null; await submit(); await wait(() => releaseWrite);
    const delayedSave = releaseWrite;
    rows = [{ ...condition(3), conditionName: 'Bệnh sau chuyển trang' }];
    await mount({ patientId: '9', profile: { ...profile, patientId: 9 } });
    await wait(() => container.innerText.includes('Bệnh sau chuyển trang')); delayedSave(); await pause();
    check(!container.innerText.includes('Bệnh lưu muộn') && !container.innerText.includes('Đã thêm bệnh'), 'navigation during save cannot apply late completion to current patient');

    rows = Array.from({ length: 6 }, (_, index) => ({ ...condition(index + 1), conditionName: 'Tên bệnh dài '.repeat(25), notes: 'Ghi chú dài '.repeat(40) }));
    await mount(); await wait(() => container.querySelectorAll('tbody tr').length === 5);
    check(document.documentElement.scrollWidth <= window.innerWidth + 1, 'no page-level horizontal overflow at ' + window.innerWidth + 'px');
    const scroll = container.querySelector('.dr-conditions-table-wrap');
    check(!!scroll && (window.innerWidth >= 728 || scroll.scrollWidth > scroll.clientWidth), 'narrow table scroll stays local');
    await openAdd();
    check(dialog().getBoundingClientRect().left >= 0 && dialog().getBoundingClientRect().right <= window.innerWidth, 'dialog fits viewport');
    await close('Hủy');

    // Use the same optimized module URL as the page so Router contexts are shared.
    const detailModule = await originalFetch('/src/doctor/PatientDetailPage.tsx').then(response => response.text());
    const routerUrl = detailModule.match(/from "([^"]*react-router-dom\.js[^"]*)"/)[1];
    const { MemoryRouter, Routes, Route, useLocation } = await import(routerUrl);
    const { default: PatientDetailPage } = await import('/src/doctor/PatientDetailPage.tsx');
    let routeUrl = '';
    const LocationProbe = () => { const location = useLocation(); routeUrl = location.pathname + location.search; return null; };
    const mountDetail = async url => {
      root.render(React.createElement(MemoryRouter, { key: ++mountKey, initialEntries: [url] },
        React.createElement(React.Fragment, null, React.createElement(LocationProbe),
          React.createElement(Routes, null, React.createElement(Route, { path: '/doctor/patients/:id', element: React.createElement(PatientDetailPage) })))));
      await wait(() => container.querySelector('.dr-tabs'));
      await pause();
    };
    rows = [condition(1)]; recordId = 50;
    await mountDetail('/doctor/patients/7?tab=conditions');
    await wait(() => container.querySelector('tbody tr'));
    check(container.querySelector('.dr-tab--on').textContent === 'Bệnh mạn tính' && !button('Thêm bệnh').disabled, 'direct query-string URL mounts conditions with parent profile');
    check(document.documentElement.scrollWidth <= window.innerWidth + 1, 'patient detail keeps page overflow local at ' + window.innerWidth + 'px');
    await mountDetail(routeUrl); await wait(() => container.querySelector('tbody tr'));
    check(container.querySelector('.dr-tab--on').textContent === 'Bệnh mạn tính', 'query-string tab survives a fresh route mount');
    button('Chỉ số sinh tồn').click(); await wait(() => routeUrl.endsWith('tab=vitals'));
    await wait(() => container.querySelector('.dr-tab--on')?.textContent === 'Chỉ số sinh tồn');
    const beforeReentry = requests.filter(item => item.path.endsWith('/medical-record')).length;
    rows = [{ ...condition(2), conditionName: 'Dữ liệu mới khi trở lại' }];
    button('Bệnh mạn tính').click(); await wait(() => routeUrl.endsWith('tab=conditions'));
    await wait(() => container.innerText.includes('Dữ liệu mới khi trở lại'));
    check(requests.filter(item => item.path.endsWith('/medical-record')).length === beforeReentry + 1, 'switching from vitals refetches conditions on tab remount');
    await openAdd(); await setValue('#cc-name', 'Bệnh dùng trong hồ sơ'); await setValue('#cc-date', today);
    await submit(); await wait(() => !dialog());
    button('Hồ sơ y tế').click(); await wait(() => routeUrl.endsWith('tab=record'));
    await wait(() => container.innerText.includes('Bệnh dùng trong hồ sơ'));
    check(!container.querySelector('[aria-label^="Sửa bệnh "]') && !button('Thêm bệnh'), 'saved conditions appear read-only when returning to medical record');
    check(!errors.length, 'no browser runtime errors');
    return { checks, errors, writes: requests.filter(item => item.method !== 'GET').length, apiRequests: requests.length };
  } finally {
    root.unmount(); container.remove(); window.fetch = originalFetch;
    window.removeEventListener('error', onError);
    if (originalRoot) originalRoot.style.display = '';
  }
}
