import {
  getValidStops,
  searchRoutes,
  getTripsByRoute,
  getRepresentativeTripsForAllRoutes,
  getStopTimesForTripsWithinBounds,
  getStopTimesForTrip,
  saveStopTimes,
  createNewStop,
  updateStop,
  deleteStop,
  getNextStopId,
  deleteRoute,
  updateRoute,
  deleteStopsBatch,
  generateRouteId,
  generateTwoTripIds,
  generateNextTripId,
  createTripForRoute,
  createNewRoute,
} from "./supabaseClient.js";
import { createMapController } from "./mapController.js";
import { initializeLocationSearch } from "./locationSearch.js";
import { validateTripStopIds } from "./tripEditor.js";
import { validateNewRoute } from "./routeEditor.js";
import { validateStop } from "./stopEditor.js";
import { makeClearableInput } from "./clearableInput.js";
import { createStopPopup } from "./stopMarkerPopup.js";
import { showConfirm } from "./dialog.js";

const mapController = createMapController("map");
let map = mapController.map;
initializeLocationSearch(map);

window.addEventListener("gtfs-editor-visible", () => {
  window.setTimeout(() => map.invalidateSize(), 100);
});

const markerMapCache = mapController.markerCache;

const stopsLayer = mapController.stopsLayer;
const stopRadiusLayer = mapController.stopRadiusLayer;
const allRoutesLayer = mapController.allRoutesLayer;
const routeLineLayer = mapController.routeLineLayer;
const activeTripStopsLayer = mapController.activeTripStopsLayer;

const stopCoordinatesCache = mapController.coordinatesCache;
const stopDataCache = {};
const stopRadiusCache = {};
const DEFAULT_STOP_RADIUS_METERS = 400;
let activePolyline = null;
let currentSelectedRouteId = null;
let currentRouteTrips = [];
let allRoutesLoaded = false;
let representativeRouteTrips = null;
let routeOverviewRequest = 0;

const loadAllRoutesButton = document.getElementById("load-all-routes-btn");
const allRoutesStatus = document.getElementById("all-routes-status");

let minLatLng = {};
let maxLatLng = {};

function visibleMapBounds() {
  const bounds = map.getBounds();
  return {
    south: bounds.getSouth(),
    north: bounds.getNorth(),
    west: bounds.getWest(),
    east: bounds.getEast(),
  };
}

function routeTooltip(route) {
  const tooltip = document.createElement("span");
  tooltip.textContent = `${route.route_long_name || route.route_id} (${route.route_id}) · Trip ${route.trip_id}`;
  return tooltip;
}

async function refreshAllRoutesForBounds() {
  if (!allRoutesLoaded) return;

  const requestId = ++routeOverviewRequest;
  allRoutesStatus.hidden = false;
  allRoutesStatus.textContent = "Loading routes in the current map view…";

  try {
    if (!representativeRouteTrips) {
      representativeRouteTrips = await getRepresentativeTripsForAllRoutes();
    }

    const routesWithTrips = representativeRouteTrips.filter(
      (route) => route.trip_id,
    );
    const stopTimes = await getStopTimesForTripsWithinBounds(
      routesWithTrips.map((route) => route.trip_id),
      visibleMapBounds(),
    );
    if (!allRoutesLoaded || requestId !== routeOverviewRequest) return;

    const stopTimesByTrip = new Map();
    stopTimes.forEach((stopTime) => {
      if (!stopTime.stops) return;
      if (!stopTimesByTrip.has(stopTime.trip_id)) {
        stopTimesByTrip.set(stopTime.trip_id, []);
      }
      stopTimesByTrip.get(stopTime.trip_id).push(stopTime);
    });

    allRoutesLayer.clearLayers();
    let visibleRoutes = 0;
    routesWithTrips.forEach((route) => {
      const points = (stopTimesByTrip.get(route.trip_id) || [])
        .sort((a, b) => a.stop_sequence - b.stop_sequence)
        .map((stopTime) => [
          Number(stopTime.stops.stop_lat),
          Number(stopTime.stops.stop_lon),
        ])
        .filter(([lat, lon]) => Number.isFinite(lat) && Number.isFinite(lon));

      if (points.length < 2) return;
      visibleRoutes += 1;
      L.polyline(points, {
        color: "#3b82f6",
        weight: 3,
        opacity: 0.7,
      })
        .bindTooltip(routeTooltip(route))
        .addTo(allRoutesLayer);
    });

    const routeWord = visibleRoutes === 1 ? "route" : "routes";
    allRoutesStatus.textContent = `${visibleRoutes} ${routeWord} visible · ${stopTimes.length} stop times in view`;
  } catch (error) {
    if (!allRoutesLoaded || requestId !== routeOverviewRequest) return;
    console.error("Failed to load the route overview:", error);
    allRoutesLayer.clearLayers();
    allRoutesStatus.textContent = `Unable to load routes: ${error.message || "database request failed"}`;
  }
}

loadAllRoutesButton.addEventListener("click", async () => {
  if (allRoutesLoaded) {
    allRoutesLoaded = false;
    representativeRouteTrips = null;
    routeOverviewRequest += 1;
    allRoutesLayer.clearLayers();
    allRoutesStatus.hidden = true;
    loadAllRoutesButton.textContent = "Load all routes";
    return;
  }

  allRoutesLoaded = true;
  loadAllRoutesButton.disabled = true;
  loadAllRoutesButton.textContent = "Loading routes…";
  await refreshAllRoutesForBounds();
  loadAllRoutesButton.disabled = false;
  loadAllRoutesButton.textContent = "Clear all routes";
});

let routeOverviewRefreshTimer = null;
map.on("moveend", () => {
  if (!allRoutesLoaded) return;
  window.clearTimeout(routeOverviewRefreshTimer);
  routeOverviewRefreshTimer = window.setTimeout(refreshAllRoutesForBounds, 250);
});

async function getCornerCoordinates(requestId = loadStopsRequest) {
  const bounds = map.getBounds();

  const southWest = bounds.getSouthWest();
  const northEast = bounds.getNorthEast();

  minLatLng.lat = southWest.lat;
  minLatLng.lng = southWest.lng;

  maxLatLng.lat = northEast.lat;
  maxLatLng.lng = northEast.lng;

  const stopsData = await getValidStops(minLatLng, maxLatLng);
  if (requestId !== loadStopsRequest || !loadStopsToggle.checked) return;
  stopsLayer.clearLayers();
  clearStopRadii();
  for (let key in markerMapCache) delete markerMapCache[key];

  if (!stopsData) return;

  const center = map.getCenter();
  stopsData
    .sort((a, b) => {
      const distanceFromCenter = (stop) =>
        Math.pow(stop.stop_lat - center.lat, 2) +
        Math.pow(stop.stop_lon - center.lng, 2);
      return distanceFromCenter(a) - distanceFromCenter(b);
    })
    .slice(0, 20)
    .forEach((stop) => {
      stopCoordinatesCache[stop.stop_id] = {
        lat: stop.stop_lat,
        lon: stop.stop_lon,
      };
      stopDataCache[stop.stop_id] = stop;

      const marker = L.marker([stop.stop_lat, stop.stop_lon]);

      const popupContainer = document.createElement("div");
      popupContainer.className = "stop-marker-popup";

      const viewModeDiv = document.createElement("div");
      const titleNode = document.createElement("strong");
      titleNode.className = "stop-marker-popup__name";
      titleNode.textContent = stop.stop_name;
      titleNode.title = stop.stop_name;
      const lineBreak = document.createElement("br");
      const idLabel = document.createTextNode("ID: ");
      const codeNode = document.createElement("code");
      codeNode.textContent = stop.stop_id;
      const coordsBreak = document.createElement("br");
      const coordsDisplay = document.createElement("small");
      coordsDisplay.style.color = "#6b7280";
      coordsDisplay.textContent = `${stop.stop_lat.toFixed(5)}, ${stop.stop_lon.toFixed(5)}`;

      viewModeDiv.appendChild(titleNode);
      viewModeDiv.appendChild(lineBreak);
      viewModeDiv.appendChild(idLabel);
      viewModeDiv.appendChild(codeNode);
      viewModeDiv.appendChild(coordsBreak);
      viewModeDiv.appendChild(coordsDisplay);

      const editModeDiv = document.createElement("div");
      editModeDiv.style.display = "none";

      const labelEditName = document.createElement("label");
      labelEditName.textContent = "Edit Stop Name:";
      labelEditName.style.fontSize = "12px";
      labelEditName.style.fontWeight = "bold";

      const inputEditName = document.createElement("input");
      inputEditName.type = "text";
      inputEditName.value = stop.stop_name;
      inputEditName.style.width = "100%";
      inputEditName.style.marginBottom = "6px";
      inputEditName.style.padding = "4px";

      const labelEditCoords = document.createElement("label");
      labelEditCoords.textContent = "Coordinates (Lat, Lon):";
      labelEditCoords.style.fontSize = "12px";
      labelEditCoords.style.fontWeight = "bold";

      const inputEditCoords = document.createElement("input");
      inputEditCoords.type = "text";
      inputEditCoords.value = `${stop.stop_lat}, ${stop.stop_lon}`;
      inputEditCoords.style.width = "100%";
      inputEditCoords.style.marginBottom = "10px";
      inputEditCoords.style.padding = "4px";
      inputEditCoords.placeholder = "e.g. 14.588, 121.044";
      let originalCoordinates = null;
      marker.on("dragend", async () => {
        const position = marker.getLatLng();
        inputEditCoords.value = `${position.lat.toFixed(6)}, ${position.lng.toFixed(6)}`;
        const previous = { lat: stop.stop_lat, lon: stop.stop_lon };
        const success = await updateStop(
          stop.stop_id,
          stop.stop_name,
          position.lat,
          position.lng,
        );
        if (success) {
          stop.stop_lat = position.lat;
          stop.stop_lon = position.lng;
          stopCoordinatesCache[stop.stop_id] = {
            lat: position.lat,
            lon: position.lng,
          };
          coordsDisplay.textContent = `${position.lat.toFixed(5)}, ${position.lng.toFixed(5)}`;
          drawSequenceRoute();
        } else {
          marker.setLatLng([previous.lat, previous.lon]);
          inputEditCoords.value = `${previous.lat}, ${previous.lon}`;
        }
      });

      const btnSaveUpdate = document.createElement("button");
      btnSaveUpdate.textContent = "Save Changes";
      btnSaveUpdate.style.width = "100%";
      btnSaveUpdate.style.background = "#10b981";
      btnSaveUpdate.style.color = "white";
      btnSaveUpdate.style.border = "none";
      btnSaveUpdate.style.padding = "4px";
      btnSaveUpdate.style.borderRadius = "4px";
      btnSaveUpdate.style.cursor = "pointer";
      btnSaveUpdate.style.fontWeight = "bold";
      btnSaveUpdate.style.marginBottom = "8px";

      editModeDiv.appendChild(labelEditName);
      editModeDiv.appendChild(inputEditName);
      editModeDiv.appendChild(labelEditCoords);
      editModeDiv.appendChild(inputEditCoords);
      editModeDiv.appendChild(btnSaveUpdate);

      const buttonGroup = document.createElement("div");
      buttonGroup.style.display = "flex";
      buttonGroup.style.gap = "6px";
      buttonGroup.style.marginTop = "8px";

      const btnUpdate = document.createElement("button");
      btnUpdate.textContent = "Update";
      btnUpdate.style.width = "70%";
      btnUpdate.style.background = "#3b82f6";
      btnUpdate.style.color = "white";
      btnUpdate.style.border = "none";
      btnUpdate.style.padding = "6px 8px";
      btnUpdate.style.borderRadius = "4px";
      btnUpdate.style.cursor = "pointer";
      btnUpdate.style.fontWeight = "bold";

      const btnDelete = document.createElement("button");
      btnDelete.textContent = "Delete";
      btnDelete.style.width = "30%";
      btnDelete.style.background = "#ef4444";
      btnDelete.style.color = "white";
      btnDelete.style.border = "none";
      btnDelete.style.padding = "6px 4px";
      btnDelete.style.borderRadius = "4px";
      btnDelete.style.cursor = "pointer";
      btnDelete.style.fontWeight = "bold";
      btnDelete.style.fontSize = "11px";

      buttonGroup.appendChild(btnUpdate);
      buttonGroup.appendChild(btnDelete);

      popupContainer.appendChild(viewModeDiv);
      popupContainer.appendChild(editModeDiv);
      popupContainer.appendChild(buttonGroup);

      marker.bindPopup(popupContainer, { minWidth: 220, maxWidth: 280 });
      registerStopMarker(stop.stop_id, marker);

      marker.on("click", () => addStopToSequence(stop.stop_id));

      btnUpdate.addEventListener("click", () => {
        if (editModeDiv.style.display === "none") {
          const position = marker.getLatLng();
          originalCoordinates = { lat: position.lat, lon: position.lng };
          marker.dragging.enable();
          viewModeDiv.style.display = "none";
          editModeDiv.style.display = "block";
          btnUpdate.textContent = "Cancel";
          btnUpdate.style.background = "#6b7280";
          inputEditName.focus();
        } else {
          marker.dragging.disable();
          marker.setLatLng([originalCoordinates.lat, originalCoordinates.lon]);
          viewModeDiv.style.display = "block";
          editModeDiv.style.display = "none";
          btnUpdate.textContent = "Update";
          btnUpdate.style.background = "#3b82f6";
          inputEditName.value = stop.stop_name;
          inputEditCoords.value = `${stop.stop_lat}, ${stop.stop_lon}`;
        }
      });

      btnSaveUpdate.addEventListener("click", async () => {
        const newName = inputEditName.value.trim();
        const coordRawString = inputEditCoords.value.trim();

        if (!newName) {
          alert("Stop Name cannot be left blank!");
          return;
        }

        const parts = coordRawString.split(",");
        if (parts.length < 2) {
          alert("Coordinates must be separated by a comma (e.g. lat, lon)");
          return;
        }

        const newLat = parseFloat(parts[0].trim());
        const newLon = parseFloat(parts[1].trim());

        if (isNaN(newLat) || isNaN(newLon)) {
          alert(
            "Invalid coordinate format. Please ensure both values are valid numeric decimals.",
          );
          return;
        }

        btnSaveUpdate.disabled = true;
        btnSaveUpdate.textContent = "Updating...";

        const success = await updateStop(stop.stop_id, newName, newLat, newLon);

        if (success) {
          stop.stop_name = newName;
          stop.stop_lat = newLat;
          stop.stop_lon = newLon;
          stopCoordinatesCache[stop.stop_id] = { lat: newLat, lon: newLon };

          titleNode.textContent = newName;
          titleNode.title = newName;
          coordsDisplay.textContent = `${newLat.toFixed(5)}, ${newLon.toFixed(5)}`;

          marker.setLatLng([newLat, newLon]);
          marker.dragging.disable();

          viewModeDiv.style.display = "block";
          editModeDiv.style.display = "none";
          btnUpdate.textContent = "Update";
          btnUpdate.style.background = "#3b82f6";

          marker.closePopup();
          drawSequenceRoute();
        } else {
          btnSaveUpdate.disabled = false;
          btnSaveUpdate.textContent = "Save Changes";
        }
      });

      btnDelete.addEventListener("click", async () => {
        const confirmDelete = await showConfirm(
          `Are you sure you want to permanently delete stop "${stop.stop_name}" (${stop.stop_id})?`,
          { title: "Delete stop", type: "warning", confirmText: "Delete" },
        );
        if (!confirmDelete) return;

        btnDelete.disabled = true;
        btnDelete.textContent = "...";

        const isDeleted = await deleteStop(stop.stop_id);

        if (isDeleted) {
          stopsLayer.removeLayer(marker);
          removeStopRadius(stop.stop_id);
          delete markerMapCache[stop.stop_id];
          if (stopCoordinatesCache[stop.stop_id]) {
            delete stopCoordinatesCache[stop.stop_id];
          }
          alert(`Stop "${stop.stop_name}" was successfully deleted.`);
          drawSequenceRoute();
        } else {
          btnDelete.disabled = false;
          btnDelete.textContent = "Delete";
        }
      });

      marker.on("contextmenu", (e) => {
        L.DomEvent.stopPropagation(e);

        marker.openPopup();

        if (editModeDiv.style.display === "none") {
          btnUpdate.click();
        }

        inputEditCoords.focus();
        inputEditCoords.select();
      });
    });

  drawSequenceRoute();
}

const loadStopsToggle = document.getElementById("load-stops-toggle");
const stopRadiusToggle = document.getElementById("stop-radius-toggle");
const stopRadiusInput = document.getElementById("stop-radius-input");
let stopRadiusMeters = DEFAULT_STOP_RADIUS_METERS;
let loadStopsTimer = null;
let loadStopsRequest = 0;

function clearStopRadii() {
  stopRadiusLayer.clearLayers();
  Object.keys(stopRadiusCache).forEach((key) => delete stopRadiusCache[key]);
}

function removeStopRadius(stopId) {
  const circle = stopRadiusCache[stopId];
  if (!circle) return;
  stopRadiusLayer.removeLayer(circle);
  delete stopRadiusCache[stopId];
}

function syncStopRadius(stopId, marker) {
  if (!stopRadiusToggle.checked) return;

  const position = marker.getLatLng();
  const existingCircle = stopRadiusCache[stopId];
  if (existingCircle) {
    existingCircle.setLatLng(position);
    return;
  }

  const circle = L.circle(position, {
    radius: stopRadiusMeters,
    color: "#2563eb",
    weight: 2,
    opacity: 0.75,
    fill: false,
    interactive: false,
  });
  stopRadiusCache[stopId] = circle;
  stopRadiusLayer.addLayer(circle);
}

function trackStopRadius(stopId, marker) {
  marker.on("move", () => syncStopRadius(stopId, marker));
  syncStopRadius(stopId, marker);
}

function registerStopMarker(stopId, marker) {
  markerMapCache[stopId] = marker;
  stopsLayer.addLayer(marker);
  trackStopRadius(stopId, marker);
}

function refreshStopsForBounds() {
  if (!loadStopsToggle.checked) return;
  clearTimeout(loadStopsTimer);
  loadStopsTimer = setTimeout(() => {
    const requestId = ++loadStopsRequest;
    getCornerCoordinates(requestId);
  }, 250);
}

loadStopsToggle.addEventListener("change", () => {
  if (loadStopsToggle.checked) refreshStopsForBounds();
  else {
    stopsLayer.clearLayers();
    clearStopRadii();
    Object.keys(markerMapCache).forEach((key) => delete markerMapCache[key]);
  }
});

stopRadiusToggle.addEventListener("change", () => {
  if (!stopRadiusToggle.checked) {
    clearStopRadii();
    return;
  }

  Object.entries(markerMapCache).forEach(([stopId, marker]) => {
    syncStopRadius(stopId, marker);
  });
});

stopRadiusInput.addEventListener("input", () => {
  if (!/^\d*$/.test(stopRadiusInput.value)) {
    stopRadiusInput.value = String(stopRadiusMeters);
    return;
  }

  if (!stopRadiusInput.value) return;
  const nextRadius = Number(stopRadiusInput.value);
  if (!Number.isInteger(nextRadius) || nextRadius <= 0) return;

  stopRadiusMeters = nextRadius;
  Object.values(stopRadiusCache).forEach((circle) => {
    circle.setRadius(stopRadiusMeters);
  });
});

stopRadiusInput.addEventListener("change", () => {
  const nextRadius = Number(stopRadiusInput.value);
  if (Number.isInteger(nextRadius) && nextRadius > 0) {
    stopRadiusInput.value = String(nextRadius);
    return;
  }
  stopRadiusInput.value = String(stopRadiusMeters);
});
map.on("moveend", refreshStopsForBounds);

function drawSequenceRoute() {
  routeLineLayer.clearLayers();
  activeTripStopsLayer.clearLayers();

  const latLngs = [];

  const rows = tableBody.querySelectorAll(".editor-row");
  rows.forEach((row, index) => {
    const stopIdInput = row.querySelector(".input-stop-id");
    if (stopIdInput) {
      const stopId = stopIdInput.value.trim();
      const sequenceNum = index + 1;

      if (stopId && stopCoordinatesCache[stopId]) {
        const coords = stopCoordinatesCache[stopId];
        const latLng = [coords.lat, coords.lon];
        latLngs.push(latLng);

        const seqMarker = L.marker(latLng, { draggable: true });

        const stop = stopDataCache[stopId] || {
          stop_id: stopId,
          stop_name: "Unknown stop",
          stop_lat: coords.lat,
          stop_lon: coords.lon,
        };
        seqMarker.bindPopup(
          createStopPopup(stop, seqMarker, sequenceNum, {
            onUpdated: (updated) => {
              stopDataCache[stopId] = updated;
              stopCoordinatesCache[stopId] = {
                lat: updated.stop_lat,
                lon: updated.stop_lon,
              };
              drawSequenceRoute();
            },
            onDeleted: (deleted) => {
              const row = [...tableBody.querySelectorAll(".editor-row")].find(
                (item) =>
                  item.querySelector(".input-stop-id")?.value.trim() ===
                  deleted.stop_id,
              );
              row?.remove();
              ensureTrailingBlankRow();
              reindexSequences();
              delete stopDataCache[deleted.stop_id];
              delete stopCoordinatesCache[deleted.stop_id];
              drawSequenceRoute();
            },
          }),
          { minWidth: 220, maxWidth: 280 },
        );
        activeTripStopsLayer.addLayer(seqMarker);
      }
    }
  });

  if (latLngs.length > 1) {
    activePolyline = L.polyline(latLngs, {
      color: "#3b82f6",
      weight: 4,
      opacity: 0.9,
    });
    routeLineLayer.addLayer(activePolyline);
  }
}

const routeForm = document.getElementById("route-search-form");
const routeInput = document.getElementById("route-input");
const dropdownContainer = document.getElementById("route-dropdown");
const displayRouteName = document.getElementById("display-route-name");
const displayRouteId = document.getElementById("display-route-id");
const displayRouteTrips = document.getElementById("display-route-trips");
const activeTripLabel = document.getElementById("active-trip-id");
const btnClearRoute = makeClearableInput(routeInput, () => {
  currentSelectedRouteId = null;
  currentRouteTrips = [];
  displayRouteName.textContent = "None selected";
  displayRouteId.textContent = "None selected";
  displayRouteTrips.textContent = "None found";
  routeActionGroup.style.display = "none";
  resetTripEditor();
}).button;

const btnCreateRoute = document.getElementById("btn-create-route");
const btnClearTrip = document.getElementById("btn-clear-trip");
const vehicleOptions = ["PUJ", "PUB", "UVE", "TODA", "PUMJ"];

let isFormOpen = false;
let routeFormContainer = null;
let activeTripId = null;

btnCreateRoute.addEventListener("click", async () => {
  if (isFormOpen) {
    if (routeFormContainer) routeFormContainer.remove();
    isFormOpen = false;
    btnCreateRoute.textContent = "Create Route";
    btnCreateRoute.style.backgroundColor = "#10b981";
    return;
  }

  isFormOpen = true;
  btnCreateRoute.textContent = "Cancel Create";
  btnCreateRoute.style.backgroundColor = "#6b7280";

  const sourceRouteId = currentSelectedRouteId;
  const sourceRouteName = sourceRouteId
    ? displayRouteName.textContent.trim()
    : "";
  const sourceTrips = sourceRouteId
    ? [...currentRouteTrips].sort((a, b) =>
        String(a.trip_id).localeCompare(String(b.trip_id), undefined, {
          numeric: true,
        }),
      )
    : [];

  routeFormContainer = document.createElement("form");
  routeFormContainer.id = "create-route-form";
  routeFormContainer.style.marginTop = "12px";
  routeFormContainer.style.padding = "12px";
  routeFormContainer.style.border = "1px solid #e5e7eb";
  routeFormContainer.style.borderRadius = "6px";
  routeFormContainer.style.background = "#f9fafb";
  routeFormContainer.style.display = "flex";
  routeFormContainer.style.flexDirection = "column";
  routeFormContainer.style.gap = "8px";

  const lblVehicle = document.createElement("label");
  lblVehicle.textContent = "Vehicle Type Prefix:";
  lblVehicle.style.fontSize = "12px";
  lblVehicle.style.fontWeight = "bold";

  const selectVehicle = document.createElement("select");
  selectVehicle.id = "vehicle-prefix-select";
  selectVehicle.style.padding = "6px";
  selectVehicle.style.borderRadius = "4px";

  vehicleOptions.forEach((prefix) => {
    const option = document.createElement("option");
    option.value = prefix;
    option.textContent = prefix;
    selectVehicle.appendChild(option);
  });

  const lblRouteLongName = document.createElement("label");
  lblRouteLongName.textContent = "Route Long Name:";
  lblRouteLongName.style.fontSize = "12px";
  lblRouteLongName.style.fontWeight = "bold";

  const inputRouteLongName = document.createElement("input");
  inputRouteLongName.type = "text";
  inputRouteLongName.id = "input-route-long-name";
  inputRouteLongName.placeholder = "e.g. Cubao - Fairview via East Ave";
  inputRouteLongName.style.padding = "6px";
  inputRouteLongName.style.borderRadius = "4px";
  inputRouteLongName.style.border = "1px solid #ccc";

  const lblRouteId = document.createElement("label");
  lblRouteId.textContent = "Auto-Generated Route ID:";
  lblRouteId.style.fontSize = "12px";
  lblRouteId.style.fontWeight = "bold";

  const inputRouteId = document.createElement("input");
  inputRouteId.type = "text";
  inputRouteId.id = "input-route-id";
  inputRouteId.disabled = true;
  inputRouteId.value = "Generating...";
  inputRouteId.style.padding = "6px";
  inputRouteId.style.borderRadius = "4px";
  inputRouteId.style.backgroundColor = "#e5e7eb";
  inputRouteId.style.border = "1px solid #ccc";

  const lblTripIds = document.createElement("label");
  lblTripIds.textContent = "Auto-Generated Trip IDs (Outbound / Inbound):";
  lblTripIds.style.fontSize = "12px";
  lblTripIds.style.fontWeight = "bold";

  const inputTripIds = document.createElement("input");
  inputTripIds.type = "text";
  inputTripIds.id = "input-trip-ids";
  inputTripIds.disabled = true;
  inputTripIds.value = "Generating...";
  inputTripIds.style.padding = "6px";
  inputTripIds.style.borderRadius = "4px";
  inputTripIds.style.backgroundColor = "#e5e7eb";
  inputTripIds.style.border = "1px solid #ccc";

  const copyStopTimesLabel = document.createElement("label");
  copyStopTimesLabel.className = "copy-stop-times-option";

  const copyStopTimesCheckbox = document.createElement("input");
  copyStopTimesCheckbox.type = "checkbox";
  copyStopTimesCheckbox.id = "copy-stop-times-checkbox";
  copyStopTimesCheckbox.disabled = sourceTrips.length === 0;

  const copyStopTimesText = document.createElement("span");
  copyStopTimesText.textContent = sourceRouteId
    ? `Copy stop times from ${sourceRouteName} (${sourceRouteId})`
    : "Copy stop times from another route";

  copyStopTimesLabel.appendChild(copyStopTimesCheckbox);
  copyStopTimesLabel.appendChild(copyStopTimesText);

  const copyHelp = document.createElement("small");
  copyHelp.className = "copy-stop-times-help";
  copyHelp.textContent = sourceRouteId
    ? "Choose which source trip supplies each new trip's ordered stop sequence."
    : "Select the route you want to copy before opening this form.";

  const sourceTripSelectors = document.createElement("div");
  sourceTripSelectors.className = "source-trip-selectors";
  sourceTripSelectors.hidden = true;

  const sourceTripSelects = generatedSourceTripSelects(sourceTrips);
  sourceTripSelects.forEach(({ label, select }) => {
    sourceTripSelectors.appendChild(label);
    sourceTripSelectors.appendChild(select);
  });

  const btnSaveNewRoute = document.createElement("button");
  btnSaveNewRoute.type = "submit";
  btnSaveNewRoute.textContent = "Save New Route";
  btnSaveNewRoute.style.marginTop = "8px";
  btnSaveNewRoute.style.padding = "8px";
  btnSaveNewRoute.style.backgroundColor = "#10b981";
  btnSaveNewRoute.style.color = "white";
  btnSaveNewRoute.style.border = "none";
  btnSaveNewRoute.style.borderRadius = "4px";
  btnSaveNewRoute.style.fontWeight = "bold";
  btnSaveNewRoute.style.cursor = "pointer";

  routeFormContainer.appendChild(lblVehicle);
  routeFormContainer.appendChild(selectVehicle);
  routeFormContainer.appendChild(lblRouteLongName);
  routeFormContainer.appendChild(inputRouteLongName);
  routeFormContainer.appendChild(lblRouteId);
  routeFormContainer.appendChild(inputRouteId);
  routeFormContainer.appendChild(lblTripIds);
  routeFormContainer.appendChild(inputTripIds);
  routeFormContainer.appendChild(copyStopTimesLabel);
  routeFormContainer.appendChild(copyHelp);
  routeFormContainer.appendChild(sourceTripSelectors);
  routeFormContainer.appendChild(btnSaveNewRoute);

  btnCreateRoute.parentNode.appendChild(routeFormContainer);

  let generatedTripsArray = [];

  const updateGeneratedIds = async () => {
    const prefix = selectVehicle.value;

    const newRouteId = await generateRouteId(prefix);
    generatedTripsArray = await generateTwoTripIds();

    inputRouteId.value = newRouteId;
    inputTripIds.value = generatedTripsArray.join(", ");
  };

  await updateGeneratedIds();

  selectVehicle.addEventListener("change", updateGeneratedIds);
  copyStopTimesCheckbox.addEventListener("change", () => {
    sourceTripSelectors.hidden = !copyStopTimesCheckbox.checked;
  });

  routeFormContainer.addEventListener("submit", async (e) => {
    e.preventDefault();
    const routeLongName = inputRouteLongName.value.trim();
    const routeId = inputRouteId.value;

    if (!routeLongName) {
      alert("Please enter a Route Long Name.");
      inputRouteLongName.focus();
      return;
    }
    const routeValidation = validateNewRoute(
      routeLongName,
      generatedTripsArray,
    );
    if (!routeValidation.valid) {
      alert(routeValidation.error);
      return;
    }

    btnSaveNewRoute.disabled = true;
    btnSaveNewRoute.textContent = copyStopTimesCheckbox.checked
      ? "Creating and copying stop times..."
      : "Creating route...";

    const sourceTripIds = copyStopTimesCheckbox.checked
      ? sourceTripSelects.map(({ select }) => select.value)
      : [];

    const success = await createNewRoute(
      routeId,
      routeLongName,
      generatedTripsArray,
      sourceTripIds,
    );

    if (success) {
      alert(
        `Route "${routeLongName}" (${routeId}) and trips [${generatedTripsArray.join(", ")}] created successfully!`,
      );

      routeInput.value = routeLongName;
      displayRouteName.textContent = routeLongName;
      displayRouteId.textContent = routeId;
      resetTripEditor();
      currentRouteTrips = generatedTripsArray.map((trip_id) => ({ trip_id }));
      renderTripButtons(currentRouteTrips);
      currentSelectedRouteId = routeId;

      routeFormContainer.remove();
      isFormOpen = false;
      btnCreateRoute.textContent = "Create Route";
      btnCreateRoute.style.backgroundColor = "#10b981";
    } else {
      btnSaveNewRoute.disabled = false;
      btnSaveNewRoute.textContent = "Save New Route";
    }
  });
});

function generatedSourceTripSelects(sourceTrips) {
  return ["Outbound", "Inbound"].map((direction, index) => {
    const label = document.createElement("label");
    label.textContent = `${direction} source trip:`;
    label.htmlFor = `source-trip-${direction.toLowerCase()}`;

    const select = document.createElement("select");
    select.id = label.htmlFor;
    sourceTrips.forEach((trip) => {
      const option = document.createElement("option");
      option.value = trip.trip_id;
      option.textContent = trip.trip_id;
      select.appendChild(option);
    });
    if (sourceTrips[index]) select.value = sourceTrips[index].trip_id;

    return { label, select };
  });
}

const routeActionGroup = document.createElement("div");
routeActionGroup.style.display = "none";
routeActionGroup.style.gap = "8px";
routeActionGroup.style.marginTop = "12px";
routeActionGroup.style.width = "100%";

const btnUpdateRoute = document.createElement("button");
btnUpdateRoute.textContent = "Update Route";
btnUpdateRoute.style.width = "70%";
btnUpdateRoute.style.background = "#3b82f6";
btnUpdateRoute.style.color = "white";
btnUpdateRoute.style.border = "none";
btnUpdateRoute.style.padding = "8px 12px";
btnUpdateRoute.style.borderRadius = "4px";
btnUpdateRoute.style.cursor = "pointer";
btnUpdateRoute.style.fontWeight = "bold";

const btnDeleteRoute = document.createElement("button");
btnDeleteRoute.textContent = "Delete Route";
btnDeleteRoute.style.width = "30%";
btnDeleteRoute.style.background = "#dc2626";
btnDeleteRoute.style.color = "white";
btnDeleteRoute.style.border = "none";
btnDeleteRoute.style.padding = "8px 12px";
btnDeleteRoute.style.borderRadius = "4px";
btnDeleteRoute.style.cursor = "pointer";
btnDeleteRoute.style.fontWeight = "bold";
btnDeleteRoute.style.fontSize = "12px";

routeActionGroup.appendChild(btnUpdateRoute);
routeActionGroup.appendChild(btnDeleteRoute);

const routeDisplayMeta = document.querySelector(".route-display-meta");
if (routeDisplayMeta) {
  routeDisplayMeta.appendChild(routeActionGroup);
}

btnCreateRoute.addEventListener("click", () => {});

routeForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const searchTerm = routeInput.value;
  const matchingRoutes = await searchRoutes(searchTerm);

  dropdownContainer.textContent = "";

  if (matchingRoutes.length === 0) {
    dropdownContainer.style.display = "none";
    return;
  }

  matchingRoutes.forEach((route) => {
    const item = document.createElement("div");
    item.classList.add("dropdown-item");
    item.textContent = route.route_long_name;

    item.addEventListener("click", async () => {
      routeInput.value = route.route_long_name;
      displayRouteName.textContent = route.route_long_name;
      displayRouteId.textContent = route.route_id;
      dropdownContainer.style.display = "none";

      currentSelectedRouteId = route.route_id;
      routeActionGroup.style.display = "flex";

      resetTripEditor();
      displayRouteTrips.textContent = "Loading trips...";
      const associatedTrips = await getTripsByRoute(route.route_id);
      currentRouteTrips = associatedTrips || [];
      renderTripButtons(currentRouteTrips);
    });

    dropdownContainer.appendChild(item);
  });

  dropdownContainer.style.display = "block";
});

btnUpdateRoute.addEventListener("click", async () => {
  const isEditing = displayRouteName.querySelector("input") !== null;

  if (!isEditing) {
    const currentName = displayRouteName.textContent.trim();

    const inputRouteName = document.createElement("input");
    inputRouteName.type = "text";
    inputRouteName.value = currentName;
    inputRouteName.style.width = "100%";
    inputRouteName.style.padding = "4px 6px";
    inputRouteName.style.fontSize = "14px";

    displayRouteName.textContent = "";
    displayRouteName.appendChild(inputRouteName);
    inputRouteName.focus();

    btnUpdateRoute.textContent = "Save Route Name";
    btnUpdateRoute.style.background = "#10b981";
  } else {
    const inputRouteName = displayRouteName.querySelector("input");
    const newRouteName = inputRouteName.value.trim();
    const oldRouteName = routeInput.value.trim();

    if (!newRouteName) {
      alert("Route Name cannot be left blank!");
      return;
    }

    if (newRouteName === oldRouteName) {
      displayRouteName.textContent = oldRouteName;
      btnUpdateRoute.textContent = "Update Route";
      btnUpdateRoute.style.background = "#3b82f6";
      return;
    }

    btnUpdateRoute.disabled = true;
    btnUpdateRoute.textContent = "Saving...";

    const success = await updateRoute(oldRouteName, newRouteName);

    if (success) {
      routeInput.value = newRouteName;
      displayRouteName.textContent = newRouteName;
    } else {
      displayRouteName.textContent = oldRouteName;
    }

    btnUpdateRoute.disabled = false;
    btnUpdateRoute.textContent = "Update Route";
    btnUpdateRoute.style.background = "#3b82f6";
  }
});

btnDeleteRoute.addEventListener("click", async () => {
  if (!currentSelectedRouteId) return;

  const routeName = displayRouteName.textContent;
  const confirmMsg = `WARNING: Are you sure you want to permanently delete the route "${routeName}" (${currentSelectedRouteId})?\n\nThis will automatically cascade delete all associated trips and stop sequences via database cascade constraints!`;

  const doubleCheck = await showConfirm(confirmMsg, {
    title: "Delete route",
    type: "warning",
    confirmText: "Delete",
  });
  if (!doubleCheck) return;

  btnDeleteRoute.disabled = true;
  btnDeleteRoute.textContent = "Cascading Deletions...";

  try {
    const isDeleted = await deleteRoute(currentSelectedRouteId);
    if (!isDeleted) return;

    alert(`Route "${routeName}" and all dependencies successfully removed.`);

    routeInput.value = "";
    displayRouteName.textContent = "---";
    displayRouteId.textContent = "---";
    displayRouteTrips.textContent = "---";
    routeActionGroup.style.display = "none";
    currentSelectedRouteId = null;

    tableBody.textContent = "";
    appendNewTrailingRow();
    reindexSequences();
    drawSequenceRoute();
  } finally {
    btnDeleteRoute.disabled = false;
    btnDeleteRoute.textContent = "Delete Route";
  }
});

document.addEventListener("click", (e) => {
  if (!routeForm.contains(e.target)) {
    dropdownContainer.style.display = "none";
  }
});

const tableBody = document.querySelector("#stop-sequence-table tbody");
const btnSubmitGtfs = document.getElementById("btn-submit-gtfs");
function addStopToSequence(stopId) {
  if (!activeTripId) return;
  const stopIds = [...tableBody.querySelectorAll(".input-stop-id")].map(
    (input) => input.value.trim(),
  );
  if (stopIds.includes(stopId)) return;
  const blankRow = [...tableBody.querySelectorAll(".editor-row")].find(
    (row) => !row.querySelector(".input-stop-id").value.trim(),
  );
  const row = blankRow || createEditorRow();
  if (!blankRow) tableBody.appendChild(row);
  row.querySelector(".input-stop-id").value = stopId;
  ensureTrailingBlankRow();
  reindexSequences();
  drawSequenceRoute();
}

function reindexSequences() {
  const rows = tableBody.querySelectorAll(".editor-row");
  rows.forEach((row, index) => {
    const seqInput = row.querySelector(".input-sequence-display");
    if (seqInput) {
      seqInput.value = index + 1;
    }
  });
}

function createEditorRow() {
  const tr = document.createElement("tr");
  tr.classList.add("editor-row");

  const tdSeq = document.createElement("td");
  tdSeq.classList.add("cell-center");
  const inputSeq = document.createElement("input");
  inputSeq.type = "number";
  inputSeq.classList.add("input-sequence-display");
  inputSeq.readOnly = true;
  tdSeq.appendChild(inputSeq);

  const tdStop = document.createElement("td");
  const inputStop = document.createElement("input");
  inputStop.type = "text";
  inputStop.classList.add("input-stop-id");
  inputStop.placeholder = "Paste or type Stop ID here...";
  tdStop.appendChild(inputStop);

  const tdActions = document.createElement("td");
  tdActions.classList.add("cell-center", "cell-actions");

  const btnInsert = document.createElement("button");
  btnInsert.type = "button";
  btnInsert.classList.add("btn-action-insert");
  btnInsert.textContent = "+ Insert";

  const btnDelete = document.createElement("button");
  btnDelete.type = "button";
  btnDelete.classList.add("btn-action-delete");
  btnDelete.textContent = "✕";

  tdActions.appendChild(btnInsert);
  tdActions.appendChild(btnDelete);

  tr.appendChild(tdSeq);
  tr.appendChild(tdStop);
  tr.appendChild(tdActions);

  inputStop.addEventListener("input", () => {
    const rows = tableBody.querySelectorAll(".editor-row");
    if (tr === rows[rows.length - 1] && inputStop.value.trim() !== "") {
      appendNewTrailingRow();
    }
    drawSequenceRoute();
  });

  btnInsert.addEventListener("click", () => {
    const nextRow = createEditorRow();
    tr.insertAdjacentElement("afterend", nextRow);
    reindexSequences();
    nextRow.querySelector(".input-stop-id").focus();
    drawSequenceRoute();
  });

  btnDelete.addEventListener("click", () => {
    tr.remove();
    ensureTrailingBlankRow();
    reindexSequences();
    drawSequenceRoute();
  });

  return tr;
}

function appendNewTrailingRow() {
  const newRow = createEditorRow();
  tableBody.appendChild(newRow);
  reindexSequences();
}

function ensureTrailingBlankRow() {
  const rows = tableBody.querySelectorAll(".editor-row");
  if (rows.length === 0) {
    appendNewTrailingRow();
    return;
  }
  const lastRow = rows[rows.length - 1];
  const lastInput = lastRow.querySelector(".input-stop-id");
  if (lastInput && lastInput.value.trim() !== "") {
    appendNewTrailingRow();
  }
}

function resetTripEditor() {
  activeTripId = null;
  activeTripLabel.textContent = "None selected";
  displayRouteTrips
    .querySelectorAll(".trip-button")
    .forEach((button) => button.classList.remove("active"));
  tableBody.textContent = "";
  appendNewTrailingRow();
  reindexSequences();
  drawSequenceRoute();
}

appendNewTrailingRow();

async function loadTripStopTimes(tripId, tripButton) {
  const requestId = Symbol(tripId);
  loadTripStopTimes.latestRequest = requestId;
  activeTripId = tripId;
  activeTripLabel.textContent = tripId;
  displayRouteTrips
    .querySelectorAll(".trip-button")
    .forEach((button) =>
      button.classList.toggle("active", button === tripButton),
    );
  displayRouteTrips.querySelectorAll(".trip-button").forEach((button) => {
    button.disabled = true;
  });
  try {
    const stopTimes = await getStopTimesForTrip(tripId);
    if (loadTripStopTimes.latestRequest !== requestId) return;

    tableBody.textContent = "";

    if (stopTimes && stopTimes.length > 0) {
      stopTimes.forEach((row) => {
        const tr = createEditorRow();
        tr.querySelector(".input-stop-id").value = row.stop_id;

        if (row.stops) {
          stopDataCache[row.stop_id] = {
            stop_id: row.stop_id,
            stop_name: row.stops.stop_name,
            stop_lat: row.stops.stop_lat,
            stop_lon: row.stops.stop_lon,
          };
          stopCoordinatesCache[row.stop_id] = {
            lat: row.stops.stop_lat,
            lon: row.stops.stop_lon,
          };
        }

        tableBody.appendChild(tr);
      });
      console.log(
        `Successfully loaded ${stopTimes.length} stop times for Trip: ${tripId}`,
      );
    }

    appendNewTrailingRow();
    reindexSequences();

    drawSequenceRoute();
  } finally {
    displayRouteTrips.querySelectorAll(".trip-button").forEach((button) => {
      button.disabled = false;
    });
  }
}

function renderTripButtons(trips) {
  displayRouteTrips.textContent = "";
  (trips || []).forEach((trip) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "trip-button";
    button.textContent = trip.trip_id || trip;
    button.classList.toggle("active", button.textContent === activeTripId);
    button.addEventListener("click", () =>
      loadTripStopTimes(button.textContent, button),
    );
    displayRouteTrips.appendChild(button);
  });
  if (currentSelectedRouteId) {
    const addButton = document.createElement("button");
    addButton.type = "button";
    addButton.className = "add-trip-button";
    addButton.textContent = "+";
    addButton.title = "Create a new trip for this route";
    addButton.setAttribute("aria-label", "Create a new trip for this route");
    addButton.addEventListener("click", createTripForSelectedRoute);
    displayRouteTrips.appendChild(addButton);
  } else if (!trips || trips.length === 0) {
    displayRouteTrips.textContent = "None found";
  }
}

async function createTripForSelectedRoute() {
  if (!currentSelectedRouteId) return;
  const addButton = displayRouteTrips.querySelector(".add-trip-button");
  if (addButton) {
    addButton.disabled = true;
    addButton.textContent = "…";
  }
  try {
    const tripId = await generateNextTripId();
    if (await createTripForRoute(currentSelectedRouteId, tripId)) {
      currentRouteTrips = [...currentRouteTrips, { trip_id: tripId }];
      renderTripButtons(currentRouteTrips);
    }
  } catch (error) {
    console.error("Failed to generate trip ID:", error);
    alert(`Unable to create trip: ${error.message}`);
  }
}

btnClearTrip.addEventListener("click", resetTripEditor);

btnSubmitGtfs.addEventListener("click", async () => {
  const tripId = activeTripId;
  if (!tripId) {
    alert("Please select a trip before saving.");
    return;
  }

  const rows = tableBody.querySelectorAll(".editor-row");
  const recordsPayload = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const sequence = parseInt(
      row.querySelector(".input-sequence-display").value,
      10,
    );
    const stopId = row.querySelector(".input-stop-id").value.trim();

    if (i === rows.length - 1 && !stopId) {
      continue;
    }

    if (!stopId) {
      alert(
        `Validation Error: Row at Sequence ${sequence} contains an empty Stop ID.`,
      );
      return;
    }

    recordsPayload.push({
      trip_id: tripId,
      stop_sequence: sequence,
      stop_id: stopId,
    });
  }

  const sequenceValidation = validateTripStopIds(
    recordsPayload.map((row) => row.stop_id),
  );
  if (!sequenceValidation.valid) {
    alert(sequenceValidation.error);
    return;
  }

  btnSubmitGtfs.disabled = true;
  btnSubmitGtfs.textContent = "Saving Sequence to DB...";

  try {
    const isSaved = await saveStopTimes(tripId, recordsPayload);

    if (isSaved) {
      alert(
        `Trip sequence schedules for Trip ID "${tripId}" updated successfully!`,
      );
      resetTripEditor();
    } else {
      alert(
        "Failed to save changes. Check the browser console tools for error logs.",
      );
    }
  } catch (err) {
    console.error("Critical execution breakdown saving stop times:", err);
    alert(`An unexpected error occurred: ${err.message}`);
  } finally {
    btnSubmitGtfs.disabled = false;
    btnSubmitGtfs.textContent = "Submit Sequence Changes";
  }
});

let tempMarker = null;

map.on("click", async (e) => {
  if (e.originalEvent.shiftKey) return;

  const { lat, lng } = e.latlng;

  if (tempMarker) {
    map.removeLayer(tempMarker);
  }

  tempMarker = L.marker([lat, lng]).addTo(map);

  const popupDiv = document.createElement("div");
  popupDiv.style.minWidth = "180px";

  const header = document.createElement("h4");
  header.textContent = "Create New Stop";
  header.style.margin = "0 0 8px 0";

  const labelId = document.createElement("label");
  labelId.textContent = "Stop ID:";
  labelId.style.fontSize = "12px";

  const inputId = document.createElement("input");
  inputId.type = "text";
  inputId.placeholder = "Generating next ID...";
  inputId.disabled = true;
  inputId.style.width = "100%";
  inputId.style.marginBottom = "6px";

  try {
    const nextSuggestedId = await getNextStopId();

    inputId.value = nextSuggestedId;
    inputId.disabled = false;
  } catch (err) {
    console.error("Failed to generate next Stop ID:", err);
    inputId.placeholder = "Error generating ID";
  }

  const labelName = document.createElement("label");
  labelName.textContent = "Stop Name:";
  labelName.style.fontSize = "12px";
  const inputName = document.createElement("input");
  inputName.type = "text";
  inputName.value = `Unnamed stop (${lat.toFixed(5)}, ${lng.toFixed(5)})`;
  inputName.style.width = "100%";
  inputName.style.marginBottom = "10px";

  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}`,
    );
    if (response.ok) {
      const geocoded = await response.json();
      const generatedName = geocoded.display_name?.trim();
      if (generatedName) inputName.value = generatedName;
    }
  } catch (err) {
    console.warn("Reverse geocoding failed; using coordinate fallback:", err);
  }

  const btnSave = document.createElement("button");
  btnSave.textContent = "Add Stop";
  btnSave.style.width = "100%";
  btnSave.style.background = "#10b981";
  btnSave.style.color = "white";
  btnSave.style.border = "none";
  btnSave.style.padding = "6px";
  btnSave.style.borderRadius = "4px";
  btnSave.style.cursor = "pointer";

  popupDiv.appendChild(header);
  popupDiv.appendChild(labelId);
  popupDiv.appendChild(inputId);
  popupDiv.appendChild(labelName);
  popupDiv.appendChild(inputName);
  popupDiv.appendChild(btnSave);

  tempMarker.bindPopup(popupDiv).openPopup();

  btnSave.addEventListener("click", async () => {
    const stopId = inputId.value.trim();
    const stopName = inputName.value.trim();

    if (!stopId || !stopName) {
      alert("Both Stop ID and Stop Name are required!");
      return;
    }

    btnSave.disabled = true;
    btnSave.textContent = "Saving...";

    const success = await createNewStop(stopId, stopName, lat, lng);

    if (success) {
      stopDataCache[stopId] = {
        stop_id: stopId,
        stop_name: stopName,
        stop_lat: lat,
        stop_lon: lng,
      };
      stopCoordinatesCache[stopId] = { lat: lat, lon: lng };

      const permanentMarker = L.marker([lat, lng]);

      const popupContainer = document.createElement("div");
      popupContainer.className = "stop-marker-popup";

      const viewModeDiv = document.createElement("div");
      const titleNode = document.createElement("strong");
      titleNode.className = "stop-marker-popup__name";
      titleNode.textContent = stopName;
      titleNode.title = stopName;
      const lineBreak = document.createElement("br");
      const idLabel = document.createTextNode("ID: ");
      const codeNode = document.createElement("code");
      codeNode.textContent = stopId;
      const coordsBreak = document.createElement("br");
      const coordsDisplay = document.createElement("small");
      coordsDisplay.style.color = "#6b7280";
      coordsDisplay.textContent = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;

      viewModeDiv.appendChild(titleNode);
      viewModeDiv.appendChild(lineBreak);
      viewModeDiv.appendChild(idLabel);
      viewModeDiv.appendChild(codeNode);
      viewModeDiv.appendChild(coordsBreak);
      viewModeDiv.appendChild(coordsDisplay);

      const editModeDiv = document.createElement("div");
      editModeDiv.style.display = "none";

      const labelEditName = document.createElement("label");
      labelEditName.textContent = "Edit Stop Name:";
      labelEditName.style.fontSize = "12px";
      labelEditName.style.fontWeight = "bold";

      const inputEditName = document.createElement("input");
      inputEditName.type = "text";
      inputEditName.value = stopName;
      inputEditName.style.width = "100%";
      inputEditName.style.marginBottom = "6px";
      inputEditName.style.padding = "4px";

      const labelEditCoords = document.createElement("label");
      labelEditCoords.textContent = "Coordinates (Lat, Lon):";
      labelEditCoords.style.fontSize = "12px";
      labelEditCoords.style.fontWeight = "bold";

      const inputEditCoords = document.createElement("input");
      inputEditCoords.type = "text";
      inputEditCoords.value = `${lat}, ${lng}`;
      inputEditCoords.style.width = "100%";
      inputEditCoords.style.marginBottom = "10px";
      inputEditCoords.style.padding = "4px";

      const btnSaveUpdate = document.createElement("button");
      btnSaveUpdate.textContent = "Save Changes";
      btnSaveUpdate.style.width = "100%";
      btnSaveUpdate.style.background = "#10b981";
      btnSaveUpdate.style.color = "white";
      btnSaveUpdate.style.border = "none";
      btnSaveUpdate.style.padding = "4px";
      btnSaveUpdate.style.borderRadius = "4px";
      btnSaveUpdate.style.cursor = "pointer";
      btnSaveUpdate.style.fontWeight = "bold";
      btnSaveUpdate.style.marginBottom = "8px";

      editModeDiv.appendChild(labelEditName);
      editModeDiv.appendChild(inputEditName);
      editModeDiv.appendChild(labelEditCoords);
      editModeDiv.appendChild(inputEditCoords);
      editModeDiv.appendChild(btnSaveUpdate);

      const buttonGroup = document.createElement("div");
      buttonGroup.style.display = "flex";
      buttonGroup.style.gap = "6px";
      buttonGroup.style.marginTop = "8px";

      const btnUpdate = document.createElement("button");
      btnUpdate.textContent = "Update";
      btnUpdate.style.width = "70%";
      btnUpdate.style.background = "#3b82f6";
      btnUpdate.style.color = "white";
      btnUpdate.style.border = "none";
      btnUpdate.style.padding = "6px 8px";
      btnUpdate.style.borderRadius = "4px";
      btnUpdate.style.cursor = "pointer";
      btnUpdate.style.fontWeight = "bold";

      const btnDeleteNew = document.createElement("button");
      btnDeleteNew.textContent = "Delete";
      btnDeleteNew.style.width = "30%";
      btnDeleteNew.style.background = "#ef4444";
      btnDeleteNew.style.color = "white";
      btnDeleteNew.style.border = "none";
      btnDeleteNew.style.padding = "6px 4px";
      btnDeleteNew.style.borderRadius = "4px";
      btnDeleteNew.style.cursor = "pointer";
      btnDeleteNew.style.fontWeight = "bold";
      btnDeleteNew.style.fontSize = "11px";

      buttonGroup.appendChild(btnUpdate);
      buttonGroup.appendChild(btnDeleteNew);

      popupContainer.appendChild(viewModeDiv);
      popupContainer.appendChild(editModeDiv);
      popupContainer.appendChild(buttonGroup);

      permanentMarker.bindPopup(popupContainer, {
        minWidth: 220,
        maxWidth: 280,
      });
      let originalPermanentCoordinates = null;
      permanentMarker.on("dragend", async () => {
        const position = permanentMarker.getLatLng();
        inputEditCoords.value = `${position.lat.toFixed(6)}, ${position.lng.toFixed(6)}`;
        const previous = {
          lat: stopDataCache[stopId].stop_lat,
          lon: stopDataCache[stopId].stop_lon,
        };
        const success = await updateStop(
          stopId,
          stopName,
          position.lat,
          position.lng,
        );
        if (success) {
          stopDataCache[stopId].stop_lat = position.lat;
          stopDataCache[stopId].stop_lon = position.lng;
          stopCoordinatesCache[stopId] = {
            lat: position.lat,
            lon: position.lng,
          };
          coordsDisplay.textContent = `${position.lat.toFixed(5)}, ${position.lng.toFixed(5)}`;
          drawSequenceRoute();
        } else {
          permanentMarker.setLatLng([previous.lat, previous.lon]);
          inputEditCoords.value = `${previous.lat}, ${previous.lon}`;
        }
      });
      permanentMarker.on("click", () => addStopToSequence(stopId));
      registerStopMarker(stopId, permanentMarker);

      btnUpdate.addEventListener("click", () => {
        if (editModeDiv.style.display === "none") {
          const position = permanentMarker.getLatLng();
          originalPermanentCoordinates = {
            lat: position.lat,
            lon: position.lng,
          };
          permanentMarker.dragging.enable();
          viewModeDiv.style.display = "none";
          editModeDiv.style.display = "block";
          btnUpdate.textContent = "Cancel";
          btnUpdate.style.background = "#6b7280";
          inputEditName.focus();
        } else {
          permanentMarker.dragging.disable();
          permanentMarker.setLatLng([
            originalPermanentCoordinates.lat,
            originalPermanentCoordinates.lon,
          ]);
          inputEditCoords.value = `${originalPermanentCoordinates.lat}, ${originalPermanentCoordinates.lon}`;
          viewModeDiv.style.display = "block";
          editModeDiv.style.display = "none";
          btnUpdate.textContent = "Update";
          btnUpdate.style.background = "#3b82f6";
        }
      });

      btnSaveUpdate.addEventListener("click", async () => {
        const newName = inputEditName.value.trim();
        const coordRawString = inputEditCoords.value.trim();

        if (!newName) {
          alert("Stop Name cannot be left blank!");
          return;
        }

        const parts = coordRawString.split(",");
        if (parts.length < 2) {
          alert("Coordinates must be separated by a comma (e.g. lat, lon)");
          return;
        }

        const newLat = parseFloat(parts[0].trim());
        const newLon = parseFloat(parts[1].trim());

        const stopValidation = validateStop(newName, newLat, newLon);
        if (!stopValidation.valid) {
          alert(stopValidation.error);
          return;
        }

        if (isNaN(newLat) || isNaN(newLon)) {
          alert("Invalid coordinate format.");
          return;
        }

        btnSaveUpdate.disabled = true;
        btnSaveUpdate.textContent = "Updating...";

        const updated = await updateStop(stopId, newName, newLat, newLon);

        if (updated) {
          stopCoordinatesCache[stopId] = { lat: newLat, lon: newLon };

          titleNode.textContent = newName;
          titleNode.title = newName;
          coordsDisplay.textContent = `${newLat.toFixed(5)}, ${newLon.toFixed(5)}`;

          permanentMarker.setLatLng([newLat, newLon]);
          permanentMarker.dragging.disable();

          viewModeDiv.style.display = "block";
          editModeDiv.style.display = "none";
          btnUpdate.textContent = "Update";
          btnUpdate.style.background = "#3b82f6";

          permanentMarker.closePopup();
          drawSequenceRoute();
        } else {
          btnSaveUpdate.disabled = false;
          btnSaveUpdate.textContent = "Save Changes";
        }
      });

      btnDeleteNew.addEventListener("click", async () => {
        const confirmDelete = await showConfirm(
          `Are you sure you want to permanently delete stop "${stopName}" (${stopId})?`,
          { title: "Delete stop", type: "warning", confirmText: "Delete" },
        );
        if (!confirmDelete) return;

        btnDeleteNew.disabled = true;
        btnDeleteNew.textContent = "...";

        const isDeleted = await deleteStop(stopId);

        if (isDeleted) {
          stopsLayer.removeLayer(permanentMarker);
          removeStopRadius(stopId);
          delete markerMapCache[stopId];
          if (stopCoordinatesCache[stopId]) {
            delete stopCoordinatesCache[stopId];
          }
          alert(`Stop "${stopName}" was successfully deleted.`);
          drawSequenceRoute();
        } else {
          btnDeleteNew.disabled = false;
          btnDeleteNew.textContent = "Delete";
        }
      });

      permanentMarker.on("contextmenu", (e) => {
        L.DomEvent.stopPropagation(e);
        permanentMarker.openPopup();

        if (editModeDiv.style.display === "none") {
          btnUpdate.click();
        }

        inputEditCoords.focus();
        inputEditCoords.select();
      });

      map.closePopup();
      map.removeLayer(tempMarker);
      tempMarker = null;

      alert(
        `Stop "${stopName}" saved successfully! You can now use "${stopId}" in your sequences.`,
      );

      drawSequenceRoute();
    } else {
      btnSave.disabled = false;
      btnSave.textContent = "Add Stop";
    }
  });
});

map.on("popupclose", () => {
  if (tempMarker) {
    map.removeLayer(tempMarker);
    tempMarker = null;
  }
});

let selectionRectangle = null;
let startLatLng = null;

map.on("mousedown", (e) => {
  if (!e.originalEvent.shiftKey) return;

  map.dragging.disable();

  startLatLng = e.latlng;

  selectionRectangle = L.rectangle([startLatLng, startLatLng], {
    color: "#ef4444",
    weight: 2,
    fillColor: "#f87171",
    fillOpacity: 0.3,
    dashArray: "5, 5",
  }).addTo(map);
});

map.on("mousemove", (e) => {
  if (!selectionRectangle || !startLatLng) return;

  selectionRectangle.setBounds([startLatLng, e.latlng]);
});

map.on("mouseup", async () => {
  if (!selectionRectangle) return;

  const bounds = selectionRectangle.getBounds();

  map.dragging.enable();

  const targetsToDelete = [];

  for (const stopId in stopCoordinatesCache) {
    const coords = stopCoordinatesCache[stopId];
    const latLngObj = L.latLng(coords.lat, coords.lon);

    if (bounds.contains(latLngObj)) {
      targetsToDelete.push(stopId);
    }
  }

  map.removeLayer(selectionRectangle);
  selectionRectangle = null;
  startLatLng = null;

  if (targetsToDelete.length === 0) {
    alert("No stops were found within the selected box area.");
    return;
  }

  const promptMessage = `MASS DELETE ACTION:\nYou have highlighted ${targetsToDelete.length} stops inside the bounding region.\n\nAre you sure you want to permanently delete ALL of them from your Supabase instance?`;

  if (
    !(await showConfirm(promptMessage, {
      title: "Mass delete stops",
      type: "warning",
      confirmText: "Delete all",
    }))
  )
    return;

  const success = await deleteStopsBatch(targetsToDelete);

  if (success) {
    targetsToDelete.forEach((stopId) => {
      const markerRef = markerMapCache[stopId];
      if (markerRef) {
        stopsLayer.removeLayer(markerRef);
        removeStopRadius(stopId);
        delete markerMapCache[stopId];
      }
      delete stopCoordinatesCache[stopId];
    });

    alert(`Successfully batch deleted ${targetsToDelete.length} stops.`);
    drawSequenceRoute();
  }
});

map.on("contextmenu", (e) => {
  const { lat, lng } = e.latlng;

  L.popup()
    .setLatLng(e.latlng)
    .setContent(`${lat.toFixed(5)}, ${lng.toFixed(5)}`)
    .openOn(map);
});
