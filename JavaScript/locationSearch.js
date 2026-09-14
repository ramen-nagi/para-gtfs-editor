const SEARCH_ENDPOINT = "https://nominatim.openstreetmap.org/search";
const SEARCH_ZOOM = 17;

function parseCoordinates(query) {
  const match = query.match(
    /^\s*(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*$/,
  );
  if (!match) return null;

  const lat = Number(match[1]);
  const lon = Number(match[2]);
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;

  return {
    lat,
    lon,
    label: `${lat.toFixed(6)}, ${lon.toFixed(6)}`,
  };
}

function resultLabel(result) {
  return result.display_name || `${result.lat}, ${result.lon}`;
}

export function initializeLocationSearch(map) {
  const container = document.querySelector(".map-search");
  const form = document.getElementById("map-search-form");
  const input = document.getElementById("map-search-input");
  const submitButton = document.getElementById("map-search-submit");
  const clearButton = document.getElementById("map-search-clear");
  const status = document.getElementById("map-search-status");
  const resultsContainer = document.getElementById("map-search-results");

  if (!container || !form || !input || !submitButton || !clearButton) return;

  L.DomEvent.disableClickPropagation(container);
  L.DomEvent.disableScrollPropagation(container);

  const searchLayer = L.layerGroup().addTo(map);
  let activeRequest = null;

  const hideResults = () => {
    resultsContainer.hidden = true;
    resultsContainer.replaceChildren();
    input.setAttribute("aria-expanded", "false");
  };

  const clearSearch = ({ focus = true } = {}) => {
    activeRequest?.abort();
    activeRequest = null;
    searchLayer.clearLayers();
    input.value = "";
    status.textContent = "";
    clearButton.hidden = true;
    hideResults();
    if (focus) input.focus();
  };

  const pinLocation = ({ lat, lon, label }) => {
    const point = L.latLng(Number(lat), Number(lon));
    if (!Number.isFinite(point.lat) || !Number.isFinite(point.lng)) return;

    searchLayer.clearLayers();
    const marker = L.marker(point, {
      icon: L.divIcon({
        className: "location-search-marker",
        html: '<span class="location-search-marker__pulse"></span><span class="location-search-marker__pin" aria-hidden="true"></span>',
        iconSize: [40, 48],
        iconAnchor: [20, 42],
      }),
      keyboard: false,
      zIndexOffset: 1000,
    }).addTo(searchLayer);

    marker.bindTooltip(label, {
      direction: "top",
      offset: [0, -38],
      opacity: 0.95,
    });
    marker.openTooltip();
    map.flyTo(point, Math.max(map.getZoom(), SEARCH_ZOOM), {
      animate: true,
      duration: 0.7,
    });

    input.value = label;
    status.textContent = `Pinned ${label}`;
    clearButton.hidden = false;
    hideResults();
  };

  const renderResults = (results) => {
    resultsContainer.replaceChildren();
    results.forEach((result) => {
      const label = resultLabel(result);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "map-search__result";
      button.setAttribute("role", "option");

      const name = document.createElement("span");
      name.className = "map-search__result-name";
      name.textContent = label.split(",")[0];
      const detail = document.createElement("span");
      detail.className = "map-search__result-detail";
      detail.textContent = label;
      button.append(name, detail);
      button.addEventListener("click", () =>
        pinLocation({ lat: result.lat, lon: result.lon, label }),
      );
      resultsContainer.appendChild(button);
    });

    resultsContainer.hidden = false;
    input.setAttribute("aria-expanded", "true");
  };

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const query = input.value.trim();
    if (!query) {
      status.textContent = "Enter a place, address, or coordinates.";
      input.focus();
      return;
    }

    const coordinates = parseCoordinates(query);
    if (coordinates) {
      pinLocation(coordinates);
      return;
    }

    activeRequest?.abort();
    const controller = new AbortController();
    activeRequest = controller;
    submitButton.disabled = true;
    submitButton.textContent = "Searching...";
    status.textContent = "Searching...";
    hideResults();

    const bounds = map.getBounds();
    const params = new URLSearchParams({
      q: query,
      format: "jsonv2",
      limit: "5",
      addressdetails: "1",
      viewbox: [
        bounds.getWest(),
        bounds.getNorth(),
        bounds.getEast(),
        bounds.getSouth(),
      ].join(","),
    });
    if (navigator.language) params.set("accept-language", navigator.language);

    try {
      const response = await fetch(`${SEARCH_ENDPOINT}?${params}`, {
        signal: controller.signal,
        headers: { Accept: "application/json" },
      });
      if (!response.ok) throw new Error(`Search returned ${response.status}`);

      const results = await response.json();
      if (controller !== activeRequest) return;
      if (!results.length) {
        status.textContent = "No matching places found. Try a broader search.";
        return;
      }

      status.textContent = `${results.length} location${results.length === 1 ? "" : "s"} found. Select one to pin it.`;
      renderResults(results);
    } catch (error) {
      if (error.name !== "AbortError") {
        console.error("Location search failed:", error);
        status.textContent = "Location search is unavailable. Try again shortly.";
      }
    } finally {
      if (controller === activeRequest) {
        activeRequest = null;
        submitButton.disabled = false;
        submitButton.textContent = "Search";
      }
    }
  });

  clearButton.addEventListener("click", () => clearSearch());
  input.addEventListener("input", () => {
    clearButton.hidden = !input.value && searchLayer.getLayers().length === 0;
  });
  input.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (!resultsContainer.hidden) hideResults();
      else clearSearch();
    } else if (event.key === "ArrowDown" && !resultsContainer.hidden) {
      event.preventDefault();
      resultsContainer.querySelector("button")?.focus();
    }
  });
  resultsContainer.addEventListener("keydown", (event) => {
    const items = [...resultsContainer.querySelectorAll("button")];
    const index = items.indexOf(document.activeElement);
    if (event.key === "ArrowDown") {
      event.preventDefault();
      items[(index + 1) % items.length]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (index <= 0) input.focus();
      else items[index - 1]?.focus();
    } else if (event.key === "Escape") {
      hideResults();
      input.focus();
    }
  });
  document.addEventListener("click", (event) => {
    if (!container.contains(event.target)) hideResults();
  });
}
