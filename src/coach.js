// Interactive Coach and Precision Telemetry Module

export class Coach {
  constructor() {
    this.history = []; // Rolling buffer of stroke points: {x, y, time, inside, speed, accel}
    this.maxHistorySize = 45; // ~0.75 seconds of history at 60fps
    
    // Core telemetry scores
    this.accuracy = 100;
    this.smoothness = 100;
    this.speedRating = "Steady"; // "Too Slow", "Steady", "Too Fast", "Stationary"
    
    // Live feedback throttle
    this.lastCommentTime = 0;
    this.commentInterval = 1200; // Only update textual advice every 1.2s to prevent screen flashing
    this.currentCommentary = "Keep the can moving to prevent runs and drips!";
    
    // Rolling metrics averages
    this.averageSpeed = 0;
    this.averageAccel = 0;
  }

  // Reset rolling state (e.g. on new stroke start)
  reset() {
    this.history = [];
    this.accuracy = 100;
    this.smoothness = 100;
    this.speedRating = "Steady";
    this.averageSpeed = 0;
    this.averageAccel = 0;
  }

  // Register a new stroke point and re-compute metrics
  addStrokePoint(x, y, inside, dripRisk) {
    const time = performance.now();
    const point = { x, y, time, inside, speed: 0, accel: 0 };
    
    if (this.history.length > 0) {
      const last = this.history[this.history.length - 1];
      const dt = (time - last.time) / 1000; // in seconds
      
      if (dt > 0) {
        // Calculate velocity (pixels per second)
        const dist = Math.sqrt(Math.pow(x - last.x, 2) + Math.pow(y - last.y, 2));
        point.speed = dist / dt;
        
        // Calculate acceleration (change in speed)
        point.accel = (point.speed - last.speed) / dt;
      }
    }
    
    this.history.push(point);
    if (this.history.length > this.maxHistorySize) {
      this.history.shift();
    }
    
    // Re-evaluate metrics if we have enough points
    if (this.history.length >= 5) {
      this.calculateTelemetry(dripRisk);
    }
    
    return {
      accuracy: this.accuracy,
      smoothness: this.smoothness,
      speedRating: this.speedRating,
      commentary: this.currentCommentary
    };
  }

  // Calculate scores
  calculateTelemetry(dripRisk) {
    let insideCount = 0;
    let totalSpeed = 0;
    let speedCount = 0;
    
    // 1. Compute Accuracy (Percentage of rolling points inside stencil)
    this.history.forEach(pt => {
      if (pt.inside) insideCount++;
      if (pt.speed > 0) {
        totalSpeed += pt.speed;
        speedCount++;
      }
    });
    
    this.accuracy = Math.round((insideCount / this.history.length) * 100);
    
    // 2. Compute Speed Rating
    this.averageSpeed = speedCount > 0 ? totalSpeed / speedCount : 0;
    
    // Threshold speeds (pixels/sec)
    // 0-30: stationary / extremely slow
    // 30-250: slow
    // 250-900: steady
    // >900: too fast
    if (this.averageSpeed < 35) {
      this.speedRating = "Too Slow";
    } else if (this.averageSpeed < 180) {
      this.speedRating = "Caution"; // Moving slow, risk of drips
    } else if (this.averageSpeed < 850) {
      this.speedRating = "Steady"; // Optimal speed
    } else {
      this.speedRating = "Too Fast"; // Splatter/dusty
    }
    
    // 3. Compute Smoothness (Inverse of Acceleration Jitter)
    // High jitter (trembling hands) creates huge spikes in acceleration
    let accelSum = 0;
    let accelVariance = 0;
    let accelCount = 0;
    
    this.history.forEach(pt => {
      if (pt.accel !== 0) {
        accelSum += Math.abs(pt.accel);
        accelCount++;
      }
    });
    
    const avgAccel = accelCount > 0 ? accelSum / accelCount : 0;
    this.averageAccel = avgAccel;
    
    // Compute variance
    this.history.forEach(pt => {
      if (pt.accel !== 0) {
        accelVariance += Math.pow(Math.abs(pt.accel) - avgAccel, 2);
      }
    });
    
    const stdDevAccel = accelCount > 1 ? Math.sqrt(accelVariance / (accelCount - 1)) : 0;
    
    // Map Standard Deviation of acceleration to a 0-100 score
    // A standard shake generates acceleration fluctuations. Standardize with a factor.
    // Normalized factor: stdDev of 4000 = score 50.
    const shakeScore = Math.max(0, 100 - (stdDevAccel / 90));
    this.smoothness = Math.round(shakeScore);
    
    // 4. Update Commentary (Throttled)
    const now = performance.now();
    if (now - this.lastCommentTime > this.commentInterval) {
      this.currentCommentary = this.generateFeedbackComment(dripRisk);
      this.lastCommentTime = now;
    }
  }

  // Generate a feedback tip based on current score profile
  generateFeedbackComment(dripRisk) {
    // Priority 1: High Drip Risk (Urgent!)
    if (dripRisk > 75) {
      return "⚠️ DRIP DANGER! Paint is pooling! Move the spray can immediately to avoid runs.";
    }
    
    // Priority 2: Speed Warnings
    if (this.speedRating === "Too Slow" && this.averageSpeed > 0) {
      return "🐌 You are spraying too slow. Speed up your stroke to get a clean finish.";
    }
    if (this.speedRating === "Too Fast") {
      return "⚡ Too fast! The paint is lookin' dusty. Slow down to fill in the color properly.";
    }
    
    // Priority 3: Accuracy / Tracing warnings
    if (this.accuracy < 55) {
      return "🎯 You're spraying outside the guide. Focus on tracing the stencil lines.";
    }
    
    // Priority 4: Smoothness warnings
    if (this.smoothness < 65) {
      return "🤝 Shaky hand! Smooth out your movements. Try locking your elbow and spraying with your whole arm.";
    }
    
    // Priority 5: Good performance comments
    if (this.accuracy > 85 && this.smoothness > 80 && this.speedRating === "Steady") {
      const tips = [
        "🔥 Clean outline! Your speed and control are spot on.",
        "💎 Flawless calligraphic stroke. Keep that momentum going!",
        "🚀 Masterful flow. The muscle memory is solid.",
        "🎨 Standard pressure, steady hand. Excellent tag shape!"
      ];
      return tips[Math.floor(Math.random() * tips.length)];
    }
    
    // Default helpful comments
    return "💡 Nice flow! Remember, skinny caps require you to hold the can closer to the wall, while fat caps spray wider.";
  }
}
