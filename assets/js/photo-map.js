/* All photographs stay in the document; the map enhances the same image links. */
(function () {
  'use strict';
  // One photo index for both projections. Keep the original spellings on
  // screen, but allow a search for "tromso" or "reykjavik" without accents.
  function placeFinder(root, pick) {
    const trigger=root.querySelector('[data-places]');
    const dialog=root.querySelector('.place-finder');
    const search=dialog.querySelector('input');
    const results=dialog.querySelector('.place-results');
    const empty=dialog.querySelector('.place-empty');
    const names=typeof Intl.DisplayNames==='function' ? new Intl.DisplayNames(['en'],{type:'region'}) : null;
    const fold=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/ø/g,'o').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
    let entries=[];
    function filter() {
      const query=fold(search.value).split(' ');
      let count=0;
      for (const {link,keywords} of entries) {
        link.hidden=!query.every(token=>keywords.includes(token));
        if (!link.hidden) count++;
      }
      empty.hidden=count>0;
      results.scrollTop=0;
    }
    function position() {
      const rect=trigger.getBoundingClientRect();
      const gap=12;
      const above=rect.top-gap;
      const below=innerHeight-rect.bottom-gap;
      const mobile=innerWidth<560;
      const height=mobile ? innerHeight*.77 : Math.min(458,Math.max(above,below)-gap);
      dialog.style.height=Math.max(160,height)+'px';
      dialog.style.left=mobile ? '0' : Math.max(gap,Math.min(rect.left,innerWidth-dialog.offsetWidth-gap))+'px';
      dialog.style.top=mobile ? 'auto' : (above>below ? above-dialog.offsetHeight : rect.bottom+gap)+'px';
    }
    trigger.addEventListener('click',()=>{
      search.value='';
      filter();
      dialog.showModal();
      position();
      search.focus({preventScroll:true});
    });
    window.addEventListener('resize',()=>{ if (dialog.open) position(); });
    dialog.querySelector('button').onclick=()=>dialog.close();
    dialog.addEventListener('click',e=>{
      if (e.target!==dialog) return;
      const rect=dialog.getBoundingClientRect();
      if (e.clientX<rect.left || e.clientX>rect.right || e.clientY<rect.top || e.clientY>rect.bottom) dialog.close();
    });
    search.addEventListener('input',filter);
    dialog.addEventListener('keydown',e=>{
      const visible=entries.filter(item=>!item.link.hidden);
      if (!visible.length) return;
      if (e.isComposing) return;
      if (e.key==='Enter' && e.target===search) {
        e.preventDefault();
        visible[0].link.click();
      } else if (e.key==='ArrowDown' || e.key==='ArrowUp') {
        e.preventDefault();
        const i=visible.findIndex(item=>item.link===e.target);
        const j=i+(e.key==='ArrowDown' ? 1 : -1);
        if (j<0) search.focus();
        else visible[Math.min(j,visible.length-1)].link.focus();
      }
    });
    function update(groups) {
      results.replaceChildren();
      entries=Array.from(groups.values()).sort((a,b)=>b.length-a.length || a[0].point.name.localeCompare(b[0].point.name,'en')).map(items=>{
        const {point,image}=items[0], country=names?.of(point.country) || point.country;
        const link=document.createElement('button');
        link.type='button';
        const thumb=document.createElement('img');
        thumb.src=image.dataset.thumbnail;
        thumb.alt='';
        const label=document.createElement('span'), detail=document.createElement('small');
        label.textContent=point.name;
        detail.textContent=country;
        label.append(detail);
        const count=document.createElement('span');
        count.textContent=items.length+(items.length===1?' photo':' photos');
        link.append(thumb,label,count);
        link.onclick=()=>{ dialog.close(); pick(items); };
        results.append(link);
        return {link,point,keywords:fold([point.name,point.country,country].join(' '))};
      });
    }
    function current(point) {
      trigger.querySelector('span').textContent=point?.name.replace(/ area$/,'') || 'Places';
      trigger.setAttribute('aria-label',point ? 'Change location, '+point.name : 'Choose a location');
      for (const item of entries) item.link.setAttribute('aria-current',String(item.point.id===point?.id));
    }
    return {update,current};
  }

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
    const controls = root.querySelector('.atlas-controls');
    const globeButton = controls.querySelector('[data-show-globe]');
    const mapButton = controls.querySelector('[data-orbit="map"]');
    const resetMap = controls.querySelector('[data-map-reset]');
    const strip = root.querySelector('.orbit-strip');
    const prints = strip.querySelector('.orbit-prints');
    const close = strip.querySelector('[data-orbit="close"]');
    const finder = placeFinder(root, items => {
      if (panel.hidden) {
        selectPlace(items);
        fitSelection = true;
        scheduleMapUpdate();
        if (controls.querySelector('[data-places]').matches(':focus-visible')) close.focus({preventScroll:true});
      } else orbit.locate(items[0].point.id);
    });
    const switcher = root.querySelector('.orbit-switch');
    const fallback = root.querySelector('#photo-fallback');
    let orbit, flat = location.hash === '#photo-map' || location.hash === '#photo-map-heading';
    const L = window.L;
    if (!L?.markerClusterGroup) flat = false;
    let pending = !flat && !!window.initPhotoOrbit;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let year = new URLSearchParams(window.location.search).get('year') || 'all';
    if (!yearButtons.some(button => button.dataset.year === year)) year = 'all';
    let unlocated = false;
    let placeIds = null, selected = null;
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
      if (!L || !L.markerClusterGroup) {
        notice.textContent = 'The map could not load. All photographs are available below.';
        notice.hidden = !mapped.length || !panel.hidden;
        return;
      }
      notice.textContent = tileError ? 'Some map details could not load. Photo markers and the collection below are still available.' : '';
      notice.hidden = mapSection.hidden || !notice.textContent;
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
    function selectPlace(items) {
      placeIds = items ? new Set(items.map(item => item.id)) : null;
      selected = items?.[0]?.point || null;
      finder.current(selected);
      strip.hidden = !selected;
      prints.replaceChildren();
      if (selected) {
        strip.querySelector('strong').textContent = selected.name;
        strip.querySelector('span').textContent = items.length + (items.length===1?' photograph':' photographs');
        items.forEach((photo,i) => {
          const btn=document.createElement('button'), img=document.createElement('img');
          btn.type='button'; img.src=photo.image.dataset.thumbnail; img.alt=photo.image.alt;
          btn.style.setProperty('--order',i);
          btn.append(img);
          btn.onclick=()=>{ btn.focus({preventScroll:true}); photo.link.click(); };
          prints.append(btn);
        });
        prints.scrollLeft=0;
      }
      renderGallery();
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
        if (selected) {
          map.setView([selected.latitude,selected.longitude],Math.max(minZoom,7),{animate:false});
        } else {
          const bounds = L.latLngBounds(mapped.map(photo => [photo.point.latitude, photo.point.longitude]));
          map.fitBounds(bounds, {paddingTopLeft: [32,64], paddingBottomRight: [32,32], maxZoom: 5, animate: false});
        }
        fitSelection = false;
      }
      group.addLayers(mapped.map(photo => markers.get(photo.id)));
      map.addLayer(group);
      updateMapNotice();
    }
    function refreshMap(reindex=true) {
      if (map) map.closePopup();
      if (reindex) {
        mapped = unlocated ? [] : yearPhotos().filter(photo => photo.point);
        const groups = new Map();
        for (const photo of mapped) {
          const id=photo.point.id;
          if (!groups.has(id)) groups.set(id,[]);
          groups.get(id).push(photo);
        }
        finder.update(groups);
        finder.current(selected);
      }
      const useGlobe = !!orbit && !flat && !!mapped.length;
      const loading = pending && !!mapped.length;
      const hasMap = !!L?.markerClusterGroup;

      fallback.classList.toggle('photo-visually-hidden',!!mapped.length && (loading || useGlobe || hasMap));
      controls.classList.toggle('no-view',!useGlobe && !hasMap);
      root.classList.toggle('orbit-loading',loading);
      switcher.hidden = !mapped.length;
      controls.hidden = !mapped.length || loading;
      controls.querySelector('.atlas-views').hidden = !orbit || !hasMap;
      mapButton.setAttribute('aria-pressed',String(!useGlobe));
      globeButton.setAttribute('aria-pressed',String(useGlobe));
      controls.querySelector('.atlas-zoom').hidden = !useGlobe;
      resetMap.hidden = useGlobe || !hasMap;
      mapSection.hidden = useGlobe || loading || !mapped.length || !hasMap;
      root.querySelector('.orbit-note').hidden = controls.hidden;
      if (orbit) {
        orbit.activate(useGlobe);
        if (useGlobe) orbit.update(mapped,selected?.id);
      }
      fitSelection = true;
      updateMapNotice();
      if (!mapSection.hidden) scheduleMapUpdate();
    }

    yearButtons.forEach(button => button.addEventListener('click', () => {
      year = button.dataset.year;
      const url = new URL(window.location.href);
      if (year === 'all') url.searchParams.delete('year'); else url.searchParams.set('year', year);
      window.history.replaceState(null, '', url);
      selectPlace(null);
      refreshMap();
    }));
    unlocatedButton.addEventListener('click', () => {
      unlocated = !unlocated;
      selectPlace(null);
      refreshMap();
    });
    function clearPlace() {
      if (panel.hidden) {
        selectPlace(null);
        if (map) map.closePopup();
        fitSelection = true;
        if (!mapSection.hidden) scheduleMapUpdate();
      } else orbit.locate(null);
    }
    clearButton.addEventListener('click', clearPlace);
    resetMap.addEventListener('click',clearPlace);
    close.addEventListener('click',()=>{
      clearPlace();
      controls.querySelector('[data-places]').focus({preventScroll:true});
    });
    mapButton.addEventListener('click',()=>{
      if (!flat) { flat=true; refreshMap(false); }
    });
    globeButton.addEventListener('click',()=>{
      if (flat) {
        flat=false;
        if (!selected && placeIds) selectPlace(null);
        refreshMap(false);
      }
    });
    renderGallery();
    refreshMap();

    function fail(error) {
      console.warn('Using the flat photo map.', error);
      pending = false;
      orbit = null;
      panel.hidden = true;
      refreshMap();
    }
    if (window.initPhotoOrbit) {
      window.initPhotoOrbit(root,selectPlace,fail).then(controller => {
        pending = false;
        orbit = controller;
        refreshMap(false);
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
        // A nearby marker can belong to another city. Keep its popup, the
        // gallery and the globe on the same location, even after switching views.
        marker.on('popupopen', () => {
          if (selected?.id !== photo.point.id) {
            selectPlace(mapped.filter(item => item.point.id === photo.point.id));
          }
        });
        open.addEventListener('click', () => photo.link.click());
        marker.bindPopup(popup, {maxWidth: 260, minWidth: 180});
        markers.set(photo.id, marker);
      });
      group.on('clusterclick clusterkeypress', event => {
        if (fitSelection) return;
        if (event.type === 'clusterkeypress' && event.originalEvent?.keyCode !== 13) return;
        const items=event.layer.getAllChildMarkers().map(marker=>byId.get(marker.options.photoId));
        if (items.every(item=>item.point.id===items[0].point.id)) selectPlace(items);
        else {
          selectPlace(null);
          placeIds = new Set(items.map(item=>item.id));
          renderGallery();
        }
      });
      group.on('animationend', scheduleMapUpdate);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialize); else initialize();
})();
