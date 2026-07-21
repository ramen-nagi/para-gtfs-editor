const { createClient } = supabase;

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const editorSecret = import.meta.env.VITE_EDITOR_SECRET;

export const _supabase = createClient(supabaseUrl, supabaseAnonKey, {
  global: {
    headers: {
      'x-gtfs-editor-secret': editorSecret,
    },
  },
});

export async function getValidStops(minLatLng, maxLatLng) {
    if (!minLatLng.lat || !maxLatLng.lat) return;

    const {data, error} = await _supabase
        .from('stops')
        .select('*')
        .gte('stop_lat', minLatLng.lat)
        .lte('stop_lat', maxLatLng.lat)
        .gte('stop_lon', minLatLng.lng)
        .lte('stop_lon', maxLatLng.lng);
    
    if (error) {
        console.error('Error fetching data:', error.message);
        return;
    }

    return data;
}

export async function deleteRoute(routeId) {
    const { error } = await _supabase
        .from('routes')
        .delete()
        .eq('route_id', routeId);

    if (error) {
        console.error(`Failed to delete route ${routeId}:`, error.message);
        alert(`Database Error: ${error.message}`);
        return false;
    }

    return true;
}

export async function updateRoute(currentRouteLongName, newRouteLongName) {
    const { data, error } = await _supabase
        .from('routes')
        .update({ route_long_name: newRouteLongName })
        .eq('route_long_name', currentRouteLongName)
        .select();

    if (error) {
        console.error(`Failed to update route name:`, error.message);
        alert(`Database Error: ${error.message}`);
        return false;
    }

    if (!data || data.length === 0) {
        console.error(`Update failed: 0 rows affected. Check RLS policies.`);
        alert(`Update Failed: Permission denied by database policies or route not found.`);
        return false;
    }

    return true;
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

export async function saveStopTimes(tripId, stopTimesArray) {
    const { error: deleteError } = await _supabase
        .from('stop_times')
        .delete()
        .eq('trip_id', tripId);

    if (deleteError) {
        console.error(`Failed to clear old stop times for trip ${tripId}:`, deleteError.message);
        alert(`Clear Error: ${deleteError.message}`);
        return false;
    }

    if (stopTimesArray.length === 0) return true;

    const { error: insertError } = await _supabase
        .from('stop_times')
        .insert(stopTimesArray);

    if (insertError) {
        console.error(`Failed to insert new stop times for trip ${tripId}:`, insertError.message);
        alert(`Insert Error: ${insertError.message}`);
        return false;
    }

    return true;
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

export async function createNewStop(stopId, stopName, lat, lon) {
    if (!stopId || !stopName || !lat || !lon) return false;

    const { error } = await _supabase
        .from('stops')
        .insert([{
            stop_id: stopId,
            stop_name: stopName,
            stop_lat: lat,
            stop_lon: lon
        }]);

    if (error) {
        console.error('Error inserting new stop:', error.message);
        alert(`Failed to save stop: ${error.message}`);
        return false;
    }

    return true;
}

export async function updateStop(stopId, stopName, stopLat, stopLon) {
    const { error } = await _supabase
        .from('stops')
        .update({
            stop_name: stopName,
            stop_lat: stopLat,
            stop_lon: stopLon
        })
        .eq('stop_id', stopId);

    if (error) {
        console.error(`Failed to update stop ${stopId}:`, error.message);
        alert(`Database Error during stop update: ${error.message}`);
        return false;
    }

    return true;
}

export async function deleteStop(stopId) {
    const { error } = await _supabase
        .from('stops')
        .delete()
        .eq('stop_id', stopId);

    if (error) {
        console.error(`Failed to delete stop ${stopId}:`, error.message);
        
        if (error.code === '23503') {
            alert(`Cannot delete stop ${stopId} because it is currently used in active trip sequences (stop_times). Remove it from those trips first.`);
        } else {
            alert(`Database Error: ${error.message}`);
        }
        return false;
    }

    return true;
}

export async function deleteStopsBatch(stopIdsArray) {
    if (!stopIdsArray || stopIdsArray.length === 0) return false;
    
    const { error } = await _supabase
        .from('stops')
        .delete()
        .in('stop_id', stopIdsArray);

    if (error) {
        console.error(`Failed to batch delete stops:`, error.message);
        if (error.code === '23503') {
            alert("Mass deletion aborted: Some selected stops are currently being used in active trip sequences (stop_times). Please clear them from your trip schedules first.");
        } else {
            alert(`Database Error during mass deletion: ${error.message}`);
        }
        return false;
    }

    return true;
}


export async function getNextStopId() {
    const { data, error } = await _supabase
        .rpc('get_next_ltfrb_stop_id');

    if (error) {
        console.error("Failed to compute next stop ID via RPC:", error.message);
        alert("Error generating next stop ID: " + error.message);
        return 'LTFRB_0001';
    }

    return data || 'LTFRB_0001';
}
