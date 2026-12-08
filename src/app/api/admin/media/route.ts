import { ApiError, rutaAdmin } from '@/lib/api';
import { q1 } from '@/lib/db';

const TIPOS: Record<string, { mime: RegExp; max: number }> = {
  imagen: { mime: /^image\/(png|jpeg|webp|gif|svg\+xml)$/, max: 6 * 1024 * 1024 },
  audio: { mime: /^audio\/(mpeg|mp3|ogg|wav|x-wav|webm|aac|mp4|x-m4a)$/, max: 15 * 1024 * 1024 },
};

/** Sube un logo, fondo o música. Se guarda en la base de datos (no depende del disco del servidor). */
export const POST = rutaAdmin(async (req) => {
  const form = await req.formData();
  const archivo = form.get('archivo');
  const tipo = String(form.get('tipo') ?? 'imagen');
  const regla = TIPOS[tipo];
  if (!regla) throw new ApiError(400, 'Tipo inválido');
  if (!(archivo instanceof File)) throw new ApiError(400, 'Seleccione un archivo');
  if (!regla.mime.test(archivo.type)) throw new ApiError(400, `Formato no permitido (${archivo.type || 'desconocido'})`);
  if (archivo.size > regla.max) throw new ApiError(400, `El archivo supera ${Math.round(regla.max / 1024 / 1024)} MB`);
  const datos = Buffer.from(await archivo.arrayBuffer());
  if (archivo.type === 'image/svg+xml' && /<script|on\w+\s*=|javascript:/i.test(datos.toString('utf8')))
    throw new ApiError(400, 'El SVG contiene código no permitido');
  const m = (await q1<{ id: number }>('INSERT INTO media (nombre, mime, datos) VALUES ($1,$2,$3) RETURNING id', [
    archivo.name.slice(0, 120),
    archivo.type,
    datos,
  ]))!;
  return { id: m.id, url: `/api/media/${m.id}` };
});
