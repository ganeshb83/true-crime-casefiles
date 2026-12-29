function revealSource() {
  const target = document.getElementById(window.location.hash.slice(1));
  if (!target?.closest("#sources")) return;
  const sources = document.getElementById("sources");
  sources.open = true;
  target.scrollIntoView({ block: "start" });
  target.focus({ preventScroll: true });
}

document.addEventListener("DOMContentLoaded", revealSource);
window.addEventListener("hashchange", revealSource);

function setupCaseMap() {
  const container = document.getElementById("locations-map");
  const status = document.getElementById("map-status");
  if (!container) return;

  const section = document.getElementById("case-map");
  const places = [...section.querySelectorAll("[data-map-place]")];
  const locations = new Map();
  const points = places.map(place => [Number(place.dataset.longitude), Number(place.dataset.latitude)]);
  const [lons, lats] = [points.map(point => point[0]), points.map(point => point[1])];
  const bounds = [[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]];
  const center = [(bounds[0][0] + bounds[1][0]) / 2, (bounds[0][1] + bounds[1][1]) / 2];
  let map;
  let pendingLocation;
  let mapLoading = false;
  let mapReady = false;

  function showFallback(message) {
    const paragraph = document.createElement("span");
    const link = document.createElement("a");
    paragraph.append(message, " ");
    link.href = "#source-map";
    link.textContent = "Open the map fallback";
    paragraph.append(link);
    status.replaceChildren(paragraph);
  }

  function showLocation(id) {
    if (!mapReady) {
      pendingLocation = id;
      loadMap();
      return;
    }
    if (id === "overview") {
      locations.forEach(({ popup }) => popup.remove());
      map.fitBounds(bounds, { padding: 36, maxZoom: 13, duration: 0 });
      return;
    }
    const location = locations.get(id);
    if (!location) return;
    locations.forEach(({ popup }) => popup.remove());
    map.jumpTo({ center: location.point, zoom: location.zoom });
    location.popup.addTo(map);
  }

  function startMap() {
    try {
      map = new maplibregl.Map({
        container, style: "https://tiles.openfreemap.org/styles/positron",
        center, zoom: 12.4, scrollZoom: false,
        dragRotate: false, pitchWithRotate: false,
        attributionControl: { compact: false }
      });
    } catch {
      showFallback("The interactive map could not load.");
      mapLoading = false;
      return;
    }
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }));
    map.touchZoomRotate.disableRotation();
    places.forEach((place, index) => {
      const { mapPlace, longitude, latitude, zoom } = place.dataset;
      const label = place.querySelector("button").textContent.replace(/^\s*\d+\s*/, "");
      const body = document.createElement("p");
      const title = document.createElement("strong");
      body.className = "map-popup";
      title.textContent = label;
      body.append(title, place.querySelector("p").textContent);
      const point = [Number(longitude), Number(latitude)];
      const popup = new maplibregl.Popup({ offset: 18, closeOnMove: false }).setDOMContent(body).setLngLat(point);
      const pin = document.createElement("button");
      pin.type = "button";
      pin.className = "map-pin";
      pin.textContent = index + 1;
      pin.setAttribute("aria-label", label);
      pin.addEventListener("click", () => showLocation(mapPlace));
      new maplibregl.Marker({ element: pin }).setLngLat(point).addTo(map);
      locations.set(mapPlace, { point, zoom: Number(zoom), popup });
    });
    map.once("load", () => {
      mapReady = true;
      status.hidden = true;
      showLocation(pendingLocation || "overview");
    });
    map.on("error", () => {
      if (!mapReady) showFallback("Map tiles are unavailable.");
    });
  }

  function loadMap() {
    if (mapLoading) return;
    mapLoading = true;
    status.textContent = "Loading the map. The location list remains available.";
    const stylesheet = document.createElement("link");
    stylesheet.rel = "stylesheet";
    stylesheet.href = "https://unpkg.com/maplibre-gl@5.6.0/dist/maplibre-gl.css";
    document.head.append(stylesheet);
    const script = document.createElement("script");
    script.src = "https://unpkg.com/maplibre-gl@5.6.0/dist/maplibre-gl.js";
    script.addEventListener("load", startMap, { once: true });
    script.addEventListener("error", () => {
      mapLoading = false;
      showFallback("The interactive map could not load.");
      script.remove();
      stylesheet.remove();
    }, { once: true });
    document.head.append(script);
  }

  section.querySelectorAll("[data-map-location]").forEach(button => {
    button.addEventListener("click", () => showLocation(button.dataset.mapLocation));
  });
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        observer.disconnect();
        loadMap();
      }
    }, { rootMargin: "250px" });
    observer.observe(section);
  } else {
    loadMap();
  }
}

document.addEventListener("DOMContentLoaded", setupCaseMap);

document.addEventListener("DOMContentLoaded", () => {
  const hosted = document.querySelector(".cctv-hosted");
  if (!hosted || !["http:", "https:"].includes(window.location.protocol)) return;
  hosted.hidden = false;
  const button = hosted.querySelector(".cctv-load");
  button.addEventListener("click", () => {
    const frame = document.getElementById("cctv-player").content.firstElementChild.cloneNode(true);
    button.replaceWith(frame);
    frame.focus();
  }, { once: true });
});
