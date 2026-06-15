// Hand Tracking Module using MediaPipe Tasks Vision

import { HandLandmarker, FilesetResolver } from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.8/vision_bundle.mjs";

export class HandTracker {
  constructor(videoElement, overlayCanvas) {
    this.video = videoElement;
    this.overlay = overlayCanvas;
    this.ctx = overlayCanvas.getContext("2d");
    
    this.handLandmarker = null;
    this.isActive = false;
    this.isLoaded = false;
    
    // Calibration parameters
    this.calibrationScale = 0.12; // Baseline wrist-to-middle-mcp distance
    this.pinchThreshold = 0.28;   // Ratio of pinch distance to hand scale
    
    // Smoothed pointer coordinates
    this.smoothedPointer = { x: 0, y: 0 };
    this.smoothingFactor = 0.35; // Lower = smoother but more lag
    
    // Callbacks
    this.onUpdate = null; // Called on every frame with hand state
    this.onStatusChange = null; // Called when webcam/tracking status changes
    
    // Binding functions
    this.detectLoop = this.detectLoop.bind(this);
  }

  // Initialize MediaPipe HandLandmarker
  async init() {
    try {
      this.updateStatus("loading", "Loading AI Models...");
      
      const vision = await FilesetResolver.forVisionTasks(
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.8/wasm"
      );
      
      this.handLandmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
          delegate: "GPU"
        },
        runningMode: "VIDEO",
        numHands: 1
      });
      
      this.isLoaded = true;
      this.updateStatus("ready", "AI Models Ready");
      return true;
    } catch (error) {
      console.error("Failed to initialize HandLandmarker:", error);
      this.updateStatus("error", "Failed to load tracker");
      return false;
    }
  }

  // Start webcam capture
  async startCamera() {
    if (!this.isLoaded) {
      const ok = await this.init();
      if (!ok) return false;
    }
    
    try {
      const constraints = {
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: "user"
        },
        audio: false
      };
      
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      this.video.srcObject = stream;
      this.video.addEventListener("loadedmetadata", () => {
        this.video.play();
        this.overlay.width = this.video.videoWidth;
        this.overlay.height = this.video.videoHeight;
        this.isActive = true;
        this.updateStatus("camera-on", "Camera Active");
        requestAnimationFrame(this.detectLoop);
      });
      return true;
    } catch (error) {
      console.error("Webcam access denied or unavailable:", error);
      this.updateStatus("camera-error", "Camera Access Denied");
      return false;
    }
  }

  // Stop webcam
  stopCamera() {
    this.isActive = false;
    if (this.video.srcObject) {
      const tracks = this.video.srcObject.getTracks();
      tracks.forEach(track => track.stop());
      this.video.srcObject = null;
    }
    this.ctx.clearRect(0, 0, this.overlay.width, this.overlay.height);
    this.updateStatus("camera-off", "Camera Offline");
  }

  // Main processing loop
  detectLoop() {
    if (!this.isActive) return;
    
    if (this.video.readyState >= 2) {
      const startTimeMs = performance.now();
      const results = this.handLandmarker.detectForVideo(this.video, startTimeMs);
      
      this.ctx.clearRect(0, 0, this.overlay.width, this.overlay.height);
      
      let handState = {
        detected: false,
        x: 0,
        y: 0,
        isPinching: false,
        distanceCm: 30, // Default distance
        handScale: 0.12,
        landmarks: null
      };

      if (results && results.landmarks && results.landmarks.length > 0) {
        handState.detected = true;
        const landmarks = results.landmarks[0];
        handState.landmarks = landmarks;
        
        // 1. Calculate hand scale (distance from wrist [0] to middle MCP [9])
        const wrist = landmarks[0];
        const middleMCP = landmarks[9];
        const scale = this.dist2D(wrist, middleMCP);
        handState.handScale = scale;
        
        // 2. Depth / Distance estimation (larger scale = closer)
        // Map distance ratio to cm (typically 10cm to 100cm)
        const ratio = scale / this.calibrationScale;
        handState.distanceCm = Math.max(10, Math.min(100, Math.round(30 / ratio)));
        
        // 3. Pointer coordinates mapping (using index finger tip [8])
        // MediaPipe coordinates: x goes 0 (left) to 1 (right) from camera perspective.
        // Since camera is mirrored visually, index tip x=0 is visually on the right.
        // To align with mirrored visual space, we map x directly or invert it depending on video styling.
        // The video is mirrored using scaleX(-1) CSS. Thus visually, coordinates match (1 - x).
        const rawX = 1 - landmarks[8].x;
        const rawY = landmarks[8].y;
        
        // Apply exponential moving average (EMA) smoothing
        this.smoothedPointer.x = this.smoothedPointer.x + (rawX - this.smoothedPointer.x) * this.smoothingFactor;
        this.smoothedPointer.y = this.smoothedPointer.y + (rawY - this.smoothedPointer.y) * this.smoothingFactor;
        
        handState.x = this.smoothedPointer.x;
        handState.y = this.smoothedPointer.y;
        
        // 4. Pinch detection (distance between thumb tip [4] and index tip [8])
        const thumbTip = landmarks[4];
        const indexTip = landmarks[8];
        const pinchDist = this.dist2D(thumbTip, indexTip);
        const pinchRatio = pinchDist / scale;
        
        handState.isPinching = pinchRatio < this.pinchThreshold;
        
        // 5. Draw overlay skeletal lines for visual feedback
        this.drawHand(landmarks, handState.isPinching);
      }
      
      if (this.onUpdate) {
        this.onUpdate(handState);
      }
    }
    
    requestAnimationFrame(this.detectLoop);
  }

  // Draw hand skeleton on PIP overlay
  drawHand(landmarks, isPinching) {
    const ctx = this.ctx;
    const w = this.overlay.width;
    const h = this.overlay.height;
    
    // Connective lines styling
    ctx.strokeStyle = isPinching ? "#39ff14" : "#00e5ff";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    
    // Define hand skeleton connections
    const connections = [
      [0, 1], [1, 2], [2, 3], [3, 4], // Thumb
      [0, 5], [5, 6], [6, 7], [7, 8], // Index
      [5, 9], [9, 10], [10, 11], [11, 12], // Middle
      [9, 13], [13, 14], [14, 15], [15, 16], // Ring
      [13, 17], [17, 18], [18, 19], [19, 20], // Pinky
      [0, 17] // Palm bottom boundary
    ];
    
    ctx.beginPath();
    connections.forEach(([start, end]) => {
      // Mirror x visually when drawing landmarks to overlay on mirrored video
      const sx = (1 - landmarks[start].x) * w;
      const sy = landmarks[start].y * h;
      const ex = (1 - landmarks[end].x) * w;
      const ey = landmarks[end].y * h;
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
    });
    ctx.stroke();
    
    // Draw joints
    landmarks.forEach((pt, idx) => {
      ctx.beginPath();
      // Highlight thumb tip & index tip
      if (idx === 4 || idx === 8) {
        ctx.arc((1 - pt.x) * w, pt.y * h, 6, 0, 2 * Math.PI);
        ctx.fillStyle = isPinching ? "#39ff14" : "#ff007f";
      } else {
        ctx.arc((1 - pt.x) * w, pt.y * h, 4, 0, 2 * Math.PI);
        ctx.fillStyle = "#ffffff";
      }
      ctx.fill();
    });
  }

  // Calibrate hand size
  calibrate(currentScale) {
    if (currentScale && currentScale > 0.02) {
      this.calibrationScale = currentScale;
      return true;
    }
    return false;
  }

  // 2D distance calculation
  dist2D(p1, p2) {
    return Math.sqrt(Math.pow(p1.x - p2.x, 2) + Math.pow(p1.y - p2.y, 2));
  }

  // Helper for tracking diagnostics
  updateStatus(state, message) {
    if (this.onStatusChange) {
      this.onStatusChange({ state, message });
    }
  }
}
