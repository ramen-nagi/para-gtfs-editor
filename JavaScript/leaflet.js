import { 
    getValidStops, 
    searchRoutes, 
    getTripsByRoute, 
    getStopTimesForTrip 
} from './supabaseClient.js';

let map = L.map('map', {minZoom : 14});
map.setView([14.588174988912147, 121.04466079942593], 14);

L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="http://www.openstreetmap.org/copyright">OpenStreetMap</a>',
}).addTo(map);

const stopsLayer = L.layerGroup().addTo(map);

const routeLineLayer = L.layerGroup().addTo(map);
const activeTripStopsLayer = L.layerGroup().addTo(map);

const stopCoordinatesCache = {}; 
let activePolyline = null;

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
        stopCoordinatesCache[stop.stop_id] = { lat: stop.stop_lat, lon: stop.stop_lon };

        const marker = L.marker([stop.stop_lat, stop.stop_lon]);
        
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

    drawSequenceRoute();
}

const loadStopsBtn = document.querySelector(".load-stops-btn");
loadStopsBtn.addEventListener("click", getCornerCoordinates);

function drawSequenceRoute() {
    routeLineLayer.clearLayers();
    activeTripStopsLayer.clearLayers();
    
    const latLngs = [];

    const rows = tableBody.querySelectorAll('.editor-row');
    rows.forEach((row, index) => {
        const stopIdInput = row.querySelector('.input-stop-id');
        if (stopIdInput) {
            const stopId = stopIdInput.value.trim();
            const sequenceNum = index + 1;

            if (stopId && stopCoordinatesCache[stopId]) {
                const coords = stopCoordinatesCache[stopId];
                const latLng = [coords.lat, coords.lon];
                latLngs.push(latLng);

                const seqMarker = L.marker(latLng);
                
                const popupContainer = document.createElement('div');
                const titleNode = document.createElement('strong');
                titleNode.textContent = `Sequence #${sequenceNum}`;
                const breakNode = document.createElement('br');
                const textNode = document.createTextNode(`Stop ID: ${stopId}`);
                
                popupContainer.appendChild(titleNode);
                popupContainer.appendChild(breakNode);
                popupContainer.appendChild(textNode);
                
                seqMarker.bindPopup(popupContainer);
                activeTripStopsLayer.addLayer(seqMarker);
            }
        }
    });

    if (latLngs.length > 1) {
        activePolyline = L.polyline(latLngs, {
            color: '#3b82f6', 
            weight: 4,
            opacity: 0.9
        });
        routeLineLayer.addLayer(activePolyline);
    }
}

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

        item.addEventListener('click', async () => {
            routeInput.value = route.route_long_name;
            displayRouteName.textContent = route.route_long_name;
            displayRouteId.textContent = route.route_id;
            dropdownContainer.style.display = 'none';

            displayRouteTrips.textContent = 'Loading trips...';
            const associatedTrips = await getTripsByRoute(route.route_id);

            if (associatedTrips && associatedTrips.length > 0) {
                displayRouteTrips.textContent = associatedTrips.map(t => t.trip_id).join(', ');
            } else {
                displayRouteTrips.textContent = 'None found';
            }
        });

        dropdownContainer.appendChild(item);
    });

    dropdownContainer.style.display = 'block';
});

document.addEventListener('click', (e) => {
    if (!routeForm.contains(e.target)) {
        dropdownContainer.style.display = 'none';
    }
});

const tableBody = document.querySelector('#stop-sequence-table tbody');
const globalTripIdInput = document.getElementById('editor-trip-id');
const btnSubmitGtfs = document.getElementById('btn-submit-gtfs');
const btnLoadGtfs = document.getElementById('btn-load-gtfs');

function reindexSequences() {
    const rows = tableBody.querySelectorAll('.editor-row');
    rows.forEach((row, index) => {
        const seqInput = row.querySelector('.input-sequence-display');
        if (seqInput) {
            seqInput.value = index + 1;
        }
    });
}

function createEditorRow() {
    const tr = document.createElement('tr');
    tr.classList.add('editor-row');

    const tdSeq = document.createElement('td');
    tdSeq.classList.add('cell-center');
    const inputSeq = document.createElement('input');
    inputSeq.type = 'number';
    inputSeq.classList.add('input-sequence-display');
    inputSeq.readOnly = true;
    tdSeq.appendChild(inputSeq);

    const tdStop = document.createElement('td');
    const inputStop = document.createElement('input');
    inputStop.type = 'text';
    inputStop.classList.add('input-stop-id');
    inputStop.placeholder = 'Paste or type Stop ID here...';
    tdStop.appendChild(inputStop);

    const tdActions = document.createElement('td');
    tdActions.classList.add('cell-center', 'cell-actions');

    const btnInsert = document.createElement('button');
    btnInsert.type = 'button';
    btnInsert.classList.add('btn-action-insert');
    btnInsert.textContent = '+ Insert';

    const btnDelete = document.createElement('button');
    btnDelete.type = 'button';
    btnDelete.classList.add('btn-action-delete');
    btnDelete.textContent = '✕';

    tdActions.appendChild(btnInsert);
    tdActions.appendChild(btnDelete);

    tr.appendChild(tdSeq);
    tr.appendChild(tdStop);
    tr.appendChild(tdActions);

    inputStop.addEventListener('input', () => {
        const rows = tableBody.querySelectorAll('.editor-row');
        if (tr === rows[rows.length - 1] && inputStop.value.trim() !== '') {
            appendNewTrailingRow();
        }
        drawSequenceRoute(); 
    });

    btnInsert.addEventListener('click', () => {
        const nextRow = createEditorRow();
        tr.insertAdjacentElement('afterend', nextRow);
        reindexSequences();
        nextRow.querySelector('.input-stop-id').focus();
        drawSequenceRoute(); 
    });

    btnDelete.addEventListener('click', () => {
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
    const rows = tableBody.querySelectorAll('.editor-row');
    if (rows.length === 0) {
        appendNewTrailingRow();
        return;
    }
    const lastRow = rows[rows.length - 1];
    const lastInput = lastRow.querySelector('.input-stop-id');
    if (lastInput && lastInput.value.trim() !== '') {
        appendNewTrailingRow();
    }
}

appendNewTrailingRow();

btnLoadGtfs.addEventListener('click', async () => {
    const tripId = globalTripIdInput.value.trim();
    if (!tripId) {
        alert('Please enter a Global Trip ID to load stop times.');
        globalTripIdInput.focus();
        return;
    }

    btnLoadGtfs.disabled = true;
    btnLoadGtfs.textContent = 'Loading...';

    const stopTimes = await getStopTimesForTrip(tripId);

    tableBody.textContent = '';

    if (stopTimes && stopTimes.length > 0) {
        stopTimes.forEach(row => {
            const tr = createEditorRow();
            tr.querySelector('.input-stop-id').value = row.stop_id;
            
            if (row.stops) {
                stopCoordinatesCache[row.stop_id] = { 
                    lat: row.stops.stop_lat, 
                    lon: row.stops.stop_lon 
                };
            }

            tableBody.appendChild(tr);
        });
        console.log(`Successfully loaded ${stopTimes.length} stop times for Trip: ${tripId}`);
    } else {
        alert(`No existing stop times found for Trip ID: ${tripId}. Starting with a fresh row.`);
    }

    appendNewTrailingRow();
    reindexSequences();
    
    drawSequenceRoute();

    btnLoadGtfs.disabled = false;
    btnLoadGtfs.textContent = 'Load Stop Times';
});

btnSubmitGtfs.addEventListener('click', () => {
    const tripId = globalTripIdInput.value.trim();
    if (!tripId) {
        alert('Please assign a Global Trip ID before exporting.');
        globalTripIdInput.focus();
        return;
    }

    const rows = tableBody.querySelectorAll('.editor-row');
    const formattedRows = [];

    for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const sequence = parseInt(row.querySelector('.input-sequence-display').value, 10);
        const stopId = row.querySelector('.input-stop-id').value.trim();

        if (i === rows.length - 1 && !stopId) {
            continue; 
        }

        if (!stopId) {
            alert(`Row at Sequence ${sequence} contains an empty Stop ID.`);
            return;
        }

        formattedRows.push(`(${tripId}, ${sequence}, '${stopId}')`);
    }

    if (formattedRows.length === 0) {
        alert('The grid layout is empty!');
        return;
    }

    const sqlOutput = formattedRows.join(',\n') + ';';

    console.log(sqlOutput);
    alert('SQL Insert rows printed to the console!');
});