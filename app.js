// Interactive Bézier Rope — Mouse + Gyro
(function(){
/* ---------- Setup ---------- */
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d', { alpha: true });

function fitCanvas(){
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(canvas.clientWidth * dpr);
  canvas.height = Math.floor(canvas.clientHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', ()=>{ fitCanvas(); resetCP(); });
window.addEventListener('load', ()=>{ fitCanvas(); resetCP(); requestAnimationFrame(loop); });
const fpsEl = document.getElementById('fps');
const gyroHUD = document.getElementById('gyroHUD');
const gyroValsEl = document.getElementById('gyroVals');


/* ---------- Controls ---------- */
const kSlider = document.getElementById('k');
const cSlider = document.getElementById('c');
const vMaxSlider = document.getElementById('vMax');
const detailSlider = document.getElementById('detail');
const kVal = document.getElementById('kVal');
const cVal = document.getElementById('cVal');
const vMaxVal = document.getElementById('vMaxVal');
const detailVal = document.getElementById('detailVal');
const pauseBtn = document.getElementById('pauseBtn');
const resetBtn = document.getElementById('resetBtn');
const gyroBtn = document.getElementById('gyroBtn');
const gyroStatus = document.getElementById('gyroStatus');

function params(){
  const k = +kSlider.value, c = +cSlider.value, vMax = +vMaxSlider.value, detail = +detailSlider.value;
  kVal.innerText = k; cVal.innerText = c; vMaxVal.innerText = vMax; detailVal.innerText = detail;
  return { k, c, vMax, detail };
}

/* ---------- Math ---------- */
function clamp(v,a,b){ return Math.max(a, Math.min(b, v)); }
function len(x,y){ return Math.sqrt(x*x + y*y); }
function norm(x,y){ const L = len(x,y) || 1; return {x:x/L, y:y/L}; }
function bezierPoint(t,p0,p1,p2,p3){
  const u = 1-t;
  const b0=u*u*u, b1=3*u*u*t, b2=3*u*t*t, b3=t*t*t;
  return { x: b0*p0.x+b1*p1.x+b2*p2.x+b3*p3.x, y: b0*p0.y+b1*p1.y+b2*p2.y+b3*p3.y };
}
function bezierTangent(t,p0,p1,p2,p3){
  const u = 1-t;
  return {
    x: 3*u*u*(p1.x-p0.x) + 6*u*t*(p2.x-p1.x) + 3*t*t*(p3.x-p2.x),
    y: 3*u*u*(p1.y-p0.y) + 6*u*t*(p2.y-p1.y) + 3*t*t*(p3.y-p2.y)
  };
}

/* ---------- Geometry ---------- */
function endpoints(){
  const marginX = canvas.clientWidth * 0.08;
  const y = canvas.clientHeight * 0.5;
  return [{x: marginX, y}, {x: canvas.clientWidth - marginX, y}];
}

let P0, P3, p1, p2, target1, target2;
function resetCP(){
  const [ep0, ep3] = endpoints();
  P0 = {...ep0}; P3 = {...ep3};
  const midX = (P0.x + P3.x)/2;
  p1 = { x: P0.x + (midX - P0.x)*0.45, y: P0.y - 120, vx:0, vy:0 };
  p2 = { x: midX + (P3.x - midX)*0.45, y: P3.y + 120, vx:0, vy:0 };
  target1 = { x: p1.x, y: p1.y };
  target2 = { x: p2.x, y: p2.y };
}

/* ---------- Input: mouse ---------- */
const pointer = { x:null, y:null };
canvas.addEventListener('mousemove', (e)=>{
  const r = canvas.getBoundingClientRect();
  pointer.x = e.clientX - r.left; pointer.y = e.clientY - r.top;
});
canvas.addEventListener('mouseleave', ()=>{ pointer.x = pointer.y = null; });

/* ---------- Input: gyro ---------- */
let gyroEnabled = false;
let lastGyro = { alpha:0, beta:0, gamma:0 };
function rot(x,y,a){ const c=Math.cos(a), s=Math.sin(a); return {x:x*c - y*s, y:x*s + y*c}; }
function mapGyroToTargets(){
  const maxX = canvas.clientWidth  * 0.35;
  const maxY = canvas.clientHeight * 0.35;
  const gX = clamp(lastGyro.gamma / 90, -1, 1);
  const gY = clamp(lastGyro.beta  / 90, -1, 1);
  const twist = (typeof lastGyro.alpha === 'number' ? lastGyro.alpha : 0) * Math.PI/180;

  const cx = (P0.x + P3.x)/2, cy = (P0.y + P3.y)/2;
  const bx = gX * maxX, by = gY * maxY;
  const sepX = 100, sepY = 80;

  const o1 = rot(-0.55*bx - sepX, +0.55*by - sepY, twist * 0.5);
  const o2 = rot(+0.85*bx + sepX, -0.85*by + sepY, twist * 0.5);

  const t1x = cx + o1.x, t1y = cy + o1.y;
  const t2x = cx + o2.x, t2y = cy + o2.y;

  target1.x = t1x; target1.y = t1y;
  target2.x += (t2x - target2.x) * 0.18 + (t1x - target2.x) * 0.07;
  target2.y += (t2y - target2.y) * 0.18 + (t1y - target2.y) * 0.07;
}
function onDeviceOrientation(e){
  if (typeof e.alpha === 'number') lastGyro.alpha = e.alpha;
  if (typeof e.beta  === 'number') lastGyro.beta  = e.beta;
  if (typeof e.gamma === 'number') lastGyro.gamma = e.gamma;
  gyroStatus.textContent = `Gyro: α:${lastGyro.alpha.toFixed(1)} β:${lastGyro.beta.toFixed(1)} γ:${lastGyro.gamma.toFixed(1)}`;
  mapGyroToTargets();
}

async function requestGyro(){
  gyroBtn.disabled = true;
  gyroStatus.textContent = 'Requesting permission...';
  try{
    const mOK = typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function';
    const oOK = typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function';
    if (mOK) {
      const r = await DeviceMotionEvent.requestPermission();
      if (r === 'granted') {
        window.addEventListener('devicemotion', ()=>{}, {passive:true});
        window.addEventListener('deviceorientation', onDeviceOrientation, {passive:true});
        gyroEnabled = true; gyroStatus.textContent = 'Gyro: enabled (motion granted)'; return;
      }
    }
    if (oOK) {
      const r2 = await DeviceOrientationEvent.requestPermission();
      if (r2 === 'granted') {
        window.addEventListener('deviceorientation', onDeviceOrientation, {passive:true});
        gyroEnabled = true; gyroStatus.textContent = 'Gyro: enabled (orientation granted)'; return;
      }
    }
    if (!mOK && !oOK && typeof DeviceOrientationEvent !== 'undefined') {
      window.addEventListener('deviceorientation', onDeviceOrientation, {passive:true});
      gyroEnabled = true; gyroStatus.textContent = 'Gyro: enabled (no-permission API)'; return;
    }
    gyroStatus.textContent = 'Gyro: denied or not available (mouse active)';
  } catch(err){
    console.error(err);
    gyroStatus.textContent = 'Gyro: permission error (mouse active)';
  } finally { gyroBtn.disabled = false; }
}
gyroBtn.addEventListener('click', requestGyro);

/* ---------- Physics ---------- */
function stepPhysics(dt, P){
  const [ep0, ep3] = endpoints();
  P0.x = ep0.x; P0.y = ep0.y; P3.x = ep3.x; P3.y = ep3.y;

  
  if (gyroEnabled){
    // targets already updated by orientation handler
  } else if (pointer.x != null){
    const s = clamp(8*dt,0,1);
    target1.x += (pointer.x - target1.x) * s;
    target1.y += (pointer.y - target1.y) * s - 60*(1-s);
    target2.x += (pointer.x - target2.x) * s;
    target2.y += (pointer.y - target2.y) * s + 60*(1-s);
  } else {
    const midX = (P0.x + P3.x)/2;
    const rest1 = {x: midX - 120, y: P0.y - 120};
    const rest2 = {x: midX + 120, y: P0.y + 120};
    const s = clamp(1.5*dt,0,1);
    target1.x += (rest1.x - target1.x) * s; target1.y += (rest1.y - target1.y) * s;
    target2.x += (rest2.x - target2.x) * s; target2.y += (rest2.y - target2.y) * s;
  }

  for (const o of [{p:p1,t:target1},{p:p2,t:target2}]){
    const dx = o.p.x - o.t.x, dy = o.p.y - o.t.y;
    const ax = (-P.k * dx) - (P.c * o.p.vx);
    const ay = (-P.k * dy) - (P.c * o.p.vy);
    o.p.vx += ax * dt; o.p.vy += ay * dt;
    const sp = Math.hypot(o.p.vx, o.p.vy);
    if (sp > P.vMax){ const sc = P.vMax / sp; o.p.vx *= sc; o.p.vy *= sc; }
    o.p.x += o.p.vx * dt; o.p.y += o.p.vy * dt;
  }
}

/* ---------- Rendering ---------- */
function drawGrid(){
  const w = canvas.clientWidth, h = canvas.clientHeight;
  ctx.save();
  ctx.fillStyle = '#041014'; ctx.fillRect(0,0,w,h);
  ctx.globalAlpha = 0.12; ctx.strokeStyle = '#0b2a2a'; ctx.lineWidth = 1;
  const gx = 40, gy = 40;
  for (let x=gx; x<w; x+=gx){ ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,h); ctx.stroke(); }
  for (let y=gy; y<h; y+=gy){ ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(w,y); ctx.stroke(); }
  ctx.restore();
}

function render(P){
  drawGrid();

  // control polygon
  ctx.save();
  ctx.strokeStyle = 'rgba(160,200,190,0.22)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(P0.x,P0.y); ctx.lineTo(p1.x,p1.y); ctx.lineTo(p2.x,p2.y); ctx.lineTo(P3.x,P3.y); ctx.stroke();
  ctx.restore();

  // curve
  ctx.save();
  ctx.lineWidth = 4; ctx.strokeStyle = '#00ff9f';
  ctx.beginPath();
  const n = P.detail;
  for (let i=0;i<=n;i++){
    const t = i/n; const pt = bezierPoint(t, P0, p1, p2, P3);
    if (i===0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y);
  }
  ctx.stroke();
  ctx.lineWidth = 2; ctx.strokeStyle = '#12e7a8';
  ctx.beginPath();
  for (let i=0;i<=n;i++){
    const t = i/n; const pt = bezierPoint(t, P0, p1, p2, P3);
    if (i===0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y);
  }
  ctx.stroke();
  ctx.restore();

  // tangents
  ctx.save(); ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  const step = Math.max(6, Math.floor(P.detail/12));
  for (let i=0;i<=P.detail;i+=step){
    const t = i/P.detail;
    const pt = bezierPoint(t, P0, p1, p2, P3);
    const tan = bezierTangent(t, P0, p1, p2, P3);
    const u = norm(tan.x, tan.y);
    const L = 24;
    ctx.beginPath();
    ctx.moveTo(pt.x - u.x*L*0.4, pt.y - u.y*L*0.4);
    ctx.lineTo(pt.x + u.x*L,     pt.y + u.y*L);
    ctx.stroke();
  }
  ctx.restore();

  // control points
  ctx.save();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(P0.x,P0.y,8,0,Math.PI*2); ctx.fill();
  ctx.beginPath(); ctx.arc(P3.x,P3.y,8,0,Math.PI*2); ctx.fill();
  ctx.fillStyle = '#ffb03b'; ctx.beginPath(); ctx.arc(p1.x,p1.y,8,0,Math.PI*2); ctx.fill();
  ctx.beginPath(); ctx.arc(p2.x,p2.y,8,0,Math.PI*2); ctx.fill();
  ctx.restore();
}

/* ---------- Loop ---------- */
let last = performance.now(), paused=false;
let fpsSMA = [];
const FPS_SMA_N = 20;
pauseBtn.addEventListener('click', ()=>{ paused=!paused; pauseBtn.innerText = paused ? 'Resume' : 'Pause'; });
resetBtn.addEventListener('click', resetCP);

function loop(now){
  const dt = Math.min(0.05, (now - last)/1000); last = now;
  const fps = 1/Math.max(1e-6, dt);
  fpsSMA.push(fps); if (fpsSMA.length>FPS_SMA_N) fpsSMA.shift();
  const avg = fpsSMA.reduce((a,b)=>a+b,0)/fpsSMA.length;
  if (fpsEl) fpsEl.textContent = 'FPS: ' + Math.round(avg);
  const P = params();
  if (!paused){ stepPhysics(dt, P); }
  render(P);
  requestAnimationFrame(loop);
}
})();
// update gyro hud
window.addEventListener('deviceorientation', (ev) => {
  if (!gyroValsEl) return;
  const a = (ev.alpha ?? 0), b = (ev.beta ?? 0), c = (ev.gamma ?? 0);
  if (!Number.isFinite(a) && !Number.isFinite(b) && !Number.isFinite(c)) return;
  gyroValsEl.textContent = `${(a||0).toFixed(1)}, ${(b||0).toFixed(1)}, ${(c||0).toFixed(1)}`;
  if (gyroHUD && gyroHUD.classList.contains('hidden')) gyroHUD.classList.remove('hidden');
}, { passive: true });
