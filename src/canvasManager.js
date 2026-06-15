// Spray Paint Engine & Canvas Management Module

export class CanvasManager {
  constructor(paintCanvas, overlayCanvas) {
    this.canvas = paintCanvas;
    this.ctx = paintCanvas.getContext("2d", { willReadFrequently: true });
    
    this.overlayCanvas = overlayCanvas; // Stencil canvas overlay reference
    
    this.width = 0;
    this.height = 0;
    
    // Brush Properties
    this.activeColor = "#ff007f";
    this.activeCap = "skinny"; // skinny, medium, fat, chisel
    this.activeFinish = "matte"; // matte, metallic, neon
    this.distance = 30; // distance from wall in cm (10 - 100)
    
    // Drip Physics Configuration
    this.dripsEnabled = true;
    this.gravity = 3.0;
    this.wind = 0.0;
    this.wetness = 3.0;
    
    // Drip State
    this.drips = [];
    
    // Accumulation Grid (for dripping)
    this.gridScale = 8; // aggregate 8x8 pixels into one grid cell
    this.grid = [];     // 2D array: grid[gx][gy] = paint volume
    this.gridW = 0;
    this.gridH = 0;
    
    // Undo / Redo History Stacks
    this.undoStack = [];
    this.redoStack = [];
    this.maxHistory = 15;
    
    // Particle constants
    this.particlesPerFrame = 35;
    
    // Initialize size
    this.resize();
    
    // Start simulation loop for dripping
    this.lastTime = performance.now();
    this.animate = this.animate.bind(this);
    requestAnimationFrame(this.animate);
  }

  // Set canvas size matching CSS bounding box
  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const newWidth = Math.round(rect.width);
    const newHeight = Math.round(rect.height);
    
    if (newWidth === 0 || newHeight === 0) return;
    if (this.width === newWidth && this.height === newHeight) return;
    
    // Cache current canvas content
    const tempCanvas = document.createElement("canvas");
    tempCanvas.width = this.width;
    tempCanvas.height = this.height;
    const tempCtx = tempCanvas.getContext("2d");
    if (this.width > 0 && this.height > 0) {
      tempCtx.drawImage(this.canvas, 0, 0);
    }
    
    // Resize main canvas
    this.canvas.width = newWidth;
    this.canvas.height = newHeight;
    this.width = newWidth;
    this.height = newHeight;
    
    // Clear and draw cached content back (scaled if necessary, or just centered/aligned)
    this.ctx.clearRect(0, 0, this.width, this.height);
    if (tempCanvas.width > 0) {
      this.ctx.drawImage(tempCanvas, 0, 0);
    }
    
    // Initialize / Resize Accumulation Grid
    this.gridW = Math.ceil(this.width / this.gridScale);
    this.gridH = Math.ceil(this.height / this.gridScale);
    this.clearGrid();
  }

  // Clear accumulation grid
  clearGrid() {
    this.grid = [];
    for (let x = 0; x < this.gridW; x++) {
      this.grid[x] = new Float32Array(this.gridH);
    }
  }

  // Color Setter
  setPaintColor(color) {
    this.activeColor = color;
  }

  // Cap Setter
  setCap(cap) {
    this.activeCap = cap;
  }

  // Finish Setter
  setFinish(finish) {
    this.activeFinish = finish;
  }

  // Distance Setter
  setDistance(distance) {
    this.distance = Math.max(10, Math.min(100, distance));
  }

  // Standard Gaussian random generator (Box-Muller transform)
  randomGaussian() {
    let u = 0, v = 0;
    while (u === 0) u = Math.random();
    while (v === 0) v = Math.random();
    return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
  }

  // Main spray drawing operation
  spray(x, y, pressure = 1.0) {
    // Map brush parameters based on distance (closer = sharper, smaller)
    // distance ranges from 10 to 100
    const distanceScale = this.distance / 30; // 30cm is "standard"
    
    let baseRadius = 25;
    let edgeFeather = 1.0; // multiplier for particle scattering
    let particleSize = 1.2;
    let opacityMultiplier = 1.0;
    
    switch (this.activeCap) {
      case "skinny":
        baseRadius = 6;
        edgeFeather = 0.6;
        particleSize = 0.8;
        opacityMultiplier = 1.5;
        break;
      case "medium":
        baseRadius = 20;
        edgeFeather = 1.0;
        particleSize = 1.1;
        opacityMultiplier = 1.0;
        break;
      case "fat":
        baseRadius = 55;
        edgeFeather = 1.6;
        particleSize = 1.5;
        opacityMultiplier = 0.5;
        break;
      case "chisel":
        baseRadius = 20;
        edgeFeather = 0.8;
        particleSize = 1.0;
        opacityMultiplier = 1.2;
        break;
    }
    
    // Adjust radius and opacity by distance
    // Closer -> smaller radius, higher opacity, smaller particle size
    // Farther -> larger radius, lower opacity, larger particle size
    const radius = baseRadius * distanceScale;
    const opacity = Math.max(0.01, Math.min(0.35, (0.12 / distanceScale) * opacityMultiplier * pressure));
    const size = Math.max(0.4, particleSize * Math.sqrt(distanceScale));
    
    // Draw the spray particles
    this.ctx.save();
    
    const rgb = this.hexToRgb(this.activeColor) || { r: 255, g: 0, b: 127 };
    
    for (let i = 0; i < this.particlesPerFrame; i++) {
      let dx, dy;
      
      if (this.activeCap === "chisel") {
        // Chisel cap sprays an ellipse (wider horizontally or vertically, angled)
        // Angle of chisel is hardcoded to 30 degrees (classic tagging angle)
        const angle = 30 * Math.PI / 180;
        
        // Generate Gaussian offsets for an elliptical shape
        const rx = this.randomGaussian() * radius;
        const ry = this.randomGaussian() * (radius * 0.25); // squashed vertically
        
        // Rotate the offsets
        dx = rx * Math.cos(angle) - ry * Math.sin(angle);
        dy = rx * Math.sin(angle) + ry * Math.cos(angle);
      } else {
        // Round caps: standard Gaussian coordinate offsets
        dx = this.randomGaussian() * radius * edgeFeather;
        dy = this.randomGaussian() * radius * edgeFeather;
      }
      
      const px = x + dx;
      const py = y + dy;
      
      // Bounds check
      if (px < 0 || px >= this.width || py < 0 || py >= this.height) continue;
      
      // Determine color & glow based on finish
      let pColor = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${opacity})`;
      
      if (this.activeFinish === "neon") {
        // Neon has a glow. To make it performant, we occasionally draw larger glow particles underneath
        if (Math.random() < 0.25) {
          this.ctx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${opacity * 0.15})`;
          this.ctx.beginPath();
          this.ctx.arc(px, py, size * 5, 0, 2 * Math.PI);
          this.ctx.fill();
        }
      } else if (this.activeFinish === "metallic") {
        // Metallic mixes in slight highlights/specular specks (white/silver/lighter hues)
        if (Math.random() < 0.15) {
          const spec = Math.round(200 + Math.random() * 55);
          pColor = `rgba(${spec}, ${spec}, ${spec}, ${opacity * 1.5})`;
        } else {
          // Lighter color variations
          const shade = 1.15;
          const r = Math.min(255, Math.round(rgb.r * shade));
          const g = Math.min(255, Math.round(rgb.g * shade));
          const b = Math.min(255, Math.round(rgb.b * shade));
          pColor = `rgba(${r}, ${g}, ${b}, ${opacity})`;
        }
      }
      
      this.ctx.fillStyle = pColor;
      this.ctx.beginPath();
      this.ctx.arc(px, py, size, 0, 2 * Math.PI);
      this.ctx.fill();
    }
    
    this.ctx.restore();
    
    // Paint Wetness & Accumulation (only if drips are enabled)
    if (this.dripsEnabled) {
      this.accumulatePaint(x, y, radius, pressure);
    }
  }

  // Accumulate paint in the grid cell
  accumulatePaint(x, y, radius, pressure) {
    const gx = Math.floor(x / this.gridScale);
    const gy = Math.floor(y / this.gridScale);
    
    if (gx < 0 || gx >= this.gridW || gy < 0 || gy >= this.gridH) return;
    
    // Add volume. Stationary sprays add paint rapidly.
    // Standard cap size affects distribution of paint volume on the grid
    const cellRadius = Math.ceil(radius / this.gridScale);
    const volumeToAdd = 0.5 * this.wetness * pressure;
    
    // Distribute wetness to surrounding cells in the grid (quadratic falloff)
    for (let dx = -cellRadius; dx <= cellRadius; dx++) {
      for (let dy = -cellRadius; dy <= cellRadius; dy++) {
        const cx = gx + dx;
        const cy = gy + dy;
        
        if (cx < 0 || cx >= this.gridW || cy < 0 || cy >= this.gridH) continue;
        
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > cellRadius) continue;
        
        // Falloff volume
        const factor = 1 - (dist / (cellRadius + 1));
        this.grid[cx][cy] += volumeToAdd * factor;
        
        // Drip Triggering Threshold
        // Standard threshold: 22.0 units of paint
        if (this.grid[cx][cy] > 22.0) {
          // Spawn a drip at the pixel coordinates of the grid cell
          const dripX = cx * this.gridScale + Math.random() * this.gridScale;
          const dripY = cy * this.gridScale + Math.random() * this.gridScale;
          
          this.spawnDrip(dripX, dripY, this.activeColor, radius * 0.15);
          
          // Drained volume: subtract to avoid instant repeating drips
          this.grid[cx][cy] -= 18.0; 
        }
      }
    }
  }

  // Spawn a new drip
  spawnDrip(x, y, color, baseRadius) {
    const cappedRadius = Math.max(1.0, Math.min(4.0, baseRadius));
    this.drips.push({
      x: x,
      y: y,
      lastX: x,
      lastY: y,
      color: color,
      baseRadius: cappedRadius,
      radius: cappedRadius,
      volume: 1.0 + Math.random() * 1.5, // paint volume in the droplet
      speed: (0.4 + Math.random() * 0.6) * this.gravity,
      finish: this.activeFinish
    });
  }

  // Drips Physics Simulation Loop
  animate(timestamp) {
    const dt = Math.min(100, timestamp - this.lastTime) / 16.666; // Normalize to 60fps frame delta
    this.lastTime = timestamp;
    
    if (this.drips.length > 0 && this.dripsEnabled) {
      this.ctx.save();
      this.ctx.lineCap = "round";
      
      const activeDrips = [];
      
      for (let i = 0; i < this.drips.length; i++) {
        const d = this.drips[i];
        
        // 1. Move drip downwards due to gravity and sideways due to cross wind
        d.lastX = d.x;
        d.lastY = d.y;
        
        d.y += d.speed * dt;
        // Cross wind + minor random noise representing wall roughness
        d.x += this.wind * 0.15 * dt + (Math.random() - 0.5) * 0.2 * dt;
        
        // 2. Reduce volume (paint runs out / dries)
        d.volume -= 0.006 * this.wetness * dt;
        d.radius = d.baseRadius * Math.max(0.25, d.volume);
        
        // 3. Render drip segment
        const rgb = this.hexToRgb(d.color) || { r: 255, g: 0, b: 127 };
        
        this.ctx.strokeStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${Math.min(1, d.volume + 0.2)})`;
        this.ctx.lineWidth = d.radius;
        
        this.ctx.beginPath();
        this.ctx.moveTo(d.lastX, d.lastY);
        this.ctx.lineTo(d.x, d.y);
        this.ctx.stroke();
        
        // Draw metallic / neon highlight overlay on drip if needed
        if (d.finish === "neon" && Math.random() < 0.2) {
          this.ctx.strokeStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.25)`;
          this.ctx.lineWidth = d.radius * 2.5;
          this.ctx.beginPath();
          this.ctx.moveTo(d.lastX, d.lastY);
          this.ctx.lineTo(d.x, d.y);
          this.ctx.stroke();
        }
        
        // 4. Keep active drips that still have paint and are on screen
        if (d.volume > 0 && d.y < this.height && d.x >= 0 && d.x < this.width) {
          activeDrips.push(d);
        } else if (d.y < this.height && d.x >= 0 && d.x < this.width) {
          // Draw a small drop dot at the end when it dries up
          this.ctx.fillStyle = d.color;
          this.ctx.beginPath();
          this.ctx.arc(d.x, d.y, d.radius * 1.2, 0, 2 * Math.PI);
          this.ctx.fill();
        }
      }
      
      this.drips = activeDrips;
      this.ctx.restore();
    }
    
    // Slow decay of wetness in the grid over time (drying up)
    for (let x = 0; x < this.gridW; x++) {
      for (let y = 0; y < this.gridH; y++) {
        if (this.grid[x][y] > 0) {
          this.grid[x][y] -= 0.05 * dt;
          if (this.grid[x][y] < 0) this.grid[x][y] = 0;
        }
      }
    }
    
    requestAnimationFrame(this.animate);
  }

  // Get current drip risk (for the HUD commentary)
  getDripRiskAt(x, y) {
    const gx = Math.floor(x / this.gridScale);
    const gy = Math.floor(y / this.gridScale);
    if (gx < 0 || gx >= this.gridW || gy < 0 || gy >= this.gridH) return 0;
    
    // Return percent of grid accumulation towards trigger (22.0)
    return Math.min(100, Math.round((this.grid[gx][gy] / 22.0) * 100));
  }

  // History Actions (Undo/Redo)
  pushState() {
    this.undoStack.push(this.ctx.getImageData(0, 0, this.width, this.height));
    if (this.undoStack.length > this.maxHistory) {
      this.undoStack.shift();
    }
    // Clear redo stack on new stroke action
    this.redoStack = [];
  }

  undo() {
    if (this.undoStack.length === 0) return false;
    
    // Push current to redo
    this.redoStack.push(this.ctx.getImageData(0, 0, this.width, this.height));
    
    // Pop and restore
    const prevState = this.undoStack.pop();
    this.ctx.putImageData(prevState, 0, 0);
    this.clearGrid(); // Reset wetness grid on undo
    return true;
  }

  redo() {
    if (this.redoStack.length === 0) return false;
    
    // Push current to undo
    this.undoStack.push(this.ctx.getImageData(0, 0, this.width, this.height));
    
    // Pop and restore
    const nextState = this.redoStack.pop();
    this.ctx.putImageData(nextState, 0, 0);
    this.clearGrid();
    return true;
  }

  clear() {
    this.pushState();
    this.ctx.clearRect(0, 0, this.width, this.height);
    this.clearGrid();
    this.drips = [];
  }

  // Save & Share Export feature
  // Combines background element (or color) + painting canvas + stencils
  exportPNG(wallBackgroundElement) {
    const exportCanvas = document.createElement("canvas");
    exportCanvas.width = this.width;
    exportCanvas.height = this.height;
    const exportCtx = exportCanvas.getContext("2d");
    
    // 1. Draw Background surface
    if (wallBackgroundElement) {
      // If there is an image background loaded, draw it
      const bgImgUrl = window.getComputedStyle(wallBackgroundElement).backgroundImage;
      if (bgImgUrl && bgImgUrl !== "none") {
        // Extract URL from CSS style: url("path") or url(path)
        const cleanUrl = bgImgUrl.replace(/^url\(["']?/, "").replace(/["']?\)$/, "");
        
        // Create an image object and draw it synchronously if cached,
        // or we draw a solid approximation fallback first, or load image.
        // To be safe, we will create a promise-based image loader in UI.
      }
    }
    
    // Fallback: draw brick pattern mathematically or a solid fill
    exportCtx.fillStyle = "#1a0b0b";
    exportCtx.fillRect(0, 0, this.width, this.height);
    
    // 2. Draw Paint canvas
    exportCtx.drawImage(this.canvas, 0, 0);
    
    return exportCanvas.toDataURL("image/png");
  }

  // Utilities
  hexToRgb(hex) {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result ? {
      r: parseInt(result[1], 16),
      g: parseInt(result[2], 16),
      b: parseInt(result[3], 16)
    } : null;
  }
}
