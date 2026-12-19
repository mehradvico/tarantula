export interface LivePage {
  path: string
  users: number
}

export interface LiveSnapshot {
  onlineUsers: number
  signedInUsers: number
  windowSeconds: number
  topPages: LivePage[]
  at: string
}

export type LiveStatus = 'connecting' | 'live' | 'error'

const SAMPLES = 60
const SNAPSHOT_TIMEOUT_MS = 12_000

/**
 * One shared live connection for the whole console. The browser talks to the console's own server
 * (/api/live/stream), which adds the secret read key and forwards the event stream.
 */
export function useLive() {
  const snapshot = useState<LiveSnapshot | null>('live-snapshot', () => null)
  const status = useState<LiveStatus>('live-status', () => 'connecting')
  const message = useState<string>('live-message', () => '')
  const history = useState<number[]>('live-history', () => [])

  const windowSeconds = useState<number>('live-window', () => 300)

  let source: EventSource | null = null
  let deadline: ReturnType<typeof setTimeout> | undefined

  function unavailable() {
    status.value = 'error'
    snapshot.value = null
    message.value = 'در حال حاضر داده‌ای از پایش زنده دریافت نمی‌شود.'
  }

  function expectSnapshot() {
    clearTimeout(deadline)
    deadline = setTimeout(unavailable, SNAPSHOT_TIMEOUT_MS)
  }

  function close() {
    clearTimeout(deadline)
    source?.close()
    source = null
  }

  function connect() {
    close()
    status.value = 'connecting'
    message.value = ''
    snapshot.value = null
    history.value = []

    source = new EventSource(`/api/live/stream?window=${windowSeconds.value}`)
    expectSnapshot()
    source.addEventListener('snapshot', (e) => {
      const data = JSON.parse((e as MessageEvent<string>).data) as LiveSnapshot
      snapshot.value = data
      status.value = 'live'
      message.value = ''
      history.value = [...history.value, data.onlineUsers].slice(-SAMPLES)
      expectSnapshot()
    })
    const connection = source
    source.addEventListener('error', (e) => {
      clearTimeout(deadline)
      unavailable()
      if ((e as MessageEvent<string>).data) {
        message.value = 'API نتوانست گزارش پایش زنده را بخواند.'
        close()
      } else {
        function accessLost() {
          if (source !== connection || status.value === 'live') return
          close()
          history.value = []
          message.value = 'bi_access_denied'
          status.value = 'error'
        }
        void $fetch<{ role: string }>('/api/bi/context')
          .then(principal => { if (principal.role !== 'owner') accessLost() })
          .catch(reason => {
            if ([401, 403].includes(reason?.statusCode ?? 0)) accessLost()
          })
        // The connection dropped; EventSource retries by itself.
        status.value = 'connecting'
      }
    })
  }

  return { windowSeconds, snapshot, status, message, history, connect, close }
}
