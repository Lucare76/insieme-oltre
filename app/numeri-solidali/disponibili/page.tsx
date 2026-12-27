import type { Metadata } from 'next';
import AvailableBoard from './AvailableBoard';

export const metadata: Metadata = {
  title: 'Numeri ancora disponibili | Insieme Oltre ODV',
  description: 'Scopri i numeri ancora liberi per i Numeri Solidali di Insieme Oltre: card Decò da 25 € più scatola di prodotti natalizi. Disponibilità aggiornata.',
  alternates: { canonical: 'https://www.insiemeoltreischia.it/numeri-solidali/disponibili' },
  openGraph: {
    title: 'Numeri Solidali: quali numeri sono ancora disponibili?',
    description: 'Guarda i numeri liberi in tempo reale e sostieni Insieme Oltre ODV. Premio: card Decò da 25 € e scatola di prodotti natalizi.',
    url: 'https://www.insiemeoltreischia.it/numeri-solidali/disponibili',
    type: 'website',
  },
};

export default function AvailableNumbersPage() {
  return <AvailableBoard />;
}
