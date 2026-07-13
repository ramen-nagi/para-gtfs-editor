import { getValidStops, searchRoutes } from './supabaseClient.js';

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

getCornerCoordinates();

const searchForm = document.getElementById('route-search-form');
const searchInput = document.getElementById('route-input');

searchForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const searchTerm = searchInput.value;
    console.log(`Searching database for: "${searchTerm}"`);

    const matchingRoutes = await searchRoutes(searchTerm);

    console.log('--- Search Results (Max 5) ---');
    console.log(matchingRoutes);
});