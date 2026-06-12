// UI Bindings and HUD Controller Module

export class UIManager {
  constructor() {
    this.app = null;
    
    // Cache DOM Elements
    this.dom = {
      // Headers & Status Indicators
      statusCamera: document.getElementById("status-camera"),
      statusHand: document.getElementById("status-hand"),
      statusMode: document.getElementById("status-mode"),
      
      // Control buttons
      btnCalibration: document.getElementById("btn-calibration"),
      btnTutorial: document.getElementById("btn-tutorial"),
      btnToggleCamera: document.getElementById("btn-toggle-camera"),
      btnUndo: document.getElementById("btn-undo"),
      btnRedo: document.getElementById("btn-redo"),
      btnClear: document.getElementById("btn-clear"),
      btnExport: document.getElementById("btn-export"),
      btnAddCustom: document.getElementById("btn-add-custom-can"),
      
      // Selectors & Inputs
      colorPicker: document.getElementById("color-picker-input"),
      canRack: document.getElementById("can-rack"),
      finishButtons: document.querySelectorAll(".finish-selector button"),
      capButtons: document.querySelectorAll(".cap-btn"),
      bgThumbs: document.querySelectorAll(".bg-thumb"),
      bgUpload: document.getElementById("bg-upload-input"),
      stencilDropdown: document.getElementById("stencil-dropdown"),
      stencilOpacity: document.getElementById("stencil-opacity"),
      
      // Sliders & Checkboxes
      chkDrips: document.getElementById("chk-drips"),
      chkPinchLock: document.getElementById("chk-pinch-lock"),
      sliderGravity: document.getElementById("slider-gravity"),
      sliderWind: document.getElementById("slider-wind"),
      sliderWetness: document.getElementById("slider-wetness"),
      sliderDistance: document.getElementById("slider-distance"),
      distanceDisplay: document.getElementById("distance-display"),
      
      // Modals
      modalOverlay: document.getElementById("modal-overlay"),
      modalTutorial: document.getElementById("modal-tutorial"),
      modalCalibration: document.getElementById("modal-calibration"),
      btnCloseTutorial: document.getElementById("btn-close-tutorial"),
      btnCloseCalibration: document.getElementById("btn-close-calibration"),
      btnStartGraff: document.getElementById("btn-start-graff"),
      btnResetCalibration: document.getElementById("btn-reset-calibration"),
      btnCaptureCalibration: document.getElementById("btn-capture-calibration"),
      calibrationMeter: document.getElementById("calibration-meter"),
      calibrationStatusText: document.getElementById("calibration-status-txt"),
      camSpinner: document.getElementById("cam-spinner"),
      
      // HUD items
      hudScore: document.getElementById("hud-score"),
      scoreRing: document.querySelector(".score-ring"),
      valSmoothness: document.getElementById("val-smoothness"),
      fillSmoothness: document.getElementById("fill-smoothness"),
      valSpeed: document.getElementById("val-speed"),
      fillSpeed: document.getElementById("fill-speed"),
      valDripRisk: document.getElementById("val-drip-risk"),
      fillDripRisk: document.getElementById("fill-drip-risk"),
      hudCommentary: document.getElementById("hud-commentary"),
      
      // Viewport elements
      wallBackground: document.getElementById("wall-background"),
      cursorElement: document.getElementById("spray-cursor")
    };
  }

  // Initialize and bind all event listeners
  init(appInstance) {
    this.app = appInstance;
    
    // Bind Palette Click
    this.dom.canRack.addEventListener("click", (e) => {
      const container = e.target.closest(".can-container");
      if (!container) return;
      
      // Remove active from all
      this.dom.canRack.querySelectorAll(".can-container").forEach(c => c.classList.remove("active"));
      container.classList.add("active");
      
      const color = container.dataset.color;
      this.app.canvas.setPaintColor(color);
      this.updateCursorColor(color);
    });
    
    // Mix Custom Color
    this.dom.btnAddCustom.addEventListener("click", () => {
      const color = this.dom.colorPicker.value;
      this.addCustomCan(color);
    });
    
    // Paint Finish Selection
    this.dom.finishButtons.forEach(btn => {
      btn.addEventListener("click", () => {
        this.dom.finishButtons.forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        this.app.canvas.setFinish(btn.dataset.finish);
      });
    });
    
    // Cap Selection
    this.dom.capButtons.forEach(btn => {
      btn.addEventListener("click", () => {
        this.dom.capButtons.forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        this.app.canvas.setCap(btn.dataset.cap);
        this.updateCursorHaloSize(btn.dataset.cap);
      });
    });
    
    // Canvas Background Selection
    this.dom.bgThumbs.forEach(thumb => {
      thumb.addEventListener("click", () => {
        this.dom.bgThumbs.forEach(t => t.classList.remove("active"));
        thumb.classList.add("active");
        
        const wallType = thumb.dataset.wall;
        this.app.changeBackground(wallType);
      });
    });
    
    // Custom Background Upload
    this.dom.bgUpload.addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = (event) => {
          this.dom.wallBackground.className = ""; // clear pattern classes
          this.dom.wallBackground.style.backgroundImage = `url(${event.target.result})`;
          
          // Mark uploaded button active if we want, or clear active thumbs
          this.dom.bgThumbs.forEach(t => t.classList.remove("active"));
        };
        reader.readAsDataURL(file);
      }
    });
    
    // Stencil Selection
    this.dom.stencilDropdown.addEventListener("change", () => {
      const selected = this.dom.stencilDropdown.value;
      this.app.stencils.loadStencil(selected);
      this.app.coach.reset();
      this.updateHUD(100, 100, "Steady", "Stencil loaded. Get ready to trace!", 0);
    });
    
    // Stencil Opacity
    this.dom.stencilOpacity.addEventListener("input", () => {
      this.app.stencils.setOpacity(this.dom.stencilOpacity.value / 100);
    });
    
    // Physics Sliders & Checkboxes
    this.dom.chkDrips.addEventListener("change", () => {
      this.app.canvas.dripsEnabled = this.dom.chkDrips.checked;
    });
    
    this.dom.sliderGravity.addEventListener("input", () => {
      this.app.canvas.gravity = parseFloat(this.dom.sliderGravity.value);
    });
    
    this.dom.sliderWind.addEventListener("input", () => {
      this.app.canvas.wind = parseFloat(this.dom.sliderWind.value);
    });
    
    this.dom.sliderWetness.addEventListener("input", () => {
      this.app.canvas.wetness = parseFloat(this.dom.sliderWetness.value);
    });
    
    this.dom.sliderDistance.addEventListener("input", () => {
      const val = parseInt(this.dom.sliderDistance.value);
      this.dom.distanceDisplay.innerText = `${val}cm`;
      this.app.canvas.setDistance(val);
      this.updateCursorHaloScale(val);
    });
    
    // Canvas History Actions
    this.dom.btnUndo.addEventListener("click", () => {
      const ok = this.app.canvas.undo();
      if (ok && this.app.stencils.activeStencilName !== "none") {
        this.app.stencils.resetProgress();
      }
    });
    
    this.dom.btnRedo.addEventListener("click", () => {
      this.app.canvas.redo();
    });
    
    this.dom.btnClear.addEventListener("click", () => {
      if (confirm("Are you sure you want to buff the entire wall?")) {
        this.app.canvas.clear();
        this.app.stencils.resetProgress();
        this.app.coach.reset();
        this.updateHUD(100, 100, "Steady", "Canvas cleared. Grab a fresh can!", 0);
      }
    });
    
    // Export Masterpiece
    this.dom.btnExport.addEventListener("click", () => {
      this.app.exportMasterpiece();
    });
    
    // Webcam Toggle
    this.dom.btnToggleCamera.addEventListener("click", () => {
      this.app.toggleCamera();
    });
    
    // Calibration Modal Trigger
    this.dom.btnCalibration.addEventListener("click", () => {
      this.showCalibration();
    });
    
    // Tutorial Modal Trigger
    this.dom.btnTutorial.addEventListener("click", () => {
      this.showTutorial();
    });
    
    // Close Modals
    this.dom.btnCloseTutorial.addEventListener("click", () => this.hideModals());
    this.dom.btnCloseCalibration.addEventListener("click", () => this.hideModals());
    this.dom.btnStartGraff.addEventListener("click", () => this.hideModals());
    
    // Capture Calibration
    this.dom.btnCaptureCalibration.addEventListener("click", () => {
      this.app.captureCalibration();
    });
    
    this.dom.btnResetCalibration.addEventListener("click", () => {
      this.app.resetCalibration();
    });
    
    // Show Tutorial on start
    this.showTutorial();
    
    // Setup initial cursor color
    this.updateCursorColor(this.app.canvas.activeColor);
    this.updateCursorHaloSize(this.app.canvas.activeCap);
  }

  // Dynamic creation of spray cans
  addCustomCan(hexColor) {
    // Check if color is valid
    if (!/^#[0-9A-F]{6}$/i.test(hexColor)) return;
    
    // Check if can already exists
    const existing = this.dom.canRack.querySelector(`[data-color="${hexColor}"]`);
    if (existing) {
      existing.click();
      return;
    }
    
    const can = document.createElement("div");
    can.className = "can-container active";
    can.dataset.color = hexColor;
    can.style.setProperty("--can-color", hexColor);
    
    // Get simple color label
    const label = hexColor.substring(1, 4).toUpperCase();
    
    can.innerHTML = `
      <div class="can-body"><div class="can-label">${label}</div></div>
      <span class="can-glow"></span>
    `;
    
    // De-activate current active
    this.dom.canRack.querySelectorAll(".can-container").forEach(c => c.classList.remove("active"));
    
    // Append and select
    this.dom.canRack.appendChild(can);
    this.app.canvas.setPaintColor(hexColor);
    this.updateCursorColor(hexColor);
    
    // Scroll can rack down if custom cans overflow
    this.dom.canRack.scrollTop = this.dom.canRack.scrollHeight;
  }

  // Cursor updates
  updateCursorColor(color) {
    this.dom.cursorElement.style.setProperty("--cursor-color", color);
    
    // Parse rgb values for box-shadow support
    const rgb = this.app.canvas.hexToRgb(color);
    if (rgb) {
      this.dom.cursorElement.style.setProperty("--cursor-color-rgb", `${rgb.r}, ${rgb.g}, ${rgb.b}`);
    }
  }

  updateCursorHaloSize(cap) {
    let size = 30;
    switch (cap) {
      case "skinny": size = 15; break;
      case "medium": size = 40; break;
      case "fat": size = 100; break;
      case "chisel": size = 45; break;
    }
    const distScale = this.app.canvas.distance / 30;
    this.dom.cursorElement.style.width = `${size * distScale}px`;
    this.dom.cursorElement.style.height = `${size * distScale}px`;
  }
  
  updateCursorHaloScale(distance) {
    this.updateCursorHaloSize(this.app.canvas.activeCap);
  }

  // Modal handlers
  showTutorial() {
    this.dom.modalOverlay.classList.remove("hidden");
    this.dom.modalTutorial.classList.remove("hidden");
    this.dom.modalCalibration.classList.add("hidden");
  }

  showCalibration() {
    this.dom.modalOverlay.classList.remove("hidden");
    this.dom.modalCalibration.classList.remove("hidden");
    this.dom.modalTutorial.classList.add("hidden");
    this.dom.calibrationMeter.style.width = "0%";
    this.dom.calibrationStatusText.innerText = this.app.tracker.isActive ? 
      "Hold your hand fully open in front of the camera, then click Calibrate." : 
      "Enable Webcam first to calibrate.";
  }

  hideModals() {
    this.dom.modalOverlay.classList.add("hidden");
    this.dom.modalTutorial.classList.add("hidden");
    this.dom.modalCalibration.classList.add("hidden");
  }

  updateCalibrationResult(success, currentScale) {
    if (success) {
      this.dom.calibrationMeter.style.width = "100%";
      this.dom.calibrationStatusText.innerText = `Success! Hand Scale: ${Math.round(currentScale * 1000) / 1000}`;
      setTimeout(() => this.hideModals(), 800);
    } else {
      this.dom.calibrationMeter.style.width = "20%";
      this.dom.calibrationStatusText.innerText = "Error: Hand Not Detected. Try again.";
    }
  }

  // HUD & Telemetry Screen updates
  updateHUD(accuracy, smoothness, speedRating, commentary, dripRisk) {
    // 1. Accuracy score ring
    this.dom.scoreRing.style.setProperty("--score-pct", accuracy);
    this.dom.hudScore.innerText = `${accuracy}%`;
    
    // 2. Smoothness meter
    this.dom.valSmoothness.innerText = `${smoothness}%`;
    this.dom.fillSmoothness.style.width = `${smoothness}%`;
    
    // 3. Speed Rating
    this.dom.valSpeed.innerText = speedRating;
    let speedColor = "var(--toxic-green)";
    let speedWidth = "50%";
    
    if (speedRating === "Too Slow" || speedRating === "Too Fast") {
      speedColor = "#ff3b30";
      speedWidth = speedRating === "Too Slow" ? "90%" : "20%";
    } else if (speedRating === "Caution") {
      speedColor = "var(--orange)";
      speedWidth = "75%";
    }
    this.dom.fillSpeed.style.backgroundColor = speedColor;
    this.dom.fillSpeed.style.width = speedWidth;
    
    // 4. Drip Risk / Accumulation
    this.dom.valDripRisk.innerText = `${dripRisk}%`;
    this.dom.fillDripRisk.style.width = `${dripRisk}%`;
    if (dripRisk > 60) {
      this.dom.fillDripRisk.classList.add("warning");
    } else {
      this.dom.fillDripRisk.classList.remove("warning");
    }
    
    // 5. Commentary text
    this.dom.hudCommentary.innerText = commentary;
  }

  // Status updates
  updateTrackingStatus(cameraActive, handDetected, modeText) {
    // Camera Indicator
    if (cameraActive) {
      this.dom.statusCamera.classList.add("active");
      this.dom.statusCamera.querySelector(".indicator-text").innerText = "Webcam: Active";
      this.dom.btnToggleCamera.innerText = "Disable Camera";
    } else {
      this.dom.statusCamera.classList.remove("active");
      this.dom.statusCamera.querySelector(".indicator-text").innerText = "Webcam: Offline";
      this.dom.btnToggleCamera.innerText = "Enable Camera";
    }
    
    // Hand Indicator
    if (cameraActive && handDetected) {
      this.dom.statusHand.classList.add("active");
      this.dom.statusHand.querySelector(".indicator-text").innerText = "Hand: Tracked";
    } else {
      this.dom.statusHand.classList.remove("active");
      this.dom.statusHand.querySelector(".indicator-text").innerText = "Hand: Not Detected";
    }
    
    // Input Mode Indicator
    this.dom.statusMode.querySelector(".indicator-text").innerText = modeText;
  }

  // Loader Spinner spinner helper
  showCameraSpinner(show) {
    if (show) {
      this.dom.camSpinner.style.display = "flex";
    } else {
      this.dom.camSpinner.style.display = "none";
    }
  }
}
