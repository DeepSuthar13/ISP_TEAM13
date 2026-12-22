// Settings come from the environment: Supabase "secrets" on the real server, a .env file on your own computer.
// This works the same in Deno (Supabase Edge Functions) and in Node.
export const ENV = () => {
  try { if (globalThis.Deno?.env?.toObject) return globalThis.Deno.env.toObject() } catch { /* no permission */ }
  return globalThis.process?.env ?? {}
}
