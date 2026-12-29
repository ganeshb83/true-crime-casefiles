(() => {
  const library = document.getElementById("cases");
  if (!library) return;

  const input = library.querySelector("#case-search");
  const place = library.querySelector("#case-place");
  const grid = library.querySelector("#case-grid");
  const groups = library.querySelector("#library-groups");
  const controls = library.querySelector("#library-controls");
  const results = library.querySelector("#results");
  const empty = library.querySelector("#empty");
  const clear = library.querySelector("#case-clear");
  const years = library.querySelector("#library-years");
  const views = [...library.querySelectorAll("[data-library-view]")];
  const placePanel = library.querySelector("#library-places");
  const regions = library.querySelector("#library-regions");
  const mapToggle = library.querySelector("#case-map-toggle");
  const mapPanel = library.querySelector("#library-map-panel");
  const mapStatus = library.querySelector("#library-map-status");
  const overview = library.querySelector("#collection-map");
  const overviewButtons = [...overview.querySelectorAll("[data-library-place]")];
  const mapContainer = library.querySelector("#library-map");
  const slug = (value) => value.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const fold = (value) => value.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
  const plural = (count) => count === 1 ? "case" : "cases";

  // Map markers represent regions, never incidents or addresses.
  const centers = {
    argentina: [-64.0, -35.5],
    "argentina/buenos-aires-province": [-60.1, -36.6],
    "united-kingdom": [-2.4, 54.0],
    "united-kingdom/scotland": [-4.0, 56.7],
    "united-states/california": [-119.6, 36.6],
    "united-states/florida": [-81.5, 27.7],
    "united-states/nevada": [-116.8, 39.5],
    "united-states/illinois": [-89.0, 40.1],
    "united-states/washington": [-120.7, 47.4],
    "united-states/new-york": [-75.1, 43.0],
    india: [79, 22],
    singapore: [103.82, 1.35],
    "singapore/southern-islands": [103.85, 1.23],
    "india/punjab": [75.4, 30.8],
    "india/karnataka": [76.4, 14.8],
    "india/delhi": [77.2, 28.65],
    "india/himachal-pradesh": [77.0,31.9],
    "india/assam": [92.9, 26.2],
    "india/telangana": [79.0, 18.2],
    "united-states": [-98, 39],
    "india/bihar": [85.3, 25.6],
    "india/kerala": [76.3, 10.5],
    "india/maharashtra": [75.3, 19.4],
    "india/tamil-nadu": [78.5, 11.1],
    "india/uttar-pradesh": [80.9, 27.0],
    "united-states/massachusetts": [-71.8, 42.3],
  };
  const countryOrder = new Intl.Collator("en");
  const places = new Map();
  const cards = [...grid.querySelectorAll(".case-card")].map((card, index) => {
    const { year, country = "", region = "", location = "", modified = "", published = "", search = "" } = card.dataset;
    const countryKey = country ? slug(country) : "";
    const regionKey = country && region ? countryKey + "/" + slug(region) : "";
    const text = fold([search, card.textContent, country, region, location, year].join(" "));
    if (countryKey && !places.has(countryKey)) places.set(countryKey, { name: country });
    if (regionKey && !places.has(regionKey)) places.set(regionKey, { name: region, country: countryKey });
    return { card, index, year: Number(year), countryKey, regionKey, modified, published, text };
  });
  const countries = [...places].filter(([, item]) => !item.country)
    .sort((a, b) => countryOrder.compare(a[1].name, b[1].name));
  function regionsFor(country) {
    return [...places].filter(([, item]) => item.country === country)
      .sort((a, b) => countryOrder.compare(a[1].name, b[1].name));
  }
  for (const [key, country] of countries) {
    const group = document.createElement("optgroup");
    group.label = country.name;
    group.append(new Option("All " + country.name, key));
    for (const [region, item] of regionsFor(key)) group.append(new Option(item.name, region));
    place.append(group);
  }

  function groupBy(items, keyFor) {
    const buckets = new Map();
    for (const item of items) {
      const key = keyFor(item);
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(item);
    }
    return buckets;
  }

  let view = "recent";
  let matches = cards;
  let map;
  let mapLoading;
  let markers = [];

  function readUrl() {
    const params = new URLSearchParams(location.search);
    const requestedView = params.get("view");
    view = views.some((button) => button.dataset.libraryView === requestedView) ? requestedView : "recent";
    const requestedPlace = params.get("place");
    place.value = places.has(requestedPlace) ? requestedPlace : "";
    input.value = params.get("q") || "";
  }
  function writeUrl(method) {
    const url = new URL(location.href);
    const options = { view: view === "recent" ? "" : view, place: place.value, q: input.value.trim() };
    for (const [key, value] of Object.entries(options)) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    url.hash = "cases";
    if (url.href !== location.href) history[method](null, "", url);
  }
  function setPlace(value) {
    place.value = value === place.value ? "" : value;
    writeUrl("pushState");
    render();
  }
  function hasPlace(item, key) {
    return !key || item.regionKey === key || item.countryKey === key;
  }
  function labelFor(key, count) {
    return places.get(key).name + " · " + count;
  }
  function regionButton(key, count) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.libraryPlace = key;
    button.textContent = labelFor(key, count);
    button.setAttribute("aria-label", places.get(key).name + ", " + count + " " + plural(count));
    button.setAttribute("aria-pressed", String(place.value === key));
    button.disabled = !count;
    return button;
  }
  function renderPlaces(searched) {
    const layout = document.createDocumentFragment();
    for (const [countryKey, country] of countries) {
      const block = document.createElement("section");
      const heading = document.createElement("h3");
      heading.textContent = country.name;
      const options = document.createElement("div");
      options.className = "library-region-options";
      const countryButton = regionButton(countryKey, searched.filter((item) => hasPlace(item, countryKey)).length);
      countryButton.textContent = "All " + countryButton.textContent;
      options.append(countryButton);
      for (const [key] of regionsFor(countryKey)) {
        options.append(regionButton(key, searched.filter((item) => hasPlace(item, key)).length));
      }
      block.append(heading, options);
      layout.append(block);
    }
    regions.replaceChildren(layout);
  }
  function createGroup(title, items, id = "") {
    if (!items.length) return;
    const section = document.createElement("section");
    section.className = "library-group";
    if (id) section.id = id;
    const heading = document.createElement("h3");
    heading.textContent = title;
    const list = document.createElement("div");
    list.className = "case-grid";
    list.append(...items.map(({ card }) => card));
    section.append(heading, list);
    groups.append(section);
  }
  function renderTimeline(items) {
    const byYear = groupBy(items, (item) => item.year || 0);
    for (const [year, entries] of [...byYear].sort((a, b) => (a[0] || Infinity) - (b[0] || Infinity))) {
      const id = "case-year-" + (year || "unknown");
      const label = year ? String(year) : "Date unavailable";
      const link = document.createElement("a");
      link.href = "#" + id;
      link.textContent = label;
      years.append(link);
      createGroup(label, entries, id);
    }
  }
  function dateLabel(value) {
    const date = new Date(value + "T00:00:00Z");
    if (!value || Number.isNaN(date.getTime())) return "";
    return new Intl.DateTimeFormat("en-GB", {
      day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
    }).format(date);
  }
  function renderRecent(items) {
    const sorted = [...items].sort((a, b) => b.modified.localeCompare(a.modified) || a.index - b.index);
    for (const { card, modified, published } of sorted.slice(0, 3)) {
      const date = dateLabel(modified || published);
      if (!date) continue;
      const label = document.createElement("p");
      label.className = "library-update";
      label.textContent = (modified === published ? "Published " : "Updated ") + date;
      card.querySelector(".card-body").prepend(label);
    }
    createGroup("Latest in the library", sorted.slice(0, 3), "library-latest");
    createGroup("More case studies", sorted.slice(3));
  }
  function render() {
    const words = fold(input.value.trim()).split(/\s+/).filter(Boolean);
    const searched = cards.filter(({ text }) => words.every((word) => text.includes(word)));
    matches = searched.filter((item) => hasPlace(item, place.value));
    const focusedPlace = document.activeElement?.dataset.libraryPlace;
    groups.replaceChildren();
    years.replaceChildren();
    grid.replaceChildren();
    for (const { card } of cards) card.querySelector(".library-update")?.remove();

    const isTimeline = view === "timeline";
    groups.classList.toggle("library-timeline", isTimeline);
    const isPlaces = view === "places";
    placePanel.hidden = !isPlaces;
    years.hidden = !isTimeline || !matches.length;
    if (isTimeline) renderTimeline(matches);
    else if (isPlaces) {
      renderPlaces(searched);
      const byPlace = groupBy(matches, (item) => item.regionKey || item.countryKey);
      for (const [key, items] of [...byPlace].sort((a, b) => countryOrder.compare(places.get(a[0])?.name || "", places.get(b[0])?.name || ""))) {
        createGroup(places.get(key)?.name || "Location unavailable", items);
      }
      if (focusedPlace) [...regions.querySelectorAll("button")].find((button) => button.dataset.libraryPlace === focusedPlace)?.focus();
    } else renderRecent(matches);

    for (const button of views) button.setAttribute("aria-pressed", String(button.dataset.libraryView === view));
    results.textContent = matches.length + " " + plural(matches.length) + (place.value ? " · " + places.get(place.value).name : "");
    empty.hidden = matches.length > 0;
    const hasFilters = Boolean(words.length || place.value);
    if (!hasFilters && document.activeElement === clear) input.focus();
    clear.hidden = !hasFilters;
    const countryCounts = groupBy(searched, (item) => item.countryKey);
    for (const button of overviewButtons) {
      const key = button.dataset.libraryPlace;
      const count = countryCounts.get(key)?.length ?? 0;
      button.querySelector("[data-pin-count]").textContent = count;
      button.setAttribute("aria-label", places.get(key).name + ", " + count + " " + plural(count));
      button.setAttribute("aria-pressed", String(place.value.split("/")[0] === key));
      button.disabled = !count;
    }
    if (map && isPlaces && !mapPanel.hidden) renderMap();
  }

  function fetchMapLibrary() {
    if (window.maplibregl) return Promise.resolve();
    if (mapLoading) return mapLoading;
    const version = "https://unpkg.com/maplibre-gl@5.6.0/dist/maplibre-gl";
    const style = document.createElement("link");
    style.rel = "stylesheet";
    style.href = version + ".css";
    document.head.append(style);
    mapLoading = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = version + ".js";
      script.onload = resolve;
      script.onerror = () => {
        script.remove();
        style.remove();
        reject(new Error("Map library unavailable"));
      };
      document.head.append(script);
    }).catch((error) => {
      mapLoading = undefined;
      throw error;
    });
    return mapLoading;
  }
  function renderMap() {
    markers.forEach((marker) => marker.remove());
    markers = [];
    const includedCountries = new Set(matches.map((item) => item.countryKey).filter(Boolean));
    const groupCountries = includedCountries.size > 1;
    const counts = groupBy(matches, (item) => groupCountries ? item.countryKey : item.regionKey || item.countryKey);
    const bounds = new maplibregl.LngLatBounds();
    for (const [key, entries] of counts) {
      if (!centers[key]) continue;
      const pin = regionButton(key, entries.length);
      pin.className = "library-map-pin";
      pin.addEventListener("click", (event) => {
        setPlace(key);
        if (event.detail === 0) place.focus();
      });
      bounds.extend(centers[key]);
      markers.push(new maplibregl.Marker({ element: pin }).setLngLat(centers[key]).addTo(map));
    }
    if (!bounds.isEmpty()) map.fitBounds(bounds, { padding: 70, maxZoom: 5, duration: 0 });
    mapStatus.textContent = markers.length ? "" : "There are no map markers for this selection.";
    mapStatus.hidden = markers.length > 0;
  }
  async function toggleMap() {
    const showing = mapPanel.hidden;
    mapPanel.hidden = !showing;
    mapToggle.setAttribute("aria-expanded", String(showing));
    mapToggle.textContent = showing ? "Hide map" : "Show map";
    if (!showing) return;
    if (map) {
      map.resize();
      renderMap();
      return;
    }
    try {
      await fetchMapLibrary();
      if (map || mapPanel.hidden || view !== "places") return;
      map = new maplibregl.Map({
        container: mapContainer,
        style: "https://tiles.openfreemap.org/styles/positron",
        center: [35, 20],
        zoom: 1,
        scrollZoom: false,
        dragRotate: false,
      });
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }));
      map.touchZoomRotate.disableRotation();
      map.once("load", renderMap);
      map.on("error", () => {
        if (!markers.length) mapStatus.textContent = "The map could not load. Use the locations above.";
      });
    } catch {
      mapStatus.hidden = false;
      mapStatus.textContent = "The map could not load. Use the locations above.";
    }
  }

  for (const button of views) {
    button.addEventListener("click", () => {
      view = button.dataset.libraryView;
      writeUrl("pushState");
      render();
      if (view === "places" && map && !mapPanel.hidden) map.resize();
    });
  }
  input.addEventListener("input", () => {
    writeUrl("replaceState");
    render();
  });
  place.addEventListener("change", () => {
    writeUrl("pushState");
    render();
  });
  for (const panel of [regions, overview]) {
    panel.addEventListener("click", (event) => {
      const button = event.target.closest("[data-library-place]");
      if (button) setPlace(button.dataset.libraryPlace);
    });
  }
  clear.addEventListener("click", () => {
    input.value = "";
    place.value = "";
    writeUrl("pushState");
    render();
    input.focus();
  });
  mapToggle.addEventListener("click", toggleMap);
  addEventListener("popstate", () => {
    readUrl();
    render();
    if (view === "places" && map && !mapPanel.hidden) map.resize();
  });

  grid.hidden = true;
  groups.hidden = false;
  controls.hidden = false;
  for (const element of overview.querySelectorAll("[hidden]")) element.hidden = false;
  readUrl();
  render();
  if (location.hash.startsWith("#case-year-")) document.getElementById(location.hash.slice(1))?.scrollIntoView();
})();
