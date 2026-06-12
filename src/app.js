// Main Application Controller & Game Loop

import { HandTracker } from "./handTracker.js";
import { CanvasManager } from "./canvasManager.js";
import { StencilManager } from "./stencilManager.js";
import { Coach } from "./coach.js";
import { UIManager } from "./ui.js";

class App {
  constructor() {
    // 1. Instantiate Core Managers
    const paintCanvas = document.getElementById("paint-canvas");
    const stencilCanvas = document.getElementById("stencil-canvas");
    const webcamVideo = document.getElementById("webcam");
    const pipOverlay = document.getElementById("pip-overlay");
    
    this.canvas = new CanvasManager(paintCanvas, stencilCanvas);
    this.stencils = new StencilManager(stencilCanvas);
    this.tracker = new HandTracker(webcamVideo, pipOverlay);
    this.coach = new Coach();
    this.ui = new UIManager();
    
    // Mouse / Touch drawing fallbacks state
    this.isMouseDown = false;
    this.pointerX = 0;
    this.pointerY = 0;
    this.mouseInCanvas = false;
    
    // Hand tracking drawing state
    this.handState = {
      detected: false,
      isPinching: false,
      lastIsPinching: false
    };
    
    // Bindings
    this.handleMouseMove = this.handleMouseMove.bind(this);
    this.handleMouseDown = this.handleMouseDown.bind(this);
    this.handleMouseUp = this.handleMouseUp.bind(this);
    this.loop = this.loop.bind(this);
  }

  // Initial App Setup
  async init() {
    this.ui.init(this);
    
    // Bind Canvas Mouse Events
    const pc = this.canvas.canvas;
    pc.addEventListener("mousedown", this.handleMouseDown);
    pc.addEventListener("mousemove", this.handleMouseMove);
    pc.addEventListener("mouseup", this.handleMouseUp);
    pc.addEventListener("mouseleave", () => {
      this.mouseInCanvas = false;
      this.ui.dom.cursorElement.style.display = "none";
      this.handleMouseUp();
    });
    pc.addEventListener("mouseenter", () => {
      if (!this.tracker.isActive) {
        this.mouseInCanvas = true;
        this.ui.dom.cursorElement.style.display = "block";
      }
    });
    
    // Bind Canvas Touch Events (Mobile/Tablet fallback)
    pc.addEventListener("touchstart", (e) => {
      e.preventDefault();
      const touch = e.touches[0];
      const rect = pc.getBoundingClientRect();
      const x = touch.clientX - rect.left;
      const y = touch.clientY - rect.top;
      this.pointerX = x;
      this.pointerY = y;
      
      this.isMouseDown = true;
      this.canvas.pushState();
      this.coach.reset();
    });
    
    pc.addEventListener("touchmove", (e) => {
      e.preventDefault();
      const touch = e.touches[0];
      const rect = pc.getBoundingClientRect();
      const x = touch.clientX - rect.left;
      const y = touch.clientY - rect.top;
      this.pointerX = x;
      this.pointerY = y;
    });
    
    pc.addEventListener("touchend", (e) => {
      e.preventDefault();
      this.isMouseDown = false;
      this.coach.reset();
    });
    
    // Bind Window Resizing
    window.addEventListener("resize", () => {
      this.canvas.resize();
      this.stencils.resize();
      this.stencils.draw();
    });
    
    // Bind Tracker update notifications
    this.tracker.onUpdate = (handState) => {
      this.handState = handState;
      
      // Update tracking indicator in UI
      this.ui.updateTrackingStatus(
        this.tracker.isActive, 
        handState.detected,
        this.tracker.isActive ? "Input: Gesture Tracking" : "Input: Mouse Fallback"
      );
    };
    
    this.tracker.onStatusChange = ({ state, message }) => {
      console.log(`[HandTracker Status] ${state}: ${message}`);
      
      if (state === "loading") {
        this.ui.showCameraSpinner(true);
      } else if (state === "camera-on" || state === "ready") {
        this.ui.showCameraSpinner(false);
        this.ui.updateTrackingStatus(this.tracker.isActive, false, "Input: Gesture Tracking");
      } else if (state === "camera-off" || state === "camera-error") {
        this.ui.showCameraSpinner(false);
        this.ui.updateTrackingStatus(false, false, "Input: Mouse Fallback");
      }
    };
    
    // Start main drawing update loop
    requestAnimationFrame(this.loop);
  }

  // Webcam camera actions
  async toggleCamera() {
    if (this.tracker.isActive) {
      this.tracker.stopCamera();
      this.ui.dom.cursorElement.style.display = "none";
    } else {
      this.ui.showCameraSpinner(true);
      const success = await this.tracker.startCamera();
      this.ui.showCameraSpinner(false);
      
      if (!success) {
        alert("Unable to open camera. Check permissions or make sure another app isn't using it.");
      } else {
        // Hide mouse cursor when camera is active
        this.mouseInCanvas = false;
        this.ui.dom.cursorElement.style.display = "block";
      }
    }
  }

  // Calibration actions
  captureCalibration() {
    if (this.handState && this.handState.detected) {
      const scale = this.handState.handScale;
      const success = this.tracker.calibrate(scale);
      this.ui.updateCalibrationResult(success, scale);
    } else {
      this.ui.updateCalibrationResult(false, 0);
    }
  }

  resetCalibration() {
    this.tracker.calibrationScale = 0.12;
    this.ui.showCalibration();
  }

  // Background change
  changeBackground(wallType) {
    this.ui.dom.wallBackground.className = ""; // clear all
    this.ui.dom.wallBackground.style.backgroundImage = "none";
    
    // Add new wall class
    this.ui.dom.wallBackground.classList.add(`${wallType}-wall`);
  }

  // Mouse / Fallback Event Handlers
  handleMouseDown(e) {
    if (this.tracker.isActive) return; // ignore mouse if tracking is active
    
    const rect = this.canvas.canvas.getBoundingClientRect();
    this.pointerX = e.clientX - rect.left;
    this.pointerY = e.clientY - rect.top;
    
    this.isMouseDown = true;
    this.canvas.pushState();
    this.coach.reset();
  }

  handleMouseMove(e) {
    const rect = this.canvas.canvas.getBoundingClientRect();
    this.pointerX = e.clientX - rect.left;
    this.pointerY = e.clientY - rect.top;
    
    if (this.mouseInCanvas && !this.tracker.isActive) {
      // Update custom cursor position
      this.ui.dom.cursorElement.style.left = `${this.pointerX}px`;
      this.ui.dom.cursorElement.style.top = `${this.pointerY}px`;
    }
  }

  handleMouseUp() {
    this.isMouseDown = false;
    this.coach.reset();
  }

  // Master update loop
  loop() {
    // 1. Gesture Mode logic
    if (this.tracker.isActive) {
      if (this.handState.detected) {
        // Map 0..1 normalized coords to canvas pixels
        const px = this.handState.x * this.canvas.width;
        const py = this.handState.y * this.canvas.height;
        
        // Update virtual cursor position
        this.ui.dom.cursorElement.style.display = "block";
        this.ui.dom.cursorElement.style.left = `${px}px`;
        this.ui.dom.cursorElement.style.top = `${py}px`;
        
        // Apply distance updates automatically
        this.ui.dom.sliderDistance.value = this.handState.distanceCm;
        this.ui.dom.distanceDisplay.innerText = `${this.handState.distanceCm}cm`;
        this.canvas.setDistance(this.handState.distanceCm);
        this.ui.updateCursorHaloScale(this.handState.distanceCm);
        
        // Check pinch lock toggle
        const canSpray = this.ui.dom.chkPinchLock.checked ? this.handState.isPinching : true;
        
        if (canSpray) {
          // Trigger pushState on transition from not spraying to spraying
          if (!this.handState.lastIsPinching) {
            this.canvas.pushState();
            this.coach.reset();
          }
          
          this.canvas.spray(px, py);
          this.processDrawingTelemetry(px, py);
          this.handState.lastIsPinching = true;
        } else {
          if (this.handState.lastIsPinching) {
            this.coach.reset();
          }
          this.handState.lastIsPinching = false;
        }
      } else {
        // Hand not detected, hide cursor
        this.ui.dom.cursorElement.style.display = "none";
        this.handState.lastIsPinching = false;
      }
    }
    // 2. Mouse/Touch Mode Logic
    else {
      if (this.isMouseDown && this.mouseInCanvas) {
        this.canvas.spray(this.pointerX, this.pointerY);
        this.processDrawingTelemetry(this.pointerX, this.pointerY);
      }
    }
    
    requestAnimationFrame(this.loop);
  }

  // Telemetry updates
  processDrawingTelemetry(x, y) {
    // Calculate if cursor is inside stencil path
    const inside = this.stencils.isPointInside(x, y);
    
    // Register stroke on checkpoints, returns updated coverage
    const radius = this.canvas.distance * 0.8; // spray dot radius approximation
    this.stencils.registerStroke(x, y, radius);
    
    // Get local paint drip risk density
    const dripRisk = this.canvas.getDripRiskAt(x, y);
    
    // Add point to coach evaluation window
    const metrics = this.coach.addStrokePoint(x, y, inside, dripRisk);
    
    // Update dashboard HUD elements
    // For stencils, accuracy is the drawing trace accuracy.
    // If no stencil is loaded, stencil accuracy defaults to 100%, so we show overall tracing coverage instead if desired, 
    // but accuracy is standard. Let's show coverage inside the stencil or trace accuracy.
    const displayScore = this.stencils.activeStencilName !== "none" ? 
      this.stencils.getCoveragePercent() : 100;
    
    this.ui.updateHUD(
      displayScore, 
      metrics.smoothness, 
      metrics.speedRating, 
      metrics.commentary, 
      dripRisk
    );
  }

  // Image exporter combining backgrounds
  exportMasterpiece() {
    const btn = this.ui.dom.btnExport;
    const originalText = btn.innerHTML;
    btn.innerHTML = `<div class="spinner" style="width:12px; height:12px; border-width:2px; display:inline-block;"></div> Exporting...`;
    btn.disabled = true;

    // Create target export canvas
    const exportCanvas = document.createElement("canvas");
    exportCanvas.width = this.canvas.width;
    exportCanvas.height = this.canvas.height;
    const ctx = exportCanvas.getContext("2d");

    const completeExport = () => {
      // Draw painting on top of background
      ctx.drawImage(this.canvas.canvas, 0, 0);

      try {
        const dataUrl = exportCanvas.toDataURL("image/png");
        const link = document.createElement("a");
        link.download = `blackbook_graffiti_${Date.now()}.png`;
        link.href = dataUrl;
        link.click();
      } catch (err) {
        console.error("Export canvas security blocks:", err);
        alert("Unable to export canvas due to cross-origin security rules on custom background.");
      }

      btn.innerHTML = originalText;
      btn.disabled = false;
    };

    // Try to draw active background pattern
    const activeThumb = this.ui.dom.canRack.closest("#app-workspace").querySelector(".bg-thumb.active");
    
    // Check if custom uploaded background is active (no thumb active)
    let isCustomBg = true;
    this.ui.dom.bgThumbs.forEach(t => { if (t.classList.contains("active")) isCustomBg = false; });

    if (isCustomBg) {
      // Try to load custom background image style
      const bgImgUrl = window.getComputedStyle(this.ui.dom.wallBackground).backgroundImage;
      if (bgImgUrl && bgImgUrl !== "none") {
        const matches = bgImgUrl.match(/url\(["']?([^"']+)["']?\)/);
        if (matches && matches[1]) {
          const img = new Image();
          img.onload = () => {
            ctx.drawImage(img, 0, 0, exportCanvas.width, exportCanvas.height);
            completeExport();
          };
          img.onerror = () => {
            this.drawPatternFallback(ctx, "brick");
            completeExport();
          };
          img.src = matches[1];
          return;
        }
      }
    }

    // Default built-in wall presets fallbacks
    const activeWall = activeThumb ? activeThumb.dataset.wall : "brick";
    this.drawPatternFallback(ctx, activeWall);
    completeExport();
  }

  // Draw procedural pattern on canvas for exports when background image cannot load
  drawPatternFallback(ctx, type) {
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;

    if (type === "brick") {
      ctx.fillStyle = "#1e0b0b";
      ctx.fillRect(0, 0, w, h);
      
      ctx.fillStyle = "#2b1111";
      // Draw procedural bricks
      const brickW = 120;
      const brickH = 60;
      const gap = 4;
      
      for (let y = 0; y < h; y += brickH + gap) {
        const offset = (y / (brickH + gap)) % 2 === 0 ? 0 : brickW / 2;
        for (let x = -brickW; x < w + brickW; x += brickW + gap) {
          ctx.fillRect(x + offset, y, brickW, brickH);
        }
      }
    } else if (type === "concrete") {
      ctx.fillStyle = "#242428";
      ctx.fillRect(0, 0, w, h);
      
      // Draw procedural concrete grain dots
      ctx.fillStyle = "rgba(0,0,0,0.15)";
      for (let i = 0; i < 2000; i++) {
        const rx = Math.random() * w;
        const ry = Math.random() * h;
        const rs = Math.random() * 2;
        ctx.beginPath();
        ctx.arc(rx, ry, rs, 0, 2*Math.PI);
        ctx.fill();
      }
    } else if (type === "subway") {
      ctx.fillStyle = "#3e4444";
      ctx.fillRect(0, 0, w, h);
      
      // Draw steel panels lines
      ctx.strokeStyle = "rgba(255,255,255,0.06)";
      ctx.lineWidth = 2;
      for (let x = 150; x < w; x += 150) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
      }
      for (let y = 100; y < h; y += 100) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      }
    } else if (type === "gallery") {
      ctx.fillStyle = "#eaeaea";
      ctx.fillRect(0, 0, w, h);
    }
  }
}

// Instantiate App on Page Load
window.addEventListener("DOMContentLoaded", () => {
  const app = new App();
  app.init();
});
