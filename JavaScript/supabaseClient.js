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

export async function getStopTimesForTrip(tripId) {
    if (!tripId) return [];

    const { data, error } = await _supabase
        .from('stop_times')
        .select('trip_id, stop_sequence, stop_id, stops(stop_lat, stop_lon)')
        .eq('trip_id', tripId)
        .order('stop_sequence', { ascending: true });

    if (error) {
        console.error('Error fetching stop times:', error.message);
        return [];
    }
    return data;
}

export async function createTripWithStopTimes(routeId, tripId, stopTimes) {
    const { error: tripError } = await _supabase
        .from('trips')
        .insert([{ trip_id: tripId, route_id: routeId }]);

    if (tripError && !tripError.message.includes('duplicate key')) {
        console.error('Error inserting new trip reference:', tripError.message);
        alert(`Database error: ${tripError.message}`);
        return false;
    }

    const { error: deleteError } = await _supabase
        .from('stop_times')
        .delete()
        .eq('trip_id', tripId);

    if (deleteError) {
        console.error('Error clearing old sequence:', deleteError.message);
        return false;
    }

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