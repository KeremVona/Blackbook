// Stencil Library and Intersection Checking Module

export class StencilManager {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    
    this.activeStencilName = "none";
    this.opacity = 0.5; // 0.0 to 1.0
    
    // Grid checkpoints for coverage tracking
    this.checkpoints = []; // Array of {x, y, hit}
    this.totalTargets = 0;
    this.hitTargets = 0;
    
    // Scale factor for stencils
    this.scaleX = 1;
    this.scaleY = 1;
    
    // Definitions of graffiti stencil paths (stored as relative SVG path strings)
    // Designed for an 800x500 reference grid, centered.
    this.stencilDefinitions = {
      "bubble-a": {
        name: "Bubble Letter 'A'",
        // Outer bubble shape and inner counter-space
        draw: (ctx) => {
          ctx.beginPath();
          // Outer Bubble A
          ctx.moveTo(320, 420);
          ctx.bezierCurveTo(280, 420, 240, 380, 240, 310);
          ctx.bezierCurveTo(240, 220, 290, 100, 400, 100);
          ctx.bezierCurveTo(510, 100, 560, 220, 560, 310);
          ctx.bezierCurveTo(560, 380, 520, 420, 480, 420);
          ctx.bezierCurveTo(450, 420, 440, 390, 440, 360);
          ctx.lineTo(360, 360);
          ctx.bezierCurveTo(360, 390, 350, 420, 320, 420);
          ctx.closePath();
          
          // Inner A-hole
          ctx.moveTo(370, 270);
          ctx.bezierCurveTo(370, 230, 390, 180, 400, 180);
          ctx.bezierCurveTo(410, 180, 430, 230, 430, 270);
          ctx.bezierCurveTo(430, 300, 370, 300, 370, 270);
          ctx.closePath();
        }
      },
      "bubble-s": {
        name: "Bubble Letter 'S'",
        draw: (ctx) => {
          ctx.beginPath();
          ctx.moveTo(420, 100);
          ctx.bezierCurveTo(490, 100, 540, 130, 540, 180);
          ctx.bezierCurveTo(540, 220, 500, 250, 450, 260);
          ctx.bezierCurveTo(510, 270, 550, 300, 550, 350);
          ctx.bezierCurveTo(550, 410, 490, 440, 400, 440);
          ctx.bezierCurveTo(320, 440, 270, 400, 270, 360);
          ctx.bezierCurveTo(270, 330, 290, 310, 320, 310);
          ctx.bezierCurveTo(340, 310, 350, 330, 360, 350);
          ctx.bezierCurveTo(370, 380, 400, 390, 415, 390);
          ctx.bezierCurveTo(450, 390, 480, 370, 480, 350);
          ctx.bezierCurveTo(480, 320, 430, 300, 370, 290);
          ctx.bezierCurveTo(310, 280, 260, 250, 260, 190);
          ctx.bezierCurveTo(260, 130, 320, 100, 420, 100);
          ctx.closePath();
          
          // Inside detailing curve (no fill, just outline accent)
          ctx.moveTo(350, 150);
          ctx.bezierCurveTo(390, 140, 460, 140, 490, 170);
        }
      },
      "block-graff": {
        name: "Classic Block 'GRAFF'",
        draw: (ctx) => {
          // G
          ctx.beginPath();
          ctx.moveTo(220, 180); ctx.lineTo(170, 180); ctx.lineTo(170, 320); ctx.lineTo(230, 320);
          ctx.lineTo(230, 260); ctx.lineTo(200, 260); ctx.lineTo(200, 280); ctx.lineTo(190, 280);
          ctx.lineTo(190, 210); ctx.lineTo(220, 210); ctx.closePath();
          
          // R
          ctx.beginPath();
          ctx.moveTo(250, 320); ctx.lineTo(250, 180); ctx.lineTo(310, 180);
          ctx.bezierCurveTo(330, 180, 330, 240, 310, 240); ctx.lineTo(275, 240); ctx.lineTo(275, 250);
          ctx.lineTo(320, 320); ctx.lineTo(295, 320); ctx.lineTo(265, 260); ctx.lineTo(265, 320);
          ctx.closePath();
          // R hole
          ctx.moveTo(265, 195); ctx.lineTo(265, 225); ctx.lineTo(300, 225); ctx.lineTo(300, 195);
          ctx.closePath();
          
          // A
          ctx.beginPath();
          ctx.moveTo(330, 320); ctx.lineTo(365, 180); ctx.lineTo(395, 180); ctx.lineTo(430, 320);
          ctx.lineTo(405, 320); ctx.lineTo(395, 275); ctx.lineTo(365, 275); ctx.lineTo(355, 320);
          ctx.closePath();
          // A hole
          ctx.moveTo(370, 255); ctx.lineTo(390, 255); ctx.lineTo(380, 200);
          ctx.closePath();
          
          // F1
          ctx.beginPath();
          ctx.moveTo(445, 320); ctx.lineTo(445, 180); ctx.lineTo(505, 180); ctx.lineTo(505, 205);
          ctx.lineTo(470, 205); ctx.lineTo(470, 235); ctx.lineTo(495, 235); ctx.lineTo(495, 260);
          ctx.lineTo(470, 260); ctx.lineTo(470, 320);
          ctx.closePath();

          // F2
          ctx.beginPath();
          ctx.moveTo(520, 320); ctx.lineTo(520, 180); ctx.lineTo(580, 180); ctx.lineTo(580, 205);
          ctx.lineTo(545, 205); ctx.lineTo(545, 235); ctx.lineTo(570, 235); ctx.lineTo(570, 260);
          ctx.lineTo(545, 260); ctx.lineTo(545, 320);
          ctx.closePath();
        }
      },
      "arrow-tag": {
        name: "Wildstyle Arrow Detail",
        draw: (ctx) => {
          ctx.beginPath();
          ctx.moveTo(250, 250);
          ctx.lineTo(450, 180);
          ctx.lineTo(420, 140);
          ctx.lineTo(550, 200); // Tip of arrow
          ctx.lineTo(460, 290);
          ctx.lineTo(450, 250);
          ctx.lineTo(280, 310);
          // Splinter spikes
          ctx.lineTo(230, 340);
          ctx.lineTo(260, 280);
          ctx.closePath();
          
          // Secondary backing arrow
          ctx.moveTo(380, 280);
          ctx.lineTo(500, 350);
          ctx.lineTo(490, 380);
          ctx.lineTo(580, 330);
          ctx.lineTo(530, 260);
          ctx.lineTo(510, 290);
          ctx.closePath();
        }
      },
      "can-character": {
        name: "Spray Can Character",
        draw: (ctx) => {
          // Can Body Rectangle
          ctx.beginPath();
          ctx.rect(340, 180, 120, 200);
          // Cap Top dome
          ctx.moveTo(340, 180);
          ctx.bezierCurveTo(340, 150, 460, 150, 460, 180);
          // Nozzle block
          ctx.rect(385, 120, 30, 30);
          // Spray nozzle tip
          ctx.rect(375, 125, 10, 12);
          
          // Eyes (Circles)
          ctx.moveTo(385, 230);
          ctx.arc(375, 230, 10, 0, 2 * Math.PI);
          ctx.moveTo(435, 230);
          ctx.arc(425, 230, 10, 0, 2 * Math.PI);
          
          // Angry eyebrows
          ctx.moveTo(360, 215); ctx.lineTo(390, 225);
          ctx.moveTo(440, 215); ctx.lineTo(410, 225);
          
          // Grin Mouth
          ctx.moveTo(370, 280);
          ctx.bezierCurveTo(380, 310, 420, 310, 430, 280);
          ctx.closePath();
          
          // Cool shoes / feet
          ctx.moveTo(360, 380);
          ctx.bezierCurveTo(360, 420, 300, 420, 340, 380);
          ctx.moveTo(440, 380);
          ctx.bezierCurveTo(440, 420, 500, 420, 460, 380);
          
          ctx.stroke();
        }
      }
    };
  }

  // Load selected stencil, trigger checkpoint generation
  loadStencil(name) {
    if (!this.stencilDefinitions[name]) {
      this.activeStencilName = "none";
      this.checkpoints = [];
      this.totalTargets = 0;
      this.hitTargets = 0;
      this.clear();
      return;
    }
    
    this.activeStencilName = name;
    this.resize(); // Computes scale factors
    this.generateCheckpoints();
    this.draw();
  }

  // Set transparency slider
  setOpacity(val) {
    this.opacity = Math.max(0, Math.min(1, val));
    this.draw();
  }

  // Clear stencil canvas overlay
  clear() {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  // Resize boundaries and update scale
  resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.canvas.width = Math.round(rect.width);
    this.canvas.height = Math.round(rect.height);
    
    // reference design size is 800x500
    this.scaleX = this.canvas.width / 800;
    this.scaleY = this.canvas.height / 500;
  }

  // Draw the current stencil onto the overlay canvas
  draw() {
    this.clear();
    
    if (this.activeStencilName === "none") return;
    
    const stencil = this.stencilDefinitions[this.activeStencilName];
    if (!stencil) return;
    
    this.ctx.save();
    // Apply responsive scale
    this.ctx.scale(this.scaleX, this.scaleY);
    
    // Style for neon overlay stencil
    this.ctx.strokeStyle = "#00e5ff";
    this.ctx.shadowColor = "#00e5ff";
    this.ctx.shadowBlur = 4;
    this.ctx.lineWidth = 3;
    this.ctx.lineJoin = "round";
    this.ctx.globalAlpha = this.opacity;
    
    // Draw path
    stencil.draw(this.ctx);
    this.ctx.stroke();
    
    // Optional: draw dashed inner line
    this.ctx.strokeStyle = "#ffffff";
    this.ctx.lineWidth = 1;
    this.ctx.setLineDash([8, 6]);
    this.ctx.shadowBlur = 0;
    stencil.draw(this.ctx);
    this.ctx.stroke();
    
    // Draw target checkpoints as tiny semi-transparent dots (debugging/guideline)
    /*
    this.ctx.fillStyle = "rgba(57, 255, 20, 0.25)";
    this.checkpoints.forEach(cp => {
      this.ctx.beginPath();
      // checkpoints are stored in absolute coordinates, so we divide by scale to draw inside this block
      ctx.arc(cp.x / this.scaleX, cp.y / this.scaleY, 2, 0, 2*Math.PI);
      ctx.fill();
    });
    */
    
    this.ctx.restore();
  }

  // Check if pixel at (x,y) is inside stencil path
  isPointInside(x, y) {
    if (this.activeStencilName === "none") return true; // if no stencil, always "accurate"
    
    const stencil = this.stencilDefinitions[this.activeStencilName];
    if (!stencil) return true;
    
    this.ctx.save();
    // Scale coordinates back to reference space (800x500)
    const refX = x / this.scaleX;
    const refY = y / this.scaleY;
    
    // Create reference context path and verify
    stencil.draw(this.ctx);
    const inside = this.ctx.isPointInPath(refX, refY);
    this.ctx.restore();
    
    return inside;
  }

  // Sample the stencil boundary into a list of checkpoints to track coverage
  generateCheckpoints() {
    this.checkpoints = [];
    
    if (this.activeStencilName === "none") {
      this.totalTargets = 0;
      this.hitTargets = 0;
      return;
    }
    
    const stencil = this.stencilDefinitions[this.activeStencilName];
    
    // We sample a 35x25 grid on the 800x500 viewport (every ~20 pixels)
    // and verify which points lie inside the path
    const sampleCanvas = document.createElement("canvas");
    sampleCanvas.width = 800;
    sampleCanvas.height = 500;
    const sCtx = sampleCanvas.getContext("2d");
    
    stencil.draw(sCtx);
    
    for (let x = 30; x < 800; x += 18) {
      for (let y = 30; y < 500; y += 18) {
        if (sCtx.isPointInPath(x, y)) {
          // Store absolute coordinates scaled to current screen sizes
          this.checkpoints.push({
            x: x * this.scaleX,
            y: y * this.scaleY,
            hit: false
          });
        }
      }
    }
    
    this.totalTargets = this.checkpoints.length;
    this.hitTargets = 0;
  }

  // Update coverage checklist based on current brush coordinates and radius
  registerStroke(x, y, radius) {
    if (this.activeStencilName === "none") return 100;
    
    let hitCount = 0;
    const sqRad = radius * radius;
    
    for (let i = 0; i < this.checkpoints.length; i++) {
      const cp = this.checkpoints[i];
      if (cp.hit) {
        hitCount++;
        continue;
      }
      
      // Compute squared distance
      const dx = cp.x - x;
      const dy = cp.y - y;
      const sqDist = dx * dx + dy * dy;
      
      if (sqDist <= sqRad) {
        cp.hit = true;
        cp.hitCount = 1;
        hitCount++;
      }
    }
    
    this.hitTargets = hitCount;
    return this.getCoveragePercent();
  }

  // Reset coverage hits (when clearing canvas)
  resetProgress() {
    this.checkpoints.forEach(cp => cp.hit = false);
    this.hitTargets = 0;
  }

  // Get current stencil coverage percentage
  getCoveragePercent() {
    if (this.totalTargets === 0) return 0;
    return Math.round((this.hitTargets / this.totalTargets) * 100);
  }
}
