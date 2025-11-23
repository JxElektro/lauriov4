# LAURIO OS: Master Technical Blueprint (v3.0 - Monorepo)

> **CONTEXTO PARA GENERACIÓN DE PROYECTO (AI SYSTEM PROMPT)**
> Este documento es la **Fuente de Verdad Única** para el desarrollo de Laurio OS (Mobile/Web).
> Contiene especificaciones técnicas profundas, esquemas de base de datos, arquitectura de monorepo, lógica de juego y stack completo.
> **Objetivo:** Construir un simulador laboral ("Roleplay Profesional") sobre React Native + Expo con backend Node.js.

---

## 1. ARQUITECTURA DE MONOREPO

### 1.1. Estructura General (Turborepo/Yarn Workspaces)

```
/laurio-monorepo
  /apps
    /mobile              # React Native + Expo (iOS, Android, Web)
    /backend             # Node.js + Express + Supabase Client
    /dashboard           # Next.js - Panel Web para Reportes (Profesores/Padres/Admin)
  /packages
    /shared              # Tipos TypeScript compartidos (DB schemas, API contracts)
    /ui                  # Componentes Tamagui compartidos
    /ui-web              # Componentes web exclusivos (shadcn/ui para dashboard)
    /config              # Config compartida (ESLint, Prettier, tsconfig)
  /supabase
    /migrations          # SQL migrations
    /functions           # Edge Functions (Deno)
    /seed.sql            # Datos iniciales (misiones, templates)
  package.json           # Root workspace
  turbo.json             # Turborepo config (build/dev pipelines)
  pnpm-workspace.yaml    # Si usas pnpm
```

### 1.2. Stack Tecnológico por Módulo

#### A. Frontend (`apps/mobile`)
*   **Runtime:** React Native 0.76+ (New Architecture enabled).
*   **Framework:** Expo SDK 52+ (Managed Workflow).
*   **Routing:** Expo Router v4 (File-system based routing).
*   **UI Library:** Tamagui v1.100+ (componentes desde `packages/ui`).
*   **State Management:** Zustand v5 (Store fragmentado en Slices).
*   **API Client:** Axios con interceptors (consume `apps/backend`).
*   **Offline:** AsyncStorage + Zustand Persist middleware.

#### B. Backend (`apps/backend`)
*   **Runtime:** Node.js 20+ (LTS).
*   **Framework:** Express.js 4.x (API REST).
*   **Database Client:** `@supabase/supabase-js` (PostgreSQL via Supabase).
*   **AI Client:** `openai` SDK (llamadas a GPT-4o-mini).
*   **Auth:** Supabase Auth (JWT validation middleware).
*   **Rate Limiting:** `express-rate-limit` (protección contra abuso).
*   **Logging:** Winston + structured logs.
*   **Deploy:** Cloud Run (Google Cloud) o Railway.

#### C. Shared Packages (`packages/*`)
*   **`packages/shared`:** Tipos TypeScript (DB schemas, API DTOs, enums).
*   **`packages/ui`:** Componentes Tamagui (Button, Card, Modal).
*   **`packages/config`:** ESLint, Prettier, tsconfig base.

### 1.3. Flujo de Comunicación

```
[Mobile App] ──HTTP──> [Backend API] ──>
                          ├── Supabase (DB + Auth)
                          └── OpenAI API (Evaluations)
```

**¿Por qué un backend intermedio?**
1. **Seguridad:** API keys de OpenAI nunca expuestas en cliente.
2. **Rate Limiting:** Prevenir abuso (limite por usuario/IP).
3. **Proxy Inteligente:** Cache de evaluaciones repetidas.
4. **Telemetría:** Logs centralizados de todas las llamadas IA.
5. **Migración Fácil:** Si cambias de OpenAI a Gemini, el cliente no cambia.

---

## 2. DISEÑO DE BASE DE DATOS (PostgreSQL via Supabase)

### 2.1. Tablas Core

#### Tabla: `profiles`
Expansión del perfil de usuario con todos los campos necesarios.

```sql
create table profiles (
  id uuid references auth.users on delete cascade primary key,
  username text unique not null,
  email text unique not null,
  full_name text,
  avatar_url text,
  
  -- Game Stats
  level text not null default 'intern' check (level in ('intern', 'junior', 'mid')),
  xp int not null default 0,
  energy int not null default 100,
  current_streak int not null default 0,
  
  -- Player Personality (auto-updated by AI)
  communication_style text check (communication_style in ('informal', 'formal', 'mixed')),
  strengths text[] default '{}',
  weaknesses text[] default '{}',
  behavior_pattern text,
  
  -- Preferences
  preferred_npc_tone text default 'encouraging' check (preferred_npc_tone in ('encouraging', 'strict', 'neutral')),
  difficulty_level text default 'easy' check (difficulty_level in ('easy', 'medium', 'hard')),
  
  -- Metadata
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  last_login_at timestamptz,
  
  constraint valid_xp check (xp >= 0),
  constraint valid_energy check (energy >= 0 and energy <= 100)
);

-- Trigger para updated_at
create trigger update_profiles_updated_at
  before update on profiles
  for each row
  execute function update_updated_at_column();

-- Índices
create index idx_profiles_level on profiles(level);
create index idx_profiles_email on profiles(email);
```

#### Tabla: `missions`
Definición estática de misiones (cargadas por seeds).

```sql
create table missions (
  id text primary key,
  title text not null,
  description text not null,
  role_level text not null check (role_level in ('intern', 'junior', 'mid')),
  difficulty text not null check (difficulty in ('easy', 'medium', 'hard')),
  
  -- Configuración de la misión (JSON)
  config jsonb not null,
  -- Ejemplo de config:
  -- {
  --   "initial_state": {
  --     "mail": [{"id": "m1", "from": "boss@laurio.corp", ...}],
  --     "files": [{"id": "f1", "name": "Manual.pdf", ...}]
  --   },
  --   "steps": [
  --     {"id": "step_1", "instruction": "Responde al correo", "trigger": {...}, "rubric": {...}}
  --   ]
  -- }
  
  -- Recompensas
  xp_reward int not null default 100,
  energy_cost int not null default 10,
  
  -- Metadata
  order_index int not null,
  is_active boolean default true,
  created_at timestamptz default now(),
  
  constraint valid_xp_reward check (xp_reward > 0),
  constraint valid_energy_cost check (energy_cost >= 0)
);

create index idx_missions_role_level on missions(role_level);
create index idx_missions_order on missions(order_index);
```

#### Tabla: `user_missions`
Progreso del usuario en misiones.

```sql
create table user_missions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id) on delete cascade not null,
  mission_id text references missions(id) on delete cascade not null,
  
  status text not null default 'active' check (status in ('active', 'completed', 'failed', 'abandoned')),
  current_step_index int not null default 0,
  
  -- Evaluaciones por step (array de scores)
  step_scores jsonb default '[]',
  -- Ejemplo: [{"step": 0, "score": 85, "timestamp": "2025-01-01T10:00:00Z"}]
  
  score_average float,
  
  -- Timestamps
  started_at timestamptz default now(),
  completed_at timestamptz,
  last_activity_at timestamptz default now(),
  
  constraint unique_user_mission unique(user_id, mission_id),
  constraint valid_step_index check (current_step_index >= 0)
);

create index idx_user_missions_user_id on user_missions(user_id);
create index idx_user_missions_status on user_missions(status);
```

#### Tabla: `game_events`
Telemetría completa de acciones del usuario.

```sql
create table game_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id) on delete cascade not null,
  
  event_type text not null,
  -- Tipos: 'mail_sent', 'mail_read', 'file_opened', 'chat_sent', 'hint_requested',
  --        'mission_started', 'mission_completed', 'level_up', 'ai_evaluation'
  
  metadata jsonb not null,
  -- Ejemplo para 'ai_evaluation':
  -- {
  --   "mission_id": "mission_001",
  --   "action": "email_reply",
  --   "score": 85,
  --   "feedback": "Buena respuesta...",
  --   "model": "gpt-4o-mini",
  --   "tokens_used": 250,
  --   "duration_ms": 1200
  -- }
  
  created_at timestamptz default now()
);

create index idx_game_events_user_id on game_events(user_id);
create index idx_game_events_type on game_events(event_type);
create index idx_game_events_created_at on game_events(created_at desc);
```

#### Tabla: `ai_evaluations` (Auditoría de IA)
Registro detallado de todas las llamadas a IA.

```sql
create table ai_evaluations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id) on delete cascade not null,
  mission_id text references missions(id) on delete set null,
  
  -- Input
  action_type text not null, -- 'email_reply', 'chat_message'
  user_input text not null,
  context jsonb, -- Correo original, historial de chat, etc.
  
  -- Output IA
  score int check (score >= 0 and score <= 100),
  feedback text,
  detected_skill text,
  detected_issue text,
  suggested_improvement text,
  
  -- Profile Updates aplicados
  profile_updates_applied jsonb,
  -- Ejemplo: {"strengths_added": ["clarity"], "weaknesses_removed": ["tone"]}
  
  -- Diagnostics
  model_used text not null,
  temperature float not null,
  tokens_used int,
  duration_ms int,
  
  created_at timestamptz default now()
);

create index idx_ai_evaluations_user_id on ai_evaluations(user_id);
create index idx_ai_evaluations_mission_id on ai_evaluations(mission_id);
create index idx_ai_evaluations_created_at on ai_evaluations(created_at desc);
```

### 2.2. Row-Level Security (RLS)

```sql
-- Habilitar RLS en todas las tablas
alter table profiles enable row level security;
alter table user_missions enable row level security;
alter table game_events enable row level security;
alter table ai_evaluations enable row level security;

-- Policies para 'profiles'
create policy "Users can view own profile"
  on profiles for select
  using (auth.uid() = id);

create policy "Users can update own profile"
  on profiles for update
  using (auth.uid() = id);

-- Policies para 'missions' (lectura pública)
alter table missions enable row level security;
create policy "Missions are publicly readable"
  on missions for select
  to authenticated
  using (is_active = true);

-- Policies para 'user_missions'
create policy "Users can view own missions"
  on user_missions for select
  using (auth.uid() = user_id);

create policy "Users can insert own missions"
  on user_missions for insert
  with check (auth.uid() = user_id);

create policy "Users can update own missions"
  on user_missions for update
  using (auth.uid() = user_id);

-- Policies para 'game_events'
create policy "Users can insert own events"
  on game_events for insert
  with check (auth.uid() = user_id);

create policy "Users can view own events"
  on game_events for select
  using (auth.uid() = user_id);

-- Policies para 'ai_evaluations'
create policy "Users can view own evaluations"
  on ai_evaluations for select
  using (auth.uid() = user_id);
```

### 2.3. Triggers y Funciones de Base de Datos

#### Función: `update_updated_at_column`
```sql
create or replace function update_updated_at_column()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;
```

#### Trigger: Auto-actualizar energía cada 6 horas
```sql
-- Esta función se ejecutaría vía cron job o Edge Function
create or replace function regenerate_energy()
returns void as $$
begin
  update profiles
  set energy = least(energy + 20, 100)
  where energy < 100
    and last_login_at > now() - interval '24 hours';
end;
$$ language plpgsql;
```

#### Trigger: Subir de nivel automáticamente
```sql
create or replace function check_level_up()
returns trigger as $$
begin
  -- Intern -> Junior (500 XP)
  if new.xp >= 500 and new.level = 'intern' then
    new.level = 'junior';
    
    -- Insertar evento de level up
    insert into game_events (user_id, event_type, metadata)
    values (new.id, 'level_up', jsonb_build_object('new_level', 'junior', 'xp', new.xp));
  end if;
  
  -- Junior -> Mid (1500 XP)
  if new.xp >= 1500 and new.level = 'junior' then
    new.level = 'mid';
    
    insert into game_events (user_id, event_type, metadata)
    values (new.id, 'level_up', jsonb_build_object('new_level', 'mid', 'xp', new.xp));
  end if;
  
  return new;
end;
$$ language plpgsql;

create trigger trigger_check_level_up
  before update on profiles
  for each row
  when (old.xp is distinct from new.xp)
  execute function check_level_up();
```

---

## 3. BACKEND API (Node.js + Express)

### 3.1. Estructura de Carpetas

```
/apps/backend
  /src
    /routes
      auth.routes.ts          # Login, signup, refresh token
      profile.routes.ts       # GET/PATCH /api/profile
      missions.routes.ts      # GET /api/missions, POST /api/missions/:id/start
      ai.routes.ts            # POST /api/ai/evaluate, POST /api/ai/generate
      events.routes.ts        # POST /api/events (telemetría)
    /controllers
      aiController.ts         # Llamadas a OpenAI
      profileController.ts    # Lógica de perfil
      missionController.ts    # Lógica de misiones
    /middleware
      auth.middleware.ts      # Validar JWT de Supabase
      rateLimit.middleware.ts # Rate limiting
      errorHandler.ts         # Error handling global
    /services
      supabase.service.ts     # Cliente Supabase
      openai.service.ts       # Cliente OpenAI
      profileBuilder.service.ts # Lógica de auto-actualización de perfil
    /types
      index.ts                # (importa desde packages/shared)
    /utils
      logger.ts               # Winston logger
      validators.ts           # Joi/Zod schemas
    app.ts                    # Express app setup
    server.ts                 # Entry point
  .env.example
  package.json
  tsconfig.json
```

### 3.2. Endpoints Principales

#### POST `/api/ai/evaluate`
Evalúa una acción del usuario (correo, chat, etc.).

**Request:**
```typescript
{
  "actionType": "email_reply",
  "originalContext": {
    "from": "boss@laurio.corp",
    "subject": "Reunión urgente",
    "body": "Confirma tu asistencia a las 3 PM."
  },
  "userInput": "Hola jefe, sí voy. Saludos.",
  "rubric": "Evalúa formalidad y claridad.",
  "missionId": "mission_001"
}
```

**Response:**
```typescript
{
  "score": 65,
  "passed": false,
  "feedback": "Confirmaste la asistencia, pero el tono es demasiado informal...",
  "detectedSkill": null,
  "detectedIssue": "informality",
  "suggestedImprovement": "Usa 'Estimado Sr. Director' y confirma explícitamente la hora.",
  "profileUpdates": {
    "weaknessesAdded": ["formality"]
  },
  "diagnostics": {
    "model": "gpt-4o-mini",
    "temperature": 0.3,
    "tokensUsed": 250,
    "durationMs": 1200
  }
}
```

**Flujo Backend:**
1. Validar JWT (auth middleware).
2. Cargar `profile` del usuario desde Supabase.
3. Construir prompt con `MAIL_EVALUATOR_PROMPT(profile, ...)`.
4. Llamar OpenAI con retry logic.
5. Parsear respuesta.
6. Auto-actualizar perfil (`updateProfileAfterEvaluation`).
7. Guardar evaluación en `ai_evaluations`.
8. Insertar evento en `game_events`.
9. Devolver respuesta.

#### GET `/api/missions`
Obtiene misiones disponibles para el nivel del usuario.

**Query Params:**
- `level` (opcional): filtrar por nivel.
- `difficulty` (opcional): filtrar por dificultad.

**Response:**
```typescript
[
  {
    "id": "mission_001",
    "title": "Primer día: Responder correo de bienvenida",
    "description": "Tu jefe te envió un correo...",
    "roleLevel": "intern",
    "difficulty": "easy",
    "xpReward": 100,
    "energyCost": 10,
    "orderIndex": 1,
    "userProgress": {
      "status": "active",
      "currentStep": 0,
      "scoreAverage": null
    }
  }
]
```

#### POST `/api/missions/:id/start`
Inicia una misión para el usuario.

**Response:**
```typescript
{
  "userMissionId": "uuid-xxx",
  "missionConfig": {
    "initialState": {...},
    "steps": [...]
  }
}
```

### 3.3. Rate Limiting

```typescript
// src/middleware/rateLimit.middleware.ts
import rateLimit from 'express-rate-limit';

export const aiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutos
  max: 50, // 50 evaluaciones por usuario
  message: 'Demasiadas evaluaciones. Intenta de nuevo en 15 minutos.',
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.user?.id || req.ip, // Por usuario o IP
});

// Uso en rutas
router.post('/api/ai/evaluate', authMiddleware, aiRateLimiter, aiController.evaluate);
```

---

## 4. SUPABASE EDGE FUNCTIONS (Opcional)

Para tareas específicas que requieran lógica del lado del servidor sin pasar por el backend Node.js.

### 4.1. Edge Function: `regenerate-energy`
Ejecución cada 6 horas (cron job).

```typescript
// supabase/functions/regenerate-energy/index.ts
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

serve(async (req) => {
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  );
  
  const { data, error } = await supabase
    .from('profiles')
    .update({ energy: supabase.raw('least(energy + 20, 100)') })
    .lt('energy', 100)
    .gt('last_login_at', new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString());
  
  return new Response(
    JSON.stringify({ updated: data?.length || 0 }),
    { headers: { 'Content-Type': 'application/json' } }
  );
});
```

**Configuración de Cron:**
```yaml
# supabase/functions/_cron/cron.yaml
- name: regenerate-energy
  schedule: '0 */6 * * *'  # Cada 6 horas
```

---

## 5. DASHBOARD WEB (Panel de Reportes)

### 5.1. Propósito y Audiencias

#### A. Profesores
- Ver progreso de alumnos asignados.
- Exportar reportes de desempeño.
- Asignar misiones específicas.
- Ver estadísticas de clase (promedio, distribución de niveles).

#### B. Padres
- Ver progreso de su hijo/a.
- Historial de misiones completadas.
- Gráficos de evolución (XP, scores promedio).
- Recibir alertas (ej: "Tu hijo subió a nivel Junior").

#### C. Staff de Laurio (Admins)
- Analytics global (DAU/MAU, retención).
- Métricas de IA (costos, latencia, errores).
- Gestión de usuarios (activar/desactivar cuentas).
- Configurar misiones y templates.

---

### 5.2. Stack Tecnológico (`/apps/dashboard`)

- **Framework:** Next.js 15 (App Router).
- **UI Library:** shadcn/ui (componentes desde `packages/ui-web`).
- **Styling:** Tailwind CSS.
- **Charts:** Recharts o Tremor.
- **State:** React Query (para fetching) + Zustand (estado local).
- **Auth:** Supabase Auth con roles (`teacher`, `parent`, `admin`).
- **API:** Consume el mismo backend (`apps/backend`).

---

### 5.3. Extensión de Base de Datos (Roles y Permisos)

#### Tabla: `user_roles`
Relación muchos-a-muchos entre usuarios y roles.

```sql
create table user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id) on delete cascade not null,
  role text not null check (role in ('student', 'teacher', 'parent', 'admin')),
  
  -- Metadata específica del rol
  metadata jsonb default '{}',
  -- Ejemplo para 'teacher': {"school_id": "esc_001", "grade": "8vo"}
  -- Ejemplo para 'parent': {"child_ids": ["uuid-child-1", "uuid-child-2"]}
  
  created_at timestamptz default now(),
  
  constraint unique_user_role unique(user_id, role)
);

create index idx_user_roles_user_id on user_roles(user_id);
create index idx_user_roles_role on user_roles(role);
```

#### Tabla: `teacher_students`
Relación profesores-alumnos.

```sql
create table teacher_students (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid references profiles(id) on delete cascade not null,
  student_id uuid references profiles(id) on delete cascade not null,
  
  -- Metadatos
  classroom text,  -- ej: "8vo A"
  school_year text,  -- ej: "2025"
  
  added_at timestamptz default now(),
  
  constraint unique_teacher_student unique(teacher_id, student_id)
);

create index idx_teacher_students_teacher on teacher_students(teacher_id);
create index idx_teacher_students_student on teacher_students(student_id);
```

#### Tabla: `parent_children`
Relación padres-hijos.

```sql
create table parent_children (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references profiles(id) on delete cascade not null,
  child_id uuid references profiles(id) on delete cascade not null,
  
  relationship text,  -- 'mother', 'father', 'guardian'
  
  created_at timestamptz default now(),
  
  constraint unique_parent_child unique(parent_id, child_id)
);

create index idx_parent_children_parent on parent_children(parent_id);
create index idx_parent_children_child on parent_children(child_id);
```

#### RLS Policies (extendidas)

```sql
-- Profesores pueden ver perfiles de SUS alumnos
create policy "Teachers can view their students' profiles"
  on profiles for select
  using (
    exists (
      select 1 from teacher_students
      where teacher_id = auth.uid() and student_id = profiles.id
    )
  );

-- Padres pueden ver perfiles de SUS hijos
create policy "Parents can view their children's profiles"
  on profiles for select
  using (
    exists (
      select 1 from parent_children
      where parent_id = auth.uid() and child_id = profiles.id
    )
  );

-- Profesores pueden ver progreso de misiones de SUS alumnos
create policy "Teachers can view students' missions"
  on user_missions for select
  using (
    exists (
      select 1 from teacher_students
      where teacher_id = auth.uid() and student_id = user_missions.user_id
    )
  );

-- Similar para padres
create policy "Parents can view children's missions"
  on user_missions for select
  using (
    exists (
      select 1 from parent_children
      where parent_id = auth.uid() and child_id = user_missions.user_id
    )
  );
```

---

### 5.4. Endpoints del Backend (Reportes)

#### GET `/api/reports/teacher/students`
Obtiene lista de alumnos del profesor.

**Response:**
```typescript
[
  {
    "id": "uuid-student-1",
    "username": "juan_perez",
    "fullName": "Juan Pérez",
    "level": "intern",
    "xp": 450,
    "averageScore": 78,
    "missionsCompleted": 5,
    "lastActivity": "2025-01-20T14:30:00Z",
    "classroom": "8vo A"
  }
]
```

#### GET `/api/reports/teacher/student/:studentId/detail`
Detalle completo de un alumno.

#### GET `/api/reports/parent/children`
Lista de hijos del padre/madre.

#### GET `/api/reports/admin/overview`
Métricas globales de la plataforma.

---

### 5.5. Exportación de Reportes (CSV/PDF)

```typescript
// apps/backend/src/controllers/reportController.ts
import { Parser } from 'json2csv';

export async function exportTeacherStudents(req, res) {
  const teacherId = req.user.id;
  const { format = 'csv' } = req.query;
  
  const students = await fetchTeacherStudents(teacherId);
  
  if (format === 'csv') {
    const parser = new Parser({
      fields: ['fullName', 'username', 'level', 'xp', 'averageScore', 'missionsCompleted'],
    });
    const csv = parser.parse(students);
    
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=students.csv');
    res.send(csv);
  }
}
```

---

### 5.6. Notificaciones (Padres/Profesores)

#### Tabla: `notifications`

```sql
create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id) on delete cascade not null,
  
  type text not null,  -- 'child_level_up', 'student_mission_completed', 'system_alert'
  title text not null,
  message text not null,
  
  metadata jsonb default '{}',
  
  read boolean default false,
  created_at timestamptz default now()
);

create index idx_notifications_user_id on notifications(user_id);
create index idx_notifications_read on notifications(read);
```

#### Trigger: Notificar a padres cuando hijo sube de nivel

```sql
create or replace function notify_parents_on_level_up()
returns trigger as $$
begin
  if old.level is distinct from new.level then
    insert into notifications (user_id, type, title, message, metadata)
    select 
      pc.parent_id,
      'child_level_up',
      '¡Tu hijo/a subió de nivel!',
      format('%s alcanzó el nivel %s con %s XP', new.full_name, new.level, new.xp),
      jsonb_build_object('child_id', new.id, 'new_level', new.level)
    from parent_children pc
    where pc.child_id = new.id;
  end if;
  
  return new;
end;
$$ language plpgsql;

create trigger trigger_notify_parents_on_level_up
  after update on profiles
  for each row
  execute function notify_parents_on_level_up();
```

---

### 5.7. CENTRAL TÉCNICA: Feature Flags y Control en Hot 🔥

**Propósito:** Permitir al equipo de Laurio activar/desactivar módulos, ajustar configuraciones y modificar comportamiento de la app **sin redeploy**.

#### A. Tabla: `app_config` (Configuración Dinámica)

```sql
create table app_config (
  id uuid primary key default gen_random_uuid(),
  
  -- Identificador único del flag
  key text unique not null,
  
  -- Tipo de configuración
  type text not null check (type in ('feature_flag', 'setting', 'module', 'ai_param')),
  
  -- Valor (puede ser boolean, string, number, JSON)
  value jsonb not null,
  
  -- Metadata
  description text,
  category text,  -- 'apps', 'ai', 'game', 'system'
  
  -- Control de activación
  enabled boolean default true,
  
  -- Auditoría
  updated_by uuid references profiles(id),
  updated_at timestamptz default now(),
  created_at timestamptz default now()
);

create index idx_app_config_key on app_config(key);
create index idx_app_config_type on app_config(type);
create index idx_app_config_category on app_config(category);

-- Trigger para updated_at
create trigger update_app_config_updated_at
  before update on app_config
  for each row
  execute function update_updated_at_column();
```

#### B. Configuraciones de Ejemplo (Seeds)

```sql
-- Features Flags: Activar/desactivar apps
insert into app_config (key, type, value, description, category, enabled) values
  -- Módulos de Apps
  ('module_mail_enabled', 'module', 'true'::jsonb, 'Activar app de Mail', 'apps', true),
  ('module_chat_enabled', 'module', 'true'::jsonb, 'Activar app de Chat', 'apps', true),
  ('module_files_enabled', 'module', 'false'::jsonb, 'Activar app de Files (en desarrollo)', 'apps', false),
  ('module_taskhub_enabled', 'module', 'true'::jsonb, 'Activar app de TaskHub', 'apps', true),
  
  -- Parámetros de IA
  ('ai_evaluation_enabled', 'feature_flag', 'true'::jsonb, 'Habilitar evaluación por IA', 'ai', true),
  ('ai_model', 'ai_param', '"gpt-4o-mini"'::jsonb, 'Modelo de OpenAI a usar', 'ai', true),
  ('ai_temperature_default', 'ai_param', '0.3'::jsonb, 'Temperatura por defecto', 'ai', true),
  ('ai_max_retries', 'ai_param', '3'::jsonb, 'Máximo de reintentos en llamadas IA', 'ai', true),
  
  -- Mecánicas de Juego
  ('energy_recharge_rate', 'setting', '20'::jsonb, 'Energía recuperada cada 6h', 'game', true),
  ('xp_multiplier_weekend', 'setting', '1.5'::jsonb, 'Multiplicador XP en fin de semana', 'game', true),
  ('max_hints_per_mission', 'setting', '3'::jsonb, 'Máximo de hints por misión', 'game', true),
  
  -- Sistema
  ('maintenance_mode', 'feature_flag', 'false'::jsonb, 'Modo mantenimiento (bloquea acceso)', 'system', false),
  ('force_update_version', 'setting', '"1.0.0"'::jsonb, 'Versión mínima requerida', 'system', true);
```

#### C. Endpoints del Backend (Config Management)

##### GET `/api/config`
Obtiene toda la configuración activa (consumido por mobile app al inicio).

**Response:**
```typescript
{
  "modules": {
    "mail": true,
    "chat": true,
    "files": false,
    "taskhub": true
  },
  "ai": {
    "evaluationEnabled": true,
    "model": "gpt-4o-mini",
    "temperature": 0.3,
    "maxRetries": 3
  },
  "game": {
    "energyRechargeRate": 20,
    "xpMultiplierWeekend": 1.5,
    "maxHintsPerMission": 3
  },
  "system": {
    "maintenanceMode": false,
    "forceUpdateVersion": "1.0.0"
  }
}
```

**Implementación Backend:**
```typescript
// apps/backend/src/controllers/configController.ts
export async function getActiveConfig(req, res) {
  const { data: configs } = await supabase
    .from('app_config')
    .select('key, value, type, category')
    .eq('enabled', true);
  
  // Transformar a estructura jerárquica
  const grouped = configs.reduce((acc, config) => {
    const category = config.category || 'other';
    if (!acc[category]) acc[category] = {};
    
    const cleanKey = config.key.replace(`${category}_`, '');
    acc[category][cleanKey] = config.value;
    
    return acc;
  }, {});
  
  res.json(grouped);
}
```

##### PATCH `/api/admin/config/:key`
Actualiza un flag/setting (solo admins).

**Request:**
```typescript
{
  "value": false,
  "enabled": true
}
```

**Response:**
```typescript
{
  "key": "module_files_enabled",
  "value": false,
  "updatedBy": "admin@laurio.corp",
  "updatedAt": "2025-01-22T18:30:00Z"
}
```

**Implementación:**
```typescript
// apps/backend/src/controllers/configController.ts
import { requireRole } from '@/middleware/auth.middleware';

export async function updateConfig(req, res) {
  const { key } = req.params;
  const { value, enabled } = req.body;
  
  const { data, error } = await supabase
    .from('app_config')
    .update({
      value,
      enabled,
      updated_by: req.user.id,
      updated_at: new Date().toISOString(),
    })
    .eq('key', key)
    .select()
    .single();
  
  if (error) throw error;
  
  // Opcional: Invalidar cache, notificar a clientes conectados vía WebSocket
  await notifyConfigChange(key, value);
  
  res.json(data);
}

// Ruta protegida
router.patch('/api/admin/config/:key', requireRole('admin'), updateConfig);
```

#### D. Mobile App: Consumo de Config Dinámica

**Hook: `useAppConfig.ts`**
```typescript
// apps/mobile/src/hooks/useAppConfig.ts
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

export function useAppConfig() {
  return useQuery({
    queryKey: ['app-config'],
    queryFn: async () => {
      const { data } = await api.get('/config');
      return data;
    },
    staleTime: 5 * 60 * 1000, // 5 minutos
    refetchOnMount: true,
    refetchOnWindowFocus: true,
  });
}
```

**Uso en App:**
```typescript
// apps/mobile/app/(os)/home.tsx
import { useAppConfig } from '@/hooks/useAppConfig';

export default function HomePage() {
  const { data: config } = useAppConfig();
  
  const availableApps = [
    { id: 'mail', name: 'Mail', icon: '📧', enabled: config?.modules?.mail },
    { id: 'chat', name: 'Chat', icon: '💬', enabled: config?.modules?.chat },
    { id: 'files', name: 'Files', icon: '📁', enabled: config?.modules?.files },
    { id: 'taskhub', name: 'TaskHub', icon: '📋', enabled: config?.modules?.taskhub },
  ].filter(app => app.enabled !== false);
  
  return (
    <View>
      {availableApps.map(app => (
        <AppIcon key={app.id} {...app} />
      ))}
    </View>
  );
}
```

#### E. Dashboard Admin: Panel de Control Técnico

**Vista: `/admin/technical-control`**

```tsx
// apps/dashboard/app/(dashboard)/admin/technical-control/page.tsx
'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

export default function TechnicalControlPage() {
  const queryClient = useQueryClient();
  
  const { data: configs } = useQuery({
    queryKey: ['admin-config'],
    queryFn: async () => {
      const res = await fetch('/api/admin/config');
      return res.json();
    },
  });
  
  const updateMutation = useMutation({
    mutationFn: async ({ key, value, enabled }: any) => {
      const res = await fetch(`/api/admin/config/${key}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ value, enabled }),
      });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-config'] });
    },
  });
  
  const handleToggle = (key: string, currentValue: boolean) => {
    updateMutation.mutate({
      key,
      value: !currentValue,
      enabled: true,
    });
  };
  
  return (
    <div className="p-8 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">🔧 Central Técnica de Laurio</h1>
        <Badge variant="outline">Cambios en vivo</Badge>
      </div>
      
      {/* Módulos de Apps */}
      <Card className="p-6">
        <h2 className="text-xl font-semibold mb-4">📱 Módulos de Apps</h2>
        <div className="space-y-4">
          {configs?.modules && Object.entries(configs.modules).map(([key, value]) => (
            <div key={key} className="flex items-center justify-between">
              <div>
                <p className="font-medium capitalize">{key}</p>
                <p className="text-sm text-gray-500">
                  {value ? '✅ Activo' : '❌ Desactivado'}
                </p>
              </div>
              <Switch
                checked={value as boolean}
                onCheckedChange={() => handleToggle(`module_${key}_enabled`, value as boolean)}
              />
            </div>
          ))}
        </div>
      </Card>
      
      {/* Parámetros de IA */}
      <Card className="p-6">
        <h2 className="text-xl font-semibold mb-4">🤖 Parámetros de IA</h2>
        <div className="space-y-4">
          <div>
            <label>Modelo</label>
            <select 
              value={configs?.ai?.model || 'gpt-4o-mini'}
              onChange={(e) => updateMutation.mutate({
                key: 'ai_model',
                value: e.target.value,
                enabled: true,
              })}
              className="w-full p-2 border rounded"
            >
              <option value="gpt-4o-mini">GPT-4o-mini (económico)</option>
              <option value="gpt-4o">GPT-4o (premium)</option>
              <option value="gemini-2.0-flash">Gemini 2.0 Flash</option>
            </select>
          </div>
          
          <div>
            <label>Temperatura Default</label>
            <Input
              type="number"
              step="0.1"
              min="0"
              max="1"
              value={configs?.ai?.temperature || 0.3}
              onChange={(e) => updateMutation.mutate({
                key: 'ai_temperature_default',
                value: parseFloat(e.target.value),
                enabled: true,
              })}
            />
          </div>
        </div>
      </Card>
      
      {/* Mecánicas de Juego */}
      <Card className="p-6">
        <h2 className="text-xl font-semibold mb-4">🎮 Mecánicas de Juego</h2>
        <div className="space-y-4">
          <div>
            <label>Energía recuperada cada 6h</label>
            <Input
              type="number"
              value={configs?.game?.energyRechargeRate || 20}
              onChange={(e) => updateMutation.mutate({
                key: 'energy_recharge_rate',
                value: parseInt(e.target.value),
                enabled: true,
              })}
            />
          </div>
          
          <div>
            <label>Multiplicador XP fin de semana</label>
            <Input
              type="number"
              step="0.1"
              value={configs?.game?.xpMultiplierWeekend || 1.5}
              onChange={(e) => updateMutation.mutate({
                key: 'xp_multiplier_weekend',
                value: parseFloat(e.target.value),
                enabled: true,
              })}
            />
          </div>
        </div>
      </Card>
      
      {/* Sistema */}
      <Card className="p-6 border-red-200 bg-red-50">
        <h2 className="text-xl font-semibold mb-4 text-red-700">⚠️ Sistema Crítico</h2>
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium">Modo Mantenimiento</p>
              <p className="text-sm text-gray-500">Bloquea el acceso a todos los usuarios</p>
            </div>
            <Switch
              checked={configs?.system?.maintenanceMode || false}
              onCheckedChange={() => handleToggle('maintenance_mode', configs?.system?.maintenanceMode)}
            />
          </div>
        </div>
      </Card>
    </div>
  );
}
```

#### F. Notificación en Tiempo Real (WebSocket)

**Opcional:** Para notificar cambios de config a apps abiertas sin recargar.

```typescript
// apps/backend/src/services/websocket.ts
import { Server } from 'socket.io';

export function notifyConfigChange(key: string, value: any) {
  io.emit('config:updated', { key, value });
}

// En mobile app
socket.on('config:updated', ({ key, value }) => {
  queryClient.setQueryData(['app-config'], (old) => ({
    ...old,
    [key]: value,
  }));
});
```

---

### 5.8. ANALYTICS PEDAGÓGICOS AVANZADOS (IA-Powered) 📊🧠

**Propósito:** Darle **valor real** a padres e instituciones mediante análisis automático del desempeño del estudiante, generado por IA.

#### A. Student Performance Analysis (Análisis Automático)

**Endpoint:** `POST /api/ai/analyze-student/:studentId`

Genera un análisis completo del estudiante usando GPT-4.

**Request:**
```typescript
{
  "period": "last_30_days",  // 'last_7_days', 'last_30_days', 'all_time'
  "includeRecommendations": true
}
```

**Response:**
```typescript
{
  "studentId": "uuid-student-1",
  "studentName": "Juan Pérez",
  "period": "last_30_days",
  "generatedAt": "2025-01-22T18:00:00Z",
  
  "summary": {
    "overallPerformance": "good",  // 'excellent', 'good', 'needs_improvement', 'struggling'
    "trend": "improving",  // 'improving', 'stable', 'declining'
    "completionRate": 0.85,
    "averageScore": 78,
    "totalMissionsCompleted": 12,
    "totalTimeSpent": 18000,  // segundos
    "currentLevel": "intern",
    "xpProgress": 450
  },
  
  "skillsAnalysis": {
    "strengths": [
      {
        "skill": "clarity",
        "score": 9.2,
        "description": "Comunica ideas de forma clara y directa",
        "examples": ["Correo a jefe confirmando reunión", "Respuesta a solicitud de archivo"]
      },
      {
        "skill": "speed",
        "score": 8.5,
        "description": "Responde rápidamente a las tareas asignadas"
      }
    ],
    "weaknesses": [
      {
        "skill": "formality",
        "score": 5.8,
        "description": "Tiende a usar lenguaje informal en contextos corporativos",
        "examples": ["Uso de 'Hola jefe' en lugar de 'Estimado Sr. Director'"],
        "improvement": "Practicar saludos formales y estructura de correos profesionales"
      },
      {
        "skill": "grammar",
        "score": 6.5,
        "description": "Algunos errores de puntuación y tildes",
        "improvement": "Revisar reglas básicas de ortografía antes de enviar"
      }
    ]
  },
  
  "behaviorPatterns": {
    "communicationStyle": "informal",
    "learningPace": "fast",
    "retryRate": 0.15,  // 15% de misiones reintentadas
    "hintUsage": "low",  // Usa pocos hints
    "sessionDuration": "short",  // 10-15 min por sesión
    "preferredTime": "evenings"  // Horario preferido
  },
  
  "aiInsights": {
    "mainInsight": "Juan está progresando bien. Su mayor fortaleza es la claridad en la comunicación, pero debe trabajar en formalidad para ambientes corporativos. Se recomienda asignar misiones específicas de redacción formal.",
    "positiveAspects": [
      "Completa misiones rápidamente sin necesidad de muchos hints",
      "Ha mejorado su score promedio en un 12% en las últimas 2 semanas",
      "Demuestra constancia al iniciar sesión 5 de los últimos 7 días"
    ],
    "areasForImprovement": [
      "Formalidad en comunicación corporativa",
      "Uso de gramática correcta (tildes, puntuación)",
      "Tomarse más tiempo para revisar antes de enviar"
    ]
  },
  
  "recommendations": [
    {
      "type": "mission",
      "title": "Asignar misión: Redacción Formal",
      "description": "Practicar correos formales a distintos niveles jerárquicos",
      "priority": "high"
    },
    {
      "type": "practice",
      "title": "Ejercicios de gramática",
      "description": "Revisar reglas de acentuación y puntuación",
      "priority": "medium"
    },
    {
      "type": "intervention",
      "title": "Conversación con tutor",
      "description": "Discutir importancia de formalidad en contexto profesional",
      "priority": "low"
    }
  ],
  
  "comparisonWithPeers": {
    "classAverage": 72,
    "studentScore": 78,
    "percentile": 68,  // Está en el percentil 68 de su clase
    "ranking": "7/25"  // 7mo de 25 alumnos
  }
}
```

**Implementación Backend:**

```typescript
// apps/backend/src/controllers/aiAnalyticsController.ts
import OpenAI from 'openai';

export async function analyzeStudentPerformance(req, res) {
  const { studentId } = req.params;
  const { period = 'last_30_days', includeRecommendations = true } = req.body;
  
  // 1. Obtener datos del estudiante
  const profile = await fetchStudentProfile(studentId);
  const missions = await fetchStudentMissions(studentId, period);
  const evaluations = await fetchStudentEvaluations(studentId, period);
  
  // 2. Construir prompt para análisis IA
  const analysisPrompt = `
Eres un pedagogo experto en análisis de desempeño estudiantil.

DATOS DEL ESTUDIANTE:
- Nombre: ${profile.fullName}
- Nivel: ${profile.level}
- XP: ${profile.xp}
- Fortalezas detectadas: ${profile.strengths.join(', ')}
- Debilidades detectadas: ${profile.weaknesses.join(', ')}

HISTORIAL DE MISIONES (últimos 30 días):
${missions.map(m => `- ${m.title}: Score ${m.scoreAverage}/100`).join('\n')}

EVALUACIONES RECIENTES (últimas 10):
${evaluations.map(e => `- ${e.actionType}: Score ${e.score}, Feedback: "${e.feedback}"`).join('\n')}

INSTRUCCIONES:
1. Analiza el desempeño general (excelente, bueno, necesita mejora, en dificultades).
2. Identifica tendencia (mejorando, estable, declinando).
3. Genera insights pedagógicos accionables para padres y profesores.
4. Proporciona recomendaciones específicas (qué misiones asignar, qué habilidades practicar).
5. Sé constructivo pero honesto.

OUTPUT (STRICT JSON):
{
  "overallPerformance": "good",
  "trend": "improving",
  "aiInsights": {
    "mainInsight": "...",
    "positiveAspects": [...],
    "areasForImprovement": [...]
  },
  "recommendations": [
    { "type": "mission", "title": "...", "description": "...", "priority": "high" }
  ]
}
`;

  // 3. Llamar OpenAI
  const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  
  const response = await openai.chat.completions.create({
    model: 'gpt-4o',  // Usar modelo premium para análisis profundo
    messages: [
      { role: 'system', content: analysisPrompt },
      { role: 'user', content: 'Genera el análisis completo.' }
    ],
    response_format: { type: 'json_object' },
    temperature: 0.5,
  });
  
  const aiAnalysis = JSON.parse(response.choices[0].message.content);
  
  // 4. Combinar datos estadísticos + análisis IA
  const fullReport = {
    studentId,
    studentName: profile.fullName,
    period,
    generatedAt: new Date().toISOString(),
    summary: {
      overallPerformance: aiAnalysis.overallPerformance,
      trend: aiAnalysis.trend,
      completionRate: calculateCompletionRate(missions),
      averageScore: calculateAverageScore(evaluations),
      totalMissionsCompleted: missions.length,
      totalTimeSpent: calculateTotalTime(missions),
      currentLevel: profile.level,
      xpProgress: profile.xp,
    },
    skillsAnalysis: buildSkillsAnalysis(profile, evaluations),
    behaviorPatterns: buildBehaviorPatterns(profile, missions),
    aiInsights: aiAnalysis.aiInsights,
    recommendations: aiAnalysis.recommendations,
    comparisonWithPeers: await calculatePeerComparison(studentId, profile),
  };
  
  // 5. Guardar reporte en DB para historial
  await saveAnalysisReport(studentId, fullReport);
  
  res.json(fullReport);
}
```

---

#### B. Visualizaciones Avanzadas (Dashboard)

##### 1. Skills Radar Chart (Gráfico de Habilidades)

```tsx
// apps/dashboard/components/charts/SkillsRadarChart.tsx
import { RadarChart, PolarGrid, PolarAngleAxis, Radar } from 'recharts';

interface SkillData {
  skill: string;
  score: number;
  classAverage: number;
}

export function SkillsRadarChart({ skills }: { skills: SkillData[] }) {
  return (
    <RadarChart width={500} height={400} data={skills}>
      <PolarGrid />
      <PolarAngleAxis dataKey="skill" />
      <Radar name="Alumno" dataKey="score" stroke="#8884d8" fill="#8884d8" fillOpacity={0.6} />
      <Radar name="Promedio Clase" dataKey="classAverage" stroke="#82ca9d" fill="#82ca9d" fillOpacity={0.3} />
    </RadarChart>
  );
}

// Datos de ejemplo:
const skillsData = [
  { skill: 'Claridad', score: 9.2, classAverage: 7.5 },
  { skill: 'Formalidad', score: 5.8, classAverage: 7.8 },
  { skill: 'Gramática', score: 6.5, classAverage: 8.0 },
  { skill: 'Velocidad', score: 8.5, classAverage: 6.8 },
  { skill: 'Empatía', score: 7.0, classAverage: 7.2 },
];
```

##### 2. Progress Timeline (Línea de Tiempo)

```tsx
// apps/dashboard/components/charts/ProgressTimeline.tsx
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';

export function ProgressTimeline({ data }: { data: Array<{ date: string; score: number; xp: number }> }) {
  return (
    <LineChart width={700} height={300} data={data}>
      <CartesianGrid strokeDasharray="3 3" />
      <XAxis dataKey="date" />
      <YAxis yAxisId="left" />
      <YAxis yAxisId="right" orientation="right" />
      <Tooltip />
      <Legend />
      <Line yAxisId="left" type="monotone" dataKey="score" stroke="#8884d8" name="Score Promedio" />
      <Line yAxisId="right" type="monotone" dataKey="xp" stroke="#82ca9d" name="XP Acumulado" />
    </LineChart>
  );
}
```

##### 3. AI Insights Card (Tarjeta de Insights)

```tsx
// apps/dashboard/components/AIInsightsCard.tsx
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Lightbulb, TrendingUp, AlertTriangle } from 'lucide-react';

export function AIInsightsCard({ insights }: { insights: any }) {
  return (
    <Card className="p-6 bg-gradient-to-br from-purple-50 to-blue-50">
      <div className="flex items-center gap-2 mb-4">
        <Lightbulb className="w-6 h-6 text-purple-600" />
        <h3 className="text-xl font-semibold">Análisis por IA</h3>
        <Badge variant="secondary">GPT-4</Badge>
      </div>
      
      <div className="space-y-4">
        {/* Insight Principal */}
        <div className="bg-white p-4 rounded-lg">
          <p className="text-gray-800">{insights.mainInsight}</p>
        </div>
        
        {/* Aspectos Positivos */}
        <div>
          <div className="flex items-center gap-2 mb-2">
            <TrendingUp className="w-5 h-5 text-green-600" />
            <h4 className="font-semibold text-green-700">Aspectos Positivos</h4>
          </div>
          <ul className="space-y-1">
            {insights.positiveAspects.map((aspect: string, i: number) => (
              <li key={i} className="text-sm text-gray-700">✅ {aspect}</li>
            ))}
          </ul>
        </div>
        
        {/* Áreas de Mejora */}
        <div>
          <div className="flex items-center gap-2 mb-2">
            <AlertTriangle className="w-5 h-5 text-orange-600" />
            <h4 className="font-semibold text-orange-700">Áreas de Mejora</h4>
          </div>
          <ul className="space-y-1">
            {insights.areasForImprovement.map((area: string, i: number) => (
              <li key={i} className="text-sm text-gray-700">⚠️ {area}</li>
            ))}
          </ul>
        </div>
      </div>
    </Card>
  );
}
```

---

#### C. Reportes Automatizados para Padres (PDF + Email)

##### Tabla: `scheduled_reports` (Reportes Programados)

```sql
create table scheduled_reports (
  id uuid primary key default gen_random_uuid(),
  
  -- Destinatario
  parent_id uuid references profiles(id) on delete cascade not null,
  child_id uuid references profiles(id) on delete cascade not null,
  
  -- Configuración
  frequency text not null check (frequency in ('daily', 'weekly', 'monthly')),
  delivery_method text not null check (delivery_method in ('email', 'dashboard', 'both')),
  
  -- Última ejecución
  last_sent_at timestamptz,
  next_send_at timestamptz not null,
  
  -- Preferencias
  include_ai_analysis boolean default true,
  include_peer_comparison boolean default false,
  
  enabled boolean default true,
  created_at timestamptz default now()
);

create index idx_scheduled_reports_next_send on scheduled_reports(next_send_at);
```

##### Edge Function: `send-parent-reports` (Cron Job)

```typescript
// supabase/functions/send-parent-reports/index.ts
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

serve(async (req) => {
  const supabase = createClient(/* ... */);
  
  // 1. Obtener reportes pendientes
  const { data: reports } = await supabase
    .from('scheduled_reports')
    .select('*')
    .lte('next_send_at', new Date().toISOString())
    .eq('enabled', true);
  
  for (const report of reports) {
    // 2. Generar análisis IA del estudiante
    const analysis = await fetch(`${BACKEND_URL}/api/ai/analyze-student/${report.child_id}`, {
      method: 'POST',
      body: JSON.stringify({ period: 'last_7_days', includeRecommendations: true }),
    }).then(r => r.json());
    
    // 3. Generar PDF
    const pdfBuffer = await generatePDF(analysis);
    
    // 4. Enviar email al padre
    await sendEmail({
      to: report.parent_email,
      subject: `📊 Reporte Semanal: ${analysis.studentName}`,
      html: generateEmailTemplate(analysis),
      attachments: [
        { filename: 'reporte.pdf', content: pdfBuffer }
      ],
    });
    
    // 5. Actualizar próximo envío
    await supabase
      .from('scheduled_reports')
      .update({
        last_sent_at: new Date().toISOString(),
        next_send_at: calculateNextSendDate(report.frequency),
      })
      .eq('id', report.id);
  }
  
  return new Response(JSON.stringify({ sent: reports.length }));
});
```

##### Template de Email para Padres

```html
<!-- Email HTML Template -->
<!DOCTYPE html>
<html>
<head>
  <style>
    body { font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; }
    .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 30px; text-align: center; }
    .summary { background: #f7fafc; padding: 20px; margin: 20px 0; border-radius: 8px; }
    .metric { display: inline-block; margin: 10px 20px; }
    .metric-value { font-size: 32px; font-weight: bold; color: #667eea; }
    .metric-label { font-size: 14px; color: #718096; }
    .insight { background: white; border-left: 4px solid #667eea; padding: 15px; margin: 10px 0; }
    .cta { background: #667eea; color: white; padding: 15px 30px; text-decoration: none; border-radius: 5px; display: inline-block; margin-top: 20px; }
  </style>
</head>
<body>
  <div class="header">
    <h1>📊 Reporte Semanal de {{ childName }}</h1>
    <p>Período: {{ periodStart }} - {{ periodEnd }}</p>
  </div>
  
  <div class="summary">
    <h2>Resumen General</h2>
    <div class="metric">
      <div class="metric-value">{{ averageScore }}</div>
      <div class="metric-label">Score Promedio</div>
    </div>
    <div class="metric">
      <div class="metric-value">{{ missionsCompleted }}</div>
      <div class="metric-label">Misiones Completadas</div>
    </div>
    <div class="metric">
      <div class="metric-value">{{ xp }}</div>
      <div class="metric-label">XP Ganado</div>
    </div>
  </div>
  
  <h2>🤖 Análisis por Inteligencia Artificial</h2>
  <div class="insight">
    <p><strong>Evaluación General:</strong> {{ aiInsights.mainInsight }}</p>
  </div>
  
  <h3>✅ Aspectos Positivos</h3>
  <ul>
    {{ #each positiveAspects }}
    <li>{{ this }}</li>
    {{ /each }}
  </ul>
  
  <h3>⚠️ Áreas de Mejora</h3>
  <ul>
    {{ #each areasForImprovement }}
    <li>{{ this }}</li>
    {{ /each }}
  </ul>
  
  <div style="text-align: center; margin: 40px 0;">
    <a href="https://dashboard.laurio.app/parent/child/{{childId}}" class="cta">
      Ver Reporte Completo →
    </a>
  </div>
  
  <p style="color: #718096; font-size: 12px; text-align: center;">
    Este reporte fue generado automáticamente por Laurio OS.
    Para más información, visita <a href="https://laurio.app">laurio.app</a>
  </p>
</body>
</html>
```

---

#### D. Comparación Institucional (Para Escuelas)

**Vista:** `/admin/institutional-analytics`

```tsx
// apps/dashboard/app/(dashboard)/admin/institutional-analytics/page.tsx
export default async function InstitutionalAnalyticsPage() {
  const data = await fetchInstitutionalData();
  
  return (
    <div className="p-8 space-y-6">
      <h1 className="text-3xl font-bold">📈 Analytics Institucional</h1>
      
      {/* KPIs globales */}
      <div className="grid grid-cols-4 gap-4">
        <KPICard title="Total Alumnos" value={data.totalStudents} />
        <KPICard title="Tasa de Completitud" value={`${data.completionRate * 100}%`} />
        <KPICard title="Score Promedio" value={data.averageScore} />
        <KPICard title="Horas de Práctica" value={`${data.totalHours}h`} />
      </div>
      
      {/* Distribución por Nivel */}
      <Card>
        <h2>Distribución de Niveles</h2>
        <PieChart data={data.levelDistribution} />
      </Card>
      
      {/* Top Skills por Clase */}
      <Card>
        <h2>Habilidades más Desarrolladas por Clase</h2>
        <BarChart data={data.topSkillsByClass} />
      </Card>
      
      {/* Alumnos que Necesitan Atención */}
      <Card>
        <h2>⚠️ Alumnos que Necesitan Atención</h2>
        <DataTable 
          data={data.studentsAtRisk}
          columns={[
            { header: 'Nombre', accessor: 'name' },
            { header: 'Clase', accessor: 'classroom' },
            { header: 'Score Promedio', accessor: 'averageScore' },
            { header: 'Razón', accessor: 'reason' },
          ]}
        />
      </Card>
    </div>
  );
}
```

---

## 6. MECÁNICAS DE JUEGO (Game Design)




### 2.1. Core Loop
1.  **Briefing:** El usuario recibe una notificación de "Nueva Misión" en TaskHub.
2.  **Action:** El usuario navega a la App correspondiente (Mail, Files, Chat) y realiza la tarea.
3.  **Evaluation (AI):** La acción se envía a una Edge Function que la evalúa contra una **Rúbrica**.
4.  **Feedback:** El sistema devuelve un Score (0-100) y un comentario cualitativo.
5.  **Reward:** Si Score > 70, se otorga XP y se desbloquea la siguiente tarea.

### 2.2. Economía del Juego
*   **XP (Experiencia):** Determina el Nivel del usuario (Interno -> Junior -> Mid).
*   **Energy (Batería):** Recurso limitado (ej. 100%). Cada acción consume energía. Se recarga esperando (tiempo real) o completando mini-juegos de "descanso".
*   **Reputation:** Métrica oculta. Afecta cómo te tratan los NPCs. (Respuestas groseras bajan reputación).

---

## 3. MODELO DE DATOS (Supabase SQL Schema)

### 3.1. Tablas Core
```sql
-- Perfil del Estudiante
create table profiles (
  id uuid references auth.users primary key,
  username text unique,
  level int default 1,
  xp int default 0,
  energy int default 100,
  created_at timestamptz default now()
);

-- Definición de Misiones (Static Data)
create table missions (
  id text primary key, -- ej: 'mission_001_onboarding'
  title text not null,
  description text,
  role_level text check (role_level in ('intern', 'junior', 'mid')),
  config jsonb not null -- Estructura completa de la misión (ver 4.1)
);

-- Progreso del Usuario
create table user_missions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id),
  mission_id text references missions(id),
  status text check (status in ('active', 'completed', 'failed')),
  current_step_index int default 0,
  score_average float,
  started_at timestamptz default now(),
  completed_at timestamptz
);

-- Logs de Eventos (Telemetría para Analytics)
create table game_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id),
  event_type text, -- 'mail_sent', 'file_moved', 'app_opened'
  metadata jsonb,
  created_at timestamptz default now()
);
```

### 3.2. RLS Policies (Seguridad)
*   `profiles`: Users can read/update their own profile.
*   `missions`: Public read-only.
*   `user_missions`: Users can CRUD their own records.

---

## 4. ESTRUCTURA DE DATOS (JSON Schemas)

### 4.1. Mission Config (Payload Completo)
Este JSON define todo lo que ocurre en una misión. La App lo descarga y lo ejecuta localmente.

```json
{
  "id": "mission_001",
  "initial_state": {
    "mail": [
      { "id": "m1", "from": "boss@laurio.corp", "subject": "Bienvenido", "body": "..." }
    ],
    "files": [
      { "id": "f1", "name": "Manual.pdf", "path": "/Docs", "content_type": "pdf" }
    ]
  },
  "steps": [
    {
      "id": "step_1",
      "instruction": "Responde al correo de bienvenida confirmando tu asistencia.",
      "trigger": {
        "type": "mail_sent",
        "target_mail_id": "m1"
      },
      "rubric": {
        "criteria": "Professional Tone",
        "min_score": 70,
        "ai_prompt": "Evalúa si el usuario confirma asistencia y usa un tono formal."
      }
    }
  ]
}
```

---

## 5. ESPECIFICACIÓN DE APPS (Módulos)

### 5.1. 📧 Mail App (`/app/(os)/mail`)
*   **State Slice:** `useMailStore`
    *   `emails: Email[]`
    *   `drafts: Draft[]`
*   **Componentes:**
    *   `MailList`: FlatList optimizado. Soporta "Pull to Refresh" (simula buscar nuevos correos).
    *   `MailDetail`: Renderiza HTML sanitizado o Markdown.
    *   `ComposeModal`: Input multilínea. Botón "Enviar" dispara `AI Evaluation`.

### 5.2. 📂 Files App (`/app/(os)/files`)
*   **State Slice:** `useFileStore`
    *   `fileTree: Record<string, FileNode>` (Estructura plana normalizada por ID).
*   **Lógica:**
    *   No usa `expo-file-system`. Es puramente virtual.
    *   Al "abrir" un archivo, se muestra un `Modal` con un visor genérico (Text, Image, PDF Mock).

### 5.3. 💬 Chat App (`/app/(os)/chat`)
*   **State Slice:** `useChatStore`
    *   `threads: Thread[]`
*   **AI Interaction:**
    *   Cuando el usuario envía un mensaje, se llama a `edge-functions/chat-reply`.
    *   La IA recibe: Historial del chat + Contexto de la Misión + Personalidad del NPC.
    *   La IA responde simulando ser el compañero de trabajo.

---

## 6. INTEGRACIÓN CON IA (Llamadas Directas + Perfil del Jugador)

### 6.1. Arquitectura Simplificada (Sin Edge Functions)
*   **Estrategia:** Llamadas directas a OpenAI/Google Gemini desde el cliente.
*   **biblioteca:** `openai` SDK o `@google/generative-ai`.
*   **Seguridad:** API Key almacenada en servidor proxy (opcional) o con rate limiting en Supabase.

### 6.2. Perfil Virtual del Jugador (Player Profile)
Cada usuario tiene un **Perfil de Empleado Virtual** que se construye automáticamente:

```typescript
interface PlayerProfile {
  userId: string;
  level: string; // 'intern', 'junior', 'mid'
  stats: {
    totalEmailsSent: number;
    averageScore: number;
    tasksCompleted: number;
    hintsUsed: number;
  };
  personality: {
    communicationStyle: string; // 'informal', 'formal', 'mixed'
    strengths: string[];  // ['clarity', 'speed']
    weaknesses: string[]; // ['tone', 'grammar']
  };
  history: {
    recentActions: Action[]; // Últimas 10 acciones
    behaviorPattern: string; // "Tiende a responder rápido pero informal"
  };
}
```

**Ejemplo de Uso:**
Cuando el usuario envía un correo, la IA recibe:
```json
{
  "user_input": "Oye jefe, sí voy.",
  "player_profile": {
    "level": "intern",
    "stats": { "averageScore": 65 },
    "personality": {
      "communicationStyle": "informal",
      "weaknesses": ["tone", "formality"]
    }
  },
  "context": "El jefe pidió confirmar reunión a las 3 PM."
}
```

La IA responde de forma **personalizada**:
> "Veo que sigues usando un tono informal. Recuerda que en un ambiente corporativo, especialmente siendo pasante, es importante proyectar profesionalismo. Intenta: 'Estimado Sr. Director, confirmo mi asistencia a las 15:00. Saludos cordiales.'"

### 6.3. Service: `aiService.ts`
```typescript
import OpenAI from 'openai';
import { usePlayerProfile } from '@/store/usePlayerStore';

const openai = new OpenAI({ apiKey: process.env.EXPO_PUBLIC_OPENAI_KEY });

export async function evaluateEmail(params: {
  userReply: string;
  originalEmail: string;
  rubric: string;
}) {
  const profile = usePlayerProfile.getState().profile;
  
  const systemPrompt = `Eres un mentor corporativo. Evalúa la respuesta del empleado.
  
  PERFIL DEL EMPLEADO:
  - Nivel: ${profile.level}
  - Estilo: ${profile.personality.communicationStyle}
  - Debilidades conocidas: ${profile.personality.weaknesses.join(', ')}
  
  CONTEXTO: ${params.originalEmail}
  CRITERIO: ${params.rubric}
  `;
  
  const response = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: params.userReply }
    ],
    response_format: { type: 'json_object' },
  });
  
  return JSON.parse(response.choices[0].message.content);
}
```

---

## 7. ESTRUCTURA DE DIRECTORIOS DETALLADA

```
/laurio-mobile
  /app                     # Expo Router
    /_layout.tsx           # <Stack> Root + AuthProvider + QueryClientProvider
    /index.tsx             # Login / Landing
    /(os)                  # Authenticated Group
      /_layout.tsx         # <Tabs> oculto o Custom Layout con Dock
      /home.tsx            # Launcher Grid
      /mail/...
      /files/...
      /taskhub/...
  /src
    /components
      /atoms               # Button, Text, Icon (Tamagui)
      /molecules           # MailRow, FileCard, NotificationToast
      /organisms           # MailInbox, ChatWindow, TaskList
    /hooks                 # useAuth, useMissionEngine
    /store                 # zustand: useOSStore, usePlayerStore (perfil virtual)
    /services
      /supabase.ts         # Cliente tipado
      /ai.ts               # ⭐ Llamadas directas a OpenAI/Gemini + Player Profile
      /profileBuilder.ts   # Construcción automática del perfil del jugador
    /prompts               # ⭐ Prompts pre-configurados (JSON)
      /mail-evaluator.ts
      /chat-npc.ts
      /hint-generator.ts
    /types                 # TypeScript Interfaces (DB, Game State, Player Profile)
    /constants             # Theme, Configs
  /supabase
    /migrations            # SQL Files (profiles, user_missions, game_events)
```

---

## 8. GUÍA DE IMPLEMENTACIÓN PASO A PASO

1.  **Scaffold:** `npx create-expo-app@latest --template default` (TypeScript).
2.  **Config:** Instalar `tamagui`, `zustand`, `@supabase/supabase-js`, `expo-router`.
3.  **Database:** Correr migraciones SQL en Supabase Dashboard.
4.  **Auth:** Implementar Login simple (Email/Password) con Supabase Auth.
5.  **OS Layout:** Crear el componente `StatusBar` (con reloj y batería) y `Dock` de navegación.
6.  **Mail App:** Crear UI estática y conectarla al `useMailStore` con datos dummy.
7.  **AI Loop:** Crear Edge Function "Hello World" y conectarla al botón "Enviar" del correo.
---

## 15. EJEMPLO COMPLETO DE MISIÓN (JSON Config)

### 15.1. Misión: "Primer Día - Responder Correo de Bienvenida"

```json
{
  "id": "mission_001_first_day",
  "title": "Primer Día: Responder Correo de Bienvenida",
  "description": "Es tu primer día como pasante en Laurio Corp. Tu jefe te envió un correo de bienvenida. Debes responder de manera profesional confirmando que recibiste la información.",
  "role_level": "intern",
  "difficulty": "easy",
  "xp_reward": 100,
  "energy_cost": 10,
  "order_index": 1,
  "config": {
    "initial_state": {
      "mail": [
        {
          "id": "mail_001_welcome",
          "from": {
            "name": "Carlos Méndez",
            "email": "carlos.mendez@laurio.corp",
            "role": "Director de Recursos Humanos"
          },
          "to": "tu.email@laurio.corp",
          "subject": "¡Bienvenido a Laurio Corp!",
          "body": "Estimado/a pasante,\n\nEs un placer darte la bienvenida a Laurio Corp. A partir de hoy formas parte de nuestro equipo de Innovación Digital.\n\nTe adjunto el Manual del Empleado (puedes encontrarlo en la carpeta Documentos) y el horario de la primera semana.\n\nPor favor, confirma la recepción de este correo antes de las 15:00 de hoy.\n\nSaludos cordiales,\nCarlos Méndez\nDirector de RRHH",
          "timestamp": "2025-01-15T09:00:00Z",
          "read": false,
          "flagged": false,
          "archived": false,
          "attachments": [
            {
              "id": "file_manual",
              "name": "Manual_Empleado_2025.pdf",
              "size": 2048000,
              "type": "application/pdf"
            }
          ]
        }
      ],
      "files": [
        {
          "id": "file_manual",
          "name": "Manual_Empleado_2025.pdf",
          "path": "/Documentos/Manual_Empleado_2025.pdf",
          "type": "application/pdf",
          "size": 2048000,
          "content_summary": "El manual explica las políticas de la empresa: horarios (9-18h), código de vestimenta (business casual), uso de correo corporativo (siempre formal), días de vacaciones (15 días/año para pasantes).",
          "preview_available": true
        },
        {
          "id": "file_schedule",
          "name": "Horario_Semana_1.xlsx",
          "path": "/Documentos/Horario_Semana_1.xlsx",
          "type": "application/vnd.ms-excel",
          "size": 45000,
          "content_summary": "Lunes: Onboarding 9-12h, Martes: Reunión equipo 14h, Miércoles: Training 10h.",
          "preview_available": false
        }
      ],
      "chat": [],
      "tasks": []
    },
    "steps": [
      {
        "id": "step_1_read_email",
        "instruction": "Lee el correo de bienvenida de Carlos Méndez (Director de RRHH).",
        "trigger": {
          "type": "mail_opened",
          "mail_id": "mail_001_welcome"
        },
        "rubric": null,
        "auto_complete": true,
        "hint": "Revisa la bandeja de entrada (Inbox) de la app Mail."
      },
      {
        "id": "step_2_reply_email",
        "instruction": "Responde al correo confirmando que recibiste la información. Usa un tono formal y profesional adecuado para un ambiente corporativo.",
        "trigger": {
          "type": "mail_sent",
          "to": "carlos.mendez@laurio.corp",
          "in_reply_to": "mail_001_welcome"
        },
        "rubric": {
          "criteria": "Evalúa: (1) Formalidad del lenguaje (debe usar 'Estimado' o 'Sr./Sra.'), (2) Claridad en la confirmación, (3) Cierre profesional (ej: 'Saludos cordiales' o 'Atentamente'). Penalizar: tuteo, emojis, jerga, sarcasmo.",
          "ai_prompt": "Eres un mentor de comunicación corporativa. Evalúa si esta respuesta es adecuada para un pasante respondiendo a su jefe de RRHH en su primer día. Sé estricto con la formalidad pero constructivo en el feedback.",
          "passing_score": 70,
          "max_score": 100
        },
        "auto_complete": false,
        "hint": "Recuerda usar un saludo formal (ej: 'Estimado Sr. Méndez') y confirmar explícitamente que recibiste el manual y el horario."
      }
    ],
    "success_criteria": {
      "all_steps_completed": true,
      "min_average_score": 70
    },
    "rewards": {
      "xp": 100,
      "unlocks": ["mission_002_team_intro"]
    },
    "npc_reactions": {
      "on_success": {
        "from": "carlos.mendez@laurio.corp",
        "subject": "RE: ¡Bienvenido a Laurio Corp!",
        "body": "Perfecto, gracias por confirmar. ¡Te deseo mucho éxito en tu primer día!",
        "delay_seconds": 30
      },
      "on_failure": {
        "from": "carlos.mendez@laurio.corp",
        "subject": "RE: ¡Bienvenido a Laurio Corp!",
        "body": "He recibido tu respuesta, pero te sugiero revisar el Manual del Empleado, sección 'Comunicación Corporativa'. Es importante mantener un tono profesional en correos formales.",
        "delay_seconds": 30
      }
    }
  }
}
```

---

## 16. SEEDS DE DATOS INICIALES

### 16.1. Archivo: `supabase/seed.sql`

```sql
-- ============================================
-- LAURIO OS - SEED DATA
-- ============================================

-- 1. Limpiar datos existentes (solo en desarrollo)
truncate table ai_evaluations cascade;
truncate table game_events cascade;
truncate table user_missions cascade;
truncate table missions cascade;

-- 2. Insertar misiones de ejemplo
insert into missions (id, title, description, role_level, difficulty, config, xp_reward, energy_cost, order_index, is_active)
values
  (
    'mission_001_first_day',
    'Primer Día: Responder Correo de Bienvenida',
    'Es tu primer día como pasante en Laurio Corp. Tu jefe te envió un correo de bienvenida.',
    'intern',
    'easy',
    '{
      "initial_state": {
        "mail": [
          {
            "id": "mail_001_welcome",
            "from": {"name": "Carlos Méndez", "email": "carlos.mendez@laurio.corp"},
            "subject": "¡Bienvenido a Laurio Corp!",
            "body": "Estimado/a pasante,\\n\\nEs un placer darte la bienvenida...",
            "timestamp": "2025-01-15T09:00:00Z"
          }
        ],
        "files": [
          {
            "id": "file_manual",
            "name": "Manual_Empleado_2025.pdf",
            "path": "/Documentos/Manual_Empleado_2025.pdf"
          }
        ]
      },
      "steps": [
        {
          "id": "step_1_read_email",
          "instruction": "Lee el correo de bienvenida",
          "trigger": {"type": "mail_opened", "mail_id": "mail_001_welcome"}
        },
        {
          "id": "step_2_reply_email",
          "instruction": "Responde confirmando recepción",
          "trigger": {"type": "mail_sent", "to": "carlos.mendez@laurio.corp"},
          "rubric": {
            "criteria": "Evalúa formalidad y claridad",
            "passing_score": 70
          }
        }
      ]
    }'::jsonb,
    100,
    10,
    1,
    true
  ),
  (
    'mission_002_team_intro',
    'Presentación al Equipo',
    'Responde al correo de tu líder de equipo presentándote brevemente.',
    'intern',
    'easy',
    '{
      "initial_state": {
        "mail": [
          {
            "id": "mail_002_team",
            "from": {"name": "Ana Torres", "email": "ana.torres@laurio.corp"},
            "subject": "Presentación - Equipo Innovación",
            "body": "Hola! Soy Ana, líder del equipo. ¿Podrías presentarte en un correo? Cuéntanos tu formación y expectativas."
          }
        ]
      },
      "steps": [
        {
          "id": "step_1_reply_intro",
          "instruction": "Escribe un correo de presentación profesional",
          "rubric": {"passing_score": 75}
        }
      ]
    }'::jsonb,
    150,
    15,
    2,
    true
  ),
  (
    'mission_003_urgent_request',
    'Solicitud Urgente del Jefe',
    'Tu jefe necesita un archivo urgentemente. Encuéntralo y responde confirmando.',
    'intern',
    'medium',
    '{
      "initial_state": {
        "mail": [
          {
            "id": "mail_003_urgent",
            "from": {"name": "Carlos Méndez", "email": "carlos.mendez@laurio.corp"},
            "subject": "URGENTE: Reporte Q4",
            "body": "Necesito el Reporte_Q4.xlsx antes de las 14:00. ¿Puedes enviármelo?"
          }
        ],
        "files": [
          {
            "id": "file_q4",
            "name": "Reporte_Q4.xlsx",
            "path": "/Documentos/Reportes/Reporte_Q4.xlsx"
          }
        ]
      },
      "steps": [
        {
          "id": "step_1_find_file",
          "instruction": "Encuentra el archivo Reporte_Q4.xlsx",
          "trigger": {"type": "file_opened", "file_id": "file_q4"}
        },
        {
          "id": "step_2_reply_urgent",
          "instruction": "Responde confirmando que lo enviarás",
          "rubric": {"passing_score": 80}
        }
      ]
    }'::jsonb,
    200,
    20,
    3,
    true
  );

-- 3. Crear un usuario de prueba (opcional, para testing)
-- Nota: En producción, los usuarios se crean vía Supabase Auth
insert into profiles (id, username, email, full_name, level, xp, energy)
values
  (
    '00000000-0000-0000-0000-000000000001'::uuid,
    'test_intern',
    'test@laurio.corp',
    'Test User',
    'intern',
    0,
    100
  )
on conflict (id) do nothing;

-- 4. Comentario final
comment on table missions is 'Misiones estáticas del juego. Se cargan manualmente vía seeds.';
comment on table user_missions is 'Progreso de cada usuario en las misiones.';
```

---

## 17. CONFIGURACIÓN DE DESARROLLO LOCAL

### 17.1. Archivo: `docker-compose.yml` (Desarrollo)

```yaml
version: '3.8'

services:
  # Backend API (Node.js + Express)
  backend:
    build:
      context: ./apps/backend
      dockerfile: Dockerfile.dev
    ports:
      - "4000:4000"
    environment:
      - NODE_ENV=development
      - PORT=4000
      - SUPABASE_URL=${SUPABASE_URL}
      - SUPABASE_SERVICE_ROLE_KEY=${SUPABASE_SERVICE_ROLE_KEY}
      - OPENAI_API_KEY=${OPENAI_API_KEY}
      - JWT_SECRET=${JWT_SECRET}
    volumes:
      - ./apps/backend:/app
      - /app/node_modules
    depends_on:
      - supabase-db
    networks:
      - laurio-network

  # Supabase Local (PostgreSQL + API)
  supabase-db:
    image: supabase/postgres:15
    ports:
      - "5432:5432"
    environment:
      - POSTGRES_PASSWORD=your-super-secret-password
      - POSTGRES_DB=postgres
    volumes:
      - supabase-db-data:/var/lib/postgresql/data
      - ./supabase/migrations:/docker-entrypoint-initdb.d
    networks:
      - laurio-network

  # Supabase Studio (UI Admin)
  supabase-studio:
    image: supabase/studio:latest
    ports:
      - "3000:3000"
    environment:
      - SUPABASE_URL=http://localhost:8000
      - SUPABASE_ANON_KEY=${SUPABASE_ANON_KEY}
    depends_on:
      - supabase-db
    networks:
      - laurio-network

volumes:
  supabase-db-data:

networks:
  laurio-network:
    driver: bridge
```

### 17.2. Archivo: `Dockerfile.dev` (Backend)

```dockerfile
# apps/backend/Dockerfile.dev
FROM node:20-alpine

WORKDIR /app

# Copiar package.json y lockfile
COPY package*.json ./
RUN npm install

# Copiar código fuente
COPY . .

# Exponer puerto
EXPOSE 4000

# Desarrollo con hot reload
CMD ["npm", "run", "dev"]
```

---

## 18. CI/CD PIPELINE (GitHub Actions)

### 18.1. Archivo: `.github/workflows/ci.yml`

```yaml
name: CI/CD Pipeline

on:
  push:
    branches: [main, develop]
  pull_request:
    branches: [main, develop]

jobs:
  # Job 1: Lint y Type Check
  lint-and-typecheck:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      
      - name: Setup Node.js
        uses: actions/setup-node@v3
        with:
          node-version: '20'
          cache: 'npm'
      
      - name: Install dependencies
        run: npm ci
      
      - name: Lint
        run: npm run lint
      
      - name: Type check
        run: npm run typecheck

  # Job 2: Tests Backend
  test-backend:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:15
        env:
          POSTGRES_PASSWORD: postgres
          POSTGRES_DB: test_db
        ports:
          - 5432:5432
    steps:
      - uses: actions/checkout@v3
      
      - name: Setup Node.js
        uses: actions/setup-node@v3
        with:
          node-version: '20'
      
      - name: Install dependencies
        run: npm ci
      
      - name: Run backend tests
        run: npm run test:backend
        env:
          DATABASE_URL: postgresql://postgres:postgres@localhost:5432/test_db

  # Job 3: Build Mobile
  build-mobile:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      
      - name: Setup Node.js
        uses: actions/setup-node@v3
        with:
          node-version: '20'
      
      - name: Setup Expo
        uses: expo/expo-github-action@v8
        with:
          expo-version: latest
          token: ${{ secrets.EXPO_TOKEN }}
      
      - name: Install dependencies
        run: npm ci
      
      - name: Build (dry run)
        run: npx expo export --platform web

  # Job 4: Deploy Backend (solo en main)
  deploy-backend:
    needs: [lint-and-typecheck, test-backend]
    runs-on: ubuntu-latest
    if: github.ref == 'refs/heads/main'
    steps:
      - uses: actions/checkout@v3
      
      - name: Deploy to Cloud Run
        uses: google-github-actions/deploy-cloudrun@v1
        with:
          service: laurio-backend
          image: gcr.io/${{ secrets.GCP_PROJECT_ID }}/laurio-backend:${{ github.sha }}
          credentials: ${{ secrets.GCP_SA_KEY }}

  # Job 5: Deploy Supabase Migrations (solo en main)
  deploy-supabase:
    needs: [test-backend]
    runs-on: ubuntu-latest
    if: github.ref == 'refs/heads/main'
    steps:
      - uses: actions/checkout@v3
      
      - name: Install Supabase CLI
        run: |
          curl -sSfL https://supabase.com/install.sh | sh
      
      - name: Run migrations
        run: supabase db push
        env:
          SUPABASE_ACCESS_TOKEN: ${{ secrets.SUPABASE_ACCESS_TOKEN }}
          SUPABASE_DB_PASSWORD: ${{ secrets.SUPABASE_DB_PASSWORD }}
```

---

## 19. VARIABLES DE ENTORNO COMPLETAS

### 19.1. Frontend (`apps/mobile/.env.example`)

```bash
# ============================================
# LAURIO OS - MOBILE APP ENV VARS
# ============================================

# API Backend
EXPO_PUBLIC_API_URL=http://localhost:4000/api

# Supabase (solo para Auth)
EXPO_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=your-anon-key

# App Config
EXPO_PUBLIC_APP_ENV=development
EXPO_PUBLIC_APP_VERSION=1.0.0

# Feature Flags
EXPO_PUBLIC_ENABLE_OFFLINE_MODE=true
EXPO_PUBLIC_ENABLE_DEBUG_LOGS=true
```

### 19.2. Backend (`apps/backend/.env.example`)

```bash
# ============================================
# LAURIO OS - BACKEND API ENV VARS
# ============================================

# Server
NODE_ENV=development
PORT=4000
LOG_LEVEL=debug

# Supabase
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
SUPABASE_JWT_SECRET=your-jwt-secret

# OpenAI
OPENAI_API_KEY=sk-proj-xxx
OPENAI_MODEL=gpt-4o-mini
OPENAI_TEMPERATURE_DEFAULT=0.3
OPENAI_MAX_RETRIES=3

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000  # 15 minutos
RATE_LIMIT_MAX_REQUESTS=50

# CORS
CORS_ORIGIN=http://localhost:19006,https://laurio.app

# Analytics (opcional)
POSTHOG_API_KEY=your-posthog-key
SENTRY_DSN=your-sentry-dsn
```

### 19.3. Supabase Local (`supabase/.env.local`)

```bash
# Supabase Local Development
POSTGRES_PASSWORD=your-super-secret-password
JWT_SECRET=your-jwt-secret-with-at-least-32-characters
ANON_KEY=your-anon-key
SERVICE_ROLE_KEY=your-service-role-key
```

---

## 20. QUICK START GUIDE (Para Desarrolladores)

### 20.1. Requisitos Previos

- Node.js 20+
- Docker & Docker Compose
- Expo CLI (`npm install -g expo-cli`)
- Supabase CLI (`npm install -g supabase`)

### 20.2. Inicialización del Proyecto

```bash
# 1. Clonar el repositorio
git clone https://github.com/tu-org/laurio-monorepo.git
cd laurio-monorepo

# 2. Instalar dependencias (root + workspaces)
npm install

# 3. Copiar archivos de entorno
cp apps/mobile/.env.example apps/mobile/.env
cp apps/backend/.env.example apps/backend/.env
cp supabase/.env.local.example supabase/.env.local

# 4. Editar archivos .env con tus credenciales
# (SUPABASE_URL, OPENAI_API_KEY, etc.)

# 5. Iniciar base de datos local (Docker)
docker-compose up -d supabase-db

# 6. Ejecutar migraciones de Supabase
cd supabase
supabase db reset  # Crea esquema + carga seeds
cd ..

# 7. Iniciar backend (en terminal separada)
cd apps/backend
npm run dev  # Corre en http://localhost:4000

# 8. Iniciar mobile app (en otra terminal)
cd apps/mobile
npx expo start  # Abre en http://localhost:19006
```

### 20.3. Comandos Útiles

```bash
# Ejecutar todos los tests
npm run test

# Lint completo (mobile + backend)
npm run lint

# Type check
npm run typecheck

# Ver logs del backend
docker-compose logs -f backend

# Acceder a Supabase Studio
# http://localhost:3000

# Limpiar todo y reiniciar
docker-compose down -v
npm run clean
```

---

## 21. MÉTRICAS Y OBSERVABILIDAD

### 21.1. Stack de Observabilidad

```
┌─────────────────────────────────────────────┐
│         LAURIO OS - Observability           │
├─────────────────────────────────────────────┤
│                                             │
│  [Mobile App] ──> PostHog (Product Analytics)
│       │                                     │
│       ├──> Sentry (Error Tracking)          │
│       └──> Custom Events ──> Supabase       │
│                                             │
│  [Backend API] ──> Winston Logs ──> Cloud Logging
│       │                                     │
│       ├──> OpenTelemetry ──> Google Cloud Trace
│       └──> Custom Metrics ──> Prometheus    │
│                                             │
│  [Database] ──> Supabase Logs + pg_stat    │
└─────────────────────────────────────────────┘
```

### 21.2. Eventos Clave a Trackear

#### A. Product Analytics (PostHog/Supabase)

```typescript
// Eventos de engagement
trackEvent('app_opened', { platform: 'ios' | 'android' | 'web' });
trackEvent('mission_started', { missionId, difficulty, level });
trackEvent('mission_completed', { missionId, score, timeSpent });
trackEvent('email_sent', { missionId, attempt, score });
trackEvent('hint_requested', { missionId, stepIndex });
trackEvent('level_up', { newLevel, totalXp });

// Eventos de monetización
trackEvent('subscription_viewed', { plan: 'premium' });
trackEvent('subscription_purchased', { plan, price, currency });
trackEvent('trial_started', { plan });

// Eventos de retención
trackEvent('daily_login', { streakDays });
trackEvent('energy_depleted');
trackEvent('mission_abandoned', { missionId, stepCompleted });
```

#### B. Technical Metrics (Backend)

```typescript
// Performance
metrics.histogram('ai_evaluation_duration_ms', durationMs, {
  model: 'gpt-4o-mini',
  action_type: 'email_reply',
});

metrics.counter('ai_api_calls_total', 1, {
  status: 'success' | 'error',
  model: 'gpt-4o-mini',
});

// Rate Limiting
metrics.counter('rate_limit_exceeded', 1, { endpoint: '/api/ai/evaluate' });

// Database
metrics.gauge('active_users_count', activeUsers);
metrics.histogram('db_query_duration_ms', queryDurationMs, { table: 'profiles' });
```

### 21.3. Dashboards Sugeridos

#### Dashboard 1: Game Health
- DAU/MAU/WAU
- Tasa de conversión (signup → primera misión)
- Promedio de misiones completadas por usuario
- Distribución de niveles (Intern/Junior/Mid)

#### Dashboard 2: AI Performance
- Latencia promedio de evaluaciones
- Tasa de error de API OpenAI
- Tokens consumidos por día
- Costo promedio por evaluación

#### Dashboard 3: Engagement
- Tiempo promedio por sesión
- Frecuencia de uso de hints
- Tasa de abandono por misión
- Días de racha (streak) promedio

---

**FIN DEL BLUEPRINT v3.0**

> **Próximo Paso:** Crear el repositorio nuevo y ejecutar scaffolding inicial.
> Este documento contiene TODO lo necesario para implementar Laurio OS desde cero.

---

## 9. DETALLE DE INTERACCIONES IA Y ESTRUCTURA MODULAR

### 9.1. Estrategia de IA: "Generador & Evaluador"
El sistema utiliza dos tipos de agentes IA para cada módulo:
1.  **Generador (The World):** Crea contenido entrante (correos, chats) para dar vida al entorno.
2.  **Evaluador (The Mentor):** Analiza las acciones del usuario y da feedback pedagógico.

### 9.2. MÓDULO CORREO (Mail App) - Deep Dive

#### A. Estructura del Módulo
```typescript
// Types
interface Email {
  id: string;
  from: string; // "Boss <boss@laurio.corp>"
  subject: string;
  body: string; // HTML/Markdown
  isRead: boolean;
  type: 'mission_critical' | 'flavor' | 'spam';
  missionId?: string; // Si está atado a una misión específica
}

// Store Actions (Zustand)
sendEmail: (draft: Draft) => Promise<EvaluationResult>;
receiveEmail: (email: Email) => void;
```

#### B. Interacción 1: Generación de Correos (Incoming)
*   **Trigger:** Inicio de Misión o Evento de Tiempo (Cron).
*   **Lógica:**
    *   *Misión:* Se cargan correos pre-definidos en el JSON de la misión.
    *   *Flavor (Sabor):* La IA genera correos de "ruido" para realismo (Newsletter de la oficina, cumpleaños de un colega).
*   **Prompt (Flavor Generator):**
    > "Genera un correo corporativo breve y trivial para un pasante. Tono: Amigable pero irrelevante. Asunto: [Comida en la cocina / Objetos perdidos / Actualización de IT]."

#### C. Interacción 2: Evaluación de Respuesta (Outgoing)
*   **Trigger:** Usuario hace clic en "Enviar".
*   **Flujo de Datos:**
    1.  **Input:** `{ original_email_body, user_reply_body, sender_persona: "Strict Boss" }`
    2.  **Edge Function (`/api/ai/evaluate-mail`):**
        *   Analiza si la respuesta atiende los puntos clave del correo original.
        *   Analiza el tono (¿Es demasiado informal? ¿Es agresivo?).
        *   Analiza ortografía y claridad.
    3.  **Output (Feedback):**
        *   `score`: 85/100
        *   `feedback`: "Buena respuesta, pero olvidaste adjuntar el archivo solicitado."
        *   `npc_reply`: (Opcional) La IA genera la contra-respuesta del personaje.

#### D. Prompt System (Evaluador)
```text
ROLE: Eres un Mentor de Comunicación Corporativa.
TASK: Evalúa el correo del estudiante (Pasante) dirigido a su Jefe.
CONTEXT: El jefe pidió confirmar una reunión a las 3 PM.
INPUT: "Oye, sí llego."
CRITERIA:
1. Formalidad (0-10)
2. Claridad (0-10)
3. Cumplimiento (Sí/No)

OUTPUT JSON:
{
  "score": 30,
  "feedback": "Demasiado informal. Usa 'Estimado' y confirma la hora explícitamente.",
  "passed": false
}
```

### 9.3. MÓDULO CHAT (Team Chat) - Deep Dive

#### A. Estructura del Módulo
```typescript
interface Thread {
  id: string;
  contactId: string; // NPC ID
  messages: Message[];
}

interface NPC {
  id: string;
  name: string;
  role: string;
  personality: string; // "Helpful but busy", "Grumpy IT guy"
}
```

#### B. Interacción: Conversación Dinámica (RAG Simple)
*   **Trigger:** Usuario envía mensaje a un NPC.
*   **Desafío:** El NPC debe saber sobre la empresa ficticia (dónde están los archivos, políticas, etc.).
*   **Solución (Context Injection):**
    *   Al prompt de la IA se le inyecta un "Mini-Manual del Empleado" (JSON).
    *   *User:* "¿Dónde subo las facturas?"
    *   *System Prompt:* "Eres Ana, de Contabilidad. Usa este contexto: [Las facturas van en la carpeta /Finanzas/2025]. Responde brevemente."
    *   *AI Reply:* "Hola! Tienes que ponerlas en /Finanzas/2025. Avísame cuando estén."

### 9.4. MÓDULO TASKHUB (Gestor de Misiones)

#### A. Interacción: Pistas Dinámicas (Hints)
*   **Problema:** El usuario se atasca y no sabe qué hacer.
*   **Solución:** Botón "Pedir Pista a la IA".
*   **Lógica:**
    1.  La IA analiza el estado actual (`current_step`) y el historial de acciones recientes.
    2.  Genera una pista progresiva:
        *   *Nivel 1 (Sutil):* "¿Has revisado bien el correo del jefe?"
        *   *Nivel 2 (Directo):* "Debes buscar el archivo 'Reporte.pdf' en la carpeta Documentos."

---

## 10. ARQUITECTURA DE IA: WORKFLOWS Y PROFILE BUILDER

### 10.1. Filosofía: "Generator & Evaluator" (Simplificado)

A diferencia de sistemas académicos complejos (Alpha/Bravo/Charlie/Delta), Laurio OS usa **2 agentes principales**:

| Agente | Rol | Input | Output |
|--------|-----|-------|--------|
| **🎨 Generator (The World)** | Crea contenido entrante (correos NPC, mensajes, archivos ficticios). | `PlayerProfile` + `MissionContext` + `TemplatePrompt`. | Correo generado, mensaje de chat, archivo virtual. |
| **📊 Evaluator (The Mentor)** | Analiza acciones del usuario y da feedback pedagógico personalizado. | `UserAction` + `PlayerProfile` + `RubricPrompt`. | `{ score: number, feedback: string, profileUpdates: {} }`. |

**Ventaja clave:** El `PlayerProfile` fluye automáticamente a ambos agentes sin configuración manual.

---

### 10.2. Player Profile: Auto-actualización y Evolución

#### A. Estructura del Perfil (Expandida)
```typescript
interface PlayerProfile {
  userId: string;
  level: 'intern' | 'junior' | 'mid';
  
  stats: {
    totalEmailsSent: number;
    averageScore: number;       // Promedio global de evaluaciones
    tasksCompleted: number;
    hintsUsed: number;
    currentStreak: number;      // Días consecutivos jugando
  };
  
  personality: {
    communicationStyle: 'informal' | 'formal' | 'mixed';
    strengths: string[];        // ej: ['clarity', 'speed', 'empathy']
    weaknesses: string[];       // ej: ['tone', 'grammar', 'brevity']
    behaviorPattern: string;    // Generado por IA: "Responde rápido pero tiende a ser informal"
  };
  
  history: {
    recentActions: Action[];                    // Últimas 10 acciones (tipo, timestamp, score)
    lastEvaluationFeedback: string;             // Último feedback recibido
    improvementTrajectory: 'improving' | 'stable' | 'declining';
  };
  
  preferences: {
    preferredNPCTone: 'encouraging' | 'strict' | 'neutral';  // Adaptativo
    difficultyLevel: 'easy' | 'medium' | 'hard';             // Auto-ajustado
  };
}
```

#### B. Auto-actualización del Perfil (Profile Builder)

**Ubicación:** `src/services/profileBuilder.ts`

```typescript
export function updateProfileAfterEvaluation(
  currentProfile: PlayerProfile,
  evaluation: EvaluationResult,
  actionType: string
): PlayerProfile {
  const newProfile = { ...currentProfile };
  
  // 1. Actualizar stats básicas
  newProfile.stats.totalEmailsSent += (actionType === 'email_sent' ? 1 : 0);
  newProfile.stats.averageScore = calculateNewAverage(
    currentProfile.stats.averageScore,
    currentProfile.stats.totalEmailsSent,
    evaluation.score
  );
  
  // 2. Detectar y actualizar fortalezas/debilidades
  if (evaluation.score >= 85) {
    addStrength(newProfile, evaluation.detectedSkill); // ej: "clarity"
  } else if (evaluation.score < 60) {
    addWeakness(newProfile, evaluation.detectedIssue); // ej: "formality"
  }
  
  // 3. Actualizar patrón de comportamiento (cada 5 evaluaciones)
  if (newProfile.stats.totalEmailsSent % 5 === 0) {
    newProfile.personality.behaviorPattern = generateBehaviorPattern(newProfile);
  }
  
  // 4. Ajustar dificultad automáticamente
  if (newProfile.stats.averageScore > 80 && newProfile.stats.totalEmailsSent > 10) {
    newProfile.preferences.difficultyLevel = 'medium';
  }
  
  // 5. Guardar en historial
  newProfile.history.recentActions.unshift({
    type: actionType,
    timestamp: Date.now(),
    score: evaluation.score
  });
  newProfile.history.recentActions = newProfile.history.recentActions.slice(0, 10);
  
  return newProfile;
}
```

**Trigger:** Cada vez que `aiService.evaluateEmail()` devuelve un resultado, se llama automáticamente a `updateProfileAfterEvaluation`.

---

### 10.3. Prompts Pre-configurados por Módulo

**Ubicación:** `src/prompts/` (un archivo por módulo)

#### Archivo: `src/prompts/mail-evaluator.ts`
```typescript
export const MAIL_EVALUATOR_PROMPT = (params: {
  profile: PlayerProfile;
  originalEmail: string;
  userReply: string;
  rubric: string;
}) => `
ROLE: Eres un Mentor de Comunicación Corporativa que ayuda a ${params.profile.level === 'intern' ? 'pasantes' : 'empleados'}.

PERFIL DEL EMPLEADO:
- Nivel: ${params.profile.level.toUpperCase()}
- Estilo habitual: ${params.profile.personality.communicationStyle}
- Fortalezas conocidas: ${params.profile.personality.strengths.join(', ') || 'Ninguna detectada aún'}
- Debilidades conocidas: ${params.profile.personality.weaknesses.join(', ') || 'Ninguna detectada aún'}
- Patrón de comportamiento: ${params.profile.personality.behaviorPattern || 'Aún sin suficiente historial'}
- Último feedback: ${params.profile.history.lastEvaluationFeedback || 'Primera evaluación'}

CORREO ORIGINAL:
${params.originalEmail}

RESPUESTA DEL EMPLEADO:
${params.userReply}

CRITERIO DE EVALUACIÓN:
${params.rubric}

INSTRUCCIONES:
1. Evalúa la respuesta en una escala de 0-100.
2. Considera el nivel del empleado (los pasantes tienen más tolerancia a errores).
3. Si detectas una debilidad recurrente (ej. ${params.profile.personality.weaknesses[0]}), menciona: "Veo que sigues teniendo problemas con [debilidad]".
4. Si es una fortaleza nueva, felicita: "¡Bien! Ahora dominas [fortaleza]".
5. Proporciona feedback CONSTRUCTIVO, no sólo críticas.

OUTPUT (STRICT JSON):
{
  "score": <number 0-100>,
  "feedback": "<string: max 200 chars, tono ${params.profile.preferences.preferredNPCTone}>",
  "detectedSkill": "<string | null: fortaleza detectada en esta respuesta>",
  "detectedIssue": "<string | null: debilidad detectada en esta respuesta>",
  "suggestedImprovement": "<string: consejo específico>"
}
`;
```

#### Archivo: `src/prompts/chat-npc.ts`
```typescript
export const CHAT_NPC_PROMPT = (params: {
  profile: PlayerProfile;
  npcPersona: string;
  chatHistory: Message[];
  companyContext: Record<string, any>;
  userMessage: string;
}) => `
ROLE: Eres ${params.npcPersona}.

CONTEXTO DE LA EMPRESA FICTICIA:
- Archivos: ${JSON.stringify(params.companyContext.files)}
- Políticas: ${JSON.stringify(params.companyContext.policies)}

PERFIL DEL EMPLEADO QUE TE ESCRIBE:
- Nivel: ${params.profile.level}
- Tendencia: ${params.profile.personality.behaviorPattern}

HISTORIAL DEL CHAT (últimos 3 mensajes):
${params.chatHistory.slice(-3).map(m => `${m.sender}: ${m.text}`).join('\n')}

MENSAJE NUEVO DEL EMPLEADO:
${params.userMessage}

INSTRUCCIONES:
1. Responde simulando ser ${params.npcPersona}.
2. Si el empleado pregunta sobre archivos/políticas, usa el contexto de la empresa.
3. Ajusta tu tono según el nivel: ${params.profile.level === 'intern' ? 'Sé paciente y didáctico' : 'Sé directo y eficiente'}.
4. Si el empleado es recurrentemente informal (${params.profile.personality.communicationStyle === 'informal' ? 'SÍ' : 'NO'}), puedes hacer un comentario sutilmente correctivo.

OUTPUT (STRICT JSON):
{
  "message": "<string: tu respuesta como NPC>",
  "tone": "encouraging" | "neutral" | "corrective"
}
`;
```

---

### 10.4. Contratos Explícitos (Request/Response Schemas)

#### Single Email Evaluation Request
```typescript
interface EvaluateEmailRequest {
  userId: string;
  originalEmail: {
    from: string;
    subject: string;
    body: string;
  };
  userReply: string;
  rubric: string;                  // ej: "Evalúa formalidad y claridad"
  missionId?: string;
}
```

#### Evaluation Response
```typescript
interface EvaluationResponse {
  score: number;                   // 0-100
  passed: boolean;                 // true si score >= threshold
  feedback: string;
  detectedSkill: string | null;    // ej: "clarity"
  detectedIssue: string | null;    // ej: "informality"
  suggestedImprovement: string;
  npcReply?: string;               // Opcional: respuesta del NPC al correo
  
  diagnostics: {
    model: string;                 // "gpt-4o-mini"
    temperature: number;
    tokensUsed: number;
    durationMs: number;
  };
}
```

---

### 10.5. Logging Estructurado (Inspirado en Akademi)

**Prefijos estandarizados:**

```typescript
// src/services/aiService.ts
export const AI_LOG_PREFIXES = {
  GENERATOR: '🎨 [Generator]',
  EVALUATOR: '📊 [Evaluator]',
  PROFILE: '👤 [Profile]',
  ERROR: '❌ [AI Error]',
  RETRY: '🔄 [Retry]',
  SUCCESS: '✅ [AI Success]',
};

// Ejemplo de uso
console.log(`${AI_LOG_PREFIXES.EVALUATOR} Evaluando correo de usuario ${userId}`, {
  originalSubject: email.subject,
  userReplyLength: userReply.length,
  profileLevel: profile.level,
});

console.log(`${AI_LOG_PREFIXES.SUCCESS} Score obtenido: ${result.score}/100`, {
  durationMs: result.diagnostics.durationMs,
  model: result.diagnostics.model,
});
```

**Stages de diagnóstico:**

```typescript
type AIStage = 
  | 'profile_load'      // Cargando perfil del usuario
  | 'prompt_build'      // Construyendo prompt con contexto
  | 'api_call'          // Llamando a OpenAI/Gemini
  | 'response_parse'    // Parseando respuesta JSON
  | 'profile_update'    // Actualizando perfil post-evaluación
  | 'complete';         // Flujo completo

interface AIDiagnostics {
  stage: AIStage;
  attempt: number;
  temperature: number;
  modelUsed: string;
  tokensUsed?: number;
  durationMs: number;
  error?: string;
}
```

---

### 10.6. Servicio IA Completo (Refactorizado)

**Ubicación:** `src/services/aiService.ts`

```typescript
import OpenAI from 'openai';
import { usePlayerStore } from '@/store/usePlayerStore';
import { MAIL_EVALUATOR_PROMPT } from '@/prompts/mail-evaluator';
import { updateProfileAfterEvaluation } from './profileBuilder';
import { AI_LOG_PREFIXES } from './constants';

const openai = new OpenAI({ 
  apiKey: process.env.EXPO_PUBLIC_OPENAI_KEY,
  dangerouslyAllowBrowser: true  // Solo para prototipo; en prod usar proxy
});

export async function evaluateEmail(params: {
  originalEmail: { from: string; subject: string; body: string };
  userReply: string;
  rubric: string;
  missionId?: string;
}): Promise<EvaluationResponse> {
  
  const diagnostics: AIDiagnostics = {
    stage: 'profile_load',
    attempt: 1,
    temperature: 0.3,
    modelUsed: 'gpt-4o-mini',
    durationMs: 0,
  };
  
  const startTime = Date.now();
  
  try {
    // 1. Cargar perfil
    console.log(AI_LOG_PREFIXES.EVALUATOR, 'Iniciando evaluación', params);
    const profile = usePlayerStore.getState().profile;
    diagnostics.stage = 'prompt_build';
    
    // 2. Construir prompt con contexto del perfil
    const systemPrompt = MAIL_EVALUATOR_PROMPT({
      profile,
      originalEmail: params.originalEmail.body,
      userReply: params.userReply,
      rubric: params.rubric,
    });
    
    diagnostics.stage = 'api_call';
    
    // 3. Llamar a OpenAI con retry automático
    const response = await callWithRetry(() =>
      openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: params.userReply }
        ],
        response_format: { type: 'json_object' },
        temperature: diagnostics.temperature,
      })
    );
    
    diagnostics.stage = 'response_parse';
    diagnostics.tokensUsed = response.usage?.total_tokens;
    
    // 4. Parsear respuesta
    const evaluation = JSON.parse(response.choices[0].message.content || '{}');
    
    // 5. Actualizar perfil automáticamente
    diagnostics.stage = 'profile_update';
    const updatedProfile = updateProfileAfterEvaluation(
      profile,
      evaluation,
      'email_sent'
    );
    usePlayerStore.getState().setProfile(updatedProfile);
    
    diagnostics.stage = 'complete';
    diagnostics.durationMs = Date.now() - startTime;
    
    console.log(AI_LOG_PREFIXES.SUCCESS, `Evaluación completada en ${diagnostics.durationMs}ms`, {
      score: evaluation.score,
      passed: evaluation.score >= 70,
    });
    
    return {
      ...evaluation,
      passed: evaluation.score >= 70,
      diagnostics: {
        model: diagnostics.modelUsed,
        temperature: diagnostics.temperature,
        tokensUsed: diagnostics.tokensUsed || 0,
        durationMs: diagnostics.durationMs,
      },
    };
    
  } catch (error) {
    diagnostics.durationMs = Date.now() - startTime;
    diagnostics.error = error.message;
    
    console.error(AI_LOG_PREFIXES.ERROR, 'Error en evaluación', {
      stage: diagnostics.stage,
      error: error.message,
    });
    
    throw error;
  }
}

// Helper: Retry con backoff exponencial
async function callWithRetry<T>(
  fn: () => Promise<T>,
  maxRetries = 3
): Promise<T> {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      if (attempt === maxRetries) throw error;
      
      const delay = Math.min(1000 * Math.pow(2, attempt), 10000);
      console.log(AI_LOG_PREFIXES.RETRY, `Intento ${attempt}/${maxRetries} falló, reintentando en ${delay}ms`);
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
  throw new Error('Max retries reached');
}
```

---

### 10.7. Integración en el Flujo de Mail App

**Ubicación:** `src/components/apps/Mail/ComposeModal.tsx`

```typescript
const handleSend = async () => {
  setLoading(true);
  
  try {
    // 1. Evaluar con IA
    const evaluation = await aiService.evaluateEmail({
      originalEmail: selectedEmail,
      userReply: draftText,
      rubric: currentMission.rubric,
      missionId: currentMission.id,
    });
    
    // 2. Mostrar feedback
    setFeedback({
      score: evaluation.score,
      message: evaluation.feedback,
      passed: evaluation.passed,
    });
    
    // 3. Si pasó, avanzar misión
    if (evaluation.passed) {
      useMissionStore.getState().completeStep(currentMission.id);
    }
    
    // 4. Registrar telemetría
    trackEvent('email_evaluated', {
      score: evaluation.score,
      missionId: currentMission.id,
    });
    
  } catch (error) {
    setError('No se pudo evaluar el correo. Intenta de nuevo.');
  } finally {
    setLoading(false);
  }
};
```

---

### 10.8. Variables de Entorno y Configuración

```bash
# .env
EXPO_PUBLIC_OPENAI_KEY=sk-proj-xxx
EXPO_PUBLIC_AI_MODEL=gpt-4o-mini
EXPO_PUBLIC_AI_TEMPERATURE_DEFAULT=0.3
EXPO_PUBLIC_AI_MAX_RETRIES=3
EXPO_PUBLIC_AI_TIMEOUT_MS=30000
```

**Configuración en código:**

```typescript
// src/constants/aiConfig.ts
export const AI_CONFIG = {
  MODEL: process.env.EXPO_PUBLIC_AI_MODEL || 'gpt-4o-mini',
  TEMPERATURE: {
    DEFAULT: 0.3,
    CREATIVE: 0.7,    // Para generar variaciones de correos NPCs
    STRICT: 0.1,      // Para evaluaciones muy precisas
  },
  RETRY: {
    MAX_ATTEMPTS: 3,
    BASE_DELAY_MS: 1000,
    MAX_DELAY_MS: 10000,
  },
  TIMEOUTS: {
    EVALUATION: 30000,   // 30s
    GENERATION: 20000,   // 20s
  },
};
```

---

### 10.9. Mejoras Futuras (Post-MVP)

1. **Proxy Backend para API Keys** (seguridad):
   - Mover llamadas IA a Supabase Edge Function.
   - Implementar rate limiting por usuario.

2. **Cache de Evaluaciones** (performance):
   - Si el usuario envía el mismo correo 2 veces, devolver resultado cacheado.

3. **A/B Testing de Prompts**:
   - Variante A: Feedback "encouraging".
   - Variante B: Feedback "strict".
   - Medir qué genera mejor engagement.

4. **Fine-tuning de un modelo custom**:
   - Entrenar modelo específico para contexto corporativo latinoamericano.
   - Usar GPT-4o-mini como baseline y fine-tune con datos reales.

5. **Multi-idioma**:
   - Detectar idioma del usuario.
   - Ajustar prompts (español formal, español rioplatense, portugués Brasil).


---

## 10. UX/UI FLOWS Y WIREFRAMES TEXTUALES

### 10.1. Flujo de Onboarding (Primera Vez)
1.  **Splash Screen:** Logo de Laurio OS con animación de carga.
2.  **Login/Signup:**
    *   Formulario: Email, Password.
    *   Botón "Crear Cuenta" / "Iniciar Sesión".
    *   Opcional: "Continuar con Google" (Supabase OAuth).
3.  **Bienvenida Interactiva:**
    *   Video corto (30s) o animación explicando el concepto.
    *   "Eres un pasante. Completa tareas para subir de nivel."
4.  **Tutorial Guiado (Primera Misión):**
    *   Overlay con flechas: "Este es tu TaskHub. Aquí verás tus objetivos."
    *   Forzar al usuario a abrir Mail y leer el primer correo.

### 10.2. Flujo Principal (Core Gameplay)
```
Home (Launcher)
  ├─ [Mail Icon] → Inbox → Detalle → Compose → [AI Eval] → Feedback Modal
  ├─ [Files Icon] → Root Folder → Subfolder → File Preview
  ├─ [Chat Icon] → Contacts → Thread → Message Input → [AI Reply]
  └─ [TaskHub Icon] → Checklist → [Hint Button] → Hint Modal
```

### 10.3. Componentes UI Clave (Tamagui)

#### StatusBar (Top)
```tsx
<YStack bg="$background" borderBottomWidth={1} borderColor="$borderColor">
  <XStack jc="space-between" ai="center" px="$4" h={50}>
    <Text fontSize="$2">12:34 PM</Text>
    <XStack gap="$2">
      <BatteryIcon level={energy} />
      <NotificationBell count={unreadCount} />
    </XStack>
  </XStack>
</YStack>
```

#### Dock (Bottom)
```tsx
<XStack bg="$background" jc="space-around" py="$3" elevation={5}>
  <DockIcon icon="mail" label="Correo" onPress={() => router.push('/mail')} />
  <DockIcon icon="folder" label="Archivos" />
  <DockIcon icon="chat" label="Chat" />
  <DockIcon icon="tasks" label="Tareas" />
</XStack>
```

---

## 11. CONFIGURACIÓN TÉCNICA (Config Files)

### 11.1. `app.json` (Expo Config)
```json
{
  "expo": {
    "name": "Laurio OS",
    "slug": "laurio-os",
    "version": "1.0.0",
    "orientation": "portrait",
    "icon": "./assets/icon.png",
    "userInterfaceStyle": "automatic",
    "splash": {
      "image": "./assets/splash.png",
      "resizeMode": "contain",
      "backgroundColor": "#1a1a1a"
    },
    "plugins": [
      "expo-router",
      [
        "@tamagui/config-base/plugin",
        {
          "components": ["tamagui"],
          "config": "./tamagui.config.ts"
        }
      ]
    ],
    "experiments": {
      "typedRoutes": true
    }
  }
}
```

### 11.2. `tamagui.config.ts`
```typescript
import { createTamagui } from 'tamagui';
import { config } from '@tamagui/config/v3';

export default createTamagui({
  ...config,
  themes: {
    dark: {
      background: '#0a0a0a',
      backgroundHover: '#1a1a1a',
      color: '#e5e5e5',
      primary: '#3b82f6',
      success: '#10b981',
      error: '#ef4444',
    },
  },
});
```

### 11.3. Environment Variables (`.env`)
```bash
EXPO_PUBLIC_SUPABASE_URL=https://xxx.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=eyJxxx...
EXPO_PUBLIC_OPENAI_API_KEY=sk-xxx
```

---

## 12. ESTRATEGIA DE TESTING

### 12.1. Unit Tests (Jest)
*   **Cobertura Objetivo:** 70% en lógica de negocio.
*   **Qué testear:**
    *   Store actions (Zustand): `sendEmail`, `completeTask`.
    *   Helpers: `calculateXP(score)`, `isTaskComplete(task)`.
*   **Ejemplo:**
    ```typescript
    describe('useMailStore', () => {
      it('should mark email as read', () => {
        const { result } = renderHook(() => useMailStore());
        act(() => result.current.markAsRead('m1'));
        expect(result.current.emails[0].isRead).toBe(true);
      });
    });
    ```

### 12.2. Integration Tests (Detox / Maestro)
*   **Flujo Crítico:** Login → Ver Mail → Enviar Respuesta → Recibir Feedback.
*   **Herramienta:** Maestro (YAML sencillo para CI/CD).

### 12.3. Manual QA Checklist
- [ ] Mail App: Marcar como leído, archivar, buscar por asunto.
- [ ] Files App: Navegar carpetas, abrir PDF mock.
- [ ] Chat App: Enviar mensaje, recibir respuesta de NPC en <5s.
- [ ] TaskHub: Completar todas las tareas, ver animación de "Nivel Subido".

---

## 13. DEPLOYMENT & BUILD

### 13.1. Web (Vercel / Netlify)
```bash
npx expo export:web
# Deploy carpeta /web-build a Vercel
vercel --prod
```

### 13.2. iOS (TestFlight)
```bash
eas build --platform ios --profile preview
eas submit -p ios --latest
```

### 13.3. Android (Google Play Internal)
```bash
eas build --platform android --profile preview
eas submit -p android --latest
```

### 13.4. Estrategia de Releases
*   **Canales:**
    *   `production`: Para usuarios finales.
    *   `preview`: Para testers internos.
*   **Updates OTA:** Usar `expo-updates` para hotfixes sin pasar por App Stores.

---

## 14. MODELO DE NEGOCIO Y MONETIZACIÓN

### 14.1. Freemium
*   **Gratis:** Nivel "Interno" completo (5 misiones).
*   **Premium ($4.99/mes):**
    *   Desbloquear niveles "Junior" y "Mid".
    *   Pistas ilimitadas (sin costo en energía).
    *   Acceso a "Simulaciones Especiales" (ej. Crisis de Comunicación, Negociación).

### 14.2. B2B (Instituciones Educativas)
*   **Licencia por Aula:** $99/mes por hasta 30 estudiantes.
*   **Dashboard de Docente:** Ver progreso de todos los alumnos, analytics de habilidades.

### 14.3. Afiliados / Partnerships
*   Certificaciones digitales al completar niveles (Partnership con LinkedIn Learning / Coursera).

---

## 15. ANALYTICS Y MÉTRICAS

### 15.1. Eventos a Trackear (Supabase/PostHog)
*   `app_opened`
*   `mission_started` → `{ mission_id, role_level }`
*   `email_sent` → `{ score, feedback_length }`
*   `hint_requested` → `{ current_step, attempts }`
*   `level_up` → `{ new_level, xp_total }`
*   `subscription_purchased`

### 15.2. KPIs de Negocio
*   **DAU/MAU:** Usuarios activos diarios vs. mensuales.
*   **Retention D7/D30:** % de usuarios que regresan a los 7/30 días.
*   **Conversion Rate:** Gratis → Premium.
*   **ARPU:** Average Revenue Per User.

### 15.3. KPIs Pedagógicos
*   **Completion Rate:** % de misiones completadas vs. iniciadas.
*   **Average Score:** Promedio de scores de evaluación IA.
*   **Time to Complete:** Tiempo promedio por misión (target: <15 min).

---

## 16. ACCESIBILIDAD Y CONSIDERACIONES FINALES

### 16.1. Accessibility (a11y)
*   **Screen Readers:** Etiquetar todos los iconos con `accessibilityLabel`.
*   **Font Scaling:** Respetar preferencias del sistema (Dynamic Type en iOS).
*   **Contraste de Colores:** WCAG AA compliant (4.5:1 mínimo).

### 16.2. Performance Optimization
*   **Lazy Loading:** Cargar módulos de Apps solo cuando se abren.
*   **Image Optimization:** Usar WebP, comprimir assets.
*   **Memo/Callback:** Evitar re-renders innecesarios en listas largas.

### 16.3. Edge Cases & Error Handling
*   **Sin Conexión:** Mostrar mensaje "Modo Offline. Las evaluaciones IA estarán disponibles al reconectar."
*   **API Failure:** Retry automático 3 veces con backoff exponencial.
*   **Cierre Inesperado:** Guardar estado cada 30s (Auto-save).
