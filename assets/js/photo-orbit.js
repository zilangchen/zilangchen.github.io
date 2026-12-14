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
  const duration = 7.65;
  function project(point, f) {
    const a = point.longitude*rad - f.lon, b = point.latitude*rad;
    const x = Math.cos(b)*Math.sin(a), y = Math.sin(b), z = Math.cos(b)*Math.cos(a);
    const c = Math.cos(f.lat), s = Math.sin(f.lat);
    return {x:f.x + f.r*x, y:f.y - f.r*(y*c-z*s), front:y*s+z*c};
  }

  // Keep the actual anchors fixed. Choose evenly separated contact prints,
  // then route short leaders to unoccupied space around each anchor.
  function arrange(groups, f, compact) {
    const edge = compact ? 29 : 39;
    const left = compact ? edge : f.width*.39 + edge;
    const top = compact ? 72 : 60;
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
        const x = g.x + Math.cos(angle+turn)*edge*1.79;
        const y = g.y + Math.sin(angle+turn)*edge*1.79;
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
    link.title = text;
    const image = document.createElement('img');
    image.alt = '';
    image.src = group.items[0].image.dataset.thumbnail;
    link.appendChild(image);
    link.addEventListener('click', () => select(group));
    return link;
  }

  // A perspective star field, with projected motion trails during acceleration.
  const stars = Array.from({length:1250}, () => ({
    x:Math.random() * 2 - 1, y:Math.random() * 2 - 1, z:Math.random(), k:Math.random()
  }));
  function starlight(ctx, f) {
    const t=f.t, w=f.width, h=f.height;
    const d = smooth(-.4,3.76,t), v = smooth(.48,1.62,t) * (1 - smooth(1.62,2.62,t));
    ctx.lineCap='round';
    for (const s of stars) {
      const z = 1 - ((s.z + d*1.45)%1);
      const x=s.x*w*.53/z, y=s.y*h*.6/z;
      if (Math.abs(x)>w*.51 || Math.abs(y)>h*.51) continue;
      const k = (.16+s.k*.41) * smooth(1,.82,z) * (1-.52*smooth(3,6,t));
      ctx.strokeStyle = 'rgba(209,226,255,' + k + ')';
      ctx.lineWidth = .5 + s.k*1.2;
      ctx.beginPath();
      ctx.moveTo(w*.5+x, h*.5+y);
      ctx.lineTo(w*.5+x*(1+v*.034/z)+.3, h*.5+y*(1+v*.034/z));
      ctx.stroke();
    }
    // Mask near bodies at the same perspective depth used by the flyby shader.
    const z=smooth(.83,5.82,t), scale=Math.min(1,w/h);
    const sunX=-.015-.098*z*z, sunY=.009+.125*z*z;
    ctx.globalCompositeOperation='destination-out';
    ctx.globalAlpha=smooth(1.38,2.04,t);
    ctx.fillStyle='white';
    for (const [depth,dx,dy,r] of [[.403,.064,-.021,.027],[.68,-.085,.024,.043],[.97,.03,-.015,.012]]) {
      const depthLeft=depth-z;
      if (depthLeft<=.003) continue;
      ctx.beginPath();
      ctx.arc(w*.5+h*(sunX*.35+scale*dx/depthLeft), h*(.5-sunY*.35-scale*dy/depthLeft), h*scale*r/depthLeft+1,0,2*Math.PI);
      ctx.fill();
    }
  }

  window.initPhotoOrbit = async function (root, onPlace, onMap, onError) {
    const panel = root.querySelector('.orbit');
    const scene = panel.querySelector('.orbit-scene');
    const earth = panel.querySelector('.orbit-earth');
    const starsCanvas = panel.querySelector('.orbit-stars');
    const ctx = starsCanvas.getContext('2d');
    const paint = await window.createOrbitRenderer(earth, panel.dataset.images);
    const layers = panel.querySelector('.orbit-pins');
    const choose = panel.querySelector('select');
    const strip = panel.querySelector('.orbit-strip');
    const prints = panel.querySelector('.orbit-prints');
    const action = name => panel.querySelector('[data-orbit="'+name+'"]');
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
    let t = duration;
    function remember() {
      try { sessionStorage.setItem('orbit-intro','seen'); } catch (_) { /* Optional. */ }
    }
    if (!paused() && !location.hash && !location.search && window.scrollY < 80) {
      try { if (!sessionStorage.getItem('orbit-intro')) t=0; } catch (_) { t=0; }
    }

    const nightMode=()=>document.documentElement.dataset.theme==='dark';
    function frame() {
      // Enter over the night limb, skim the atmosphere and pull back to the atlas.
      const approach = smooth(3.24,5.32,t);
      const settle = smooth(5.06,7.14,t);
      const r = Math.min(width*(compact ? .425 : .249),height*(compact ? .31 : .395));
      const x = width*(compact ? .50 : .708);
      const y = compact ? (height-35-width*.174)*.5 : height*.45;
      const orbitRadius = height*(compact ? .88 : 1.12);
      const flyRadius = orbitRadius * approach*approach;
      const flyY = height*.49 + flyRadius*.73;
      return {
        width,height,time,t,night:nightMode(),
        x:width*.5 + settle*(x-width*.5), y:flyY + settle*(y-flyY),
        r:flyRadius*(1-settle)+r*view.zoom*settle,
        lon:view.lon - (1-settle)*.75, lat:view.lat*settle
      };
    }
    function draw() {
      if (panel.hidden || !width || !height || lost) return;
      const f = frame();
      panel.classList.toggle('arriving',t>6.53 && t<duration);
      lastFrame=f;
      paint(f);
      ctx.clearRect(0,0,width,height);
      if (t<2.92) {
        ctx.save();
        ctx.globalAlpha=smooth(.15,.98,t)*(1-smooth(1.91,2.92,t));
        starlight(ctx,f);
        ctx.restore();
      }
      panel.classList.toggle('is-close',view.zoom>1.19);
      if (t<6.7) return;
      const progress=smooth(6.7,7.48,t);
      layers.style.opacity=progress;
      ctx.globalAlpha=progress;
      groups.forEach(g => {
        Object.assign(g,project(g.point,f));
        g.visible = g.front>.07 && g.x>(compact ? 10 : width*.39) && g.x<width-8 &&
          g.y>(compact ? 53 : 29) && g.y<height-(compact ? 80+width*.174 : 56);
        g.node.hidden=!g.visible || (!!selected && selected !== g);
      });
      const cards=selected ? [] : arrange(groups,f,compact);
      for (const g of groups) {
        const card=cards.includes(g);
        g.featured=card;
        g.node.classList.toggle('is-print',card);
        if (g.node.hidden) continue;
        g.node.classList.toggle('is-current',selected===g);
        if (card) {
          ctx.strokeStyle=f.night?'rgba(255,255,255,.82)':'rgba(94,105,122,.82)';
          ctx.lineWidth=.9;
          ctx.beginPath(); ctx.moveTo(g.x,g.y); ctx.lineTo(g.px,g.py); ctx.stroke();
          ctx.fillStyle='#fff5da';
          ctx.beginPath(); ctx.arc(g.x,g.y,3,0,2*Math.PI); ctx.fill();
        }
        const x=card ? g.px : g.x, y=card ? g.py : g.y;
        g.node.classList.toggle('near-right',x>width-85);
        g.node.classList.toggle('near-left',x<85);
        const scale=t<duration ? smooth(6.6+g.front*.38,7.24+g.front*.38,t) : 1;
        g.node.style.transform='translate('+x.toFixed(1)+'px,'+y.toFixed(1)+'px) translate(-50%,-50%) scale('+scale+')';
      }
      ctx.globalAlpha=1;
    }
    function queue() {
      if (panel.hidden || document.hidden || !screen || lost) return;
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
      if (lost || panel.hidden || document.hidden || !screen) { previous=0; return; }
      // Idle clouds and rotation do not need the monitor's full refresh rate.
      if (previous && !dragging && !tween && t===duration && !paused() && now-previous<32) { queue(); return; }
      const dt=previous ? Math.min(.25,(now-previous)/1000) : 0;
      previous=now;
      if (t<duration) {
        t=Math.min(duration,t+dt);
        if (t===duration) finish();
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
      action('skip').hidden=!playing;
      action('replay').hidden=playing || paused();
      for (const node of panel.querySelectorAll('.orbit-tools, .orbit-heading, .orbit-pins')) node.inert=playing;
      if (playing) layers.style.opacity=0;
    }
    function finish() {
      const focus=action('skip')===document.activeElement;
      t=duration; remember(); presentation(); idle=time+2.5;
      if (focus) earth.focus({preventScroll:true});
      queue();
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
      choose.value=group ? group.point.id : '';
      strip.hidden=!group;
      panel.classList.toggle('has-place',!!group);
      prints.replaceChildren();
      if (!group) { feature(edition[0]); return; }
      feature(group.items.find(item=>item===featured) || group.items[0]);
      strip.querySelector('strong').textContent=group.point.name;
      strip.querySelector('span').textContent=group.items.length + (group.items.length===1?' photograph':' photographs');
      group.items.forEach((photo,i) => {
        const btn=document.createElement('button'), img=document.createElement('img');
        btn.type='button'; img.src=photo.image.dataset.thumbnail; img.alt=photo.image.alt;
        btn.style.setProperty('--order',i);
        btn.appendChild(img);
        btn.addEventListener('click',() => { btn.focus({preventScroll:true}); photo.link.click(); });
        prints.appendChild(btn);
      });
      prints.scrollLeft=0;
    }
    function select(group) {
      if (t<duration) finish();
      show(group);
      onPlace(group ? group.items : null);
      if (group) {
        move({lon:group.point.longitude*rad,lat:group.point.latitude*rad,zoom:1.05},.85);
        action('close').focus({preventScroll:true});
      } else move(home,.72);
    }
    function update(items) {
      if (groups.length) { interrupt(); tween=null; view={...home}; }
      const picks=sequence.map(id=>items.find(item=>item.id===id)).filter(Boolean);
      edition=picks.length>1 ? picks : items.slice().sort((a,b)=>b.image.width-a.image.width);
      show(null);
      const entries=new Map();
      for (const item of items) {
        const point=item.point;
        if (!entries.has(point.id)) entries.set(point.id,{point,items:[]});
        entries.get(point.id).items.push(item);
      }
      groups=Array.from(entries.values()).sort((a,b)=>a.point.name.localeCompare(b.point.name,'en'));
      layers.replaceChildren();
      choose.replaceChildren(new Option('All places',''));
      for (const g of groups) {
        g.node=pin(g,select);
        g.node.hidden=true;
        layers.appendChild(g.node);
        choose.add(new Option(g.point.name+' ('+g.items.length+')',g.point.id));
      }
      if (edition.length && edition[0].id!==sequence[0]) {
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
      const dpr=Math.min(devicePixelRatio,2);
      starsCanvas.width=Math.round(width*dpr);
      starsCanvas.height=Math.round(height*dpr);
      ctx.setTransform(dpr,0,0,dpr,0,0);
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
      if (e.button!==0) return;
      if (t<duration) finish();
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
      if (t<duration) { finish(); return; }
      if (!lastFrame || e.ctrlKey) return;
      if (Math.hypot(e.offsetX-lastFrame.x,e.offsetY-lastFrame.y)>lastFrame.r) return;
      const scale=e.deltaMode===1 ? 15 : 1;
      if ((view.zoom<=.72 && e.deltaY>0)||(view.zoom>=3.8 && e.deltaY<0)) return;
      e.preventDefault();
      zoom(Math.exp(-clamp(e.deltaY*scale,-150,150)*.002));
    },{passive:false});
    earth.addEventListener('keydown',e=>{
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const commands={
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
    layers.addEventListener('pointerover',()=>{ hover=true; });
    layers.addEventListener('pointerout',()=>{ hover=false; });
    choose.addEventListener('change',()=>select(groups.find(g=>g.point.id===choose.value)));
    action('close').onclick=()=>{select(null);choose.focus({preventScroll:true});};
    action('in').onclick=()=>zoom(1.25);
    action('out').onclick=()=>zoom(.8);
    action('reset').onclick=()=>select(null);
    action('map').onclick=()=>{ select(null); onMap(); };
    action('skip').onclick=finish;
    action('replay').onclick=()=>{
      show(null); onPlace(null); tween=null; view={...home}; t=0; previous=0;
      presentation(); action('skip').focus({preventScroll:true}); queue();
    };
    function interrupt() { if (t<duration) finish(); }
    window.addEventListener('scroll',interrupt,{passive:true});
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
    earth.addEventListener('webglcontextlost',()=>{lost=true; onError(Error('Graphics context lost'));});
    presentation();
    return {update, clear:()=>{show(null);queue();}, activate:active=>{
      panel.hidden=!active;
      if (active) size();
      else interrupt();
    }};
  };
})();
