// Interactive Bézier Curve with physics (frame-rate independent), gyro + mouse input, and improvements.
// No external libs. Implements cubic Bezier math, derivative for tangents, spring physics with damping coefficient,
// velocity clamping, responsive canvas, and iOS permission flow.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d', { alpha: false });

// UI elements
const kSlider = document.getElementById('k');
const cSlider = document.getElementById('c');
const vMaxSlider = document.getElementById('vMax');
const detailSlider = document.getElementById('detail');
const kVal = document.getElementById('kVal');
const cVal = document.getElementById('cVal');
const vMaxVal = document.getElementById('vMaxVal');
const detailVal = document.getElementById('detailVal');
const showTangents = document.getElementById('showTangents');
const showControlLines = document.getElementById('showControlLines');
const showControlPoints = document.getElementById('showControlPoints');
const gyroBtn = document.getElementById('gyroBtn');
const gyroStatus = document.getElementById('gyroStatus');
const pauseBtn = document.getElementById('pauseBtn');
const resetBtn = document.getElementById('resetBtn');
const inputRadios = document.getElementsByName('inputMode');

// Responsive canvas
function fitCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(canvas.clientWidth * dpr);
  canvas.height = Math.floor(canvas.clientHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

// Fixed endpoints P0 and P3 (relative to canvas size)
function endpoints() {
  const marginX = canvas.clientWidth * 0.08;
  const y = canvas.clientHeight * 0.45;
  return [
    { x: marginX, y },
    { x: canvas.clientWidth - marginX, y }
  ];
}

// Control point data: position, velocity
let P0, P3;
function resetControlPoints() {
  const [ep0, ep3] = endpoints();
  P0 = { ...ep0 };
  P3 = { ...ep3 };
  // initial dynamic control points near endpoints:
  const midX = (P0.x + P3.x) / 2;
  p1 = { x: P0.x + (midX - P0.x) * 0.5, y: P0.y - 120, vx:0, vy:0 };
  p2 = { x: midX + (P3.x - midX) * 0.5, y: P3.y + 80, vx:0, vy:0 };
  // targets for spring
  target1 = { x: p1.x, y: p1.y };
  target2 = { x: p2.x, y: p2.y };
}
let p1, p2, target1, target2;
resetControlPoints();

// Physics params (will be controlled by sliders)
function readParams() {
  const k = Number(kSlider.value); // spring stiffness
  const c = Number(cSlider.value); // damping coefficient
  const vMax = Number(vMaxSlider.value);
  const detail = Number(detailSlider.value);
  kVal.innerText = k; cVal.innerText = c; vMaxVal.innerText = vMax; detailVal.innerText = detail;
  return { k, c, vMax, detail };
}

// Utility helpers
function clamp(v, a, b){ return Math.max(a, Math.min(b, v)); }
function vecLength(vx, vy){ return Math.sqrt(vx*vx + vy*vy); }
function norm(vx, vy){ const L = vecLength(vx, vy) || 1; return { x: vx/L, y: vy/L }; }

// Bezier math
function bezierPoint(t, p0, p1, p2, p3){
  const u = 1 - t;
  const u3 = u*u*u;
  const t3 = t*t*t;
  const b0 = u3;
  const b1 = 3*u*u*t;
  const b2 = 3*u*t*t;
  const b3 = t3;
  return {
    x: b0*p0.x + b1*p1.x + b2*p2.x + b3*p3.x,
    y: b0*p0.y + b1*p1.y + b2*p2.y + b3*p3.y
  };
}

function bezierTangent(t, p0, p1, p2, p3){
  // B'(t) = 3(1−t)^2(P1−P0) + 6(1−t)t(P2−P1) + 3t^2(P3−P2)
  const u = 1 - t;
  const t2 = t*t;
  const u2 = u*u;
  const x = 3*u2*(p1.x - p0.x) + 6*u*t*(p2.x - p1.x) + 3*t2*(p3.x - p2.x);
  const y = 3*u2*(p1.y - p0.y) + 6*u*t*(p2.y - p1.y) + 3*t2*(p3.y - p2.y);
  return { x, y };
}

// Input handling: mouse and gyro
let mouse = { x: null, y: null, isDown: false };
canvas.addEventListener('mousemove', (e)=>{
  const rect = canvas.getBoundingClientRect();
  mouse.x = e.clientX - rect.left;
  mouse.y = e.clientY - rect.top;
});
canvas.addEventListener('mouseleave', ()=>{ mouse.x = null; mouse.y = null; });
canvas.addEventListener('mousedown', ()=> mouse.isDown = true);
canvas.addEventListener('mouseup', ()=> mouse.isDown = false);

// Map device orientation to screen-space targets
let gyroEnabled = false;
let lastGyro = { alpha:0, beta:0, gamma:0 };
function handleGyro(e){ 
  lastGyro.alpha = e.alpha; lastGyro.beta = e.beta; lastGyro.gamma = e.gamma;
  // Map beta (tilt front/back) and gamma (left/right) to pixel offsets from center
  const maxOffsetX = canvas.clientWidth * 0.35;
  const maxOffsetY = canvas.clientHeight * 0.35;
  const normGamma = clamp(e.gamma / 90, -1, 1); // -90..90 typically
  const normBeta = clamp(e.beta / 90, -1, 1); 
  // Set targets relative to center of canvas mid-line between endpoints
  const centerX = (P0.x + P3.x)/2;
  const centerY = (P0.y + P3.y)/2;
  // Use different mapping for p1 and p2 to create rope-like motion
  target1.x = centerX + normGamma * maxOffsetX * 0.6 - 80;
  target1.y = centerY + normBeta * maxOffsetY * 0.6 - 80;
  target2.x = centerX + normGamma * maxOffsetX * 0.9 + 80;
  target2.y = centerY + normBeta * maxOffsetY * 0.9 + 40;
}

// Request permission flow for iOS
async function requestGyroPermission() {
  if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
    try {
      const res = await DeviceMotionEvent.requestPermission();
      if (res === 'granted') {
        window.addEventListener('deviceorientation', handleGyro);
        gyroEnabled = true;
        gyroStatus.innerText = 'Gyro: enabled (permission granted)';
        return true;
      } else {
        gyroStatus.innerText = 'Gyro: permission denied';
      }
    } catch(err) {
      console.error('gyro permission error', err);
      gyroStatus.innerText = 'Gyro: permission error';
    }
  } else if (typeof DeviceOrientationEvent !== 'undefined') {
    // Non-iOS or older iOS - just add listener
    window.addEventListener('deviceorientation', handleGyro);
    gyroEnabled = true;
    gyroStatus.innerText = 'Gyro: enabled';
    return true;
  } else {
    gyroStatus.innerText = 'Gyro: not supported';
  }
  return false;
}

gyroBtn.addEventListener('click', async ()=>{
  gyroBtn.disabled = true;
  gyroStatus.innerText = 'Requesting permission...';
  const ok = await requestGyroPermission();
  gyroBtn.disabled = false;
  setTimeout(()=>{ if(!ok) gyroStatus.innerText = 'Gyro: not enabled'; }, 800);
});

// Allow switching input mode; if gyro mode selected but not enabled, show status
for (const r of inputRadios) {
  r.addEventListener('change', ()=>{
    if (r.value === 'gyro' && !gyroEnabled) {
      gyroStatus.innerText = 'Gyro: not enabled — press "Enable Gyro"';
    } else {
      gyroStatus.innerText = gyroEnabled ? 'Gyro: enabled' : 'Gyro: not enabled';
    }
  });
}

// Pause/reset
let paused = false;
pauseBtn.addEventListener('click', ()=>{ paused = !paused; pauseBtn.innerText = paused ? 'Resume' : 'Pause'; });
resetBtn.addEventListener('click', ()=>{
  resetControlPoints();
});

// Main update loop with dt
let lastTime = performance.now();

function physicsStep(dt, params){
  // If mouse input and mouse present, set targets to mouse (with some smoothing)
  const mode = Array.from(inputRadios).find(r=>r.checked).value;
  if (mode === 'mouse') {
    if (mouse.x !== null) {
      // We set targets to the mouse with slight offsets for p1/p2 when mouse is down
      const offset = mouse.isDown ? 0.0 : 0.0;
      target1.x += (mouse.x - target1.x) * clamp(6*dt, 0, 1);
      target1.y += (mouse.y - target1.y) * clamp(6*dt, 0, 1) - 40 * (1-clamp(6*dt,0,1));
      target2.x += (mouse.x - target2.x) * clamp(6*dt, 0, 1);
      target2.y += (mouse.y - target2.y) * clamp(6*dt, 0, 1) + 40 * (1-clamp(6*dt,0,1));
    } else {
      // gently drift back to rest positions near mid-line
      const [ep0, ep3] = endpoints();
      const midX = (ep0.x + ep3.x)/2;
      const rest1 = { x: midX - 120, y: ep0.y - 120 };
      const rest2 = { x: midX + 120, y: ep0.y + 80 };
      target1.x += (rest1.x - target1.x) * clamp(1.5*dt, 0, 1);
      target1.y += (rest1.y - target1.y) * clamp(1.5*dt, 0, 1);
      target2.x += (rest2.x - target2.x) * clamp(1.5*dt, 0, 1);
      target2.y += (rest2.y - target2.y) * clamp(1.5*dt, 0, 1);
    }
  } else if (mode === 'gyro') {
    // gyro handler already updates target1/2 directly
    // if gyro not enabled, do nothing special
  }

  // Physics for p1 and p2
  for (const obj of [{p:p1, t:target1}, {p:p2, t:target2}]) {
    // a = -k*(x - target) - c*v
    const dx = obj.p.x - obj.t.x;
    const dy = obj.p.y - obj.t.y;
    const { k, c, vMax } = params;
    const ax = (-k * dx) - (c * obj.p.vx);
    const ay = (-k * dy) - (c * obj.p.vy);
    // integrate
    obj.p.vx += ax * dt;
    obj.p.vy += ay * dt;
    // clamp velocity magnitude
    const speed = vecLength(obj.p.vx, obj.p.vy);
    if (speed > vMax) {
      const s = vMax / speed;
      obj.p.vx *= s; obj.p.vy *= s;
    }
    obj.p.x += obj.p.vx * dt;
    obj.p.y += obj.p.vy * dt;
  }
}

// Drawing helpers
function drawGrid() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  ctx.save();
  ctx.globalAlpha = 0.12;
  ctx.fillStyle = '#041014';
  ctx.fillRect(0,0,w,h);
  ctx.strokeStyle = '#0b2a2a';
  ctx.lineWidth = 1;
  const gx = 40, gy = 40;
  for (let x=gx; x<w; x+=gx){
    ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,h); ctx.stroke();
  }
  for (let y=gy; y<h; y+=gy){
    ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(w,y); ctx.stroke();
  }
  ctx.restore();
}

function render() {
  // Clear
  ctx.clearRect(0,0,canvas.clientWidth, canvas.clientHeight);
  drawGrid();

  // draw control lines
  if (showControlLines.checked) {
    ctx.save();
    ctx.strokeStyle = 'rgba(160,200,190,0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(P0.x, P0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.lineTo(P3.x, P3.y);
    ctx.stroke();
    ctx.restore();
  }

  // draw curve
  const params = readParams();
  ctx.save();
  ctx.lineWidth = 4;
  // colored outline to mimic the screenshot feel
  ctx.strokeStyle = '#00ff9f';
  ctx.beginPath();
  const n = params.detail;
  for (let i=0;i<=n;i++){
    const t = i/n;
    const pt = bezierPoint(t, P0, p1, p2, P3);
    if (i===0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y);
  }
  ctx.stroke();
  // inner thinner stroke
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#12e7a8';
  ctx.beginPath();
  for (let i=0;i<=n;i++){
    const t = i/n;
    const pt = bezierPoint(t, P0, p1, p2, P3);
    if (i===0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y);
  }
  ctx.stroke();
  ctx.restore();

  // tangents
  if (showTangents.checked) {
    ctx.save();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    const step = Math.max(6, Math.floor(params.detail/12));
    for (let i=0;i<=params.detail;i+=step){
      const t = i/params.detail;
      const pt = bezierPoint(t, P0, p1, p2, P3);
      const tan = bezierTangent(t, P0, p1, p2, P3);
      const nn = norm(tan.x, tan.y);
      const len = 24;
      ctx.beginPath();
      ctx.moveTo(pt.x - nn.x*len*0.4, pt.y - nn.y*len*0.4);
      ctx.lineTo(pt.x + nn.x*len, pt.y + nn.y*len);
      ctx.stroke();
    }
    ctx.restore();
  }

  // control points
  if (showControlPoints.checked) {
    ctx.save();
    // endpoints
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(P0.x, P0.y, 8, 0, Math.PI*2); ctx.fill();
    ctx.beginPath(); ctx.arc(P3.x, P3.y, 8, 0, Math.PI*2); ctx.fill();
    // dynamic points (outlined orange)
    ctx.fillStyle = '#ffb03b';
    ctx.beginPath(); ctx.arc(p1.x, p1.y, 8, 0, Math.PI*2); ctx.fill();
    ctx.beginPath(); ctx.arc(p2.x, p2.y, 8, 0, Math.PI*2); ctx.fill();
    ctx.restore();
  }
}

// Animation loop
function loop(now){
  const dt = Math.min(0.05, (now - lastTime)/1000); // cap dt to avoid huge jumps
  lastTime = now;
  if (!paused) {
    const params = readParams();
    // update endpoints positions on resize by resetting their positions but preserving dynamic points offsets
    const oldP0 = {...P0}, oldP3 = {...P3};
    const [ep0, ep3] = endpoints();
    P0.x = ep0.x; P0.y = ep0.y; P3.x = ep3.x; P3.y = ep3.y;
    // physics step
    physicsStep(dt, params);
  }
  render();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// initialize UI values display
readParams();
