// Decorative only. Both renderers use the same petal, wind and motion controls.
(() => {
  const button = document.getElementById('toggle-petals');
  const header = document.querySelector('.header');
  const nav = document.querySelector('.desk-nav');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const key = 'hwpeq:petals';
  let canvas = document.getElementById('petals');
  function shouldPlay() {
    if (motion.matches) return false;
    try { return localStorage.getItem(key) !== 'off'; } catch { return true; }
  }
  let playing = shouldPlay();

  function paintPetal() {
    const sheet = document.createElement('canvas');
    sheet.width = 128;
    sheet.height = 160;
    const g = sheet.getContext('2d');
    // A cleft at the tip, a narrow base, and light coming through the folded rim.
    g.beginPath();
    g.moveTo(65, 155);
    g.bezierCurveTo(38, 132, 3, 84, 7, 43);
    g.bezierCurveTo(10, 8, 36, -10, 61, 28);
    g.bezierCurveTo(81, -12, 120, 9, 122, 45);
    g.bezierCurveTo(125, 91, 88, 132, 65, 155);
    const wash = g.createLinearGradient(16, 17, 86, 144);
    wash.addColorStop(0, '#fff4ed');
    wash.addColorStop(.34, '#ffbdc8');
    wash.addColorStop(.72, '#f78da7');
    wash.addColorStop(1, '#cd517c');
    g.fillStyle = wash;
    g.fill();
    g.strokeStyle = '#db668b75';
    g.lineWidth = 3;
    g.stroke();
    g.fillStyle = '#fff7e987';
    g.beginPath();
    g.moveTo(67, 149);
    g.quadraticCurveTo(112, 73, 103, 17);
    g.quadraticCurveTo(148, 60, 67, 149);
    g.fill();
    g.fillStyle = '#da477436';
    g.beginPath();
    g.moveTo(64, 150);
    g.quadraticCurveTo(39, 69, 60, 29);
    g.quadraticCurveTo(51, 88, 64, 150);
    g.fill();
    return sheet;
  }

  const petal = paintPetal();
  // A few points of reflected light, limited to the open water at the sides.
  function pondLights(T, scene) {
    const glow = document.createElement('canvas');
    glow.width = glow.height = 64;
    const g = glow.getContext('2d');
    const halo = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    halo.addColorStop(0, '#fff');
    halo.addColorStop(.15, '#fffde7');
    halo.addColorStop(.42, '#fff8bc77');
    halo.addColorStop(1, '#ffef9f00');
    g.fillStyle = halo;
    g.fillRect(0, 0, 64, 64);
    const texture = new T.CanvasTexture(glow);
    texture.colorSpace = T.SRGBColorSpace;
    const quad = new T.BufferGeometry();
    quad.setAttribute('position', new T.Float32BufferAttribute([-1,-1,0, 1,-1,0, 1,1,0, -1,1,0], 3));
    quad.setAttribute('uv', new T.Float32BufferAttribute([0,0, 1,0, 1,1, 0,1], 2));
    quad.setIndex([0, 1, 2, 0, 2, 3]);
    const lights = Array.from({ length: 18 }, (_, i) => {
      const mesh = new T.Mesh(quad, new T.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }));
      mesh.renderOrder = -1;
      scene.add(mesh);
      return { mesh, side: i % 2 ? -1 : 1, x: random(.06, .96), y: random(.11, .49), phase: random(0, 6.28) };
    });
    return () => {
      for (const light of lights) {
        const { mesh, phase } = light;
        const t = time * (.7 + light.y) + phase;
        const brightness = Math.pow(.5 + .5 * Math.sin(t), 4);
        mesh.visible = margin > 45 && width < height * 2 && brightness > .02;
        if (!mesh.visible) continue;
        mesh.position.set(light.side * (width / 2 - margin * light.x) + Math.sin(t * 2) * 5, -height * light.y, 0);
        mesh.scale.set(9 + 12 * brightness, 4 + 4 * brightness, 1);
        mesh.material.opacity = brightness;
      }
    };
  }

  function threeRenderer(gl) {
    const T = window.THREE;
    const renderer = new T.WebGLRenderer({ canvas, context: gl, alpha: true });
    const scene = new T.Scene();
    const shimmer = pondLights(T, scene);
    const camera = new T.PerspectiveCamera(45, 1, 1, 10000);
    const texture = new T.CanvasTexture(petal);
    texture.colorSpace = T.SRGBColorSpace;
    // Cup the sides and twist the tip so even an edge-on petal has a curved silhouette.
    const geometry = new T.BufferGeometry();
    const vertices = [], uv = [], faces = [];
    for (let j = 0; j <= 8; j++) {
      for (let i = 0; i <= 8; i++) {
        const x = i / 8 - .5, y = j / 8 - .5;
        vertices.push(.8 * x, y, .75 * x * x + .45 * x * y + .32 * y * y);
        uv.push(x + .5, y + .5);
        const a = 9 * j + i;
        if (i && j) faces.push(a - 10, a - 9, a, a, a - 1, a - 10);
      }
    }
    geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geometry.setIndex(faces);
    const meshes = [];
    return {
      resize(w, h, ratio) {
        renderer.setPixelRatio(ratio);
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.position.z = h / (2 * Math.tan(Math.PI / 8));
        camera.updateProjectionMatrix();
        for (const mesh of meshes) mesh.visible = false;
      },
      draw(p, i) {
        if (!meshes[i]) {
          const material = new T.MeshBasicMaterial({
            map: texture, side: T.DoubleSide, transparent: true, depthWrite: false,
          });
          material.forceSinglePass = true;
          meshes[i] = new T.Mesh(geometry, material);
          scene.add(meshes[i]);
        }
        const mesh = meshes[i];
        mesh.visible = true;
        const z = 1 - p.depth;
        mesh.position.set((p.x - width / 2) * z, (height / 2 - p.y) * z, camera.position.z * p.depth);
        mesh.rotation.set(p.pitch, p.turn, p.roll, 'ZXY');
        mesh.scale.setScalar(p.size);
        mesh.material.opacity = p.opacity;
        const sun = Math.sin(p.turn + p.pitch) * .14;
        mesh.material.color.setRGB(1, 1 + sun, 1 + sun * .45);
      },
      finish() {
        shimmer();
        renderer.render(scene, camera);
      }
    };
  }

  function flatRenderer() {
    const g = canvas.getContext('2d');
    return {
      resize(w, h, ratio) {
        canvas.width = w * ratio;
        canvas.height = h * ratio;
        g.scale(ratio, ratio);
      },
      clear() { g.clearRect(0, 0, width, height); },
      draw(p) {
        const size = p.size / (1 - p.depth);
        g.save();
        g.globalAlpha = p.opacity;
        g.translate(p.x, p.y);
        g.rotate(-p.roll);
        g.scale(Math.cos(p.turn), Math.cos(p.pitch));
        g.drawImage(petal, -.4 * size, -.5 * size, .8 * size, size);
        g.restore();
      }
    };
  }

  let width, height, margin, display, frame, lastTime, time = 0;
  const petals = [];
  const random = (low, high) => low + Math.random() * (high - low);

  function resize() {
    if (!display) return;
    const sameWidth = width === canvas.clientWidth;
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    margin = header.getBoundingClientRect().left;
    // Avoid allocating a full-resolution Retina surface on large monitors.
    display.resize(width, height, Math.min(devicePixelRatio, 1.5, Math.sqrt(3200000 / (width * height))));
    if (sameWidth) {
      // The browser chrome can collapse during a scroll on phones.
      for (const p of petals) if (p.side) p.span = height + 80;
      render();
      return;
    }
    petals.length = 0;
    // Distribute the visible particles along the margins and the open sky.
    // The central region stays behind the opaque editor at every scroll position.
    function scatter(side, count) {
      const span = side ? height + 80 : nav.offsetTop + nav.offsetHeight + 90;
      for (let i = 0; i < count; i++) {
        const depth = random(-.55, .32);
        const x = side ? margin * random(.08, .95) : width * ((i * .618 + .15) % 1);
        petals.push({
          side, span, depth, origin: side === 1 ? width - x : x,
          fall: span * (i + Math.random()) / count,
          sway: side ? Math.min(106, margin * .34 + 12) : Math.min(160, width * .16),
          speed: random(22, 39) / (1 - depth),
          size: random(14, 25) * (width < 760 ? .78 : 1),
          phase: random(0, 2 * Math.PI), flutter: random(.85, 1.5),
          spin: random(.7, 1.45) * (Math.random() < .5 ? -1 : 1)
        });
      }
    }
    const count = Math.min(18, Math.ceil(height / 125 + margin / 54));
    scatter(-1, count);
    scatter(1, count);
    scatter(0, Math.min(16, Math.ceil(width / 125) + 3));
    render();
  }

  function render(dt = 0) {
    display.clear?.();
    const breeze = .7 * Math.sin(.45 * time) + .3 * Math.sin(.91 * time);
    petals.forEach((p, i) => {
      const t = time * p.flutter + p.phase;
      p.fall = (p.fall + dt * p.speed) % p.span;
      const gust = Math.sin(t * .64 + breeze);
      p.x = p.origin + p.sway * (.76 * breeze + .65 * gust) + 7 * Math.cos(1.8 * t);
      p.y = p.fall - 40 + 9 * Math.sin(1.8 * t) - 13 * gust;
      p.turn = p.phase + time * p.spin + .4 * gust;
      p.pitch = .7 * Math.sin(1.6 * t);
      p.roll = p.phase + .95 * Math.cos(t) + .48 * breeze;
      // Only the short paths across the sky need to fade before recycling.
      p.opacity = (.83 + .35 * p.depth) * (p.side ? 1 : Math.min(1, (p.span - p.fall) / 65));
      display.draw(p, i);
    });
    display.finish?.();
  }

  function tick(now) {
    frame = requestAnimationFrame(tick);
    const dt = now - lastTime;
    if (dt < 1000 / 30 - 1) return;
    const elapsed = Math.min(.08, dt / 1000);
    time += elapsed;
    lastTime = now;
    render(elapsed);
  }

  function sync() {
    button.setAttribute('aria-pressed', String(playing));
    button.title = playing ? '꽃잎 멈추기' : '꽃잎 날리기';
    cancelAnimationFrame(frame);
    if (!playing || document.hidden) return;
    if (!display) {
      const gl = window.THREE && canvas.getContext('webgl2', { alpha: true, powerPreference: 'low-power' });
      display = gl ? threeRenderer(gl) : flatRenderer();
      resize();
    }
    lastTime = performance.now();
    frame = requestAnimationFrame(tick);
  }

  button.addEventListener('click', () => {
    playing = !playing;
    try { localStorage.setItem(key, playing ? 'on' : 'off'); } catch { /* Optional */ }
    sync();
  });
  motion.addEventListener('change', () => {
    playing = shouldPlay();
    sync();
  });
  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', sync);
  canvas.addEventListener('webglcontextlost', () => {
    const replacement = canvas.cloneNode();
    canvas.replaceWith(replacement);
    canvas = replacement;
    display = flatRenderer();
    resize();
  });
  button.hidden = false;
  sync();
})();
