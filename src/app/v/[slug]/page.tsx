import Votar from './Votar';

export const metadata = { title: 'Votación · Convivio' };

export default async function Pagina({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <Votar slug={slug} />;
}
