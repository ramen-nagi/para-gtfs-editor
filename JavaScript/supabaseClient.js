const { createClient } = supabase;

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const _supabase = createClient(supabaseUrl, supabaseAnonKey);

console.log('Supabase Instance: ', _supabase);