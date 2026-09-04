const { createClient } = supabase;

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const _supabase = createClient(supabaseUrl, supabaseAnonKey);

export async function isAdmin(userId) {
  if (!userId) return false;
  const { data, error } = await _supabase
    .from("admin_users")
    .select("user_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) {
    console.error("Failed to verify administrator access:", error);
    throw error;
  }
  return Boolean(data);
}

export async function getValidStops(minLatLng, maxLatLng) {
  if (!minLatLng.lat || !maxLatLng.lat) return;
  const { data, error } = await _supabase
    .from("stops")
    .select("*")
    .gte("stop_lat", minLatLng.lat)
    .lte("stop_lat", maxLatLng.lat)
    .gte("stop_lon", minLatLng.lng)
    .lte("stop_lon", maxLatLng.lng)
    .limit(1000);
  if (error) {
    console.error("Error fetching data:", error.message);
    return;
  }
  return data || [];
}

export async function deleteRoute(routeId) {
  const { error } = await _supabase
    .from("routes")
    .delete()
    .eq("route_id", routeId);

  if (error) {
    console.error(`Failed to delete route ${routeId}:`, error.message);
    alert(`Database Error: ${error.message}`);
    return false;
  }

  return true;
}

export async function updateRoute(currentRouteLongName, newRouteLongName) {
  const { data, error } = await _supabase
    .from("routes")
    .update({ route_long_name: newRouteLongName })
    .eq("route_long_name", currentRouteLongName)
    .select();

  if (error) {
    console.error(`Failed to update route name:`, error.message);
    alert(`Database Error: ${error.message}`);
    return false;
  }

  if (!data || data.length === 0) {
    console.error(`Update failed: 0 rows affected. Check RLS policies.`);
    alert(
      `Update Failed: Permission denied by database policies or route not found.`,
    );
    return false;
  }

  return true;
}

export async function searchRoutes(userInput) {
  if (!userInput.trim()) return [];

  const words = userInput.trim().split(/\s+/);
  let query = _supabase.from("routes").select("route_id, route_long_name");

  words.forEach((word) => {
    query = query.ilike("route_long_name", `%${word}%`);
  });

  const { data, error } = await query.limit(10);

  if (error) {
    console.error("Error querying routes:", error.message);
    return [];
  }
  return data;
}

export async function getTripsByRoute(routeId) {
  if (!routeId) return [];

  const { data, error } = await _supabase
    .from("trips")
    .select("trip_id")
    .eq("route_id", routeId);

  if (error) {
    console.error("Error fetching associated trips:", error.message);
    return [];
  }
  return data;
}

const OVERVIEW_PAGE_SIZE = 1000;
const OVERVIEW_TRIP_BATCH_SIZE = 50;

async function getAllRows(table, columns, orderColumns) {
  const rows = [];

  for (let start = 0; ; start += OVERVIEW_PAGE_SIZE) {
    let query = _supabase
      .from(table)
      .select(columns)
      .range(start, start + OVERVIEW_PAGE_SIZE - 1);
    orderColumns.forEach((column) => {
      query = query.order(column, { ascending: true });
    });
    const { data, error } = await query;

    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < OVERVIEW_PAGE_SIZE) break;
  }

  return rows;
}

export async function getRepresentativeTripsForAllRoutes() {
  const [routes, trips] = await Promise.all([
    getAllRows("routes", "route_id, route_long_name", ["route_id"]),
    getAllRows("trips", "route_id, trip_id", ["route_id", "trip_id"]),
  ]);
  const representativeByRoute = new Map();

  trips.forEach((trip) => {
    if (!representativeByRoute.has(trip.route_id)) {
      representativeByRoute.set(trip.route_id, trip.trip_id);
    }
  });

  return routes.map((route) => ({
    ...route,
    trip_id: representativeByRoute.get(route.route_id) || null,
  }));
}

export async function getStopTimesForTripsWithinBounds(tripIds, bounds) {
  if (!tripIds?.length || !bounds) return [];

  const rows = [];
  for (
    let batchStart = 0;
    batchStart < tripIds.length;
    batchStart += OVERVIEW_TRIP_BATCH_SIZE
  ) {
    const tripBatch = tripIds.slice(
      batchStart,
      batchStart + OVERVIEW_TRIP_BATCH_SIZE,
    );

    for (let pageStart = 0; ; pageStart += OVERVIEW_PAGE_SIZE) {
      const { data, error } = await _supabase
        .from("stop_times")
        .select(
          "trip_id, stop_sequence, stop_id, stops!inner(stop_name, stop_lat, stop_lon)",
        )
        .in("trip_id", tripBatch)
        .gte("stops.stop_lat", bounds.south)
        .lte("stops.stop_lat", bounds.north)
        .gte("stops.stop_lon", bounds.west)
        .lte("stops.stop_lon", bounds.east)
        .order("trip_id", { ascending: true })
        .order("stop_sequence", { ascending: true })
        .range(pageStart, pageStart + OVERVIEW_PAGE_SIZE - 1);

      if (error) throw error;
      rows.push(...(data || []));
      if (!data || data.length < OVERVIEW_PAGE_SIZE) break;
    }
  }

  return rows;
}

export async function getStopTimesForTrip(tripId) {
  if (!tripId) return [];

  const { data, error } = await _supabase
    .from("stop_times")
    .select(
      "trip_id, stop_sequence, stop_id, stops(stop_name, stop_lat, stop_lon)",
    )
    .eq("trip_id", tripId)
    .order("stop_sequence", { ascending: true });

  if (error) {
    console.error("Error fetching stop times:", error.message);
    return [];
  }
  return data;
}

export async function saveStopTimes(tripId, stopTimesArray) {
  const stopIds = stopTimesArray.map((row) => row.stop_id);
  const { error } = await _supabase.rpc("replace_trip_stop_times", {
    p_trip_id: tripId,
    p_stop_ids: stopIds,
  });
  if (error) {
    console.error(
      `Failed to replace stop times for trip ${tripId}:`,
      error.message,
    );
    alert(`Save Error: ${error.message}`);
    return false;
  }
  return true;
}

export async function createTripWithStopTimes(routeId, tripId, stopTimes) {
  const { error: tripError } = await _supabase
    .from("trips")
    .insert([{ trip_id: tripId, route_id: routeId }]);

  if (tripError && !tripError.message.includes("duplicate key")) {
    console.error("Error inserting new trip reference:", tripError.message);
    alert(`Database error: ${tripError.message}`);
    return false;
  }

  const { error: deleteError } = await _supabase
    .from("stop_times")
    .delete()
    .eq("trip_id", tripId);

  if (deleteError) {
    console.error("Error clearing old sequence:", deleteError.message);
    return false;
  }

  const { error: stopsError } = await _supabase
    .from("stop_times")
    .insert(stopTimes);

  if (stopsError) {
    console.error("Error saving stop times rows:", stopsError.message);
    alert(`Database error: ${stopsError.message}`);
    return false;
  }

  return true;
}

export async function createNewStop(stopId, stopName, lat, lon) {
  if (!stopId || !stopName || !lat || !lon) return false;

  const { error } = await _supabase.from("stops").insert([
    {
      stop_id: stopId,
      stop_name: stopName,
      stop_lat: lat,
      stop_lon: lon,
    },
  ]);

  if (error) {
    console.error("Error inserting new stop:", error.message);
    alert(`Failed to save stop: ${error.message}`);
    return false;
  }

  return true;
}

export async function updateStop(stopId, stopName, stopLat, stopLon) {
  const { error } = await _supabase
    .from("stops")
    .update({
      stop_name: stopName,
      stop_lat: stopLat,
      stop_lon: stopLon,
    })
    .eq("stop_id", stopId);

  if (error) {
    console.error(`Failed to update stop ${stopId}:`, error.message);
    alert(`Database Error during stop update: ${error.message}`);
    return false;
  }

  return true;
}

export async function deleteStop(stopId) {
  const { error } = await _supabase
    .from("stops")
    .delete()
    .eq("stop_id", stopId);

  if (error) {
    console.error(`Failed to delete stop ${stopId}:`, error.message);

    if (error.code === "23503") {
      alert(
        `Cannot delete stop ${stopId} because it is currently used in active trip sequences (stop_times). Remove it from those trips first.`,
      );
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
    .from("stops")
    .delete()
    .in("stop_id", stopIdsArray);

  if (error) {
    console.error(`Failed to batch delete stops:`, error.message);
    if (error.code === "23503") {
      alert(
        "Mass deletion aborted: Some selected stops are currently being used in active trip sequences (stop_times). Please clear them from your trip schedules first.",
      );
    } else {
      alert(`Database Error during mass deletion: ${error.message}`);
    }
    return false;
  }

  return true;
}

export async function getNextStopId() {
  const { data, error } = await _supabase.rpc("get_next_ltfrb_stop_id");

  if (error) {
    console.error("Failed to compute next stop ID via RPC:", error.message);
    alert("Error generating next stop ID: " + error.message);
    return "LTFRB_0001";
  }

  return data || "LTFRB_0001";
}

export async function generateRouteId(vehiclePrefix) {
  const routeIdPrefix = `LTFRB_${vehiclePrefix}`;
  let highestRouteNumber = 0;
  const pageSize = 1000;

  for (let start = 0; ; start += pageSize) {
    const { data, error } = await _supabase
      .from("routes")
      .select("route_id")
      .ilike("route_id", `${routeIdPrefix}%`)
      .order("route_id", { ascending: true })
      .range(start, start + pageSize - 1);

    if (error) {
      alert(error.message || error);
      return null;
    }

    (data || []).forEach((row) => {
      const routeId = String(row.route_id || "");
      const suffix = routeId.slice(routeIdPrefix.length);
      if (
        routeId.toUpperCase().startsWith(routeIdPrefix.toUpperCase()) &&
        /^\d+$/.test(suffix)
      ) {
        highestRouteNumber = Math.max(
          highestRouteNumber,
          Number.parseInt(suffix, 10),
        );
      }
    });

    if (!data || data.length < pageSize) break;
  }

  return `${routeIdPrefix}${highestRouteNumber + 1}`;
}

export async function generateTwoTripIds() {
  try {
    const firstTripId = await generateNextTripId();
    const firstTripNumber = Number.parseInt(firstTripId, 10);
    return [firstTripId, String(firstTripNumber + 1)];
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
      .from("trips")
      .select("trip_id")
      .range(start, start + pageSize - 1);
    if (error) throw error;
    (data || []).forEach((row) => {
      const value = Number.parseInt(String(row.trip_id).trim(), 10);
      if (Number.isSafeInteger(value)) highest = Math.max(highest, value);
    });
    if (!data || data.length < pageSize) break;
  }
  return String(highest + 1);
}

export async function createTripForRoute(routeId, tripId) {
  const { error } = await _supabase
    .from("trips")
    .insert([{ route_id: routeId, trip_id: tripId }]);
  if (error) {
    console.error("Failed to create trip:", error.message);
    alert(`Error creating trip: ${error.message}`);
    return false;
  }
  return true;
}

async function getSourceStopIds(tripId) {
  const { data, error } = await _supabase
    .from("stop_times")
    .select("stop_id")
    .eq("trip_id", tripId)
    .order("stop_sequence", { ascending: true });

  if (error) throw error;
  if (!data || data.length === 0) {
    throw new Error(`Source trip ${tripId} has no stop times to copy.`);
  }

  return data.map((row) => row.stop_id);
}

export async function createNewRoute(
  routeId,
  routeLongName,
  tripIdsArray,
  sourceTripIdsArray = [],
) {
  let routeCreated = false;
  try {
    let routeType;

    if (routeId.includes("TODA")) {
      routeType = 1;
    } else if (routeId.includes("PUJ")) {
      routeType = 3;
    } else if (routeId.includes("PUB")) {
      routeType = 4;
    } else if (routeId.includes("UVE")) {
      routeType = 5;
    } else if (routeId.includes("PUMJ")) {
      routeType = 7;
    } else {
      routeType = 3;
    }

    if (!Array.isArray(tripIdsArray) || tripIdsArray.length < 2) {
      alert("At least two trip IDs are required to create a route.");
      return false;
    }

    if (
      !Array.isArray(sourceTripIdsArray) ||
      (sourceTripIdsArray.length > 0 &&
        sourceTripIdsArray.length !== tripIdsArray.length)
    ) {
      alert("Choose one source trip for each new trip, or disable copying.");
      return false;
    }

    // Read all source data before creating anything so an invalid or empty
    // source trip cannot leave behind a partially created route.
    const copiedStopIds = await Promise.all(
      sourceTripIdsArray.map((tripId) => getSourceStopIds(tripId)),
    );

    const { error } = await _supabase.rpc("create_route_with_trips", {
      p_route_id: routeId,
      p_route_long_name: routeLongName,
      p_route_type: routeType,
      p_trip_ids: tripIdsArray,
    });

    if (error) {
      console.error("Failed to create route and trips:", error);
      alert(`Error creating route: ${error.message}`);
      return false;
    }

    routeCreated = true;

    for (let index = 0; index < copiedStopIds.length; index += 1) {
      const { error: copyError } = await _supabase.rpc(
        "replace_trip_stop_times",
        {
          p_trip_id: tripIdsArray[index],
          p_stop_ids: copiedStopIds[index],
        },
      );
      if (copyError) throw copyError;
    }

    return true;
  } catch (err) {
    console.error("Unexpected failure inside createNewRoute():", err);
    if (routeCreated) {
      const { error: rollbackError } = await _supabase
        .from("routes")
        .delete()
        .eq("route_id", routeId);
      if (rollbackError) {
        console.error("Failed to roll back incomplete route:", rollbackError);
        alert(
          `The route was created, but its stop times could not be copied (${err.message}). The incomplete route could not be removed automatically: ${rollbackError.message}`,
        );
        return false;
      }
    }
    alert(`Unable to create the route: ${err.message}`);
    return false;
  }
}
