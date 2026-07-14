import { getValidStops, searchRoutes, getTripsByRoute } from './supabaseClient.js';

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

        marker.bindPopup(`
            <strong>${stop.stop_name}</strong><br>
            ID: <code>${stop.stop_id}</code>
        `);

        stopsLayer.addLayer(marker);
    });
}

map.on('zoomend moveend', getCornerCoordinates);

const searchForm = document.getElementById('route-search-form');
const searchInput = document.getElementById('route-input');
const dropdownContainer = document.getElementById('route-dropdown');
const displayRouteName = document.getElementById('display-route-name');
const displayRouteId = document.getElementById('display-route-id');

searchForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const searchTerm = searchInput.value;
    const matchingRoutes = await searchRoutes(searchTerm);

    dropdownContainer.innerHTML = '';

    if (matchingRoutes.length === 0) {
        dropdownContainer.style.display = 'none';
        return;
    }

    matchingRoutes.forEach(route => {
        const item = document.createElement('div');
        item.className = 'dropdown-item';
        item.textContent = route.route_long_name;
        
        item.style.padding = '8px';
        item.style.cursor = 'pointer';
        item.style.borderBottom = '1px solid #eee';

        item.addEventListener('mouseenter', () => item.style.background = '#f3f4f6');
        item.addEventListener('mouseleave', () => item.style.background = 'white');

        item.addEventListener('click', async () => {
            searchInput.value = route.route_long_name;
            
            displayRouteName.textContent = route.route_long_name;
            displayRouteId.textContent = route.route_id;

            dropdownContainer.style.display = 'none';

            // 3. Fetch the trips using the clicked route's ID
            console.log(`Fetching trips for Route ID: ${route.route_id}...`);
            const connectedTrips = await getTripsByRoute(route.route_id);

            // 4. Log the results to check if it's working
            console.log('--- Connected Trips Found ---');
            console.log(connectedTrips);
        });

        dropdownContainer.appendChild(item);
    });

    dropdownContainer.style.display = 'block';
});

document.addEventListener('click', (e) => {
    if (!searchForm.contains(e.target)) {
        dropdownContainer.style.display = 'none';
    }
});

