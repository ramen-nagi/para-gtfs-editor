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

        const { error: routeError } = await _supabase
            .from('routes')
            .insert([
                {
                    route_id: routeId,
                    route_long_name: routeLongName,
                    route_type: routeType,
                    route_desc: null
                }
            ]);

        if (routeError) {
            console.error("Failed to insert into routes table:", routeError);
            alert(`Error creating route record: ${routeError.message}`);
            return false;
        }

        const [tripId1, tripId2] = tripIdsArray;

        const { error: tripsError } = await _supabase
            .from('trips')
            .insert([
                {
                    route_id: routeId,
                    trip_id: tripId1,
                    trip_headsign: null,
                    direction_id: null,
                    shape_id: null
                },
                {
                    route_id: routeId,
                    trip_id: tripId2,
                    trip_headsign: null,
                    direction_id: null,
                    shape_id: null
                }
            ]);

        if (tripsError) {
            console.error("Failed to insert into trips table:", tripsError);
            alert(`Route created, but failed to create associated trips: ${tripsError.message}`);
            return false;
        }

        return true;
    } catch (err) {
        console.error("Unexpected failure inside createNewRoute():", err);
        alert(`An unexpected error occurred while creating the route: ${err.message}`);
        return false;
    }
}