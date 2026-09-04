export function createMapController(containerId) {
  const map = L.map(containerId, { minZoom: 12, keyboard: true }).setView(
    [14.588174988912147, 121.04466079942593],
    14,
  );
  const mapContainer = map.getContainer();
  mapContainer.setAttribute(
    "aria-label",
    "Interactive map. Use the arrow keys to pan.",
  );

  const arrowKeyOffsets = {
    ArrowLeft: [-map.options.keyboardPanDelta, 0],
    ArrowRight: [map.options.keyboardPanDelta, 0],
    ArrowUp: [0, -map.options.keyboardPanDelta],
    ArrowDown: [0, map.options.keyboardPanDelta],
  };

  const usesArrowKeysForEditing = (target) => {
    if (!(target instanceof Element)) return false;
    if (target.closest('[role="dialog"]:not([hidden])')) return true;
    if (
      target.closest(
        'textarea, select, [contenteditable]:not([contenteditable="false"])',
      )
    ) {
      return true;
    }

    const input = target.closest("input");
    if (!input) return false;
    return !["button", "checkbox", "radio", "reset", "submit"].includes(
      input.type,
    );
  };

  const keepArrowKeyNavigationAvailable = (event) => {
    const offset = arrowKeyOffsets[event.key];
    if (
      !offset ||
      event.defaultPrevented ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.isComposing ||
      mapContainer.closest("[hidden]") ||
      usesArrowKeysForEditing(event.target)
    ) {
      return;
    }

    event.preventDefault();
    map.panBy(offset);
  };

  // Leaflet only handles arrow keys while its container has focus. Keep map
  // panning available after the user interacts with other, non-editable UI.
  window.addEventListener("keydown", keepArrowKeyNavigationAvailable);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);
  const stopsLayer = L.layerGroup().addTo(map);
  const stopRadiusLayer = L.layerGroup().addTo(map);
  const allRoutesLayer = L.layerGroup().addTo(map);
  const routeLineLayer = L.layerGroup().addTo(map);
  const activeTripStopsLayer = L.layerGroup().addTo(map);
  const coordinatesCache = {};
  const markerCache = {};

  return {
    map,
    stopsLayer,
    stopRadiusLayer,
    allRoutesLayer,
    routeLineLayer,
    activeTripStopsLayer,
    coordinatesCache,
    markerCache,
    destroy: () => {
      window.removeEventListener("keydown", keepArrowKeyNavigationAvailable);
      map.remove();
    },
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
