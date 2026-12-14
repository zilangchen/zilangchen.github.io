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
    uniform sampler2D day, night, clouds, water, sky, planets;
    uniform vec2 size, center, angles;
    uniform float radius, seconds, flight, darkMode;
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
      float sunrise = smoothstep(4.74,6.76,flight);
      vec3 light = normalize(mix(vec3(-.16,.72,-1.55), vec3(-.86,.48,.68),sunrise));
      float solar = dot(n, light);
      float sunlit = smoothstep(-.19, .34, solar);
      float fresnel = pow(1. - n.z, 3.);
      // Longitude wraps at the far meridian. Do not sample the coarsest
      // mip level across atan's branch cut near either pole.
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
      if (d < .003) return bg;
      vec2 q = rotate(tilt) * ((p * d - offset) / scale);
      float r = length(q);
      if (r > 2.35) return bg;
      vec3 n = vec3(q, sqrt(max(0., 1. - r*r)));
      if (r < 1.) {
        vec3 behind = bg;
        vec2 uv = coordinates(n);
        uv.y = (row + clamp(uv.y, .01, .99)) * .25;
        vec3 skin = texture2D(planets, uv).rgb;
        vec3 light = normalize(vec3(-offset * 2., .018));
        float k = dot(n, light);
        bg = skin * (.083 + 1.1 * sqrt(max(0., k)));
        bg += vec3(.52,.43,.35) * pow(1. - n.z, 4.) * smoothstep(-.2,.4,k);
        bg = mix(behind, bg, smoothstep(0.,1.2,(1.-r)*scale*min(size.x,size.y)/d));
      }
      if (row == 1.) {
        float rr = length(q * vec2(1., 3.8));
        if (rr > 1.17 && rr < 2.29 && (q.y < 0. || r > 1.)) {
          float density = (.28 + .4 * smoothstep(1.21,1.62,rr) - .36 * step(1.96,rr))
            * (1. - .96 * smoothstep(2.22,2.29,rr));
          density += .06 * sin(rr * 270.) + .05 * cos(rr * 73.);
          if (rr > 1.96 && rr < 2.) density *= .06;
          bg = mix(bg, vec3(.93,.83,.68), density);
        }
      }
      return bg;
    }
    void main() {
      vec2 px = gl_FragCoord.xy;
      vec2 p = (px - size * .5) / size.y;
      float t = flight;
      float a = smoothstep(.1, 4.8, t);
      vec2 look = rotate(.27 + .21 * a) * p;
      vec3 ray = normalize(vec3(look, .63 + a * .71));
      vec2 starUV = coordinates(ray) + vec2(.025 - .052 * a, .085 - .13 * a);
      vec3 stars = texture2D(sky, starUV).rgb;
      float arrival = smoothstep(4.25, 6.35, t);
      float paper = smoothstep(5.42, 7.18, t);
      vec3 page = mix(vec3(1.), vec3(16.,18.,22.)/255.,darkMode);
      vec3 bg = vec3(.013,.021,.047) + vec3(.018,.034,.065)*exp(-3.*dot(p,p));
      bg += stars * mix(vec3(1.88,2.05,2.29),vec3(.53,.67,.91),arrival);
      if (t < 6.02) {
        float z = smoothstep(.83, 5.82,t);
        float sunSize = .004 + .014 / (1.09 - z);
        vec2 sun = vec2(-.015 - .098 * z * z, .009 + .125 * z * z);
        vec2 limb = (center - size*.5 + radius*vec2(-.203,.966)) / size.y;
        vec2 disk = mix(sun, limb, smoothstep(3.8,5.11,t));
        vec2 q = (p - disk) / sunSize;
        float r = length(q);
        float intensity = smoothstep(.52, 2.1, t) * (1. - smoothstep(5.04, 6.,t));
        vec3 glow = vec3(1.,.63,.35) * (1.38 * exp(-max(r-1.,0.)*1.97)+.81*exp(-.42*r));
        glow += vec3(1.,.50,.23) * .30 * exp(-abs(q.y)*18. - abs(q.x)*.11);
        if (r < 1.) {
          vec2 uv = coordinates(vec3(q,sqrt(1. - r*r)));
          glow = vec3(.58,.38,.24) + texture2D(planets, vec2(uv.x, uv.y*.25)).rgb * 1.16;
        }
        bg += glow * intensity;
        vec2 planetView = (p - sun * .35) / min(1., size.x/size.y);
        // Draw far to near; the Moon is the last object crossed before arrival.
        vec3 scene = flyby(bg,planetView,.97-z,vec2(.030,-.015),.012,3.,.2);
        scene = flyby(scene,planetView,.68-z,vec2(-.085,.024),.043,2.,-.14);
        scene = flyby(scene,planetView,.403-z,vec2(.064,-.021),.027,1.,-.32);
        bg = mix(bg, scene, smoothstep(1.38,2.04,t));
      }
      // The iris is tied to the height of the stage. The sky then dissolves into
      // the current page colour, leaving only the globe and its optical rim.
      float opening = smoothstep(-.16,1.41,t);
      float circle = length(p)/(.5*length(size)/size.y);
      bg = mix(page,bg,1.-smoothstep(opening*1.04,opening*1.04+.025,circle));
      vec2 pos = (px - center) / max(radius, .01);
      vec2 shadow = pos-vec2(.025,-.06);
      float penumbra = exp(-9.*max(0.,length(shadow)-.985));
      vec3 ambient = page - (1.-darkMode)*vec3(.16,.12,.075)*penumbra;
      // Daylight reaches the horizon first. A warm, moving wash keeps the
      // photographic whites clear as the camera exits the star field.
      float wash = smoothstep(0.,1.,paper*1.45 - .45*clamp(length(p+vec2(.21,-.18)),0.,1.));
      vec3 sunriseTint = vec3(.20,.34,.52) * (1.-darkMode) * sin(PI*wash);
      bg = mix(bg+sunriseTint,ambient,wash);
      float dist = length(pos);
      if (radius > 0. && dist < 1.33) {
        float lit = smoothstep(-1.,.45,dot(pos, vec2(-.82,.56)));
        float edge = max(dist - 1., 0.);
        vec3 halo = vec3(.17,.54,1.) * (.57*exp(-edge*78.)+.19*exp(-edge*17.));
        bg += halo * (.21 + .79*lit) * (1. - paper*(1.-darkMode));
        if (dist < 1.) {
          vec3 n = vec3(pos,sqrt(1.-dist*dist));
          bg = mix(bg,earth(n),smoothstep(0.,1.15,(1.-dist)*radius));
        }
      }
      // An oblique dawn glints across the horizon before the camera pulls out.
      if (t > 4.14 && t < 6.26) {
        vec2 q = (px - center - radius*vec2(-.203,.979)) / size.y;
        float flare = smoothstep(4.14,5.1,t)*(1.-smoothstep(5.12,6.26,t));
        float beam = exp(-abs(q.y)*172. - abs(q.x)*4.);
        bg += vec3(1.,.65,.38)*flare*(.36*beam+.48*exp(-length(q)*8.));
      }
      gl_FragColor = vec4(bg,1.);
    }
  `;

  function program(gl) {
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
    const gl = canvas.getContext('webgl', {alpha:false, antialias:false, depth:false, powerPreference:'low-power'});
    if (!gl) throw Error('WebGL unavailable');
    const shader = program(gl);
    const names = ['sky','day','clouds','water','night','planets'];
    const textures = await Promise.all(names.map(async name => {
      const image = new Image();
      image.src = directory + name + '.jpg';
      await image.decode();
      if (image.width > gl.getParameter(gl.MAX_TEXTURE_SIZE)) throw Error('Insufficient texture size');
      return image;
    }));
    gl.useProgram(shader);
    const uniforms = {};
    for (const key of ['size','center','angles','radius','seconds','flight','darkMode']) {
      uniforms[key] = gl.getUniformLocation(shader, key);
    }
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    const index = gl.getAttribLocation(shader,'position');
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index,2,gl.FLOAT,false,0,0);
    textures.forEach((image,i) => {
      gl.activeTexture(gl.TEXTURE0+i);
      gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,image);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.uniform1i(gl.getUniformLocation(shader,names[i]),i);
    });

    return function render(frame) {
      const {width,height,x,y,r,lon,lat,time,t} = frame;
      const scale = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(1450000 / (width * height)));
      const w = Math.round(width * scale), h = Math.round(height * scale);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w; canvas.height = h;
        gl.viewport(0,0,w,h);
      }
      gl.uniform2f(uniforms.size,w,h);
      gl.uniform2f(uniforms.center,x*scale,(height-y)*scale);
      gl.uniform2f(uniforms.angles,lon,lat);
      gl.uniform1f(uniforms.radius,r * scale);
      gl.uniform1f(uniforms.seconds,time);
      gl.uniform1f(uniforms.flight,t);
      gl.uniform1f(uniforms.darkMode,frame.night ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES,0,3);
    };
  };
})();
