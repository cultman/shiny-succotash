(() => {
  const canvas = document.getElementById('c');
  const ctx = canvas.getContext('2d', { alpha: false });
  let W = 0, H = 0, dpr = 1;

  function resize(){
    dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    W = Math.floor(innerWidth * dpr);
    H = Math.floor(innerHeight * dpr);
    canvas.width = W; canvas.height = H;
    canvas.style.width = innerWidth + 'px';
    canvas.style.height = innerHeight + 'px';
    ctx.setTransform(1,0,0,1,0,0);
    ctx.scale(dpr, dpr);
    ctx.fillStyle = '#000';
    ctx.fillRect(0,0,innerWidth,innerHeight);
  }
  addEventListener('resize', resize, {passive:true});
  resize();

  // --------- Частицы-капсулы ---------
  const MAX = 6000;
  const pool = new Array(MAX);
  let alive = 0;

  function spawn(x, y, count=360){ // вдвое меньше частиц
    for(let i=0;i<count;i++){
      if (alive >= MAX) break;
      const a = (i / count) * Math.PI * 2;
      const speed = 0.10 + Math.random()*0.20; // 1.5x медленнее: 0.10–0.30 px/ms
      const vx = Math.cos(a) * speed;
      const vy = Math.sin(a) * speed;
      const now = performance.now();
      const hue = (a * 180/Math.PI) % 360; // радужный по углу
      pool[alive++] = {
        x, y,
        vx, vy,
        born: now,
        life: 10000,            // 10 сек
        len: 14 + Math.random()*6, // длина капсулы
        thk: 3 + Math.random()*1.5, // толщина
        hue,
        ang: Math.atan2(vy, vx), // текущий угол ориентации
        spin: 0                  // угловая скорость (рад/с)
      };
    }
  }

  // рисуем капсулу, центр в (0,0), ориентирована вдоль X, потом вращаем
  function drawCapsule(len, thk, color, alpha){
    const r = thk * 0.5;
    ctx.fillStyle = color;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    const half = len * 0.5;
    // прямоугольник + два полукруга
    ctx.moveTo(-half + r, -r);
    ctx.lineTo( half - r, -r);
    ctx.arc( half - r, 0, r, -Math.PI/2,  Math.PI/2, false);
    ctx.lineTo(-half + r,  r);
    ctx.arc(-half + r, 0, r,  Math.PI/2, -Math.PI/2, false);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1.0;
  }

  function hsla(h, s, l, a){ return 'hsla(' + h + ',' + s + '%,' + l + '%,' + a + ')'; }

  function posFromEvent(e){
    if (e.touches && e.touches[0]) return { x: e.touches[0].clientX, y: e.touches[0].clientY };
    return { x: e.clientX, y: e.clientY };
  }
  canvas.addEventListener('pointerdown', (e) => {
    const {x,y} = posFromEvent(e);
    spawn(x, y, 360);
  }, {passive:true});

  // двойной тап — fullscreen
  let lastTap = 0;
  canvas.addEventListener('pointerup', () => {
    const t = performance.now();
    if (t - lastTap < 300) {
      if (!document.fullscreenElement && canvas.requestFullscreen) canvas.requestFullscreen();
      else if (document.exitFullscreen) document.exitFullscreen();
    }
    lastTap = t;
  }, {passive:true});

  const bounce = 0.92;   // упругость
  const friction = 1.0;  // линейное трение
  const spinFriction = 0.985; // затухание вращения
  const dtClamp = 32;

  let last = performance.now();
  function frame(){
    const now = performance.now();
    let dt = now - last; last = now;
    if (dt > dtClamp) dt = dtClamp;

    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(0,0,0,0.30)'; // лёгкий шлейф
    ctx.fillRect(0,0,innerWidth,innerHeight);

    ctx.globalCompositeOperation = 'lighter';

    for(let i=alive-1;i>=0;i--){
      const p = pool[i];
      const age = now - p.born;
      if (age > p.life){
        pool[i] = pool[alive-1]; pool[alive-1] = undefined; alive--; continue;
      }

      // перемещение
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // отражения со «спин-импульсом»
      let bounced = false;
      if (p.x < p.thk){ p.x = p.thk; p.vx = Math.abs(p.vx) * bounce; bounced = true; }
      else if (p.x > innerWidth - p.thk){ p.x = innerWidth - p.thk; p.vx = -Math.abs(p.vx) * bounce; bounced = true; }
      if (p.y < p.thk){ p.y = p.thk; p.vy = Math.abs(p.vy) * bounce; bounced = true; }
      else if (p.y > innerHeight - p.thk){ p.y = innerHeight - p.thk; p.vy = -Math.abs(p.vy) * bounce; bounced = true; }
      if (bounced){
        // добавим случайный спин-импульс +/- (радиан/сек)
        p.spin += (Math.random() * 8 - 4);
      }

      // трение и угловое затухание
      p.vx *= friction; p.vy *= friction;
      p.spin *= spinFriction;

      // ориентация: плавно тянем к направлению скорости + собственное вращение
      const target = Math.atan2(p.vy, p.vx);
      // нормализуем разницу углов
      let diff = target - p.ang;
      while (diff > Math.PI) diff -= Math.PI*2;
      while (diff < -Math.PI) diff += Math.PI*2;
      p.ang += diff * 0.25;        // подруливание к вектору скорости
      p.ang += p.spin * (dt/1000); // добавляем спин

      const k = 1 - age / p.life; // 1..0
      const alpha = Math.max(0, Math.min(1, k));
      const hue = (p.hue + age*0.02) % 360;

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.ang);
      drawCapsule(p.len, p.thk, hsla(hue, 100, 60, alpha), alpha);
      ctx.restore();
    }

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();