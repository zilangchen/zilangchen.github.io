/* Analytic spheres. Positions and radii are in CSS pixels except inside shaders.
   The Earth and the HTML photo anchors use the same orthographic projection. */
(function () {
  'use strict';

  const vertex = `
    attribute vec2 position;
    void main() { gl_Position = vec4(position, 0., 1.); }
  `;
  const fragment = `
    precision highp float;
    uniform sampler2D day, night, clouds, water, sky, planets, spiral;
    uniform vec2 size, center, angles, aim;
    uniform float radius, seconds, flight, darkMode, distanceToEarth, inFlight;
    const float PI = 3.14159265;
    mat2 rotate(float a) {
      float s = sin(a), c = cos(a);
      return mat2(c, s, -s, c);
    }
    vec2 coordinates(vec3 n) {
      return vec2(.5 + atan(n.x, n.z) / (2. * PI), .5 - asin(clamp(n.y, -1., 1.)) / PI);
    }

    vec3 earth(vec3 n) {
      vec3 geo = n;
      geo.yz = rotate(-angles.y) * n.yz;
      vec2 uv = coordinates(geo) + vec2(angles.x / (2. * PI), 0.);
      float sunrise = smoothstep(5.30,7.27,flight);
      vec3 light = normalize(mix(vec3(-.16,.72,-1.55), vec3(-.86,.48,.68),sunrise));
      float solar = dot(n, light);
      float sunlit = smoothstep(-.19, .34, solar);
      float fresnel = pow(1. - n.z, 3.);
      // Longitude wraps at the far meridian. Do not sample the coarsest
      // mip level across atan's branch cut approach either pole.
      float bias = (geo.z < 0. && abs(geo.x)*radius < 3.) ? -10. : -.38;
      vec3 land = texture2D(day, uv, bias).rgb;
      float sea = texture2D(water, uv, bias).r;
      vec3 ocean = land * vec3(.42, .74, .94) + vec3(.002, .047, .095);
      land = mix(land * vec3(.96, .98, 1.), ocean, sea);
      vec2 cloudUV = uv - vec2(seconds * .00065, 0.);
      float cloud = texture2D(clouds, cloudUV, bias).r;
      float shadow = texture2D(clouds, cloudUV + vec2(-.0013, -.0007), bias).r;
      land *= 1. - .32 * shadow;
      float glint = max(dot(n, normalize(light + vec3(0.,0.,1.))), 0.);
      land += sea * (pow(glint, 46.) * .24 + pow(glint, 185.) * .45) * vec3(1., .93, .76);
      vec3 surface = mix(land, vec3(.99, .995, 1.), min(1., cloud * 1.17));
      surface *= .56 + .60 * sqrt(max(0., solar));
      vec3 lights = texture2D(night, uv, bias).rgb;
      vec3 dark = vec3(.012, .029, .060) + .09 * surface +
        max(vec3(0.), lights - vec3(.048,.056,.09)) * vec3(1.62,1.38,1.02) * (1. - cloud * .58);
      vec3 color = mix(dark, surface, sunlit);
      color += vec3(.11,.36,.70) * pow(1. - n.z, 1.65) * (.17 + .83 * sunlit);
      color = mix(color, vec3(.59,.85,1.), fresnel * (.16 + .84 * sunlit));
      float dawn = exp(-16.*abs(solar+.05)) * (1.-sunrise);
      color += vec3(1.,.43,.13)*dawn*.4;
      return color;
    }

    // Distance along the compressed fly-through controls angular size and parallax.
    vec3 flyby(vec3 bg, vec2 p, float d, vec2 offset, float scale, float row, float tilt) {
      if (d < .003 || d > scale*min(size.x*1.27,size.y)*2.) return bg;
      vec2 q = rotate(tilt) * ((p * d - offset) / scale);
      float r = length(q);
      if (r > 2.5) return bg;
      // Integrate coverage along the outward motion during a short exposure.
      // Without this filter the thin rings strobe as they pass the camera.
      vec2 exposure = rotate(tilt) * p * (distanceToEarth*.006/scale);
      float pixel = d / (scale*min(size.x*1.27,size.y));
      float blur = min(.28, .82*pixel + abs(dot(exposure,q))/max(.01,r));
      vec3 n = vec3(q/max(1.,r), sqrt(max(0., 1. - r*r)));
      if (r < 1.+blur) {
        vec3 behind = bg;
        vec2 uv = coordinates(n);
        uv.y = (row + clamp(uv.y, .01, .99)) * .25;
        vec3 skin = texture2D(planets, uv, smoothstep(.03,.14,blur)*1.55).rgb;
        vec3 light = normalize(vec3(rotate(tilt)*(-offset), length(offset)*.23));
        float k = dot(n, light);
        bg = skin * (.083 + 1.1 * sqrt(max(0., k)));
        bg += vec3(.52,.43,.35) * pow(1. - n.z, 4.) * smoothstep(-.2,.4,k);
        bg = mix(behind, bg, smoothstep(-blur,blur,1.-r) * (1.-smoothstep(.45,2.,pixel)));
      }
      if (row == 1.) {
        float rr = length(q * vec2(1., 3.8));
        if (rr > 1. && rr < 2.5 && (q.y < 0. || r > 1.)) {
          float smear = min(.083, pixel*.91 + abs(dot(q*vec2(1.,14.44),exposure))/rr);
          float density = .28 + .4*smoothstep(1.21,1.62,rr) - .36*smoothstep(1.96-smear,1.96+smear,rr);
          density += (.07*sin(rr*147.)+.05*cos(rr*73.))*exp(-smear*33.);
          density *= smoothstep(1.17-smear,1.17+smear,rr)*(1.-smoothstep(2.27-smear,2.27+smear,rr));
          density *= 1.-.93*exp(-smear*5.)*(1.-smoothstep(.014,.043+smear*.25,abs(rr-1.96)));
          float shade = smoothstep(.12,.97,q.x)*(1.-smoothstep(.02,.20,abs(q.y-.025*q.x)));
          bg = mix(bg,vec3(.95,.85,.73)*(1.-.62*shade),density*(1.-smoothstep(.27,.92,pixel)));
        }
      }
      return bg;
    }
    // Intersect a tilted stellar disc and two nearer sheets of luminous dust.
    // The tracked star (aim) lives off-centre on a spiral arm, so the nucleus
    // passes out of the frame as the camera descends into the disc.
    vec3 nebula(vec2 p, float t) {
      float a = smoothstep(0.,3.45,t);
      vec2 ray = rotate(-.31 - .46*a) * (p-aim);
      float slope = .53 + .33*a;
      vec2 plane = ray * vec2(1., 1./slope) / max(.22,1.-ray.y*(.43-.29*a));
      float z = exp(-t*(.14+t*(.09+t*.078)));
      vec2 q = vec2(.141,.012) + plane*z*.74;
      vec2 uv = q*vec2(.5,-.5)+.5;
      vec3 dust = texture2D(spiral,uv,-.36).rgb;
      vec3 blue = texture2D(spiral,vec2(.22,.56) + rotate(.78)*plane*z*1.25).bgr;
      vec3 veil = texture2D(spiral,vec2(.62,.36) + rotate(-.53)*ray*(.44*z+.28)).rgb;
      vec3 centerGlow = vec3(1.,.61,.72)*.33*exp(-length(q)*12.);
      vec3 field = dust*vec3(1.07,.96,1.21)+centerGlow;
      field += blue * vec3(.13,.12,.28) * smoothstep(.03,.25,length(q));
      field += veil * vec3(.23,.17,.31)*smoothstep(.64,2.35,t);
      // As the core passes, adapt exposure and resolve a finer layer of gas.
      float approach=smoothstep(1.35,2.63,t);
      float cloud=texture2D(spiral,vec2(.34,.54)+rotate(-.45)*plane*(.34+.28*z)).b;
      field*=mix(1.,.34+.79*cloud,approach);
      return field * (1.-smoothstep(1.89,3.58,t));
    }

    vec3 sunlight(vec2 delta, float scale, float t) {
      float r = length(delta);
      float focus = smoothstep(1.15,3.42,t);
      float core = max(scale,.0021+.0028*focus);
      vec2 p = delta/core;
      float d = length(p);
      vec3 glow = vec3(1.,.64,.36)*(.78*exp(-max(d-1.,0.)*1.95)+.71*exp(-.5*d));
      glow += vec3(.95,.39,.22) * (.21+.29*focus)*exp(-r/(.036+.086*focus));
      glow += vec3(1.,.75,.51)*.43*exp(-abs(delta.y)*382.-abs(delta.x)*8.);
      glow += vec3(1.,.85,.68)*.51*exp(-abs(delta.x)*540.-abs(delta.y)*26.);
      if (d<1.) {
        vec2 uv = coordinates(vec3(p,sqrt(1.-d*d)));
        vec3 surface = texture2D(planets,vec2(uv.x,uv.y*.25)).rgb;
        glow = mix(glow,vec3(.55,.40,.27)+surface*1.29,smoothstep(0.,.1,1.-d));
      }
      return glow;
    }

    vec3 space(vec2 p, vec2 limb) {
      float t=flight;
      float a=smoothstep(0.,6.4,t);
      vec2 look=rotate(.21 + .53*a)*p;
      vec3 ray=normalize(vec3(look,.86+.42*a));
      vec2 starUV=coordinates(ray) + vec2(.013-.057*a,.07-.109*a);
      vec3 stars=texture2D(sky,starUV).rgb;
      vec3 bg=vec3(.009,.012,.033)+vec3(.021,.026,.068)*exp(-2.*dot(p,p));
      bg += stars*mix(vec3(1.29,1.39,1.84),vec3(.55,.64,.94),smoothstep(4.2,6.25,t));
      if (t<3.6) bg+=nebula(p,t);

      // The sun starts as a diffraction point. Resolve the solar disc, then
      // keep tracking its light at the limb as Earth moves in front of it.
      vec2 sun=aim+vec2(-.39,.24)/(distanceToEarth+1.92);
      vec2 disk=mix(sun,limb,smoothstep(4.65,5.85,t));
      float sizeSun=.113/(distanceToEarth+1.92);
      if (t<6.34) bg+=sunlight(p-disk,sizeSun,t)*(1.-smoothstep(5.61,6.34,t));
      vec2 view=rotate(.22*(1.-a))*(p-aim);
      // Cull below subpixel size or behind the eye, never fade in a group.
      bg=flyby(bg,view,distanceToEarth-.117,vec2(.058,.015),.019,3.,.20);
      bg=flyby(bg,view,distanceToEarth-.54,vec2(-.36,-.133),.146,2.,-.13);
      bg=flyby(bg,view,distanceToEarth-2.21,vec2(1.225,.423),.345,1.,-.32);
      return bg*(1.-.34*smoothstep(.39,1.18,length(p)));
    }

    void main() {
      vec2 px=gl_FragCoord.xy;
      vec2 pos=(px-center)/max(radius,.001);
      float dist=length(pos);
      float unit=min(size.y,size.x*1.27);
      vec2 p=(px-size*.5)/unit;
      float t=flight;
      vec2 limb=(center-size*.5+radius*vec2(-.27,.963))/unit;
      vec3 page=mix(vec3(1.),vec3(16.,18.,22.)/255.,darkMode);
      vec2 shadow=pos-vec2(.025,-.06);
      float penumbra=exp(-9.*max(0.,length(shadow)-.985));
      vec3 ambient=page-(1.-darkMode)*vec3(.16,.12,.075)*penumbra;
      vec3 bg=ambient;
      float alpha=1.;
      float landing=smoothstep(6.38,7.98,t);
      if (inFlight>0. && (dist>=1. || (1.-dist)*radius<1.15)) {
        float wash=smoothstep(6.11,7.69,t-.24*clamp(length(p+vec2(.21,-.18)),0.,1.));
        vec3 skyColor=space(p,limb);
        skyColor+=vec3(.18,.34,.52)*(1.-darkMode)*sin(PI*wash);
        bg=mix(skyColor,ambient,wash);
        // The live page is revealed behind the opaque globe. Its silhouette
        // stays solid across the handoff to the inline canvas.
        alpha=1.-landing*smoothstep(1.,1.39,dist);
      }
      if (radius>.05 && dist<1.39) {
        float lit=smoothstep(-1.,.45,dot(pos, vec2(-.82,.56)));
        float edge=max(dist-1.,0.);
        vec3 halo=vec3(.17,.54,1.)*(.57*exp(-edge*78.)+.19*exp(-edge*17.));
        bg+=halo*(.21+.79*lit)*(1.-landing*(1.-darkMode));
        if (dist<1.) {
          vec3 n=vec3(pos,sqrt(1.-dist*dist));
          bg=mix(bg,earth(n),smoothstep(0.,1.15,(1.-dist)*radius));
        }
      }
      if (t>4.53 && t<6.53) {
        vec2 q=p-limb;
        float flare=smoothstep(4.53,5.72,t)*(1.-smoothstep(5.73,6.53,t));
        float beam=exp(-abs(q.y)*224.-abs(q.x)*4.);
        bg+=vec3(1.,.65,.38)*flare*(.37*beam+.51*exp(-length(q)*9.));
      }
      gl_FragColor=vec4(bg,alpha);
    }
  `;

  // A volume of stars in front of the disc. Each sprite has its own depth,
  // angular velocity and exposure trail. No screen-space wipes or loop resets.
  const starVertex = `
    attribute vec4 seed;
    uniform vec2 size, aim;
    uniform float flight;
    varying vec2 trail;
    varying vec3 tint;
    varying float span;
    void main() {
      float t=flight;
      float travel=.08*t+.097*t*t+.028*t*t*t;
      float z=seed.z-travel;
      float roll=.12*t+.031*t*t;
      float s=sin(roll),c=cos(roll);
      vec2 projected=mat2(c,s,-s,c)*seed.xy/max(.04,z);
      float unit=min(size.y,size.x*1.27);
      vec2 screen=(projected+aim)*unit;
      gl_Position=vec4(screen*2./size,0.,1.);
      float k=seed.w;
      float speed=smoothstep(.32,2.31,t)*(1.-smoothstep(2.4,3.17,t));
      trail=projected*speed*min(25.,3.3/max(.06,z));
      float weight=pow(k,10.);
      float alpha=(.17+.67*k)*smoothstep(.08,.39,z)*(1.-smoothstep(2.4,3.12,t));
      float wide=.51+1.17*weight;
      span=min(64.,8.*wide+length(trail)*2.);
      gl_PointSize=span;
      tint=mix(vec3(.61,.78,1.),vec3(1.,.83,.75),fract(seed.z*321.)) * alpha * (1.+weight);
      tint/=1.+length(trail)*.17;
    }
  `;
  const starFragment = `
    precision mediump float;
    varying vec2 trail;
    varying vec3 tint;
    varying float span;
    void main() {
      vec2 p=(gl_PointCoord-.5)*vec2(1.,-1.)*span;
      vec2 delta=p-trail*clamp(dot(p,trail)/max(.001,dot(trail,trail)),-1.,1.);
      float r=length(delta);
      float lum=exp(-r*r*2.)+.16*exp(-r*.8);
      gl_FragColor=vec4(tint*lum,0.);
    }
  `;

  function makeStars(gl) {
    const link=program(gl,starVertex,starFragment);
    const buffer=gl.createBuffer();
    const count=22000, data=new Float32Array(count*4);
    let state=684;
    function random() {
      state=(Math.imul(1664525,state)+1013904223)>>>0;
      return state/4294967296;
    }
    for (let i=0;i<data.length;i+=4) {
      data[i]=(random()-.5)*4.2;
      data[i+1]=(random()-.5)*4.2;
      data[i+2]=random()*2.3+.08;
      data[i+3]=random();
    }
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
    const index=gl.getAttribLocation(link,'seed');
    const viewport=gl.getUniformLocation(link,'size');
    const aim=gl.getUniformLocation(link,'aim');
    const time=gl.getUniformLocation(link,'flight');
    return (w,h,frame)=>{
      gl.useProgram(link);
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.vertexAttribPointer(index,4,gl.FLOAT,false,0,0);
      gl.enableVertexAttribArray(index);
      gl.uniform2f(viewport,w,h);
      gl.uniform2f(aim,frame.aimX,frame.aimY);
      gl.uniform1f(time,frame.t);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE,gl.ONE);
      gl.drawArrays(gl.POINTS,0,count);
      gl.disable(gl.BLEND);
      gl.disableVertexAttribArray(index);
    };
  }

  function program(gl,vertex,fragment) {
    const link = gl.createProgram();
    for (const [kind, source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
      const shader = gl.createShader(kind);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(link,shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(link);
    if (!gl.getProgramParameter(link,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(link));
    return link;
  }

  window.createOrbitRenderer = async function (canvas, directory) {
    // Decode the resources before reserving GPU memory for the scene.
    // A context lost while the page is first composited can report a zero
    // texture limit, even on a device capable of displaying all the maps.
    const names = ['sky','day','clouds','water','night','planets','spiral'];
    const textures = await Promise.all(names.map(async name => {
      const image = new Image();
      image.src = directory + name + (name==='spiral' ? '.webp' : '.jpg');
      await image.decode();
      return image;
    }));
    const gl = canvas.getContext('webgl', {alpha:true, premultipliedAlpha:false, antialias:false, depth:false, powerPreference:'low-power'});
    if (!gl) throw Error('WebGL unavailable');
    const limit=gl.getParameter(gl.MAX_TEXTURE_SIZE);
    if (gl.isContextLost()) throw Error('Graphics context lost');
    if (textures.some(image=>Math.max(image.width,image.height)>limit)) throw Error('Insufficient texture size');
    const shader = program(gl,vertex,fragment);
    const stars = makeStars(gl);
    gl.useProgram(shader);
    const uniforms = {};
    for (const key of ['size','center','angles','radius','seconds','flight','darkMode','inFlight','distanceToEarth','aim']) {
      uniforms[key] = gl.getUniformLocation(shader, key);
    }
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    const index = gl.getAttribLocation(shader,'position');

    textures.forEach((image,i) => {
      gl.activeTexture(gl.TEXTURE0+i);
      gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,image);
      if (names[i]==='spiral') gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.uniform1i(gl.getUniformLocation(shader,names[i]),i);
    });

    return function render(frame) {
      const {width,height,x,y,r,lon,lat,time,t} = frame;
      // Reserve Retina detail for the interactive globe. Limit fullscreen
      // fill rate while the camera and the star field move together.
      const pixels = frame.distance ? 1280000 : 1450000;
      const scale = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(pixels / (width * height)));
      const w = Math.round(width * scale), h = Math.round(height * scale);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w; canvas.height = h;
        gl.viewport(0,0,w,h);
      }
      gl.useProgram(shader);
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.enableVertexAttribArray(index);
      gl.vertexAttribPointer(index,2,gl.FLOAT,false,0,0);
      gl.uniform2f(uniforms.size,w,h);
      gl.uniform1f(uniforms.inFlight,frame.distance ? 1 : 0);
      gl.uniform1f(uniforms.distanceToEarth,frame.distance || 0);
      gl.uniform2f(uniforms.aim,frame.aimX || 0,frame.aimY || 0);
      gl.uniform2f(uniforms.center,x*scale,(height-y)*scale);
      gl.uniform2f(uniforms.angles,lon,lat);
      gl.uniform1f(uniforms.radius,r * scale);
      gl.uniform1f(uniforms.seconds,time);
      gl.uniform1f(uniforms.flight,t);
      gl.uniform1f(uniforms.darkMode,frame.night ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES,0,3);
      if (t<3.12) stars(w,h,frame);
    };
  };
})();
