import { getValidStops, searchRoutes, createTripWithStopTimes, getTripsByRoute } from './supabaseClient.js';

let map = L.map('map', {minZoom : 14});
map.setView([14.588174988912147, 121.04466079942593], 14);

L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="http://www.openstreetmap.org/copyright">OpenStreetMap</a>',
}).addTo(map);

const stopsLayer = L.layerGroup().addTo(map);

let minLatLng = {};
let maxLatLng = {};

async function getCornerCoordinates() {
    const bounds = map.getBounds();

    const southWest = bounds.getSouthWest();
    const northEast = bounds.getNorthEast();

    minLatLng.lat = southWest.lat;
    minLatLng.lng = southWest.lng;

    maxLatLng.lat = northEast.lat;
    maxLatLng.lng = northEast.lng;

    const stopsData = await getValidStops(minLatLng, maxLatLng);
    stopsLayer.clearLayers();

    if (!stopsData) return;

    stopsData.forEach(stop => {
        const marker = L.marker([stop.stop_lat, stop.stop_lon]);
        
        // Build raw plain text content dynamically to safely prevent script executions
        const popupContainer = document.createElement('div');
        const titleNode = document.createElement('strong');
        titleNode.textContent = stop.stop_name;
        const lineBreak = document.createElement('br');
        const idLabel = document.createTextNode('ID: ');
        const codeNode = document.createElement('code');
        codeNode.textContent = stop.stop_id;

        popupContainer.appendChild(titleNode);
        popupContainer.appendChild(lineBreak);
        popupContainer.appendChild(idLabel);
        popupContainer.appendChild(codeNode);

        marker.bindPopup(popupContainer);
        stopsLayer.addLayer(marker);
    });
}

const loadStopsBtn = document.querySelector(".load-stops-btn");
loadStopsBtn.addEventListener("click", getCornerCoordinates);

// --- Route Multi-Word Search Interceptors ---
const routeForm = document.getElementById('route-search-form');
const routeInput = document.getElementById('route-input');
const dropdownContainer = document.getElementById('route-dropdown');
const displayRouteName = document.getElementById('display-route-name');
const displayRouteId = document.getElementById('display-route-id');
const displayRouteTrips = document.getElementById('display-route-trips');

routeForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const searchTerm = routeInput.value;
    const matchingRoutes = await searchRoutes(searchTerm);

    dropdownContainer.textContent = ''; 

    if (matchingRoutes.length === 0) {
        dropdownContainer.style.display = 'none';
        return;
    }

    matchingRoutes.forEach(route => {
        const item = document.createElement('div');
        item.classList.add('dropdown-item');
        item.textContent = route.route_long_name;

        // Turn this callback into an async function to await the trips query
        item.addEventListener('click', async () => {
            routeInput.value = route.route_long_name;
            displayRouteName.textContent = route.route_long_name;
            displayRouteId.textContent = route.route_id;
            dropdownContainer.style.display = 'none';

            // 1. Fetch the associated trips
            displayRouteTrips.textContent = 'Loading trips...';
            const associatedTrips = await getTripsByRoute(route.route_id);

            // 2. Format the response data into a comma-separated string
            if (associatedTrips && associatedTrips.length > 0) {
                const tripIdsString = associatedTrips.map(t => t.trip_id).join(', ');
                displayRouteTrips.textContent = tripIdsString;
            } else {
                displayRouteTrips.textContent = 'None found';
            }
        });

        dropdownContainer.appendChild(item);
    });

    dropdownContainer.style.display = 'block';
});

// --- Grid Sequence Setup Initialization ---
const tableBody = document.querySelector('#stop-sequence-table tbody');
const globalTripIdInput = document.getElementById('editor-trip-id');
const btnSubmitGtfs = document.getElementById('btn-submit-gtfs');

window.GTFSEditor.initializeTable(tableBody, globalTripIdInput, btnSubmitGtfs, async (tripId, stopTimesPayload) => {
    const activeRouteId = displayRouteId.textContent !== 'None selected' ? displayRouteId.textContent : null;
    
    btnSubmitGtfs.disabled = true;
    btnSubmitGtfs.textContent = 'Saving Sequence...';

    const success = await createTripWithStopTimes(activeRouteId, tripId, stopTimesPayload);

    if (success) {
        alert(`Successfully saved sequence changes to database!`);
    }

    btnSubmitGtfs.disabled = false;
    btnSubmitGtfs.textContent = 'Save Stop Sequence';
});