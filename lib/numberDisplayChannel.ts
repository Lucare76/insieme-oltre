export type NumberChoice = {
  id: string;
  campaign: 'panettone' | 'cesta';
  number: number;
};

const CHANNEL = 'insieme-oltre-numeri-scelti';
const STORAGE_KEY = 'insieme-oltre-ultima-scelta';
const topicFor = (campaign: NumberChoice['campaign']) => `insieme-oltre-display-${campaign}`;

// A selection is only a visual announcement, not a reservation or payment.
export async function publishNumberChoice(campaign: NumberChoice['campaign'], number: number): Promise<boolean> {
  const choice: NumberChoice = { id: crypto.randomUUID(), campaign, number };
  try {
    const channel = new BroadcastChannel(CHANNEL);
    channel.postMessage(choice);
    window.setTimeout(() => channel.close(), 1000);
  } catch { /* localStorage below provides a second local delivery path. */ }
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(choice)); } catch { /* Remote delivery may still work. */ }
  let token = '';
  try { token = JSON.parse(localStorage.getItem('insieme_oltre_admin_session') || 'null')?.access_token || ''; } catch { /* Report failure to the operator. */ }
  if (!token) return false;
  try {
    const response = await fetch('/api/numeri-solidali/annuncio', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(choice), signal: AbortSignal.timeout(10000),
    });
    return response.ok;
  } catch { return false; }
}

export function subscribeToNumberChoices(campaign: NumberChoice['campaign'], onChoice: (number: number) => void) {
  const received = new Set<string>();
  const receive = (data: unknown) => {
    if (!data || typeof data !== 'object') return;
    const choice = data as Partial<NumberChoice>;
    if (choice.campaign !== campaign || typeof choice.id !== 'string' || !Number.isInteger(choice.number) || Number(choice.number) < 1 || Number(choice.number) > 90 || received.has(choice.id)) return;
    received.add(choice.id);
    if (received.size > 200) received.delete(received.values().next().value!);
    onChoice(Number(choice.number));
  };
  let channel: BroadcastChannel | null = null;
  try { channel = new BroadcastChannel(CHANNEL); channel.onmessage = event => receive(event.data); } catch { /* storage events remain available */ }
  const onStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY || !event.newValue) return;
    try { receive(JSON.parse(event.newValue)); } catch { /* Ignore malformed messages. */ }
  };
  window.addEventListener('storage', onStorage);

  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const topic = `realtime:${topicFor(campaign)}`;
  let socket: WebSocket | null = null;
  let heartbeat: number | undefined;
  let retry: number | undefined;
  let attempts = 0;
  let closed = false;
  let ref = 1;
  const connect = () => {
    if (closed || !baseUrl || !anonKey) return;
    try {
      const url = new URL('/realtime/v1/websocket', baseUrl);
      url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
      url.searchParams.set('apikey', anonKey);
      url.searchParams.set('vsn', '1.0.0');
      const current = new WebSocket(url.toString());
      socket = current;
      current.onopen = () => {
        current.send(JSON.stringify({ topic, event: 'phx_join', ref: '1', join_ref: '1', payload: { config: { broadcast: { ack: false, self: false }, presence: { enabled: false }, postgres_changes: [], private: true }, access_token: anonKey } }));
        heartbeat = window.setInterval(() => { if (current.readyState === WebSocket.OPEN) current.send(JSON.stringify({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: String(++ref) })); }, 20000);
      };
      current.onmessage = (event) => {
        try {
          const message = JSON.parse(String(event.data));
          if (message.topic === topic && message.event === 'phx_reply' && message.ref === '1') {
            if (message.payload?.status === 'ok') attempts = 0;
            else current.close();
          } else if (message.topic === topic && message.event === 'broadcast' && message.payload?.event === 'scelta') receive(message.payload.payload);
          else if (message.topic === topic && (message.event === 'phx_error' || message.event === 'phx_close')) current.close();
        } catch { /* Ignore malformed frames. */ }
      };
      current.onerror = () => current.close();
      current.onclose = () => {
        window.clearInterval(heartbeat);
        if (!closed) retry = window.setTimeout(connect, Math.min(30000, 1000 * 2 ** Math.min(attempts++, 5)));
      };
    } catch { if (!closed) retry = window.setTimeout(connect, 10000); }
  };
  connect();
  return () => { closed = true; window.clearInterval(heartbeat); window.clearTimeout(retry); socket?.close(); channel?.close(); window.removeEventListener('storage', onStorage); };
}
