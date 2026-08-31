const { createClient } = supabase;

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const _supabase = createClient(supabaseUrl, supabaseAnonKey);

export async function isAdmin(userId) {
    if (!userId) return false;
    const { data, error } = await _supabase
        .from('admin_users')
        .select('user_id')
        .eq('user_id', userId)
        .maybeSingle();
    if (error) {
        console.error('Failed to verify administrator access:', error);
        throw error;
    }
    return Boolean(data);
}

export async function getValidStops(minLatLng, maxLatLng) {
    if (!minLatLng.lat || !maxLatLng.lat) return;
    const allStops = [];
    const pageSize = 1000;
    for (let start = 0; ; start += pageSize) {
        const { data, error } = await _supabase
            .from('stops')
            .select('*')
            .gte('stop_lat', minLatLng.lat)
            .lte('stop_lat', maxLatLng.lat)
            .gte('stop_lon', minLatLng.lng)
            .lte('stop_lon', maxLatLng.lng)
            .range(start, start + pageSize - 1);
        if (error) {
            console.error('Error fetching data:', error.message);
            return;
        }
        allStops.push(...(data || []));
        if (!data || data.length < pageSize) break;
    }
    return allStops;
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
        .select('trip_id, stop_sequence, stop_id, stops(stop_name, stop_lat, stop_lon)')
        .eq('trip_id', tripId)
        .order('stop_sequence', { ascending: true });

    if (error) {
        console.error('Error fetching stop times:', error.message);
        return [];
    }
    return data;
}

export async function saveStopTimes(tripId, stopTimesArray) {
    const stopIds = stopTimesArray.map(row => row.stop_id);
    const { error } = await _supabase.rpc('replace_trip_stop_times', {
        p_trip_id: tripId,
        p_stop_ids: stopIds
    });
    if (error) {
        console.error(`Failed to replace stop times for trip ${tripId}:`, error.message);
        alert(`Save Error: ${error.message}`);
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

export async function generateRouteId(vehiclePrefix) {
    const { data, error } = await _supabase
        .from('routes')
        .select('route_id')
        .ilike('route_id', `%${vehiclePrefix}%`)
        .order('route_id', { ascending: false })
        .limit(1);
    
    if (error) {
        alert(error.message || error);
        return null;
    }

    let numberAsInt = 0;

    if (data && data.length > 0 && data[0].route_id) {
        const routeId = data[0].route_id;
        const match = routeId.match(/\d+/);
        numberAsInt = match ? parseInt(match[0], 10) : 0;
    }

    const nextNumber = numberAsInt + 1;

    const newRouteId = `LTFRB_${vehiclePrefix}${nextNumber}`;
    return newRouteId;
}

export async function generateTwoTripIds() {
    try {
        const { data, error } = await _supabase
            .from('trips')
            .select('trip_id')
            .order('trip_id', { ascending: false })
            .limit(1);

        if (error) throw error;

        let tripIdAsNumber = 0;

        if (data && data.length > 0 && data[0].trip_id) {
            const parsedNum = parseInt(data[0].trip_id.trim(), 10);
            if (!isNaN(parsedNum)) {
                tripIdAsNumber = parsedNum;
            }
        }

        const tripId1 = `${tripIdAsNumber + 1}`;
        const tripId2 = `${tripIdAsNumber + 2}`;

        return [tripId1, tripId2];
    } catch (err) {
        console.error("Error in generateTwoTripIds:", err);
        
        const timestamp = Date.now();
        return [`${timestamp}`, `${timestamp + 1}`];
    }
}

export async function generateNextTripId() {
    let highest = 0;
    const pageSize = 1000;
    for (let start = 0; ; start += pageSize) {
        const { data, error } = await _supabase
            .from('trips')
            .select('trip_id')
            .range(start, start + pageSize - 1);
        if (error) throw error;
        (data || []).forEach(row => {
            const value = Number.parseInt(String(row.trip_id).trim(), 10);
            if (Number.isSafeInteger(value)) highest = Math.max(highest, value);
        });
        if (!data || data.length < pageSize) break;
    }
    return String(highest + 1);
}

export async function createTripForRoute(routeId, tripId) {
    const { error } = await _supabase
        .from('trips')
        .insert([{ route_id: routeId, trip_id: tripId }]);
    if (error) {
        console.error('Failed to create trip:', error.message);
        alert(`Error creating trip: ${error.message}`);
        return false;
    }
    return true;
}

export async function createNewRoute(routeId, routeLongName, tripIdsArray) {
    try {
        let routeType;

        if (routeId.includes('TODA')) {
            routeType = 1;
        } else if (routeId.includes('PUJ')) {
            routeType = 3
        } else if (routeId.includes('PUB')) {
            routeType = 4;
        } else if (routeId.includes('UVE')) {
            routeType = 5;
        } else {
            routeType = 3;
        }

        if (!Array.isArray(tripIdsArray) || tripIdsArray.length < 2) {
            alert('At least two trip IDs are required to create a route.');
            return false;
        }

        const { error } = await _supabase.rpc('create_route_with_trips', {
            p_route_id: routeId,
            p_route_long_name: routeLongName,
            p_route_type: routeType,
            p_trip_ids: tripIdsArray
        });

        if (error) {
            console.error("Failed to create route and trips:", error);
            alert(`Error creating route: ${error.message}`);
            return false;
        }

        return true;
    } catch (err) {
        console.error("Unexpected failure inside createNewRoute():", err);
        alert(`An unexpected error occurred while creating the route: ${err.message}`);
        return false;
    }
}
