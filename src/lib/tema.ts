import { z } from 'zod';

const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Color inválido (use #RRGGBB)');

export const TemaSchema = z.object({
  colorPrimario: color,
  colorFondo: color,
  colorAcento: color,
  colorDetalle: color,
  decoracion: z.enum(['navidad', 'elegante', 'ninguna']),
  tituloGanador: z.string().max(60),
  mensajeGanador: z.string().max(120),
  tituloConfirmacion: z.string().max(60),
  mensajeConfirmacion: z.string().max(240),
  mensajeEspera: z.string().max(120),
  sonido: z.boolean(),
  musica: z.boolean(),
  volumen: z.number().min(0).max(1),
  mostrarDepartamento: z.boolean(),
  duracionAnimacion: z.number().min(3).max(12),
});
export type Tema = z.infer<typeof TemaSchema>;

export const TEMA_NAVIDAD: Tema = {
  colorPrimario: '#0F6B52',
  colorFondo: '#04261E',
  colorAcento: '#D4AF37',
  colorDetalle: '#B3202A',
  decoracion: 'navidad',
  tituloGanador: '¡TENEMOS UN GANADOR!',
  mensajeGanador: '¡Felicidades! Pasa a escoger tu regalo.',
  tituloConfirmacion: '¡Ya estás participando!',
  mensajeConfirmacion:
    'Tu registro se ha realizado correctamente. Prepárate para vivir un momento lleno de sorpresas y alegría.',
  mensajeEspera: '¡Prepárense para el gran sorteo!',
  sonido: true,
  musica: false,
  volumen: 0.7,
  mostrarDepartamento: false,
  duracionAnimacion: 5,
};

export const TEMAS_PREDEFINIDOS: Record<string, { nombre: string; tema: Partial<Tema> }> = {
  navidad: { nombre: 'Navidad (esmeralda y dorado)', tema: TEMA_NAVIDAD },
  corporativo: {
    nombre: 'Corporativo (azul noche y dorado)',
    tema: { colorPrimario: '#1E3A5F', colorFondo: '#0B1626', colorAcento: '#D4AF37', colorDetalle: '#C0392B', decoracion: 'elegante' },
  },
  aniversario: {
    nombre: 'Aniversario (vino y champán)',
    tema: { colorPrimario: '#6B1F35', colorFondo: '#2A0B14', colorAcento: '#E8C77B', colorDetalle: '#F4E3B5', decoracion: 'elegante' },
  },
  selva: {
    nombre: 'Petén (selva y jade)',
    tema: { colorPrimario: '#2F6B3A', colorFondo: '#0D2412', colorAcento: '#E0B84F', colorDetalle: '#3FA7A0', decoracion: 'elegante' },
  },
};

export function temaCompleto(t: unknown): Tema {
  const r = TemaSchema.partial().safeParse(t ?? {});
  return { ...TEMA_NAVIDAD, ...(r.success ? r.data : {}) };
}
