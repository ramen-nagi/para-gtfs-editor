export function createMapController(containerId) {
  const map = L.map(containerId, { minZoom: 12 }).setView(
    [14.588174988912147, 121.04466079942593],
    14,
  );
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);
  const stopsLayer = L.layerGroup().addTo(map);
  const routeLineLayer = L.layerGroup().addTo(map);
  const activeTripStopsLayer = L.layerGroup().addTo(map);
  const coordinatesCache = {};
  const markerCache = {};

  return {
    map,
    stopsLayer,
    routeLineLayer,
    activeTripStopsLayer,
    coordinatesCache,
    markerCache,
    invalidateSize: () => map.invalidateSize(),
    clearStops: () => {
      stopsLayer.clearLayers();
      Object.keys(markerCache).forEach((key) => delete markerCache[key]);
    },
    clearTrip: () => {
      routeLineLayer.clearLayers();
      activeTripStopsLayer.clearLayers();
    },
    drawSequence(stopIds, getCoordinates) {
      this.clearTrip();
      const points = [];
      stopIds.forEach((stopId, index) => {
        const coords = getCoordinates(stopId);
        if (!coords) return;
        const point = [coords.lat, coords.lon];
        points.push(point);
        L.marker(point)
          .bindPopup(`Sequence #${index + 1}<br>Stop ID: ${stopId}`)
          .addTo(activeTripStopsLayer);
      });
      if (points.length > 1)
        L.polyline(points, { color: "#3b82f6", weight: 4, opacity: 0.9 }).addTo(
          routeLineLayer,
        );
    },
  };
}
