let workoutMap;
let userMarker;
let placesLayer;
let placesRequest;
let searchTimer;

const PLACE_RADIUS_METERS = 3000; // 3km radius
const PARK_CACHE = new Map();
const PARK_CACHE_TTL = 10 * 60 * 1000;

function formatCoordinates(latitude, longitude) {
  return `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`;
}

function updateLocation(latitude, longitude) {
  const status = document.getElementById('location-status');
  status.textContent = `Tu ubicación seleccionada: ${formatCoordinates(latitude, longitude)}`;
  clearTimeout(searchTimer);
  searchTimer = window.setTimeout(() => findNearbyExercisePlaces(latitude, longitude), 250);
}

function getPlaceCoordinates(place) {
  if (Array.isArray(place.coordinates)
    && place.coordinates.length === 2
    && Number.isFinite(place.coordinates[0])
    && Number.isFinite(place.coordinates[1])) {
    return place.coordinates;
  }

  if (typeof place.lat === 'number' && typeof place.lon === 'number') {
    return [place.lat, place.lon];
  }

  if (place.center && typeof place.center.lat === 'number' && typeof place.center.lon === 'number') {
    return [place.center.lat, place.center.lon];
  }

  return null;
}

function getPlaceDetails(place) {
  const tags = place.tags || {};
  const isPark = tags.leisure === 'park';
  if (isPark) return { type: 'Zona verde', color: '#16a34a' };
  return { type: 'Zona verde', color: '#16a34a' };
}

function createPlaceIcon(color) {
  return L.divIcon({
    className: 'public-park-marker',
    html: `<div class="park-pin" style="--park-color:${color}">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 22s8-8.1 8-14A8 8 0 1 0 4 8c0 5.9 8 14 8 14Z"/>
        <path class="tree" d="m12 5.8-3.1 4h1.8l-2.5 3.2h3v2h1.6v-2h3l-2.5-3.2h1.8L12 5.8Z"/>
      </svg>
    </div>`,
    iconSize: [38, 46],
    iconAnchor: [19, 46],
    tooltipAnchor: [0, -42],
    popupAnchor: [0, -42]
  });
}

function clearPlaceResults() {
  const container = document.getElementById('nearby-places');
  if (container) container.innerHTML = '';
  // Also update slide-up panel
  if (window.mapPlacesPanel) {
    window.mapPlacesPanel.loadPlaces([]);
  }
}

function escapeHtml(value) {
  const element = document.createElement('div');
  element.textContent = value;
  return element.innerHTML;
}

function renderPlaceResults(places, latitude, longitude) {
  const container = document.getElementById('nearby-places');
  if (!container) return;

  if (!places.length) {
    container.innerHTML = '<p class="places-empty">No encontramos zonas verdes cercanas marcadas en el mapa.</p>';
    if (window.mapPlacesPanel) {
      window.mapPlacesPanel.loadPlaces([]);
    }
    return;
  }

  // Transform places for new panel structure
  // Use OSM leisure/sport tags for reliable type classification
  const transformedPlaces = places.map((place) => {
    const coordinates = getPlaceCoordinates(place);
    const details = getPlaceDetails(place);
    const distance = Math.round(workoutMap.distance([latitude, longitude], coordinates));
    const name = place.tags?.name || details.type;
    
    // Determine type from OSM tags (more reliable than name matching)
    let type = 'park';
    const leisure = place.tags?.leisure;
    const sport = place.tags?.sport;
    if (leisure === 'fitness_centre' || leisure === 'gym' || leisure === 'sports_centre') {
      type = 'gym';
    } else if (leisure === 'track' || leisure === 'running_track' || leisure === 'athletics_track' || leisure === 'stadium' || leisure === 'pitch' || sport === 'running' || sport === 'athletics') {
      type = 'track';
    }
    
    return {
      id: `place-${coordinates[0].toFixed(5)}-${coordinates[1].toFixed(5)}`,
      name: name,
      type: type,
      distance: distance < 1000 ? `${distance} m` : `${(distance / 1000).toFixed(1)} km`,
      lat: coordinates[0],
      lng: coordinates[1],
      rawDistance: distance
    };
  }).sort((a, b) => a.rawDistance - b.rawDistance).slice(0, 20); // Max 20 for panel

  // Update slide-up panel
  if (window.mapPlacesPanel) {
    window.mapPlacesPanel.loadPlaces(transformedPlaces);
  }

  // Keep legacy container for backward compatibility
  container.innerHTML = transformedPlaces.map((place) => {
    const directions = `https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${latitude}%2C${longitude}%3B${place.lat}%2C${place.lng}`;
    const details = getPlaceDetails({ tags: { leisure: 'park' } });

    return `
      <article class="nearby-place">
        <span class="place-dot" style="background:${details.color}"></span>
        <div>
          <strong>${escapeHtml(place.name)}</strong>
          <span>${details.type} · ${place.distance}</span>
        </div>
        <a href="${directions}" target="_blank" rel="noopener" aria-label="Cómo llegar a ${escapeHtml(place.name)}">
          Cómo llegar
        </a>
      </article>`;
  }).join('');
}

function deduplicatePlaces(places) {
  const seen = new Set();

  return places.filter((place) => {
    const key = `${place.tags?.name || ''}-${place.coordinates[0].toFixed(5)},${place.coordinates[1].toFixed(5)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function addParkMarkers(places) {
  if (placesLayer) placesLayer.remove();
  placesLayer = L.layerGroup().addTo(workoutMap);

  places.forEach((place) => {
    const details = getPlaceDetails(place);
    const name = place.tags?.name || details.type;
    const description = place.tags?.operator || place.tags?.description || 'Parque público cercano';

    L.marker(place.coordinates, { icon: createPlaceIcon(details.color) })
      .bindPopup(`<strong>${escapeHtml(name)}</strong><br>${escapeHtml(details.type)}<br>${escapeHtml(description)}`)
      .bindTooltip(escapeHtml(name), { direction: 'top', offset: [0, -38] })
      .addTo(placesLayer);
  });
}

async function findNearbyExercisePlaces(latitude, longitude) {
  if (!workoutMap || !window.L) return;

  const status = document.getElementById('location-status');
  const container = document.getElementById('nearby-places');
  if (container) container.innerHTML = '<p class="places-loading">Buscando parques y gimnasios...</p>';

  if (placesRequest) placesRequest.abort();
  const request = new AbortController();
  placesRequest = request;
  const searchTimeout = window.setTimeout(() => request.abort(), 20000);

  const cacheKey = `${latitude.toFixed(3)},${longitude.toFixed(3)}`;
  const cached = PARK_CACHE.get(cacheKey);

  if (cached && Date.now() - cached.createdAt < PARK_CACHE_TTL) {
    renderPlaceResults(cached.places, latitude, longitude);
    status.textContent = `Se encontraron ${cached.places.length} lugares cercanos a tu ubicación.`;
    addParkMarkers(cached.places);
    return;
  }

  // Photon (komoot): buscador sobre datos de OpenStreetMap, sin API key.
  // Buscamos tanto parques como gimnasios.
  status.textContent = `Buscando lugares para entrenar cerca de ${formatCoordinates(latitude, longitude)}...`;

  const allPlaces = [];
  // Search broadly for all POIs in radius, then filter by OSM tags client-side
  // Photon doesn't support tag filtering, so we search with empty q to get all POIs
  try {
    const searchParams = new URLSearchParams({
    q: '', // Empty query returns all POIs in radius
    lat: String(latitude),
    lon: String(longitude),
    limit: '100', // Increase limit to catch more POIs
    radius: String(PLACE_RADIUS_METERS)
  });
  const endpoint = `https://photon.komoot.io/api/?${searchParams}`;

  const response = await fetch(endpoint, {
    method: 'GET',
    signal: request.signal
  });

  if (response.ok) {
    const results = await response.json();

    // OSM tag values we care about
    const PARK_TAGS = new Set(['park', 'garden', 'forest', 'nature_reserve', 'recreation_ground', 'dog_park', 'pitch']);
    const GYM_TAGS = new Set(['fitness_centre', 'gym', 'sports_centre']);
    const TRACK_TAGS = new Set(['running_track', 'athletics_track', 'track', 'stadium', 'pitch']);

    const places = deduplicatePlaces((results.features || [])
      .map((feature) => {
        const coords = feature.geometry?.coordinates;
        const props = feature.properties || {};
        if (!Array.isArray(coords) || coords.length < 2) return null;

        const lon = Number(coords[0]);
        const lat = Number(coords[1]);
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;

        const osmValue = props.osm_value;
        const leisure = props.leisure;
        const sport = props.sport;

        // Classify by OSM tags (leisure/sport)
        let placeType = null;
        let leisureTag = null;

        if (PARK_TAGS.has(osmValue) || PARK_TAGS.has(leisure)) {
          placeType = 'park';
          leisureTag = 'park';
        } else if (GYM_TAGS.has(osmValue) || GYM_TAGS.has(leisure)) {
          placeType = 'gym';
          leisureTag = 'fitness_centre';
        } else if (TRACK_TAGS.has(osmValue) || TRACK_TAGS.has(leisure) || TRACK_TAGS.has(sport)) {
          placeType = 'track';
          leisureTag = 'track';
        } else {
          return null; // Not a place type we care about
        }

        return {
          tags: {
            leisure: leisureTag,
            name: props.name || (placeType === 'park' ? 'Zona verde' : placeType === 'gym' ? 'Gimnasio' : 'Pista'),
            operator: props.operator,
            description: props.description,
            sport: sport
          },
          coordinates: [lat, lon]
        };
      })
      .filter(Boolean)
      .filter((place) => workoutMap.distance([latitude, longitude], place.coordinates) <= PLACE_RADIUS_METERS)
      .sort((a, b) => {
        const distanceA = workoutMap.distance([latitude, longitude], a.coordinates);
        const distanceB = workoutMap.distance([latitude, longitude], b.coordinates);
        return distanceA - distanceB;
      })
      .slice(0, 50)); // Increased limit

    allPlaces.push(...places);

    // Sort all places by distance
    allPlaces.sort((a, b) => {
      const distanceA = workoutMap.distance([latitude, longitude], a.coordinates);
      const distanceB = workoutMap.distance([latitude, longitude], b.coordinates);
      return distanceA - distanceB;
    });

    // Limit total results
    const finalPlaces = allPlaces.slice(0, 30);

    PARK_CACHE.set(cacheKey, { createdAt: Date.now(), places: finalPlaces });

    addParkMarkers(finalPlaces);

    renderPlaceResults(finalPlaces, latitude, longitude);
    status.textContent = `Se encontraron ${finalPlaces.length} lugares para entrenar cercanos a tu ubicación.`;
    }
  } catch (error) {
    if (error.name === 'AbortError') return;
    const cached = PARK_CACHE.get(cacheKey);
    if (cached) {
      renderPlaceResults(cached.places, latitude, longitude);
      addParkMarkers(cached.places);
      status.textContent = `Se encontraron ${cached.places.length} lugares para entrenar cercanos a tu ubicación.`;
      return;
    }
  } finally {
    window.clearTimeout(searchTimeout);
    if (placesRequest === request) placesRequest = null;
  }
}

function initializeMap() {
  if (workoutMap || !window.L) return;

  workoutMap = L.map('workout-map').setView([20.6736, -103.344], 13);

  // Tiles de OpenTopoMap sobre datos de OpenStreetMap. No requieren API key.
  // El servidor público de tile.openstreetmap.org bloquea apps en producción
  // y CARTO exige key desde 2026.
  L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
    maxZoom: 17,
    subdomains: 'abc',
    attribution: 'Map data: &copy; OpenStreetMap contributors, SRTM | Map style: &copy; OpenTopoMap (CC-BY-SA)'
  }).addTo(workoutMap);

  placesLayer = L.layerGroup().addTo(workoutMap);

  workoutMap.on('click', (event) => {
    const { lat, lng } = event.latlng;

    if (userMarker) {
      userMarker.setLatLng(event.latlng);
    } else {
      userMarker = L.marker(event.latlng, { draggable: true }).addTo(workoutMap);
      userMarker.on('dragend', () => {
        const position = userMarker.getLatLng();
        updateLocation(position.lat, position.lng);
      });
    }

    updateLocation(lat, lng);
  });
}

function locateUser() {
  const status = document.getElementById('location-status');

  // La ubicación del navegador permite centrar el mapa donde está la persona.
  if (!navigator.geolocation) {
    status.textContent = 'La geolocalización no está disponible en este navegador.';
    // Fallback to default location
    useDefaultLocation();
    return;
  }

  status.textContent = 'Solicitando tu ubicación...';

  navigator.geolocation.getCurrentPosition((position) => {
    const latitude = position.coords.latitude;
    const longitude = position.coords.longitude;
    const coordinates = [latitude, longitude];

    ensureMapInitialized();
    workoutMap.setView(coordinates, 16);

    if (userMarker) {
      userMarker.setLatLng(coordinates);
    } else {
      userMarker = L.marker(coordinates, { draggable: true }).addTo(workoutMap);
      userMarker.on('dragend', () => {
        const selectedPosition = userMarker.getLatLng();
        updateLocation(selectedPosition.lat, selectedPosition.lng);
      });
    }

    updateLocation(latitude, longitude);
  }, (error) => {
    const messages = {
      1: 'No se concedieron permisos para acceder a tu ubicación.',
      2: 'No fue posible determinar tu ubicación.',
      3: 'La solicitud de ubicación tardó demasiado.'
    };

    status.textContent = messages[error.code] || 'No fue posible obtener tu ubicación. Usando ubicación por defecto.';
    // Fallback to default location after a brief delay
    setTimeout(() => useDefaultLocation(), 1500);
  }, {
    enableHighAccuracy: true,
    timeout: 15000,
    maximumAge: 60000
  });
}

// Default location: Guadalajara, Mexico
const DEFAULT_LOCATION = [20.6736, -103.344];

function useDefaultLocation() {
  const status = document.getElementById('location-status');
  const [lat, lng] = DEFAULT_LOCATION;
  
  ensureMapInitialized();
  workoutMap.setView(DEFAULT_LOCATION, 13);
  
  if (userMarker) {
    userMarker.setLatLng(DEFAULT_LOCATION);
  } else {
    userMarker = L.marker(DEFAULT_LOCATION, { draggable: true }).addTo(workoutMap);
    userMarker.on('dragend', () => {
      const selectedPosition = userMarker.getLatLng();
      updateLocation(selectedPosition.lat, selectedPosition.lng);
    });
  }
  
  updateLocation(lat, lng);
  status.textContent = `Ubicación por defecto: ${formatCoordinates(lat, lng)} (arrastra el marcador para cambiar)`;
}

function ensureMapInitialized() {
  if (!workoutMap) {
    initializeMap();
  }
  // Ensure map has valid size
  const mapContainer = document.getElementById('workout-map');
  if (mapContainer && mapContainer.offsetWidth > 0 && mapContainer.offsetHeight > 0) {
    window.requestAnimationFrame(() => workoutMap.invalidateSize());
  }
}

// Initialize map controls when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
  const locateButton = document.getElementById('locate-button');
  const locateButtonHero = document.getElementById('locate-button-hero');
  
  const handleLocateClick = () => locateUser();
  
  if (locateButton) locateButton.addEventListener('click', handleLocateClick);
  if (locateButtonHero) locateButtonHero.addEventListener('click', handleLocateClick);

  const zoomInButton = document.getElementById('zoom-in-btn');
  if (zoomInButton) {
    zoomInButton.addEventListener('click', () => {
      if (workoutMap) workoutMap.zoomIn();
    });
  }

  const zoomOutButton = document.getElementById('zoom-out-btn');
  if (zoomOutButton) {
    zoomOutButton.addEventListener('click', () => {
      if (workoutMap) workoutMap.zoomOut();
    });
  }
});

function refreshWorkoutMap() {
  const mapContainer = document.getElementById('workout-map');
  
  // If map is already initialized and container has dimensions, just invalidate size
  if (workoutMap && mapContainer && mapContainer.offsetWidth > 0 && mapContainer.offsetHeight > 0) {
    window.requestAnimationFrame(() => workoutMap.invalidateSize());
    return;
  }
  
  // Otherwise, re-initialize the map (container might have been hidden during initial init)
  if (workoutMap) {
    workoutMap.remove();
    workoutMap = null;
    userMarker = null;
    placesLayer = null;
  }
  
  initializeMap();
  
  if (workoutMap && mapContainer) {
    // Give layout time to calculate dimensions, then invalidate
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => workoutMap.invalidateSize());
    });
  }
}

// Initialize map on DOM ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', refreshWorkoutMap);
} else {
  refreshWorkoutMap();
}

// Center map on a specific place (called from places panel)
window.centerMapOnPlace = function(lat, lng) {
  if (!workoutMap) return;
  workoutMap.setView([lat, lng], 17, { animate: true });
  
  // Also update user marker
  if (userMarker) {
    userMarker.setLatLng([lat, lng]);
  } else {
    userMarker = L.marker([lat, lng], { draggable: true }).addTo(workoutMap);
    userMarker.on('dragend', () => {
      const position = userMarker.getLatLng();
      updateLocation(position.lat, position.lng);
    });
  }
  
  updateLocation(lat, lng);
};
