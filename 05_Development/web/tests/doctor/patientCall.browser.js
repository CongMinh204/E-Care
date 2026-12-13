/* eslint-disable no-unused-expressions -- Run in the browser harness with an isolated test context. */
async (page) => {
  const base = 'http://127.0.0.1:5177/doctor/patients'
  const button = name => page.getByRole('button', { name, exact: true })
  const voice = page.getByRole('button', { name: /^Gọi qua E-Care/ })
  const sim = page.getByRole('button', { name: /^Gọi qua SIM/ })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.setDefaultTimeout(5000)
  let calls = 0
  const patient = { patientId: 7, patientCode: 'TEST07', fullName: 'Test Patient', phone: '090 000 0000', activeConditions: [] }
  await page.addInitScript(() => {
    localStorage.setItem('ecare.token', 'test')
    navigator.mediaDevices.getUserMedia = async () => {
      if (window.denyMic) throw Error('Microphone blocked')
      return new MediaStream()
    }
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject() } })
  })
  await page.route('**/api/v1/**', async route => {
    const path = new URL(route.request().url()).pathname
    let payload = {}
    if (path === '/api/v1/auth/me') payload = { userId: 3, role: 'DOCTOR', fullName: 'Test Doctor' }
    if (path === '/api/v1/notifications') payload = { items: [], unreadCount: 0 }
    if (path === '/api/v1/doctor/patients') payload = [patient]
    if (path === '/api/v1/doctor/patients/7/calls') {
      calls++
      payload = { token: 'test', userId: 'doctor', to: 'recipient' }
    }
    await route.fulfill({ json: { success: true, payload } })
  })
  await page.route(/\/stringee(\.js|[-.])/, route => route.fulfill({
    contentType: 'text/javascript',
    body: `
      export class StringeeClient {
        on(name, fn) { this[name + 'Handler'] = fn }
        connect() { this.authenHandler({ r: 0, userId: 'doctor' }) }
        disconnect() { this.disconnectHandler() }
      }
      export class StringeeCall {
        on(name, fn) { this[name] = fn }
        makeCall(cb) { window.testCall = this; this.addlocalstream(new MediaStream()); cb({ r: 0 }); this.signalingstate({ code: 2 }) }
        hangup(cb) { window.stopped = true; cb?.() }
        onRemove() { window.removed = true }
        mute(value) { window.muted = value }
      }
      export default { StringeeClient, StringeeCall }
    `,
  }))
  await page.goto(base)
  await button('Gọi điện').click()
  await sim.click()
  await page.getByText('0900000000', { exact: true }).waitFor()
  await page.locator('dialog svg').getByText('Mã QR gọi qua SIM').waitFor({ state: 'attached' })
  await button('Sao chép').click()
  await page.getByText(/Hãy chọn và sao chép/).waitFor()
  await button('Quay lại').click()
  await page.evaluate(() => { window.denyMic = true })
  await voice.click()
  await page.getByText(/Không mở được micrô/).waitFor()
  if (calls) throw Error('Unexpected call request')
  await page.evaluate(() => { window.denyMic = false })
  await voice.click()
  await page.getByText('Đang đổ chuông…').waitFor()
  await page.evaluate(() => window.testCall.signalingstate({ code: 3 }))
  await button('Tắt mic').click()
  if (!await page.evaluate(() => window.muted)) throw Error('Mute failed')
  await button('Kết thúc cuộc gọi').click()
  await page.evaluate(() => window.testCall.signalingstate({ code: 6 }))
  if (!await page.evaluate(() => window.stopped && window.removed) || calls !== 1) throw Error('Call cleanup failed')
  await button('Đã liên hệ').click()
  await button('Gọi điện').click()
  await button('Ghi kết quả').click()
  if (await button('Đã liên hệ').getAttribute('aria-pressed') !== 'true') throw Error('Missing session result')
  await button('Quay lại').click()
  patient.phone = null
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await page.locator('dialog').waitFor({ state: 'detached' })
  await button('Gọi điện').click()
  if (!await sim.isDisabled() || await voice.isDisabled()) throw Error('Missing number should disable SIM only')
  await voice.click()
  await page.getByText('Đang đổ chuông…').waitFor()
  await page.evaluate(() => window.testCall.signalingstate({ code: 5 }))
  await page.getByText(/đang bận hoặc đã từ chối/).waitFor()
  if (errors.length) throw Error(errors.join(', '))
}
