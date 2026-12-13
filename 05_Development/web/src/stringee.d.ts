declare module 'stringee' {
  export class StringeeClient {
    constructor(servers: string[])
    on(event: 'authen', handler: (result: { r: number; userId: string }) => void): void
    on(event: 'disconnect' | 'requestnewtoken', handler: () => void): void
    connect(token: string): void
    disconnect(): void
  }

  export class StringeeCall {
    constructor(client: StringeeClient, from: string, to: string, video: boolean)
    on(event: 'signalingstate', handler: (state: { code: number }) => void): void
    on(event: 'addremotestream' | 'addlocalstream', handler: (stream: MediaStream) => void): void
    on(event: 'error', handler: () => void): void
    makeCall(handler: (result: { r: number }) => void): void
    hangup(callback?: () => void): void
    onRemove(): void
    ended: boolean
    mute(muted: boolean): void
  }
}
