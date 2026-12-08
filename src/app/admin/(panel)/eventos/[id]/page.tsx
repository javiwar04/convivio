import PanelEvento from './PanelEvento';

export default async function Pagina({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PanelEvento id={Number(id)} />;
}
