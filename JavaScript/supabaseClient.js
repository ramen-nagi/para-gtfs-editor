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
        .limit(30);
    
    if (error) {
        console.error('Error fetching data:', error.message);
        return;
    }

    return data;
}

export async function searchRoutes(userInput) {
    if (!userInput.trim()) return [];

    const words = userInput.trim().split(/\s+/);
    let query = _supabase.from('routes').select('route_id, route_long_name');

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

export async function createTripWithStopTimes(routeId, tripId, stopTimes) {
    // 1. Insert the parent trip reference row first to satisfy foreign key structures
    const { error: tripError } = await _supabase
        .from('trips')
        .insert([{ trip_id: tripId, route_id: routeId }]);

    if (tripError) {
        console.error('Error inserting new trip reference:', tripError.message);
        alert(`Database error: ${tripError.message}`);
        return false;
    }

    // 2. Insert batch array payload into stop_times
    const { error: stopsError } = await _supabase
        .from('stop_times')
        .insert(stopTimes);

    if (stopsError) {
        console.error('Error saving stop times rows:', stopsError.message);
        alert(`Database error: ${stopsError.message}`);
        return false;
    }

    return true;
}

export async function getTripsByRoute(routeId) {
    if (!routeId) return [];

    const { data, error } = await _supabase
        .from('trips')
        .select('trip_id')
        .eq('route_id', routeId);

    if (error) {
        console.error('Error fetching associated trips:', error.message);
        return [];
    }
    return data;
}