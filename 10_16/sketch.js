// Localized Petal Damage - each petal changes color when hit
let video;
let handpose;
let hands = [];
let handData = null;

// Watering can
let can = {
  x: 250,
  y: 300,
  angle: 0,
  grabbed: false,
  spoutX: 0,
  spoutY: 0,
  pouring: false
};

// Pebbles
let pebbles = [];
let pebbleTimer = 0;

// Flower pot and flower
let pot = {
  x: 520,
  y: 540,
  width: 180,
  height: 120
};

let flower = {
  x: 520,
  y: 300,
  stemHeight: 180,
  petals: [],
  center: { damage: 0 }
};

function setup() {
  createCanvas(640, 480);
  
  // Setup video capture
  video = createCapture(VIDEO);
  video.size(640, 480);
  video.hide();
  
  // Initialize Handpose
  handpose = ml5.handpose(video, modelReady);
  handpose.on('hand', function(results) {
    hands = results;
  });
  
  // Initialize flower
  initializeFlower();
}

function modelReady() {
  console.log('Handpose Model Loaded!');
}

function initializeFlower() {
  // Create 5 petals with individual damage tracking
  flower.petals = [];
  for (let i = 0; i < 5; i++) {
    let angle = (TWO_PI / 5) * i - PI/2;
    flower.petals.push({
      angle: angle,
      damage: 0
    });
  }
  flower.center.damage = 0;
}

function draw() {
  background(240, 235, 220);
  
  // Draw video feed (mirrored and semi-transparent)
  push();
  translate(width, 0);
  scale(-1, 1);
  tint(255, 100);
  image(video, 0, 0, width, height);
  pop();
  
  // Update hand tracking
  updateHandTracking();
  
  // Update watering can
  updateWateringCan();
  
  // Update and draw pebbles
  updatePebbles();
  
  // Draw flower pot and flower (behind pebbles)
  drawFlowerPot();
  drawFlower();
  
  // Draw pebbles
  drawPebbles();
  
  // Draw watering can
  drawWateringCan();
  
  // Draw hand visualization (on top)
  drawHandDebug();
  
  // Instructions
  drawInstructions();
}

function updateHandTracking() {
  handData = null;
  
  if (hands.length > 0) {
    let hand = hands[0];
    
    // Get key points
    let indexTip = hand.annotations.indexFinger[3];
    let thumbTip = hand.annotations.thumb[3];
    let wrist = hand.annotations.palmBase[0];
    let indexBase = hand.annotations.indexFinger[0];
    
    // Use midpoint between thumb and index for more accurate "grip" position
    let gripX = (indexTip[0] + thumbTip[0]) / 2;
    let gripY = (indexTip[1] + thumbTip[1]) / 2;
    
    // Mirror the x coordinate and scale to canvas
    let handX = width - (gripX * width / video.width);
    let handY = gripY * height / video.height;
    
    // Calculate pinch distance
    let pinchDist = dist(indexTip[0], indexTip[1], indexTip[2], 
                         thumbTip[0], thumbTip[1], thumbTip[2]);
    let isPinching = pinchDist < 40;
    
    // Calculate hand angle using WRIST to index base for better tipping control
    let wristX = width - wrist[0];
    let wristY = wrist[1];
    let indexBaseX = width - indexBase[0];
    let indexBaseY = indexBase[1];
    let angle = atan2(indexBaseY - wristY, indexBaseX - wristX);
    
    handData = {
      x: handX,
      y: handY,
      pinching: isPinching,
      pinchDist: pinchDist,
      angle: angle,
      angleDeg: degrees(angle)
    };
  }
}

function updateWateringCan() {
  if (!handData) {
    can.grabbed = false;
    can.pouring = false;
    return;
  }
  
  // Calculate where the handle currently is in world space
  let handleLocalX = -50;
  let handleLocalY = 0;
  let currentHandleX = can.x + cos(can.angle) * handleLocalX - sin(can.angle) * handleLocalY;
  let currentHandleY = can.y + sin(can.angle) * handleLocalX + cos(can.angle) * handleLocalY;
  
  let distToHandle = dist(handData.x, handData.y, currentHandleX, currentHandleY);
  
  if (handData.pinching && distToHandle < 60 && !can.grabbed) {
    can.grabbed = true;
  }
  
  if (can.grabbed) {
    if (handData.pinching) {
      can.angle = handData.angle;
      
      let handleOffsetX = cos(can.angle) * handleLocalX - sin(can.angle) * handleLocalY;
      let handleOffsetY = sin(can.angle) * handleLocalX + cos(can.angle) * handleLocalY;
      
      can.x = handData.x - handleOffsetX;
      can.y = handData.y - handleOffsetY;
      
      let angleDeg = degrees(can.angle);
      let spoutPointingDown = can.spoutY > can.y + 20;
      
      if (spoutPointingDown && angleDeg > 20 && angleDeg < 160) {
        can.pouring = true;
      } else {
        can.pouring = false;
      }
    } else {
      can.grabbed = false;
      can.pouring = false;
    }
  }
  
  updateSpoutPosition();
  
  if (can.pouring) {
    pebbleTimer++;
    if (pebbleTimer > 5) {
      createPebble();
      pebbleTimer = 0;
    }
  }
}

function updateSpoutPosition() {
  let spoutLocalX = 80;
  let spoutLocalY = 0;
  
  can.spoutX = can.x + cos(can.angle) * spoutLocalX - sin(can.angle) * spoutLocalY;
  can.spoutY = can.y + sin(can.angle) * spoutLocalX + cos(can.angle) * spoutLocalY;
}

function createPebble() {
  pebbles.push({
    x: can.spoutX,
    y: can.spoutY,
    vx: cos(can.angle) * 2 + random(-1, 1),
    vy: sin(can.angle) * 2 + random(-0.5, 0.5),
    size: random(6, 12),
    color: color(random(100, 140), random(90, 120), random(80, 110)),
    hasHitFlower: false
  });
}

function checkPebbleFlowerCollision(p) {
  if (p.hasHitFlower) return;
  
  // Check collision with each petal individually
  for (let petal of flower.petals) {
    let px = flower.x + cos(petal.angle) * 40;
    let py = flower.y + sin(petal.angle) * 40;
    let distToPetal = dist(p.x, p.y, px, py);
    
    if (distToPetal < 30) {
      petal.damage = min(petal.damage + 25, 100);
      p.hasHitFlower = true;
      return;
    }
  }
  
  // Check collision with flower center
  let distToCenter = dist(p.x, p.y, flower.x, flower.y);
  if (distToCenter < 25) {
    flower.center.damage = min(flower.center.damage + 25, 100);
    p.hasHitFlower = true;
    return;
  }
}

function updatePebbles() {
  for (let i = pebbles.length - 1; i >= 0; i--) {
    let p = pebbles[i];
    
    // Check collision with flower before updating position
    checkPebbleFlowerCollision(p);
    
    // Apply gravity
    p.vy += 0.5;
    
    // Store old position
    let oldY = p.y;
    
    // Update position
    p.x += p.vx;
    p.y += p.vy;
    
    // Check collision with pot
    let potTop = pot.y - pot.height;
    let potBottom = pot.y;
    let potTopLeftX = pot.x - pot.width/2 + 10;
    let potTopRightX = pot.x + pot.width/2 - 10;
    let potBottomLeftX = pot.x - pot.width/2;
    let potBottomRightX = pot.x + pot.width/2;
    
    if (p.y > potTop - p.size/2) {
      let ratio = (p.y - potTop) / (potBottom - potTop);
      ratio = constrain(ratio, 0, 1);
      
      let leftBoundX = lerp(potTopLeftX, potBottomLeftX, ratio);
      let rightBoundX = lerp(potTopRightX, potBottomRightX, ratio);
      
      if (p.x >= leftBoundX - p.size/2 && p.x <= rightBoundX + p.size/2) {
        p.y = oldY;
        p.vy = 0;
        p.vx *= 0.3;
        
        if (abs(p.vx) < 0.5) {
          p.vx = 0;
        }
      }
    }
    
    // Check collision with other pebbles
    for (let j = 0; j < pebbles.length; j++) {
      if (i !== j) {
        let other = pebbles[j];
        let d = dist(p.x, p.y, other.x, other.y);
        let minDist = (p.size + other.size) / 2;
        
        if (d < minDist && p.y < other.y) {
          let angle = atan2(p.y - other.y, p.x - other.x);
          let overlap = minDist - d;
          p.x += cos(angle) * overlap;
          p.y += sin(angle) * overlap;
          p.vy = 0;
          p.vx *= 0.5;
          
          if (abs(p.vx) < 0.3) {
            p.vx = 0;
          }
        }
      }
    }
    
    if (p.x < -50 || p.x > width + 50) {
      pebbles.splice(i, 1);
      continue;
    }
    
    if (p.y >= height - 10) {
      p.y = height - 10;
      p.vy = 0;
      p.vx *= 0.8;
      
      if (abs(p.vx) < 0.3) {
        p.vx = 0;
      }
    }
  }
}

function drawPebbles() {
  for (let p of pebbles) {
    fill(p.color);
    stroke(80, 70, 60);
    strokeWeight(1);
    ellipse(p.x, p.y, p.size, p.size * 0.9);
  }
}

function drawFlowerPot() {
  push();
  
  // Pot (trapezoid shape)
  fill(180, 100, 80);
  stroke(140, 80, 60);
  strokeWeight(3);
  beginShape();
  vertex(pot.x - pot.width/2 + 10, pot.y - pot.height);
  vertex(pot.x + pot.width/2 - 10, pot.y - pot.height);
  vertex(pot.x + pot.width/2, pot.y);
  vertex(pot.x - pot.width/2, pot.y);
  endShape(CLOSE);
  
  // Pot rim
  fill(160, 90, 70);
  stroke(140, 80, 60);
  strokeWeight(3);
  rect(pot.x - pot.width/2 + 5, pot.y - pot.height - 8, pot.width - 10, 8);
  
  pop();
}

function drawFlower() {
  push();
  
  // Stem
  stroke(80, 150, 80);
  strokeWeight(8);
  line(flower.x, pot.y - pot.height, flower.x, flower.y);
  
  // Single leaf on stem
  push();
  translate(flower.x - 15, flower.y + 60);
  rotate(-PI/6);
  fill(100, 180, 100);
  stroke(70, 140, 70);
  strokeWeight(2);
  ellipse(0, 0, 50, 25);
  stroke(70, 140, 70);
  line(-20, 0, 20, 0);
  pop();
  
  // Draw each petal with individual damage
  for (let petal of flower.petals) {
    let petalColor = lerpColor(
      color(255, 100, 150), // healthy pink
      color(100, 70, 50),   // dead brown
      petal.damage / 100
    );
    
    let px = flower.x + cos(petal.angle) * 40;
    let py = flower.y + sin(petal.angle) * 40;
    
    fill(petalColor);
    stroke(200, 80, 120);
    strokeWeight(3);
    ellipse(px, py, 50, 50);
  }
  
  // Flower center with damage
  let centerColor = lerpColor(
    color(255, 200, 50),  // healthy yellow
    color(80, 60, 40),    // dead brown
    flower.center.damage / 100
  );
  
  fill(centerColor);
  stroke(200, 150, 50);
  strokeWeight(3);
  circle(flower.x, flower.y, 40);
  
  pop();
}

function drawWateringCan() {
  push();
  translate(can.x, can.y);
  rotate(can.angle);
  
  if (can.grabbed) {
    fill(255, 255, 150, 100);
    noStroke();
    ellipse(0, 0, 180, 140);
  }
  
  if (can.pouring) {
    fill(255, 200, 100, 150);
    noStroke();
    ellipse(0, 0, 200, 160);
  }
  
  fill(173, 216, 230);
  stroke(100, 150, 170);
  strokeWeight(3);
  beginShape();
  vertex(-30, -50);
  vertex(30, -50);
  vertex(45, 50);
  vertex(-45, 50);
  endShape(CLOSE);
  
  noFill();
  stroke(100, 150, 170);
  strokeWeight(3);
  arc(-50, 0, 60, 60, HALF_PI, PI + HALF_PI);
  
  fill(173, 216, 230);
  stroke(100, 150, 170);
  strokeWeight(3);
  beginShape();
  vertex(30, -20);
  vertex(80, -10);
  vertex(80, 10);
  vertex(30, 20);
  endShape(CLOSE);
  
  fill(120, 160, 180);
  noStroke();
  circle(80, 0, 8);
  
  noFill();
  stroke(100, 150, 170);
  strokeWeight(3);
  arc(0, -50, 50, 30, PI, TWO_PI);
  
  if (!can.grabbed) {
    fill(100, 200, 100, 50);
    noStroke();
    circle(-50, 0, 50);
  }
  
  pop();
  
  if (!can.pouring) {
    fill(255, 0, 0);
    noStroke();
    circle(can.spoutX, can.spoutY, 8);
  }
}

function drawHandDebug() {
  if (handData) {
    push();
    
    fill(handData.pinching ? color(100, 255, 100) : color(100, 150, 255, 150));
    noStroke();
    circle(handData.x, handData.y, handData.pinching ? 30 : 20);
    
    pop();
  }
}

function drawInstructions() {
  fill(0);
  noStroke();
  textSize(16);
  textAlign(LEFT, TOP);
  text('Localized Petal Damage!', 20, 20);
  textSize(14);
  text('• Each petal changes color when hit', 20, 50);
  text('• Pour pebbles on different petals', 20, 70);
  text(`• Pebbles: ${pebbles.length}`, 20, 90);
}