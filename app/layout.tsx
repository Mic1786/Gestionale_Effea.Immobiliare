import type { Metadata } from 'next';
export const metadata: Metadata = {title:'Effea Immobiliare',description:'Gestione investimenti, workspace e clienti',icons:{icon:'/assets/effea-icon.svg'}};
export default function Layout({children}:{children:React.ReactNode}) {return <html lang="it"><body>{children}</body></html>}
