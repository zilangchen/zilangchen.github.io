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

  // Prefer recognizable prints when several places share one pin. Only
  // candidates in the current year and cluster can become its cover.
  const covers = [
    'e1641229d353afa9', '0825021351590645', 'ceeff424040a168f', 'bf682160efc2968a',
    '3a8bfe2f948eeca7', 'd3ed2b64b83a0b09', 'b413a7570dc023eb', 'b4739ab84f2ca68d',
    '5dbf7212ed268bb8', 'cf58953ee2e694eb', 'c07e4796d38e9332', 'db9a542010b58322',
    'a9702f4a246b3089', '91dee4619c794dda', '2199ac53a4d56046', 'd7e7f153bc661815',
    'c60308d0d34c9e4d', '7926f3f8ee073ba2', '9086ea186bb9ce53', '3d999dd8c7a41e10',
    '43eeb9741d462549', 'f2306cffcce8a165', '9a82c7fe59aec795', '2f13ddb182a29aea',
    'd5139054faeb795d', 'b17ca97ce2de0422', 'f6c997ff263910fe'
  ];
  const priority = new Map(covers.map((id,i) => [id,i]));
  function coverOf(items) {
    const rank = photo => priority.get(photo.id) ?? covers.length;
    return items.reduce((a,b) => rank(a) <= rank(b) ? a : b);
  }

  // The relief is a local, north-up Web Mercator plate. Its 1/14-world
  // bleed on both sides leaves room for photos along the date line.
  function createAtlas(map, L, directory, tileStatus) {
    const container = map.getContainer();
    const range = 180 + 360 / 14;
    const extent = [[-85.05112878,-range],[85.05112878,range]];
    const credit = '<a href="https://www.naturalearthdata.com/">Natural Earth</a>';
    const detail = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      className:'atlas-detail', noWrap:true, maxZoom:19, bounds:[[-85.05112878,-180],[85.05112878,180]],
      attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    });
    let relief, theme, unavailable=false, failed=false;
    detail.on('loading', () => { failed=false; });
    detail.on('tileerror', () => { failed=true; if (map.hasLayer(detail)) tileStatus(true); });
    detail.on('load', () => { if (map.hasLayer(detail)) tileStatus(failed); });
    function background() {
      if (!container.clientWidth) return;
      const close = map.getZoom() >= 4.5;
      const next = document.documentElement.dataset.theme==='dark' ? 'twilight' : 'daylight';
      if (close || unavailable) {
        if (relief) { relief.remove(); relief=null; }
        if (!map.hasLayer(detail)) detail.addTo(map);
      } else if (!relief || next!==theme) {
        detail.remove();
        tileStatus(false);
        if (relief) relief.remove();
        theme=next;
        relief=L.imageOverlay(directory + theme + '.webp',extent,{
          attribution:credit,alt:'',className:'atlas-relief'
        });
        relief.on('error', event => {
          if (event.target !== relief) return;
          unavailable=true;
          redraw();
        }).addTo(map);
      }
      container.classList.toggle('atlas-overview',!close && !unavailable);
    }
    new MutationObserver(background).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});

    // Project the names separately from the relief. Keep the type
    // sharp and omit any label that would compete with a photograph.
    const names = [
      [6,19,'Africa'],[-13,-60,'South America'],[50,88,'Asia'],[58,-105,'North America'],
      [-25,133,'Australia'],[50,14,'Europe'],[73,-42,'Greenland'],
      [24,-40,'North Atlantic',true],[-17,78,'Indian Ocean',true],[4,-138,'Pacific Ocean',true],
      [-33,-19,'South Atlantic',true],
      [37,9,'Mediterranean Sea',true,3.2],[56,3,'North Sea',true,3.2],
      [43,35,'Black Sea',true,3.2],[65,-7,'Norwegian Sea',true,3],
      [23,63,'Arabian Sea',true,3],[15,89,'Bay of Bengal',true,3.5],
      [18,114,'South China Sea',true,3.5],[-29,159,'Tasman Sea',true,3],
      [25,-89,'Gulf of Mexico',true,3.5],[16,-75,'Caribbean Sea',true,3.3],
      [60,-85,'Hudson Bay',true,3],[51,-137,'Gulf of Alaska',true,3.2],
      [24,9,'Sahara',false,2.8],[46,10,'Alps',false,3.5],
      [41,76,'Tian Shan',false,3.5],[29,87,'Himalayas',false,3.1],
      [46,-114,'Rocky Mountains',false,3.5],[-22,-68,'Andes',false,3.4]
    ];
    const labels = names.map(([lat,lon,text,water,minZoom=0])=>{
      const el=document.createElement('span');
      el.className=water ? 'atlas-water' : 'atlas-land';
      el.textContent=text;
      el.setAttribute('aria-hidden','true');
      L.marker([lat,lon],{keyboard:false,interactive:false,pane:'overlayPane',
        icon:L.divIcon({html:el,className:'atlas-label',iconSize:[0,0]})}).addTo(map);
      return {el,minZoom};
    });
    function align() {
      if (!container.clientWidth) return;
      const bounds=container.getBoundingClientRect();
      const occupied=Array.from(container.querySelectorAll('.photo-map-icon, .map-print, .leaflet-control'),node=>node.getBoundingClientRect());
      const zoom=map.getZoom();
      const visible=container.classList.contains('atlas-overview') && (bounds.width>=420 || zoom>2);
      for (const {el,minZoom} of labels) {
        el.style.visibility='hidden';
        if (!visible || zoom<minZoom) continue;
        const box=el.getBoundingClientRect();
        if (box.left<bounds.left+6 || box.right>bounds.right-6 || box.top<bounds.top+6 || box.bottom>bounds.bottom-6) continue;
        if (occupied.some(b=>box.right>b.left-8 && box.left<b.right+8 && box.bottom>b.top-8 && box.top<b.bottom+8)) continue;
        el.style.visibility='visible';
        occupied.push(box);
      }
    }
    function redraw() { background(); arrangePrints(container); align(); }
    map.on('zoomend', background);
    return redraw;
  }

  // Keep the geographic point stationary. The print can sit on any side
  // of it, e.g. below a northern pin or to the left of New Zealand.
  function arrangePrints(container) {
    const frame = container.getBoundingClientRect();
    if (!frame.width) return;
    const compact=frame.width<540;
    const w=compact ? 44 : 60, h=compact ? 34 : 46;
    const pins=[];
    for (const print of container.querySelectorAll('.map-print')) {
      const icon=print.closest('.photo-map-icon');
      const box=icon.getBoundingClientRect();
      const x=Math.round(box.left-frame.left+box.width/2);
      const y=Math.round(box.top-frame.top+box.height/2);
      if (x<0 || y<0 || x>frame.width || y>frame.height) continue;
      pins.push({x,y,print,icon});
    }
    const placed=Array.from(container.querySelectorAll('.leaflet-control'),node=>{
      const b=node.getBoundingClientRect();
      return {x:b.left-frame.left+b.width/2,y:b.top-frame.top+b.height/2,w:b.width,h:b.height};
    });
    pins.sort((a,b)=>b.print.dataset.count-a.print.dataset.count);
    for (const pin of pins) {
      let best,low=Infinity;
      const dy=h/2+14,dx=w/2+14;
      for (const [x,y] of [[0,-dy],[0,dy],[-dx,0],[dx,0],[-dx,-dy],[dx,-dy],[-dx,dy],[dx,dy],[0,-2*dy],[0,2*dy],[-2*dx,0],[2*dx,0]]) {
        const cx=Math.max(w/2+6,Math.min(frame.width-w/2-11,pin.x+x));
        const cy=Math.max(h/2+11,Math.min(frame.height-h/2-6,pin.y+y));
        const offsetX=cx-pin.x, offsetY=cy-pin.y;
        let score=Math.hypot(x,y)+2*Math.hypot(offsetX-x,offsetY-y);
        for (const p of placed) {
          score+=Math.max(0,(p.w+w)/2+13-Math.abs(p.x-cx))*Math.max(0,(p.h+h)/2+13-Math.abs(p.y-cy));
        }
        for (const p of pins) {
          if (Math.abs(p.x-cx)<w/2+6 && Math.abs(p.y-cy)<h/2+6) score+=500;
        }
        if (score<low) {
          best={x:cx,y:cy,w,h,offsetX,offsetY};
          low=score;
        }
      }
      placed.push(best);
      const {offsetX,offsetY}=best;
      const style=pin.icon.style;
      style.setProperty('--print-x',offsetX+'px');
      style.setProperty('--print-y',offsetY+'px');
      style.setProperty('--line-length',Math.hypot(offsetX,offsetY)+'px');
      style.setProperty('--line-angle',Math.atan2(offsetY,offsetX)+'rad');
      pin.icon.setAttribute('aria-label',pin.print.title);
    }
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
    function choosePlace(items) {
      if (panel.hidden) {
        selectPlace(items);
        fitSelection = true;
        scheduleMapUpdate();
        if (controls.querySelector('[data-places]').matches(':focus-visible')) close.focus({preventScroll:true});
      } else orbit.locate(items[0].point.id);
    }
    const finder = placeFinder(root, choosePlace);
    const shelf = mapSection.querySelector('.map-shelf');
    function showStops(groups) {
      shelf.replaceChildren();
      const stops=Array.from(groups.values()).map(items=>({items,cover:coverOf(items)}));
      stops.sort((a,b)=>(priority.get(a.cover.id) ?? Infinity)-(priority.get(b.cover.id) ?? Infinity));
      for (const {items,cover} of stops) {
        const button=document.createElement('button');
        const img=document.createElement('img');
        img.src=cover.image.dataset.thumbnail;
        img.alt='';
        const label=document.createElement('span');
        label.textContent=cover.point.name.replace(/ area$/,'');
        button.type='button';
        button.dataset.city=cover.point.id;
        button.append(img,label);
        button.onclick=()=>choosePlace(items);
        shelf.append(button);
      }
      shelf.scrollLeft=0;
    }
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
    let group, redrawAtlas;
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
      for (const button of shelf.children) button.setAttribute('aria-pressed',String(button.dataset.city===selected?.id));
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
      // The relief plate includes a narrow margin beyond the date line.
      const worldSize = map.getPixelWorldBounds(0).getSize();
      const coverZoom = Math.log2(Math.max((size.x+2)*.98 / worldSize.x, (size.y+2) / worldSize.y));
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
      if (!fitSelection && minZoom === map.getMinZoom()) { redrawAtlas(); return; }
      if (map.getZoom() === map.getMinZoom()) fitSelection = true;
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
          map.fitBounds(bounds, {paddingTopLeft: [45,46], paddingBottomRight: [45,42], maxZoom: 5, animate: false});
        }
        fitSelection = false;
      }
      group.addLayers(mapped.map(photo => markers.get(photo.id)));
      map.addLayer(group);
      redrawAtlas();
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
        showStops(groups);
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

    // A direct map link can be interactive before the globe finishes
    // decoding. Exposing the switch must not refit the visitor's map.
    function finishLoading(controller) {
      pending=false;
      orbit=controller;
      if (flat && !mapSection.hidden) {
        controls.querySelector('.atlas-views').hidden=!orbit;
        if (orbit) orbit.activate(false);
      } else refreshMap(false);
    }
    function fail(error) {
      console.warn('Using the flat photo map.', error);
      panel.hidden = true;
      finishLoading(null);
    }
    if (window.initPhotoOrbit) {
      window.initPhotoOrbit(root,selectPlace,fail).then(finishLoading).catch(fail);
    }

    function createMap() {
      map = L.map('photo-map', {scrollWheelZoom: false, minZoom: 0, maxZoom: 10, zoomSnap: 0.025,
        maxBounds: [[-85.05112878, -180], [85.05112878, 180]], maxBoundsViscosity: 1,
        zoomAnimation: !reducedMotion, fadeAnimation: !reducedMotion, markerZoomAnimation: !reducedMotion});
      map.on('resize zoomend moveend',scheduleMapUpdate);
      map.attributionControl.setPrefix(false);
      L.control.scale({imperial:false,maxWidth:95}).addTo(map);
      const el=map.getContainer();
      redrawAtlas=createAtlas(map,L,el.dataset.atlas,failed=>{
        tileError=failed;
        updateMapNotice();
      });
      function photoIcon(items) {
        const frame=document.createElement('div');
        frame.className='map-print';
        frame.dataset.count=items.length;
        const cities=[...new Set(items.map(item=>item.point.name))];
        frame.title=(cities.length>2 ? cities.length+' places' : cities.join(' / '))+' · '+items.length+(items.length===1?' photograph':' photographs');
        const image=document.createElement('img');
        image.src=coverOf(items).image.dataset.thumbnail;
        image.alt='';
        frame.append(image);
        if (items.length>1) {
          const badge=document.createElement('span');
          badge.textContent=items.length;
          badge.setAttribute('aria-hidden','true');
          frame.append(badge);
        }
        return L.divIcon({html:frame,className:'photo-map-icon',iconSize:[18,18],iconAnchor:[9,9],popupAnchor:[0,-62]});
      }
      const byId = new Map(photos.map(photo => [photo.id, photo]));
      group = L.markerClusterGroup({maxClusterRadius: zoom => [34,48,66][zoom] ?? 78, showCoverageOnHover: false, animate: !reducedMotion,
        spiderfyOnMaxZoom: false, zoomToBoundsOnClick: false,
        iconCreateFunction: cluster => photoIcon(cluster.getAllChildMarkers().map(m=>byId.get(m.options.photoId)))});
      photos.filter(photo => photo.point).forEach(photo => {
        const marker = L.marker([photo.point.latitude, photo.point.longitude], {icon: photoIcon([photo]),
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
        // Several photos at a single city share one real anchor. Use the
        // album strip for that city instead of fanning markers across it.
        if (items.every(item=>item.point.id===items[0].point.id)) {
          if (selected?.id===items[0].point.id) coverOf(items).link.click();
          else choosePlace(items);
          return;
        }
        selectPlace(null);
        placeIds = new Set(items.map(item=>item.id));
        renderGallery();
        const bounds = event.layer.getBounds();
        const padding = [48,54];
        if (map.getBoundsZoom(bounds,false,[96,108]) > map.getZoom()) {
          map.fitBounds(bounds,{padding,animate:!reducedMotion});
        } else map.setView(bounds.getCenter(),map.getZoom()+1,{animate:!reducedMotion});
      });
      group.on('animationend', scheduleMapUpdate);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialize); else initialize();
})();
