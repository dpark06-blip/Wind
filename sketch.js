// WIND CONTROL

let windSpeed = 0;
let orbitSpeedFactor = 0;

async function fetchWind(){

  let city = document.getElementById("cityInput").value;
  if(!city) return;

  try{

    let geoURL =
      `https://geocoding-api.open-meteo.com/v1/search?name=${city}&count=1`;

    let geoData = await fetch(geoURL).then(r=>r.json());

    if(!geoData.results){
      alert("City not found");
      return;
    }

    let lat = geoData.results[0].latitude;
    let lon = geoData.results[0].longitude;

    let weatherURL =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=wind_speed_10m`;

    let weatherData = await fetch(weatherURL).then(r=>r.json());

    windSpeed = weatherData.current.wind_speed_10m;

    orbitSpeedFactor = map(windSpeed,0,60,0,6);

    document.getElementById("windOutput").innerText =
      `Wind: ${windSpeed.toFixed(1)} km/h`;

  }catch(e){
    console.error(e);
  }
}

// RESET BUTTON

function resetUniverseUI(){

  orbitSpeedFactor = 0;
  windSpeed = 0;

  resetUniverse();

  document.getElementById("windOutput").innerText = "Wind: ---";
  document.getElementById("cityInput").value = "";
}

// MODELS

let trophy, sunObj;

function preload(){
  trophy = loadModel("trophy.obj", true);
  sunObj = loadModel("sun.obj", true);
}

// UNIVERSE SETTINGS

const PERIOD_MS = 3000;
const TARGET_SPEED = 0.22;
const SPRING = 0.22;
const DAMPING = 0.80;

let trophyScale = 1.5;
let sunScale = 1.0;

let horizonRadius = 420;
let arcHeight = 240;
let horizonYOffset = -80;
let depthWobble = 120;

let worlds = [];
const MAX_SUNS = 8;

// CAMERA

let focusCurrent, focusTarget;
let yaw = 0.55;
let pitch = -0.35;

let camDist = 1100;
let camDistVel = 0;

let panVel;

let yawVel = 0;
let pitchVel = 0;

const DEAD_ZONE = 0.8;
const PAN_GAIN  = 0.55;
const ZOOM_GAIN = 0.008;

const FOCUS_LERP = 0.12;
const PAN_DAMP   = 0.90;
const ZOOM_DAMP  = 0.92;

const MAX_PAN_SPEED  = 40;
const MAX_ZOOM_SPEED = 160;

const DIST_MIN = 260;
const DIST_MAX = 7000;

const ORBIT_SENS = 0.006;
const ORBIT_DAMP = 0.85;
const PITCH_MIN = -1.45;
const PITCH_MAX = 1.10;

// SETUP

function setup(){
  createCanvas(windowWidth, windowHeight, WEBGL);
  angleMode(RADIANS);

  resetUniverse();

  focusCurrent = createVector(0,0,0);
  focusTarget  = focusCurrent.copy();
  panVel = createVector(0,0,0);
}

function resetUniverse(){
  worlds = [];
  worlds.push(makeWorld(0,0,0));
}

function windowResized(){
  resizeCanvas(windowWidth, windowHeight);
}


// CAMERA INPUT

function mouseDragged(){
  if(mouseButton !== LEFT) return;

  yawVel   += -(mouseX-pmouseX) * ORBIT_SENS;
  pitchVel += -(mouseY-pmouseY) * ORBIT_SENS;

  return false;
}

function mouseWheel(e){

  let dx = abs(e.deltaX) < DEAD_ZONE ? 0 : e.deltaX;
  let dy = abs(e.deltaY) < DEAD_ZONE ? 0 : e.deltaY;

  dx = Math.sign(dx) * pow(abs(dx),1.25);
  dy = Math.sign(dy) * pow(abs(dy),1.25);

  if(e.ctrlKey || keyIsDown(ALT)){
    camDistVel += dy * camDist * ZOOM_GAIN;
    camDistVel = constrain(camDistVel,-MAX_ZOOM_SPEED,MAX_ZOOM_SPEED);
  }else{

    const forward = createVector(
      cos(pitch)*sin(yaw),
      sin(pitch),
      cos(pitch)*cos(yaw)
    ).normalize();

    const right = createVector(
      sin(yaw-HALF_PI),0,
      cos(yaw-HALF_PI)
    ).normalize();

    const up = p5.Vector.cross(right,forward).normalize();

    panVel.add(p5.Vector.mult(right,-dx*PAN_GAIN));
    panVel.add(p5.Vector.mult(up,dy*PAN_GAIN));
    panVel.limit(MAX_PAN_SPEED);
  }

  return false;
}

// CAMERA APPLY

function applyCamera(){

  yaw += yawVel;
  pitch += pitchVel;

  yawVel *= ORBIT_DAMP;
  pitchVel *= ORBIT_DAMP;

  pitch = constrain(pitch,PITCH_MIN,PITCH_MAX);

  focusTarget.add(panVel);
  panVel.mult(PAN_DAMP);

  camDist += camDistVel;
  camDistVel *= ZOOM_DAMP;
  camDist = constrain(camDist,DIST_MIN,DIST_MAX);

  focusCurrent.lerp(focusTarget,FOCUS_LERP);

  const cp = cos(pitch);
  const sp = sin(pitch);
  const cy = cos(yaw);
  const sy = sin(yaw);

  let camX = focusCurrent.x + camDist*cp*sy;
  let camY = focusCurrent.y + camDist*sp;
  let camZ = focusCurrent.z + camDist*cp*cy;

  camera(camX,camY,camZ,
         focusCurrent.x,focusCurrent.y,focusCurrent.z,
         0,1,0);
}

// WORLD CREATION

function makeWorld(x,y,z){

  return {
    pos:createVector(x,y,z),

    rot:{x:0,y:0,z:0},
    rotVel:{x:0,y:0,z:0},
    t0:random(1000),

    startMs:millis(),
    suns:1,
    nextDoubleAt:2,
    spawnedChild:false,

    baseScale:random(0.6,1.45),

    beatBpm:random(62,78),
    beatPhase:random(TWO_PI),
    beatStrength:random(0.1,0.18),

    orbitTiltX:random(TWO_PI),
    orbitTiltY:random(TWO_PI),
    orbitTiltZ:random(TWO_PI)
  };
}

// SPAWN TROPHY

function spawnNewWorldNearFocus(){

  let x = focusTarget.x + random(-900,900);
  let y = focusTarget.y + random(-600,600);
  let z = focusTarget.z + random(-260,260);

  worlds.push(makeWorld(x,y,z));
}

// UPDATE WORLD

function updateWorld(w){

  let elapsed = millis()-w.startMs;

  let speed = max(orbitSpeedFactor,0.0001);
  let effectivePeriod = PERIOD_MS / speed;

  let orbitsCompleted = floor(elapsed/effectivePeriod);

  while(w.suns < MAX_SUNS && orbitsCompleted >= w.nextDoubleAt){

    w.suns = min(MAX_SUNS, w.suns * 2);
    w.nextDoubleAt += 2;

    if(w.suns >= MAX_SUNS && !w.spawnedChild){
      w.spawnedChild = true;
      spawnNewWorldNearFocus();
    }
  }

  let t = w.t0 + millis()*0.001*TARGET_SPEED;

  let tx = map(noise(t+10),0,1,-PI,PI);
  let ty = map(noise(t+20),0,1,-PI,PI);
  let tz = map(noise(t+30),0,1,-PI,PI);

  w.rotVel.x = (w.rotVel.x+(tx-w.rot.x)*SPRING)*DAMPING;
  w.rotVel.y = (w.rotVel.y+(ty-w.rot.y)*SPRING)*DAMPING;
  w.rotVel.z = (w.rotVel.z+(tz-w.rot.z)*SPRING)*DAMPING;

  w.rot.x += w.rotVel.x;
  w.rot.y += w.rotVel.y;
  w.rot.z += w.rotVel.z;
}

// ORBIT HELPER


function tiltOrbitPoint(v,w){

  let x=v.x, y=v.y, z=v.z;

  let cx=cos(w.orbitTiltX), sx=sin(w.orbitTiltX);
  let y1=y*cx - z*sx;
  let z1=y*sx + z*cx;
  y=y1; z=z1;

  let cy=cos(w.orbitTiltY), sy=sin(w.orbitTiltY);
  let x2=x*cy + z*sy;
  let z2=-x*sy + z*cy;
  x=x2; z=z2;

  let cz=cos(w.orbitTiltZ), sz=sin(w.orbitTiltZ);
  let x3=x*cz - y*sz;
  let y3=x*sz + y*cz;

  return createVector(x3,y3,z);
}

// DRAW WORLD

function drawWorld(w){

  let speed = max(orbitSpeedFactor,0.0001);
  let effectivePeriod = PERIOD_MS / speed;

  let u = ((millis()-w.startMs)%effectivePeriod)/effectivePeriod;
  let a = u*TWO_PI;

  if(orbitSpeedFactor === 0) a = 0;

  let local = createVector(
    cos(a)*horizonRadius,
    -sin(a)*arcHeight+horizonYOffset,
    cos(a+HALF_PI)*depthWobble
  );

  let tilted = tiltOrbitPoint(local,w);

  ambientLight(70);
  pointLight(255,240,220,
    w.pos.x+tilted.x,
    w.pos.y+tilted.y,
    w.pos.z+tilted.z
  );

  let bt=(millis()/1000)*(w.beatBpm/60)+w.beatPhase;
  let phase=bt%1;

  let thump=exp(-pow((phase-0.1)*18,2));
  let heartScale=1+thump*w.beatStrength;

  let totalScale=w.baseScale*heartScale;

  push();
  translate(w.pos.x,w.pos.y,w.pos.z);

  rotateX(w.rot.x);
  rotateY(w.rot.y);
  rotateZ(w.rot.z);

  scale(trophyScale*totalScale);
  ambientMaterial(255);
  model(trophy);
  pop();

  for(let i=0;i<w.suns;i++){

    let aa=a+i*TWO_PI/w.suns;

    let sunLocal=createVector(
      cos(aa)*horizonRadius,
      -sin(aa)*arcHeight+horizonYOffset,
      cos(aa+HALF_PI)*depthWobble
    );

    let sunTilt=tiltOrbitPoint(sunLocal,w);

    push();
    translate(w.pos.x+sunTilt.x,
              w.pos.y+sunTilt.y,
              w.pos.z+sunTilt.z);

    emissiveMaterial(255);
    scale(sunScale*totalScale);
    model(sunObj);
    pop();
  }
}

// MAIN DRAW

function draw(){
  background(255);

  applyCamera();

  for(let w of worlds){
    updateWorld(w);
    drawWorld(w);
  }
}
