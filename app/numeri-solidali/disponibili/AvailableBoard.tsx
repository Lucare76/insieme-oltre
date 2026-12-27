'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  cardPrize, contributionOffer, drawingRule, validContributionPricing,
  type NumberCampaign,
} from '../../../lib/numberCampaign';
import styles from './AvailableBoard.module.css';

const PUBLIC_LINK = 'https://www.insiemeoltreischia.it/numeri-solidali/disponibili';
const REFRESH_MS = 15_000;
type Snapshot = { assigned: number[]; campaign: NumberCampaign };
type Status = 'loading' | 'ready' | 'error';

export default function AvailableBoard() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [status, setStatus] = useState<Status>('loading');
  const [updatedAt, setUpdatedAt] = useState('');
  const [shareMessage, setShareMessage] = useState('');
  const inflight = useRef<AbortController | null>(null);

  const refresh = useCallback(async () => {
    inflight.current?.abort();
    const controller = new AbortController();
    inflight.current = controller;
    try {
      const response = await fetch('/api/numeri-solidali?campaign=cesta', {
        cache: 'no-store', signal: controller.signal,
      });
      if (!response.ok) throw new Error('Dati non disponibili');
      const data: unknown = await response.json();
      if (!data || typeof data !== 'object') throw new Error('Dati non validi');
      const result = data as Partial<Snapshot>;
      if (!Array.isArray(result.assigned)
        || result.assigned.length > 90
        || result.assigned.some(n => !Number.isInteger(n) || n < 1 || n > 90)
        || new Set(result.assigned).size !== result.assigned.length
        || !result.campaign || result.campaign.id !== 'cesta'
        || !['active', 'archived'].includes(result.campaign.status)) {
        throw new Error('Disponibilità non verificabile');
      }
      if (!controller.signal.aborted) {
        setSnapshot({ assigned: result.assigned, campaign: result.campaign });
        setUpdatedAt(new Intl.DateTimeFormat('it-IT', {
          timeZone: 'Europe/Rome', hour: '2-digit', minute: '2-digit', second: '2-digit',
        }).format(new Date()));
        setStatus('ready');
      }
    } catch {
      if (!controller.signal.aborted) setStatus('error');
    }
  }, []);

  useEffect(() => {
    void refresh();
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh();
    }, REFRESH_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
      inflight.current?.abort();
    };
  }, [refresh]);

  const live = status === 'ready' && snapshot?.campaign.status === 'active';
  const unavailable = live ? new Set(snapshot.assigned) : new Set<number>();
  const free = live
    ? Array.from({ length: 90 }, (_, i) => i + 1).filter(n => !unavailable.has(n))
    : [];
  const price = snapshot && validContributionPricing(snapshot.campaign)
    ? contributionOffer(snapshot.campaign) : '';
  const shareUrl = 'https://wa.me/?text=' + encodeURIComponent(
    '🎁 Numeri Solidali di Insieme Oltre! Scopri i numeri ancora disponibili e partecipa: ' + PUBLIC_LINK
  );

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(PUBLIC_LINK);
      setShareMessage('Link copiato! Puoi incollarlo dove vuoi.');
    } catch {
      setShareMessage('Copia questo indirizzo: ' + PUBLIC_LINK);
    }
  }

  return <main className={styles.page}>
    <div className={styles.glow} aria-hidden="true" />
    <div className={styles.inner}>
      <nav className={styles.nav} aria-label="Navigazione">
        <Link href="/" className={styles.brand}>INSIEME <strong>OLTRE</strong> <span>ODV</span></Link>
        <Link className={styles.back} href="/numeri-solidali">Scegli i tuoi numeri <span aria-hidden="true">↗</span></Link>
      </nav>

      <header className={styles.hero}>
        <p className={styles.kicker}>🎁 NUMERI SOLIDALI · ISCHIA</p>
        <h1>I numeri ancora <em>disponibili.</em></h1>
        <p className={styles.subtitle}>Un piccolo gesto, un sorriso in più. Scegli il tuo numero e sostieni le attività di Insieme Oltre.</p>
        <div className={styles.heroRow}>
          <div className={styles.counter}>
            <strong>{live ? free.length : '—'}</strong>
            <span>NUMERI LIBERI <small>SU 90</small></span>
          </div>
          <div className={styles.prize}>
            <span>IL PREMIO</span>
            <strong>{snapshot?.campaign.prize || cardPrize}</strong>
            {price && <small>{price}</small>}
          </div>
        </div>
      </header>

      <section className={styles.board} aria-labelledby="numbers-title">
        <div className={styles.boardHead}>
          <div>
            <h2 id="numbers-title">Scegli tra questi numeri</h2>
            <p>Vedi esclusivamente i numeri ancora liberi, senza nomi o dati degli acquirenti.</p>
          </div>
          <div className={styles.update}>
            <span className={status === 'ready' ? styles.online : styles.offline} aria-hidden="true" />
            <span>{status === 'loading' ? 'Verifica disponibilità…' : status === 'error' ? 'Connessione non disponibile' : 'Aggiornato alle ' + updatedAt}</span>
            <button type="button" onClick={() => void refresh()}>Aggiorna ↻</button>
          </div>
        </div>
        {status === 'error' ? (
          <div className={styles.empty} role="status">La disponibilità non è verificabile in questo momento. Riprova aggiornando la pagina.</div>
        ) : status === 'loading' ? (
          <div className={styles.empty} role="status">Sto controllando quali numeri sono ancora liberi…</div>
        ) : !live ? (
          <div className={styles.empty} role="status">Questa iniziativa è conclusa. Grazie per aver partecipato! 💚</div>
        ) : free.length === 0 ? (
          <div className={styles.empty} role="status">Tutti i 90 numeri sono stati assegnati. Grazie di cuore! 💚</div>
        ) : (
          <ul className={styles.numbers} aria-label="Elenco dei numeri liberi">
            {free.map(n => <li key={n} className={styles.number}>{String(n).padStart(2, '0')}</li>)}
          </ul>
        )}
        <p className={styles.disclaimer}>
          Disponibilità aggiornata automaticamente ogni 15 secondi. I numeri non vengono prenotati da questa pagina: l'assegnazione è confermata dall'associazione dopo il pagamento.
        </p>
      </section>

      <section className={styles.actions} aria-label="Partecipa e condividi">
        <div>
          <h2>Hai trovato il tuo numero fortunato? 🍀</h2>
          <p>Apri il tabellone per scegliere i numeri e inviare la tua richiesta.</p>
          {snapshot?.campaign && <p className={styles.drawing}>{drawingRule(snapshot.campaign.draw_on, snapshot.campaign.draw_method)}</p>}
        </div>
        <Link className={styles.cta} href="/numeri-solidali">Scegli i tuoi numeri <span aria-hidden="true">→</span></Link>
        <div className={styles.sharing}>
          <a href={shareUrl} target="_blank" rel="noopener noreferrer" className={styles.whatsapp}>Condividi su WhatsApp</a>
          <button type="button" onClick={() => void copyLink()} className={styles.copy}>Copia link</button>
        </div>
        {shareMessage && <p className={styles.feedback} role="status">{shareMessage}</p>}
      </section>
      <footer className={styles.footer}>Insieme Oltre ODV · L'inclusione comincia da un piccolo gesto. 💚</footer>
    </div>
  </main>;
}
