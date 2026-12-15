/* eslint-disable no-unused-expressions -- This function is executed by the browser harness. */
// Run this async function on an owned Vite preview tab. API calls are intercepted.
async () => {
  const { default: React } = await import('/node_modules/.vite/deps/react.js');
  const { default: ReactDOM } = await import('/node_modules/.vite/deps/react-dom_client.js');
  const { default: MedicalRecordTab } = await import('/src/doctor/MedicalRecordTab.tsx');
  const originalFetch = window.fetch.bind(window);
  const originalOpen = window.open;
  const originalRoot = document.getElementById('root');
  if (originalRoot) originalRoot.style.display = 'none';
  const container = document.createElement('div');
  container.style.padding = '20px';
  container.className = 'dr-page';
  document.body.append(container);
  const root = ReactDOM.createRoot(container);
  const checks = [], requests = [], errors = [];
  window.addEventListener('error', event => errors.push(event.message));
  const wait = async predicate => {
    for (let i = 0; i < 100; i++) {
      if (predicate()) return;
      await new Promise(resolve => setTimeout(resolve, 40));
    }
    throw new Error('Timed out: ' + predicate.toString());
  };
  const check = (value, label) => { if (!value) throw new Error(label); checks.push(label); };
  const profile = { patientId: 7, patientCode: 'TEST-RECORD-7', fullName: 'Nguyễn Văn An',
    phone: '0900000101', cccd: '012345678901', dateOfBirth: '1952-03-12', gender: 'Male', address: 'Hà Nội',
    responsibleDoctorName: 'Responsible Doctor', emergencyContact: 'Nguyễn Thị Hà', healthBackground: 'Saved patient background' };
  const visit = { appointmentId: 42, doctorId: 2, doctorName: 'Examining Doctor', specialty: 'Tim mạch',
    scheduledStart: '2026-12-14T09:30:00', checkInTime: '2026-12-14T09:15:00', reason: 'Saved visit reason',
    symptoms: 'Saved disease course', findings: 'Saved clinical findings', diagnosis: 'Saved diagnosis',
    conclusion: 'Saved treatment', advice: 'Saved patient advice', suggestedReexamDate: '2026-12-28' };
  let record = { medicalRecordId: 50, patientId: 7, allergies: 'Penicillin', pastDiagnoses: 'Previous diagnosis',
    chronicConditions: ['Mild', 'Moderate', 'Severe'].map((severity, index) => ({ conditionId: index + 1,
      medicalRecordId: 50, conditionName: 'Legacy ' + severity.toLowerCase(), diagnosedDate: '2020-01-01',
      severity, notes: '', status: 'Active' })), appointments: [{ appointmentId: 99, scheduledStart: '2026-12-20T10:00:00', status: 'Booked', doctorName: 'Future doctor' }], latestCompletedVisit: visit };
  let vitals = { patientId: 7, heartRate: 78, spo2: 97, measuredAt: '2026-12-14T08:25:00' };
  let conditionWrite;
  let recordStatus = 200, pdfStatus = 200, held = null, releaseOld;
  window.fetch = async (input, init) => {
    const url = new URL(typeof input === 'string' ? input : input.url, location.origin);
    if (!url.pathname.startsWith('/api/v1/')) return originalFetch(input, init);
    requests.push({ path: url.pathname, method: init?.method || 'GET' });
    if (url.pathname.endsWith('/medical-record.pdf')) {
      return pdfStatus === 200 ? new Response('%PDF-test', { headers: { 'Content-Type': 'application/pdf' } })
        : Response.json({ success: false, code: 'FORBIDDEN' }, { status: pdfStatus });
    }
    if (url.pathname === '/api/v1/chronic-conditions/2' && init?.method === 'PUT') {
      conditionWrite = JSON.parse(init.body);
      const updated = { ...record.chronicConditions[1], ...conditionWrite };
      record = { ...record, chronicConditions: record.chronicConditions.map(item => item.conditionId === 2 ? updated : item) };
      return Response.json({ success: true, payload: updated });
    }
    if (url.pathname.endsWith('/vitals/latest')) return Response.json({ success: true, payload: vitals });
    if (url.pathname.endsWith('/medical-record')) {
      if (held === url.pathname) {
        held = null;
        return new Promise(resolve => { releaseOld = () => resolve(Response.json({ success: true, payload: { ...record, latestCompletedVisit: { ...visit, symptoms: 'STALE PATIENT NOTE' } } })); });
      }
      if (recordStatus !== 200) return Response.json({ success: false, code: 'FORBIDDEN' }, { status: recordStatus });
      if (init?.method === 'PUT') record = { ...record, ...JSON.parse(init.body) };
      return Response.json({ success: true, payload: record });
    }
    return Response.json({ success: false, code: 'NOT_FOUND' }, { status: 404 });
  };
  const mount = (id, key = id) => root.render(React.createElement(MedicalRecordTab,
    { key, patientId: String(id), profile: { ...profile, patientId: id }, profileLoading: false, profileError: '', onRetryProfile: () => {} }));

  mount(7);
  await wait(() => container.innerText.includes('Saved disease course'));
  for (const value of ['Tim mạch', 'Saved visit reason', 'Saved clinical findings', 'Saved diagnosis', 'Saved treatment', 'Saved patient advice', '28/12/2026', 'Responsible Doctor', 'Examining Doctor'])
    check(container.innerText.includes(value), 'renders ' + value);
  check(!container.innerText.includes('Future doctor'), 'does not use future booking metadata');
  check(container.querySelector('.dr-record-arrival').innerText.includes('09 giờ 15 phút'), 'uses actual check-in time');

  const adminCell = label => [...container.querySelectorAll('.dr-record-admin > div')]
    .find(cell => cell.querySelector('dt')?.textContent === label);
  const cccd = adminCell('CCCD');
  check(cccd.querySelector('dd').textContent === '012345678901', 'shows patient CCCD');
  check(!cccd.querySelector('input, textarea, select'), 'CCCD is read-only');
  check(Math.abs(cccd.getBoundingClientRect().x - adminCell('Giới tính').getBoundingClientRect().x) < 1,
    'CCCD shares the gender column');
  check(Math.abs(cccd.getBoundingClientRect().y - adminCell('Số điện thoại').getBoundingClientRect().y) < 1,
    'CCCD shares the phone row');
  check(adminCell('Địa chỉ').getBoundingClientRect().right < cccd.getBoundingClientRect().left,
    'CCCD is right of the address');
  for (const label of ['Nhẹ', 'Vừa', 'Nặng'])
    check(container.innerText.includes('Mức độ: ' + label), 'Vietnamese severity: ' + label);
  check(!container.querySelector('.dr-record-conditions').innerText.includes('Mức độ: Moderate'), 'no raw severity code in the label');
  container.querySelector('[aria-label="Sửa bệnh Legacy moderate"]').click();
  await wait(() => container.querySelector('#cc-severity'));
  const severitySelect = container.querySelector('#cc-severity');
  check(severitySelect.selectedOptions[0].textContent === 'Vừa', 'edit form translates the stored severity');
  container.querySelector('dialog[open] form').requestSubmit();
  await wait(() => !container.querySelector('dialog[open]'));
  check(conditionWrite.severity === 'Moderate', 'editing other condition fields preserves the stored code');

  const findButton = text => [...container.querySelectorAll('button')].find(button => button.textContent.includes(text));
  let fakeTab = { opener: {}, location: { href: '' }, closedByTest: false, close() { this.closedByTest = true; } };
  window.open = () => fakeTab;
  findButton('Xem / In PDF').click();
  await wait(() => fakeTab.location.href.startsWith('blob:'));
  check(fakeTab.opener === null, 'opens PDF without an opener');
  check(!container.querySelector('dialog[open]'), 'does not mount a PDF dialog');
  pdfStatus = 403;
  fakeTab = { opener: {}, location: { href: '' }, closedByTest: false, close() { this.closedByTest = true; } };
  await wait(() => !findButton('Xem / In PDF').disabled);
  findButton('Xem / In PDF').click();
  await wait(() => fakeTab.closedByTest);
  check(!!container.querySelector('header [role="alert"]'), 'shows PDF permission error and closes blank tab');
  pdfStatus = 200;

  findButton('Cập nhật hồ sơ').click();
  await wait(() => container.querySelector('dialog[open]'));
  const textarea = container.querySelector('#mr-allergies');
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(textarea, 'Ampicillin');
  textarea.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise(resolve => setTimeout(resolve, 80));
  container.querySelector('dialog[open] form').requestSubmit();
  await wait(() => !container.querySelector('dialog[open]'));
  check(container.innerText.includes('Ampicillin'), 'saves edited history');
  check(container.innerText.includes('Saved disease course'), 'history save retains selected visit');

  record = { ...record, latestCompletedVisit: null };
  vitals = { patientId: 7, spo2: 95.5, measuredAt: '2026-12-13T19:45:00' };
  profile.cccd = null;
  mount(7, 'empty');
  await wait(() => container.innerText.includes('Chưa có lần khám hoàn tất.'));
  check(!container.innerText.includes('Examining Doctor'), 'no fabricated examining doctor without completed visit');
  check(adminCell('CCCD').querySelector('dd').textContent === 'Chưa ghi nhận', 'missing CCCD is explicit');
  await wait(() => container.innerText.includes('95,5'));
  check([...container.querySelectorAll('.dr-record-vital-value strong')].map(e => e.textContent).join(',') === '—,95,5', 'partial measurement does not borrow a missing heart rate');

  recordStatus = 403;
  mount(7, 'failed');
  await wait(() => container.querySelector('[role="alert"]'));
  check(!container.innerText.includes('Chưa có lần khám hoàn tất.'), 'request failure remains distinct from absent visit');
  recordStatus = 200;

  record = { ...record, latestCompletedVisit: visit };
  held = '/api/v1/patients/7/medical-record';
  mount(7, 'old-patient');
  await wait(() => releaseOld);
  mount(8);
  await wait(() => container.innerText.includes('Saved disease course'));
  releaseOld();
  await new Promise(resolve => setTimeout(resolve, 150));
  check(!container.innerText.includes('STALE PATIENT NOTE'), 'late previous-patient result cannot overwrite current record');

  mount(7, 'final');
  await wait(() => container.innerText.includes('Saved disease course'));
  window.open = originalOpen;
  window.__medicalRecordCleanup = () => { root.unmount(); container.remove(); window.fetch = originalFetch; if (originalRoot) originalRoot.style.display = ''; };
  return { checks, errors, writes: requests.filter(request => request.method !== 'GET'), apiRequests: requests.length };
}
