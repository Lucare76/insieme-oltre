import Link from 'next/link';
import NumberArchive from '../NumberArchive';
export default function ArchivePage() {
 return <main><div style={{maxWidth:1000,margin:'24px auto 0',padding:'0 22px'}}><Link href="/numeri-solidali">← Numeri solidali</Link></div><NumberArchive /></main>;
}
