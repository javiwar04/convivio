import Registro from './Registro';

export const metadata = { title: 'Registro · Rifa del convivio' };

export default async function Pagina({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <Registro slug={slug} />;
}
