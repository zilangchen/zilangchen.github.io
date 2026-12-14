/* The globe and the flat map share the original gallery links and city IDs. */
(function () {
  'use strict';
  const rad = Math.PI / 180;
  const clamp = (x, low, high) => Math.min(high, Math.max(low, x));
  function smooth(a, b, x) {
    const u = clamp((x-a)/(b-a), 0, 1);
    return u*u*(3-2*u);
  }
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const home = {lon: 34*rad, lat: 41*rad, zoom: 1};
  const duration = 8.05;
  function project(point, f) {
    const a = point.longitude*rad - f.lon, b = point.latitude*rad;
    const x = Math.cos(b)*Math.sin(a), y = Math.sin(b), z = Math.cos(b)*Math.cos(a);
    const c = Math.cos(f.lat), s = Math.sin(f.lat);
    return {x:f.x + f.r*x, y:f.y - f.r*(y*c-z*s), front:y*s+z*c};
  }

  // Keep the actual anchors fixed. Choose evenly separated contact prints,
  // then route short leaders to unoccupied space around each anchor.
  function arrange(groups, f, compact) {
    const edge = compact ? 32 : 46;
    const left = compact ? edge : f.width*.39 + edge;
    const top = compact ? 80 : 65;
    const bottom = f.height - (compact ? 75+f.width*.174 : 58) - edge;
    const pool = groups.filter(g => g.visible);
    const prints = [];
    while (pool.length && prints.length < (compact ? 3 : 5)) {
      let best = -1, score = -1;
      pool.forEach((g, i) => {
        let space = f.r;
        for (const other of prints) space = Math.min(space, Math.hypot(g.x-other.x, g.y-other.y));
        const value = (g.featured ? edge : 0) + Math.min(space, f.r*.67) + Math.min(5,g.items.length)*2 + g.front*14;
        if (value > score) { score = value; best = i; }
      });
      const g = pool.splice(best,1)[0];
      if (prints.some(h => Math.hypot(g.x-h.x, g.y-h.y) < edge*1.5)) continue;
      const angle = g.featured ? g.angle : Math.atan2(g.y-f.y, g.x-f.x);
      for (const turn of [0,.67,-.67,1.34,-1.34,2,-2,3.14]) {
        const x = g.x + Math.cos(angle+turn)*edge*1.81;
        const y = g.y + Math.sin(angle+turn)*edge*1.81;
        if (x < left || x > f.width-edge || y < top || y > bottom) continue;
        if (prints.some(h => Math.abs(x-h.px)<edge*2.13 && Math.abs(y-h.py)<edge*1.8)) continue;
        if (groups.some(h => h.visible && Math.abs(x-h.x)<edge && Math.abs(y-h.y)<edge*.84)) continue;
        g.px=x; g.py=y; g.angle=angle+turn;
        prints.push(g);
        break;
      }
    }
    return prints;
  }

  function pin(group, select) {
    const link = document.createElement('button');
    link.type = 'button';
    link.className = 'orbit-pin';
    const text = group.point.name + ' · ' + group.items.length;
    link.setAttribute('aria-label', text);
    link.setAttribute('aria-pressed','false');
    const image = document.createElement('img');
    image.alt = '';
    image.src = group.items[0].image.dataset.thumbnail;
    const leader = document.createElement('span');
    leader.className = 'orbit-leader';
    leader.setAttribute('aria-hidden','true');
    link.append(leader,image);
    link.addEventListener('click', () => select(group));
    return link;
  }

  window.initPhotoOrbit = async function (root, onPlace, onError) {
    const panel = root.querySelector('.orbit');
    const scene = panel.querySelector('.orbit-scene');
    const earth = panel.querySelector('.orbit-earth');
    const film = root.querySelector('.orbit-film');
    let paint;
    try {
      paint = await window.createOrbitRenderer(earth, panel.dataset.images);
    } catch (error) {
      if (film.open) film.close();
      throw error;
    }
    const layers = panel.querySelector('.orbit-pins');
    const choose = root.querySelector('[data-places]');
    const action = name => root.querySelector('[data-orbit="'+name+'"]');
    const cover = panel.querySelector('.orbit-cover');
    const caption = action('locate');
    // A small print sequence from the existing collection. Year filters only
    // draw from the visible set, even if none of these prints are available.
    const sequence = ['e4b5c0bb5a066a46','9c3e03d47d290300','f6c997ff263910fe',
      'cf58953ee2e694eb','a7e341dd7b6fd0db','d7f93b005289a39f','d3ed2b64b83a0b09','696648a863db78ee'];
    let featured, edition=[];
    const months=new Intl.DateTimeFormat('en-US',{month:'long',year:'numeric',timeZone:'UTC'});
    function feature(photo) {
      if (!photo) return;
      featured=photo;
      const image=cover.querySelector('img');
      image.alt=photo.image.alt;
      image.src=photo.link.href;
      cover.setAttribute('aria-label','Open photograph: '+image.alt);
      caption.querySelector('strong').textContent=photo.point.name;
      const date=photo.card.querySelector('time')?.dateTime;
      caption.querySelector('time').textContent=date ? months.format(new Date(date)) : '';
      const single=(selected ? selected.items : edition).length<2;
      action('prev').hidden=action('next').hidden=single;
    }
    function step(direction) {
      const set=selected ? selected.items : edition;
      if (!set.length) return;
      const next=set[(set.indexOf(featured)+direction+set.length)%set.length];
      feature(next);
      if (!selected) move({lat:next.point.latitude*rad,lon:next.point.longitude*rad,zoom:1},1.08);
    }
    action('prev').onclick=()=>step(-1);
    action('next').onclick=()=>step(1);
    caption.onclick=()=>select(groups.find(g=>g.point.id===featured.point.id));
    cover.onclick=()=>{cover.focus({preventScroll:true}); featured.link.click();};
    const paused = () => document.documentElement.classList.contains('motion-paused') ||
      matchMedia('(prefers-reduced-motion: reduce)').matches;
    let groups=[], selected=null, time=0, screen=true, previous=0, request=0;
    let width=0, height=0, compact=false, dragging=false, idle=0, hover=false;
    let view={...home}, tween=null, lastFrame, lost=false;
    let t=duration, startY=0, preparing=false;
    const nightMode=()=>document.documentElement.dataset.theme==='dark';
    function frame() {
      return {
        width,height,time,t,night:nightMode(),
        x:width*(compact ? .50 : .708),
        y:compact ? (height-35-width*.174)*.5 : height*.45,
        r:Math.min(width*(compact ? .425 : .249),height*(compact ? .31 : .395))*view.zoom,
        lon:view.lon,lat:view.lat
      };
    }
    function flightFrame() {
      const f=frame();
      const w=film.clientWidth, h=film.clientHeight, unit=Math.min(h,w*1.27);
      // Compress the interstellar distance logarithmically. Everything, down
      // to Earth's first subpixel crescent, uses this same camera distance.
      const distance=Math.exp(2*(4.25-t)+.86*Math.pow(Math.max(0,3.5-t),2));
      const enter=smooth(0,3.7,t);
      const aimX=.103*(1-enter), aimY=.049*(1-enter);
      const radius=unit*.73 / Math.hypot(1,distance/.057);
      const x=w*.5 + aimX*unit + radius*.035;
      const y=h*.5 - aimY*unit + radius*.72;
      const target=scene.getBoundingClientRect();
      const settle=smooth(5.86,duration,t);
      return {
        ...f,width:w,height:h,distance,aimX,aimY,
        x:x+(target.left+f.x-x)*settle, y:y+(target.top+f.y-y)*settle,
        r:radius+(f.r-radius)*settle,
        lon:f.lon - 1.14*(1-smooth(3.65,7.92,t)),
        lat:f.lat - .98*(1-smooth(4.11,7.74,t))
      };
    }
    function draw() {
      if (panel.hidden || !width || !height || lost) return;
      if (t<duration) {
        panel.classList.toggle('arriving',t>6.36);
        film.classList.toggle('landing',t>6.14);
        paint(flightFrame());
        return;
      }
      const f=frame();
      lastFrame=f;
      paint(f);
      panel.classList.toggle('is-close',view.zoom>1.19);
      groups.forEach(g => {
        Object.assign(g,project(g.point,f));
        g.visible = g.front>.07 && g.x>(compact ? 10 : width*.39) && g.x<width-8 &&
          g.y>(compact ? 53 : 29) && g.y<height-(compact ? 80+width*.174 : 56);
        g.node.hidden=!g.visible || (!!selected && selected !== g);
      });
      const cards=selected ? [] : arrange(groups,f,compact);
      // The button never leaves the true projected position. Only its photo
      // floats outward. Snap both ends to device pixels to avoid soft edges.
      const scale=window.devicePixelRatio || 1;
      const snap=n=>Math.round(n*scale)/scale;
      for (const g of groups) {
        const card=cards.includes(g);
        g.featured=card;
        if (g.node.hidden) continue;
        const x=snap(g.x), y=snap(g.y);
        const px=card ? snap(g.px) : x, py=card ? snap(g.py) : y;
        const node=g.node;
        node.classList.toggle('is-print',card);
        node.classList.toggle('is-current',selected===g);
        if (node.getAttribute('aria-pressed')!==String(selected===g)) node.setAttribute('aria-pressed',String(selected===g));
        // The finder exposes every city. Keep tabbing through the hero short.
        const tabIndex=card || selected===g ? 0 : -1;
        if (node.tabIndex!==tabIndex) node.tabIndex=tabIndex;
        if (card) {
          // Keep the leader and the thumbnail in the same composited layer.
          node.style.setProperty('--angle',Math.atan2(py-y,px-x)+'rad');
          node.style.setProperty('--length',Math.hypot(px-x,py-y)+'px');
        }
        node.style.setProperty('--dx',px-x+'px');
        node.style.setProperty('--dy',py-y+'px');
        node.style.setProperty('--tip-x',clamp(px,94,width-94)-x+'px');
        node.style.setProperty('--tip-y',py-y+(card ? (compact ? 27 : 36) : 15)+'px');
        node.style.transform='translate('+(x-12)+'px,'+(y-12)+'px)';
      }
    }
    function queue() {
      if (panel.hidden || document.hidden || (!screen && t===duration) || lost) return;
      // With motion disabled there is no ongoing animation loop. Commit the
      // requested camera state in the same event as the gallery filter.
      if (paused()) {
        if (request) cancelAnimationFrame(request);
        request=0;
        previous=0;
        draw();
      } else if (!request) request=requestAnimationFrame(tick);
    }
    function tick(now) {
      request=0;
      if (lost || panel.hidden || document.hidden || (!screen && t===duration)) { previous=0; return; }
      // Idle clouds and rotation do not need the monitor's full refresh rate.
      if (previous && !dragging && !tween && t===duration && !paused() && now-previous<32) { queue(); return; }
      // A first paint or window resize can block the GPU. Do not skip
      // a planet on the first frame after a long stall.
      // Let the first frame reach the compositor before starting the clock.
      if (preparing) {
        preparing=false;
        previous=0;
        queue();
        return;
      }
      const maxStep=t<.3 ? .033 : t<duration ? .06 : .25;
      const dt=previous ? Math.min(maxStep,(now-previous)/1000) : 0;
      previous=now;
      if (t<duration) {
        t=Math.min(duration,t+dt);
        if (t===duration) { finish(true); return; }
      } else if (tween) {
        tween.elapsed+=dt;
        const u=smooth(0,tween.length,tween.elapsed);
        for (const key of ['lat','lon','zoom']) view[key]=tween.start[key]+u*(tween.end[key]-tween.start[key]);
        if (u===1) tween=null;
      } else if (!paused() && !dragging && !selected && !hover && !layers.contains(document.activeElement) && view.zoom<=1.19 && time>idle) {
        view.lon=wrap(view.lon+.017*dt);
      }
      if (!paused()) time+=dt;
      draw();
      if (!paused() || tween) queue();
    }
    function presentation() {
      const playing=t<duration;
      panel.classList.toggle('in-flight', playing);
      action('replay').hidden=playing || paused() || !film.showModal;
    }
    function start() {
      if (paused() || lost || panel.hidden || !film.showModal || document.querySelector('dialog[open]:not(.orbit-film)')) {
        if (film.open) film.close();
        return;
      }
      startY=window.scrollY;
      if (!film.open) film.showModal();
      film.classList.remove('landing');
      panel.classList.remove('arriving','landed');
      earth.tabIndex=-1;
      earth.removeAttribute("title");
      film.append(earth);
      film.classList.add('running');
      t=previous=0;
      preparing=true;
      presentation();
      draw();
      queue();
    }
    function finish(landed=false) {
      const focus=film.contains(document.activeElement) && film.classList.contains('keyboard');
      film.classList.remove('keyboard');
      t=duration;
      preparing=false;
      if (film.open) film.close();
      scene.prepend(earth);
      earth.tabIndex=0;
      earth.title="Drag to rotate";
      presentation();
      panel.classList.remove('arriving');
      panel.classList.toggle('landed',landed && !paused());
      idle=time+2.5;
      if (focus && !lost && !panel.hidden) earth.focus({preventScroll:true});
      // Resize, reproject and paint synchronously, before the modal is removed
      // from the composited frame. The globe under the pointer stays put.
      size();
      if (!paused()) draw();
    }
    function move(target, length) {
      const end={...target,lon:view.lon+wrap(target.lon-view.lon)};
      if (paused()) { view=end; tween=null; }
      else tween={start:{...view},end,elapsed:0,length};
      idle=time+4;
      queue();
    }
    function show(group) {
      selected=group;
      panel.classList.toggle('has-place',!!group);
      feature(group ? group.items.find(item=>item===featured) || group.items[0] : edition[0]);
    }
    function select(group) {
      if (t<duration) finish();
      show(group);
      onPlace(group ? group.items : null);
      if (group) {
        move({lon:group.point.longitude*rad,lat:group.point.latitude*rad,zoom:1.05},.85);
        if (document.activeElement?.matches(':focus-visible')) action('close').focus({preventScroll:true});
      } else move(home,.72);
    }
    function update(items,placeId) {
      if (groups.length) { interrupt(); tween=null; view={...home}; }
      const picks=sequence.map(id=>items.find(item=>item.id===id)).filter(Boolean);
      edition=picks.length>1 ? picks : items.slice().sort((a,b)=>b.image.width-a.image.width);
      const entries=new Map();
      for (const item of items) {
        const point=item.point;
        if (!entries.has(point.id)) entries.set(point.id,{point,items:[]});
        entries.get(point.id).items.push(item);
      }
      groups=Array.from(entries.values()).sort((a,b)=>a.point.name.localeCompare(b.point.name,'en'));
      layers.replaceChildren();
      for (const g of groups) {
        g.node=pin(g,select);
        g.node.hidden=true;
        layers.appendChild(g.node);
      }
      show(groups.find(g=>g.point.id===placeId) || null);
      if (selected) {
        view={lon:selected.point.longitude*rad,lat:selected.point.latitude*rad,zoom:1.05};
      } else if (edition.length && edition[0].id!==sequence[0]) {
        const p=edition[0].point;
        view={lon:p.longitude*rad,lat:p.latitude*rad,zoom:1};
      }
      if (groups.length && !groups.some(g=>project(g.point,frame()).front>.25)) {
        const p=groups[0].point;
        move({lon:p.longitude*rad,lat:p.latitude*rad,zoom:1},.7);
      }
      queue();
    }
    function size() {
      width=scene.clientWidth; height=scene.clientHeight;
      if (!width || !height) return;
      compact=width<645;
      queue();
    }
    function manual() {
      if (t<duration) finish();
      tween=null; idle=time+6;
    }
    function zoom(k) {
      if (selected && tween) view=tween.end;
      manual();
      view.zoom=clamp(view.zoom*k,.72,3.8);
      queue();
    }
    function rotate(dx,dy) {
      if (!dx && !dy) return;
      manual();
      // Changing direction resumes exploration. Zooming stays in the same album.
      if (selected) { show(null); onPlace(null); }
      view.lon=wrap(view.lon+dx);
      view.lat=clamp(view.lat+dy,-Math.PI/2,Math.PI/2);
      queue();
    }
    const pointers=new Map();
    const spread=() => {
      const [a,b]=pointers.values();
      return Math.hypot(a.x-b.x,a.y-b.y);
    };
    earth.addEventListener('pointerdown',e=>{
      if (e.button!==0 || t<duration) return;
      pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
      earth.setPointerCapture(e.pointerId);
      dragging=true;
      queue();
    });
    earth.addEventListener('pointermove',e=>{
      if (!pointers.has(e.pointerId)) return;
      const old=pointers.get(e.pointerId), dist=pointers.size===2 ? spread() : 0;
      pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
      if (dist) zoom(spread()/dist);
      else {
        const k=1/Math.max(lastFrame?.r || 0,100);
        rotate((old.x-e.clientX)*k,(e.clientY-old.y)*k);
      }
    });
    earth.addEventListener('lostpointercapture',e=>{pointers.delete(e.pointerId); dragging=!!pointers.size;});
    earth.addEventListener('wheel',e=>{
      if (t<duration) return;
      if (!lastFrame || e.ctrlKey) return;
      if (Math.hypot(e.offsetX-lastFrame.x,e.offsetY-lastFrame.y)>lastFrame.r) return;
      const scale=e.deltaMode===1 ? 15 : 1;
      if ((view.zoom<=.72 && e.deltaY>0)||(view.zoom>=3.8 && e.deltaY<0)) return;
      e.preventDefault();
      zoom(Math.exp(-clamp(e.deltaY*scale,-150,150)*.002));
    },{passive:false});
    earth.addEventListener('keydown',e=>{
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (t<duration) return;
      const commands={
        Enter:()=>choose.click(),
        ArrowLeft:()=>rotate(-12*rad,0),ArrowRight:()=>rotate(12*rad,0),
        ArrowUp:()=>rotate(0,10*rad),ArrowDown:()=>rotate(0,-10*rad),
        '+':()=>zoom(1.25),'=':()=>zoom(1.25),'-':()=>zoom(.8),Home:()=>select(null)
      };
      if (Object.hasOwn(commands,e.key)) { e.preventDefault(); commands[e.key](); }
    });
    panel.addEventListener('keydown',e=>{
      if (e.key!=='Escape') return;
      if (t<duration) finish();
      else if (selected) { select(null); choose.focus({preventScroll:true}); }
    });
    layers.addEventListener('pointerenter',()=>{ hover=true; });
    layers.addEventListener('pointerleave',()=>{ hover=false; });
    action('in').onclick=()=>zoom(1.25);
    action('out').onclick=()=>zoom(.8);
    action('reset').onclick=()=>select(null);
    action('replay').onclick=()=>{
      show(null); onPlace(null); tween=null; view={...home};
      start();
    };
    function interrupt() { if (t<duration) finish(); }
    film.addEventListener('keydown',()=>film.classList.add('keyboard'));
    film.addEventListener('cancel',event=>{ event.preventDefault(); interrupt(); });
    film.addEventListener('submit',event=>{ event.preventDefault(); interrupt(); });
    film.addEventListener('close',()=>{ if (!film.open) interrupt(); });
    film.addEventListener('click',event=>{ if (event.target===earth) interrupt(); });
    film.addEventListener('wheel',interrupt,{passive:true});
    // Scroll anchoring may queue a return to y=0 when the loading
    // placeholder is replaced. Only a change away from the opening
    // position should end the flight.
    window.addEventListener('scroll',()=>{
      if (Math.abs(window.scrollY-startY)>2) interrupt();
    },{passive:true});
    window.addEventListener('pagehide',interrupt);
    window.addEventListener('pageshow',event=>{
      if (event.persisted && !location.hash && !new URLSearchParams(location.search).has('year') &&
          window.scrollY===0 && !selected && !panel.hidden) start();
    });
    document.addEventListener('site-motion-change',()=>{
      if (paused()) {
        interrupt();
        if (tween) { view=tween.end; tween=null; }
      }
      presentation(); queue();
    });
    new MutationObserver(queue).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
    document.addEventListener('visibilitychange',()=>{ previous=0; queue(); });
    new ResizeObserver(size).observe(scene);
    new IntersectionObserver(([entry])=>{screen=entry.isIntersecting;previous=0;queue();}).observe(panel);
    earth.addEventListener('webglcontextlost',()=>{lost=true; interrupt(); onError(Error('Graphics context lost'));});
    presentation();
    return {update, locate:id=>select(groups.find(g=>g.point.id===id) || null), activate:active=>{
      panel.hidden=!active;
      if (active) size();
      if (active && film.open && t===duration && !location.hash) {
        if (window.scrollY!==0) window.scrollTo({top:0,behavior:'instant'});
        start();
      } else if (!active || t===duration) {
        interrupt();
        if (film.open) film.close();
      }
    }};
  };
})();
