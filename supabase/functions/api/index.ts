// Supabase Edge Function "api": the whole LoanGuard backend. Deploy with:  supabase functions deploy api --no-verify-jwt
// (--no-verify-jwt because people sign in with our own session tokens, not Supabase Auth. See supabase/README.md.)
// @ts-nocheck  (the shared code is plain JavaScript)
import postgres from 'npm:postgres@3.4.5'
import { createApp } from '../_shared/app.js'
import { sqlOptions } from '../_shared/db.js'

// SUPABASE_DB_URL is provided to every Edge Function. A DATABASE_URL secret (the pooler "transaction" connection string) wins if you set it.
const url = Deno.env.get('DATABASE_URL') || Deno.env.get('SUPABASE_DB_URL')
const sql = postgres(url, sqlOptions)
// Sign-in on the live site is by Google only: typed-email sign-in is switched off here whatever the secrets say.
const app = createApp({ sql, env: { ...Deno.env.toObject(), DEMO_LOGIN: '' } })

Deno.serve((req: Request) => app.handle(req))
