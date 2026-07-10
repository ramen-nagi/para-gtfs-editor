const { createClient } = supabase;

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const _supabase = createClient(supabaseUrl, supabaseAnonKey);

async function fetchStops() {
    const {data, error} = await _supabase
        .from('stops')
        .select('*')
        .limit(30);
    
    if (error) {
        console.error('Error fetching data:', error.message)
        return
    }

    console.log('Your data:', data)
}

fetchStops();