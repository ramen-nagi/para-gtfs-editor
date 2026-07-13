import { getValidStops } from './supabaseClient.js';

let map = L.map('map', {minZoom : 14});
map.setView([14.588174988912147, 121.04466079942593], 14);

L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="http://www.openstreetmap.org/copyright">OpenStreetMap</a>',
}).addTo(map);

let minLatLng = {};
let maxLatLng = {};

function getCornerCoordinates() {
    const bounds = map.getBounds();

    const southWest = bounds.getSouthWest();
    const northEast = bounds.getNorthEast();

    minLatLng.lat = southWest.lat;
    minLatLng.lng = southWest.lng;

    maxLatLng.lat = northEast.lat;
    maxLatLng.lng = northEast.lng;

    console.log("Min coordinates:", minLatLng);
    console.log("Max coordinates:", maxLatLng);

    getValidStops(minLatLng, maxLatLng);
}

map.on('zoomend moveend', getCornerCoordinates);

getCornerCoordinates();