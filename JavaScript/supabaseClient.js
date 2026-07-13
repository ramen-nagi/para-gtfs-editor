const { createClient } = supabase;

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const _supabase = createClient(supabaseUrl, supabaseAnonKey);

export async function getValidStops(minLatLng, maxLatLng) {
    if (!minLatLng.lat || !maxLatLng.lat) return;

    const {data, error} = await _supabase
        .from('stops')
        .select('*')
        .gte('stop_lat', minLatLng.lat)
        .lte('stop_lat', maxLatLng.lat)
        .gte('stop_lon', minLatLng.lng)
        .lte('stop_lon', maxLatLng.lng)
        .limit(5);
    
    if (error) {
        console.error('Error fetching data:', error.message)
        return
    }

    console.log('Your data:', data)
}