let map = L.map('map', {minZoom : 14});
map.setView([14.588174988912147, 121.04466079942593], 14);

L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="http://www.openstreetmap.org/copyright">OpenStreetMap</a>',
}).addTo(map);

// listen for map state changes to get latlng bounds
function getMapBounds() {
    const bounds = map.getBounds();
    console.log(bounds);
}

map.on('zoomend', getMapBounds);
map.on('moveend', getMapBounds);