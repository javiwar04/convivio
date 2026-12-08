import Pantalla from './Pantalla';

export const metadata = { title: 'Pantalla del sorteo' };

export default async function Pagina({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <Pantalla token={token} />;
}
