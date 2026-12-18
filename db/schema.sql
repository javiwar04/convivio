-- =====================================================================
--  Convivio · Rifas digitales — Estructura de base de datos (PostgreSQL 14+)
--  Idempotente: puede ejecutarse varias veces sin perder información.
-- =====================================================================

-- Usuarios del panel de administración
CREATE TABLE IF NOT EXISTS usuarios_admin (
  id             SERIAL PRIMARY KEY,
  usuario        TEXT NOT NULL UNIQUE,
  nombre         TEXT NOT NULL DEFAULT '',
  password_hash  TEXT NOT NULL,
  activo         BOOLEAN NOT NULL DEFAULT TRUE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Catálogos para las listas desplegables del registro
CREATE TABLE IF NOT EXISTS establecimientos (
  id         SERIAL PRIMARY KEY,
  nombre     TEXT NOT NULL UNIQUE,
  activo     BOOLEAN NOT NULL DEFAULT TRUE,
  orden      INT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS departamentos (
  id         SERIAL PRIMARY KEY,
  nombre     TEXT NOT NULL UNIQUE,
  activo     BOOLEAN NOT NULL DEFAULT TRUE,
  orden      INT NOT NULL DEFAULT 0
);

-- Listado maestro de colaboradores (importado desde Excel) para el registro validado
CREATE TABLE IF NOT EXISTS colaboradores (
  id                  SERIAL PRIMARY KEY,
  codigo              TEXT NOT NULL UNIQUE,
  nombres             TEXT NOT NULL,
  apellidos           TEXT NOT NULL DEFAULT '',
  nombre_clave        TEXT NOT NULL,
  establecimiento_id  INT REFERENCES establecimientos(id),
  departamento_id     INT REFERENCES departamentos(id),
  activo              BOOLEAN NOT NULL DEFAULT TRUE,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Archivos (logos, fondos, música) guardados en la base de datos
CREATE TABLE IF NOT EXISTS media (
  id          SERIAL PRIMARY KEY,
  nombre      TEXT NOT NULL DEFAULT '',
  mime        TEXT NOT NULL,
  datos       BYTEA NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Eventos (convivios)
CREATE TABLE IF NOT EXISTS eventos (
  id                   SERIAL PRIMARY KEY,
  nombre               TEXT NOT NULL,
  fecha                DATE,
  ubicacion            TEXT NOT NULL DEFAULT '',
  slug                 TEXT NOT NULL UNIQUE,          -- enlace del QR de registro
  pantalla_token       TEXT NOT NULL UNIQUE,          -- enlace de la pantalla de proyección
  estado               TEXT NOT NULL DEFAULT 'configurado'
                       CHECK (estado IN ('configurado','inscripcion_abierta','inscripcion_cerrada','sorteo_activo','finalizado')),
  modo_registro        TEXT NOT NULL DEFAULT 'libre' CHECK (modo_registro IN ('libre','validado')),
  es_demo              BOOLEAN NOT NULL DEFAULT FALSE,
  tema                 JSONB NOT NULL DEFAULT '{}'::jsonb,
  logo_media_id        INT REFERENCES media(id) ON DELETE SET NULL,
  fondo_media_id       INT REFERENCES media(id) ON DELETE SET NULL,
  musica_media_id      INT REFERENCES media(id) ON DELETE SET NULL,
  pantalla_sorteo_id   INT,                           -- ganador que se muestra en la pantalla (NULL = espera)
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  finalizado_at        TIMESTAMPTZ
);

-- Participantes de cada evento
CREATE TABLE IF NOT EXISTS participantes (
  id                    SERIAL PRIMARY KEY,
  evento_id             INT NOT NULL REFERENCES eventos(id) ON DELETE CASCADE,
  nombres               TEXT NOT NULL,
  apellidos             TEXT NOT NULL DEFAULT '',
  nombre_clave          TEXT NOT NULL,                -- nombre normalizado (sin tildes, minúsculas) para detectar duplicados
  establecimiento_id    INT REFERENCES establecimientos(id),
  departamento_id       INT REFERENCES departamentos(id),
  codigo_colaborador    TEXT,
  colaborador_id        INT REFERENCES colaboradores(id) ON DELETE SET NULL,
  origen                TEXT NOT NULL DEFAULT 'qr' CHECK (origen IN ('qr','manual','demo')),
  elegible              BOOLEAN NOT NULL DEFAULT TRUE, -- FALSE cuando ya ganó o fue marcado ausente
  anulado               BOOLEAN NOT NULL DEFAULT FALSE,-- registro eliminado por el administrador (duplicado, error)
  posible_duplicado_de  INT REFERENCES participantes(id) ON DELETE SET NULL,
  duplicado_revisado    BOOLEAN NOT NULL DEFAULT FALSE,
  dispositivo           TEXT,                         -- huella anónima del dispositivo (cookie)
  ip_hash               TEXT,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS participantes_codigo_unico
  ON participantes (evento_id, codigo_colaborador)
  WHERE codigo_colaborador IS NOT NULL AND NOT anulado;
CREATE INDEX IF NOT EXISTS participantes_evento_clave ON participantes (evento_id, nombre_clave);
CREATE INDEX IF NOT EXISTS participantes_evento_elegible ON participantes (evento_id) WHERE elegible AND NOT anulado;

-- Resultados de los sorteos (uno por ganador seleccionado)
CREATE TABLE IF NOT EXISTS sorteos (
  id               SERIAL PRIMARY KEY,
  evento_id        INT NOT NULL REFERENCES eventos(id) ON DELETE CASCADE,
  numero           INT NOT NULL,                      -- orden del sorteo dentro del evento
  participante_id  INT NOT NULL REFERENCES participantes(id),
  estado           TEXT NOT NULL DEFAULT 'seleccionado'
                   CHECK (estado IN ('seleccionado','pendiente','entregado','ausente')),
  total_elegibles  INT NOT NULL,                      -- tamaño del grupo del que se eligió
  indice           INT NOT NULL,                      -- posición elegida (crypto.randomInt)
  huella           TEXT NOT NULL,                     -- SHA-256 de la lista de IDs elegibles (auditoría)
  solicitud_id     TEXT UNIQUE,                       -- evita doble sorteo por doble clic
  realizado_por    TEXT NOT NULL DEFAULT '',
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  resuelto_at      TIMESTAMPTZ,
  entregado_at     TIMESTAMPTZ,
  UNIQUE (evento_id, numero)
);
-- Nadie puede ganar dos veces en el mismo evento (los ausentes quedan anulados)
CREATE UNIQUE INDEX IF NOT EXISTS sorteos_ganador_unico
  ON sorteos (evento_id, participante_id) WHERE estado <> 'ausente';
-- Solo un ganador sin resolver a la vez por evento
CREATE UNIQUE INDEX IF NOT EXISTS sorteos_un_seleccionado
  ON sorteos (evento_id) WHERE estado = 'seleccionado';

-- Bitácora de auditoría
CREATE TABLE IF NOT EXISTS bitacora (
  id          BIGSERIAL PRIMARY KEY,
  evento_id   INT REFERENCES eventos(id) ON DELETE CASCADE,
  usuario     TEXT NOT NULL DEFAULT '',
  accion      TEXT NOT NULL,
  detalle     JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS bitacora_evento ON bitacora (evento_id, created_at DESC);

-- Control de abuso del registro público (limitación por IP)
CREATE TABLE IF NOT EXISTS intentos_registro (
  id          BIGSERIAL PRIMARY KEY,
  ip_hash     TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS intentos_registro_ip ON intentos_registro (ip_hash, created_at);

-- =====================================================================
--  Actividades con premio y votación del público por QR
-- =====================================================================
CREATE TABLE IF NOT EXISTS actividades (
  id            SERIAL PRIMARY KEY,
  evento_id     INT NOT NULL REFERENCES eventos(id) ON DELETE CASCADE,
  nombre        TEXT NOT NULL,
  descripcion   TEXT NOT NULL DEFAULT '',
  premio        TEXT NOT NULL DEFAULT '',
  estado        TEXT NOT NULL DEFAULT 'preparacion'
                CHECK (estado IN ('preparacion','votacion','cerrada')),
  orden         INT NOT NULL DEFAULT 0,
  votacion_at   TIMESTAMPTZ,                         -- cuándo se abrió la votación
  cierre_at     TIMESTAMPTZ,                         -- cuándo se cerró
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS actividades_evento ON actividades (evento_id, orden, id);

-- Participantes de cada actividad (se agregan a mano: personas, equipos, departamentos…)
CREATE TABLE IF NOT EXISTS actividad_opciones (
  id            SERIAL PRIMARY KEY,
  actividad_id  INT NOT NULL REFERENCES actividades(id) ON DELETE CASCADE,
  nombre        TEXT NOT NULL,
  detalle       TEXT NOT NULL DEFAULT '',
  orden         INT NOT NULL DEFAULT 0,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS actividad_opciones_actividad ON actividad_opciones (actividad_id, orden, id);

-- Un voto por teléfono y actividad (se puede cambiar mientras la votación esté abierta)
CREATE TABLE IF NOT EXISTS votos (
  id            BIGSERIAL PRIMARY KEY,
  actividad_id  INT NOT NULL REFERENCES actividades(id) ON DELETE CASCADE,
  opcion_id     INT NOT NULL REFERENCES actividad_opciones(id) ON DELETE CASCADE,
  dispositivo   TEXT NOT NULL,
  ip_hash       TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (actividad_id, dispositivo)
);
CREATE INDEX IF NOT EXISTS votos_opcion ON votos (opcion_id);

-- Qué muestra la pantalla sobre las actividades: NULL = la rifa (comportamiento normal)
ALTER TABLE eventos ADD COLUMN IF NOT EXISTS pantalla_actividad_id INT REFERENCES actividades(id) ON DELETE SET NULL;
ALTER TABLE eventos ADD COLUMN IF NOT EXISTS pantalla_vista TEXT;       -- 'votacion' | 'resultados'
ALTER TABLE eventos ADD COLUMN IF NOT EXISTS pantalla_vista_at TIMESTAMPTZ;
