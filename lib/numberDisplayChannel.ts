export type NumberChoice = {
  id: string;
  campaign: 'panettone' | 'cesta';
  number: number;
};

const CHANNEL = 'insieme-oltre-numeri-scelti';
const STORAGE_KEY = 'insieme-oltre-ultima-scelta';

export function publishNumberChoice(campaign: NumberChoice['campaign'], number: number) {
  const choice: NumberChoice = { id: crypto.randomUUID(), campaign, number };
  try {
    const channel = new BroadcastChannel(CHANNEL);
    channel.postMessage(choice);
    // Keep the sender open long enough for other windows to receive the message.
    window.setTimeout(() => channel.close(), 1000);
  } catch { /* localStorage below provides a second delivery path. */ }
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(choice)); } catch { /* The display can still receive BroadcastChannel messages. */ }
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
  return () => { channel?.close(); window.removeEventListener('storage', onStorage); };
}
