# LaurioV4 - Professional Roleplay Simulator

A mobile-first professional training platform with AI-powered evaluation.

## Project Structure

```
/laurio-monorepo
  /apps
    /mobile              # React Native + Expo (iOS, Android, Web)
    /backend             # Node.js + Express + Supabase
    /dashboard           # Next.js (Future)
  /packages
    /shared              # TypeScript types (DB schemas, API contracts)
    /ui                  # Tamagui components
    /ui-web              # Web components
    /config              # Shared config
  /supabase
    /migrations          # SQL migrations
    /seed.sql            # Seed data
```

## Setup

### Prerequisites
- Node.js 18+
- pnpm 9+
- Supabase account
- OpenAI API key

### Installation

1. Install dependencies:
```bash
pnpm install
```

2. Set up environment variables:
```bash
cd apps/backend
cp .env.example .env
# Edit .env with your Supabase and OpenAI credentials
```

3. Run database migrations:
- Create a Supabase project
- Run the SQL from `supabase/migrations/001_initial_schema.sql` in the SQL editor
- Run the SQL from `supabase/seed.sql` to add sample data

### Development

Start the backend:
```bash
cd apps/backend
pnpm dev
```

The server will run on `http://localhost:3000`

## API Endpoints

### Missions
- `GET /api/missions` - Get all available missions
- `POST /api/missions/:id/start` - Start a mission
- `PATCH /api/missions/:id/submit` - Submit mission step

### AI Evaluation
- `POST /api/ai/evaluate` - Evaluate user action

## Tech Stack

- **Backend**: Node.js, Express, TypeScript
- **Database**: PostgreSQL (Supabase)
- **AI**: OpenAI GPT-4o-mini
- **Mobile**: React Native, Expo (coming soon)
- **Monorepo**: Turborepo, pnpm workspaces
