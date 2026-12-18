import type { Tema } from '@/lib/tema';

export type Resumen = {
  registrados: number;
  elegibles: number;
  ganadores: number;
  entregados: number;
  pendientes: number;
  ausentes: number;
  sorteos: number;
  duplicados: number;
  porEstablecimiento: { nombre: string; total: number }[];
  porDepartamento: { nombre: string; total: number }[];
};

export type Ganador = {
  id: number;
  numero: number;
  estado: string;
  created_at: string;
  total_elegibles: number;
  nombres: string;
  apellidos: string;
  codigo_colaborador: string | null;
  establecimiento: string | null;
  departamento: string | null;
};

export type DatosEvento = {
  evento: {
    id: number;
    nombre: string;
    fecha: string | null;
    ubicacion: string;
    slug: string;
    pantalla_token: string;
    estado: string;
    modo_registro: 'libre' | 'validado';
    es_demo: boolean;
    tema: Tema;
    logo_media_id: number | null;
    fondo_media_id: number | null;
    musica_media_id: number | null;
    pantalla_sorteo_id: number | null;
    pantalla_actividad_id: number | null;
    pantalla_vista: 'votacion' | 'resultados' | null;
  };
  urls: { registro: string; votacion: string; pantalla: string; esLocal: boolean };
  resumen: Resumen;
  enPantalla: Ganador | null;
  ultimo: Ganador | null;
};
