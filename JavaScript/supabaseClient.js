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

    return data;
}

export async function searchRoutes(userInput) {
    if (!userInput.trim()) return [];
    const words = userInput.trim().split(/\s+/);

    let query = _supabase
        .from('routes')
        .select('*');

    words.forEach(word => {
        query = query.ilike('route_long_name', `%${word}%`);
    });

    const { data, error } = await query.limit(5);

    if (error) {
        console.error('Error querying routes:', error.message);
        return [];
    }

    return data;
}

export async function getTripsByRoute(routeId) {
    if (!routeId) return [];

    const { data, error } = await _supabase
        .from('trips')
        .select('*')
        .eq('route_id', routeId);

    if (error) {
        console.error('Error fetching trips:', error.message);
        return [];
    }

    return data;
}