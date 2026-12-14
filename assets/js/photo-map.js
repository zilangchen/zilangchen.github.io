/* All photographs stay in the document; the map enhances the same image links. */
(function () {
  'use strict';
  function initialize() {
    const root = document.querySelector('.photo-map-page');
    if (!root) return;
    const data = JSON.parse(document.getElementById('photo-location-data').textContent);
    const cards = Array.from(root.querySelectorAll('[data-photo-id]'));
    const places = new Map(JSON.parse(document.getElementById('photo-place-data').textContent).map(place => [place.id, place]));
    const locations = new Map(data.map(point => {
      const place = places.get(point.place_id);
      if (!place) throw new Error('Unknown city/area in photo map');
      return [point.id, place];
    }));
    const photos = cards.map(card => ({card, id: card.dataset.photoId, year: card.dataset.year,
      link: card.querySelector('a'), image: card.querySelector('img'), point: locations.get(card.dataset.photoId)}));
    const yearButtons = Array.from(root.querySelectorAll('.photo-filters button'));
    const unlocatedButton = root.querySelector('[data-unlocated]');
    const clearButton = root.querySelector('[data-clear-place]');
    const mapSection = root.querySelector('.photo-map-section');
    const notice = root.querySelector('.photo-map-notice');
    const panel = root.querySelector('.orbit');
    const button = root.querySelector('[data-show-globe]');
    const switcher = root.querySelector('.orbit-switch');
    const fallback = root.querySelector('#photo-fallback');
    let orbit, flat = location.hash === '#photo-map' || location.hash === '#photo-map-heading';
    let pending = !flat && !!window.initPhotoOrbit;
    const L = window.L;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let year = new URLSearchParams(window.location.search).get('year') || 'all';
    if (!yearButtons.some(button => button.dataset.year === year)) year = 'all';
    let unlocated = false;
    let placeIds = null;
    let map;
    let group;
    let mapped = [];
    let fitSelection = false;
    let updateFrame = 0;
    let tileError = false;
    const markers = new Map();
    root.querySelector('.photo-filters').hidden = false;
    root.querySelector('.photo-location-filters').hidden = false;

    function yearPhotos() { return photos.filter(photo => year === 'all' || photo.year === year); }
    function updateMapNotice() {
      notice.textContent = tileError ? 'Some map details could not load. Photo markers and the collection below are still available.' : '';
      notice.hidden = !notice.textContent;
    }
    function renderGallery() {
      let visible = 0;
      let located = 0;
      photos.forEach(photo => {
        const show = (year === 'all' || photo.year === year) && (!unlocated || !photo.point) && (!placeIds || placeIds.has(photo.id));
        photo.card.hidden = !show;
        if (show) { visible++; if (photo.point) located++; }
      });
      const suffix = placeIds ? ' · selected place' : located ? ` · ${located} on the map` : '';
      root.querySelector('#photo-count').textContent = `${visible} ${visible === 1 ? 'photograph' : 'photographs'}${suffix}`;
      root.querySelector('.photo-empty').hidden = visible !== 0;
      unlocatedButton.setAttribute('aria-pressed', String(unlocated));
      clearButton.hidden = !placeIds;
      yearButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.year === year)));
    }
    function minimumZoom() {
      const size = map.getSize();
      // A single, non-wrapping world must cover both dimensions of the frame.
      const worldSize = map.getPixelWorldBounds(0).getSize();
      const coverZoom = Math.log2(Math.max(size.x / worldSize.x, size.y / worldSize.y));
      const snap = map.options.zoomSnap;
      return Math.max(0, Math.ceil(coverZoom / snap) * snap);
    }
    function scheduleMapUpdate() {
      if (!mapSection.hidden && !updateFrame) updateFrame = requestAnimationFrame(updateMap);
    }
    function updateMap() {
      updateFrame = 0;
      if (mapSection.hidden) return;
      if (!map) createMap();
      // Leaflet moves the camera first, then markercluster finishes removing old
      // icons. The two end events resume this update with the latest selection.
      const pane = map.getPane('mapPane').classList;
      if (pane.contains('leaflet-zoom-anim') || pane.contains('leaflet-cluster-anim')) return;
      map.invalidateSize({pan: !fitSelection});
      const minZoom = minimumZoom();
      if (!fitSelection && minZoom === map.getMinZoom()) return;
      // A detached group builds its grid for the final zoom range when re-added.
      map.removeLayer(group);
      group.clearLayers();
      if (map.getZoom() < minZoom) map.setZoom(minZoom, {animate: false});
      map.setMinZoom(minZoom);
      if (fitSelection) {
        const bounds = L.latLngBounds(mapped.map(photo => [photo.point.latitude, photo.point.longitude]));
        map.fitBounds(bounds, {paddingTopLeft: [32, 64], paddingBottomRight: [32, 32], maxZoom: 5, animate: false});
        fitSelection = false;
      }
      group.addLayers(mapped.map(photo => markers.get(photo.id)));
      map.addLayer(group);
      updateMapNotice();
    }
    function refreshMap() {
      if (map) map.closePopup();
      mapped = unlocated ? [] : yearPhotos().filter(photo => photo.point);
      const useGlobe = !!orbit && !flat && !!mapped.length;
      const loading = pending && !!mapped.length;
      fallback.classList.toggle('photo-visually-hidden',useGlobe || loading);
      root.classList.toggle('orbit-loading',loading);
      switcher.hidden = !mapped.length;
      switcher.classList.toggle('photo-visually-hidden',useGlobe || loading);
      button.hidden = !flat || !orbit;
      mapSection.hidden = useGlobe || loading || !mapped.length;
      root.querySelector('.orbit-note').hidden = !useGlobe;
      if (orbit) {
        orbit.activate(useGlobe);
        if (useGlobe) orbit.update(mapped);
      }
      fitSelection = true;
      if (L && L.markerClusterGroup && !mapSection.hidden) scheduleMapUpdate();
    }
    yearButtons.forEach(button => button.addEventListener('click', () => {
      year = button.dataset.year;
      placeIds = null;
      const url = new URL(window.location.href);
      if (year === 'all') url.searchParams.delete('year'); else url.searchParams.set('year', year);
      window.history.replaceState(null, '', url);
      renderGallery(); refreshMap();
    }));
    unlocatedButton.addEventListener('click', () => { unlocated = !unlocated; placeIds = null; renderGallery(); refreshMap(); });
    clearButton.addEventListener('click', () => { placeIds = null; orbit?.clear(); renderGallery(); });
    root.querySelector('[data-map-reset]').addEventListener('click', () => { placeIds = null; unlocated = false; renderGallery(); refreshMap(); });
    renderGallery();
    if (!L || !L.markerClusterGroup) {
      root.querySelector('#photo-map').hidden = true;
      root.querySelector('.photo-map-bottom').hidden = true;
      notice.textContent = 'The map could not load. All photographs are available below.';
      notice.hidden = false;
    }
    refreshMap();

    function useFlat() {
      flat = true;
      refreshMap();
      button.focus({preventScroll: true});
      switcher.scrollIntoView({block:'start',behavior:'instant'});
    }
    function fail(error) {
      console.warn('Using the flat photo map.', error);
      pending = false;
      orbit = null;
      panel.hidden = true;
      refreshMap();
    }
    button.addEventListener('click', () => {
      flat = false;
      placeIds = null;
      renderGallery();
      refreshMap();
      panel.querySelector('canvas').focus({preventScroll: true});
      panel.scrollIntoView({block:'start',behavior:'instant'});
    });
    if (window.initPhotoOrbit) {
      window.initPhotoOrbit(root, items => {
        placeIds = items ? new Set(items.map(item => item.id)) : null;
        renderGallery();
      }, useFlat, fail).then(controller => {
        pending = false;
        orbit = controller;
        if (!flat) refreshMap();
        else button.hidden = !mapped.length;
      }).catch(fail);
    }

    function createMap() {
      map = L.map('photo-map', {scrollWheelZoom: false, minZoom: 0, maxZoom: 10, zoomSnap: 0.25,
        maxBounds: [[-85.05112878, -180], [85.05112878, 180]], maxBoundsViscosity: 1,
        zoomAnimation: !reducedMotion, fadeAnimation: !reducedMotion, markerZoomAnimation: !reducedMotion});
      map.on('resize zoomend', scheduleMapUpdate);
      map.attributionControl.setPrefix('<a href="https://leafletjs.com/">Leaflet</a>');
      map.attributionControl.addAttribution('City locations: <a href="https://www.geonames.org/">GeoNames</a>');
      const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19, noWrap: true, bounds: [[-85.05112878, -180], [85.05112878, 180]], attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      }).addTo(map);
      tiles.on('tileerror', () => {
        tileError = true;
        updateMapNotice();
      });
      tiles.on('loading', () => { tileError = false; });
      tiles.on('load', updateMapNotice);
      function photoIcon(photo, count) {
        const frame = document.createElement('div');
        frame.className = 'photo-map-pin';
        const image = document.createElement('img');
        image.src = photo.image.dataset.thumbnail; image.alt = ''; image.loading = 'lazy';
        frame.appendChild(image);
        if (count) {
          const badge = document.createElement('span'); badge.className = 'photo-map-pin__count'; badge.setAttribute('aria-hidden', 'true'); badge.textContent = count;
          frame.appendChild(badge);
          const label = document.createElement('span'); label.className = 'photo-visually-hidden'; label.textContent = `${count} photographs. Zoom in to explore.`; frame.appendChild(label);
        }
        return L.divIcon({html: frame, className: 'photo-map-icon', iconSize: [52, 58], iconAnchor: [26, 58], popupAnchor: [0, -56]});
      }
      const byId = new Map(photos.map(photo => [photo.id, photo]));
      group = L.markerClusterGroup({maxClusterRadius: 65, showCoverageOnHover: false, animate: !reducedMotion,
        spiderfyOnMaxZoom: true, zoomToBoundsOnClick: true,
        iconCreateFunction: cluster => photoIcon(byId.get(cluster.getAllChildMarkers()[0].options.photoId), cluster.getChildCount())});
      photos.filter(photo => photo.point).forEach(photo => {
        const marker = L.marker([photo.point.latitude, photo.point.longitude], {icon: photoIcon(photo),
          title: photo.image.alt, alt: photo.image.alt, photoId: photo.id, keyboard: true});
        const popup = document.createElement('div'); popup.className = 'photo-map-popup';
        const open = document.createElement('button'); open.type = 'button'; open.setAttribute('aria-label', `View photograph: ${photo.image.alt}`);
        const image = document.createElement('img'); image.src = photo.image.dataset.thumbnail; image.alt = photo.image.alt;
        open.appendChild(image);
        const label = document.createElement('span'); label.textContent = `${photo.point.name} · View photograph ↗`; open.appendChild(label); popup.appendChild(open);
        open.addEventListener('click', () => {
          // A marker can remain visible outside a selected cluster; keep the viewer sequence coherent.
          if (photo.card.hidden) { placeIds = null; unlocated = false; renderGallery(); }
          photo.link.click();
        });
        marker.bindPopup(popup, {maxWidth: 260, minWidth: 180});
        markers.set(photo.id, marker);
      });
      group.on('clusterclick clusterkeypress', event => {
        if (fitSelection) return;
        if (event.type === 'clusterkeypress' && event.originalEvent?.keyCode !== 13) return;
        placeIds = new Set(event.layer.getAllChildMarkers().map(marker => marker.options.photoId));
        unlocated = false; renderGallery();
      });
      group.on('animationend', scheduleMapUpdate);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialize); else initialize();
})();
