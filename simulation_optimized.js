class TornadoSimulationOptimized {
  constructor() {
    this.canvas = document.getElementById('simCanvas');
    this.ctx = this.canvas.getContext('2d');
    this.width = this.canvas.width;
    this.height = this.canvas.height;
    
    this.params = {
      windShear: 50,
      instability: 60,
      humidity: 70
    };
    
    this.currentState = {
      time: 0,
      vorticity: 0,
      maxVorticity: 0,
      windSpeed: 0,
      funnelLength: 0,
      mesocycloneX: this.width / 2,
      isTouchingGround: false,
      isDissipating: false,
      dissipationStartTime: 0,
      pathPoints: [],
      debris: [],
      vortexGrid: [],
      pathRecordingStopped: false
    };
    
    this.worker = null;
    this.animationFrameId = null;
    this.isRunning = false;
    this.fps = 0;
    this.frameCount = 0;
    this.lastFpsUpdate = 0;
    this.currentRecordId = null;
    this.lastPathSyncTime = 0;
    this.dissipationReported = false;
    
    this.initControls();
    this.initWorker();
    this.draw();
    
    console.log('[主线程] 龙卷风模拟系统初始化完成，初始涡度=0');
  }
  
  initWorker() {
    try {
      this.worker = new Worker('vortex.worker.js');
      
      this.worker.onmessage = (e) => {
        if (e.data.type === 'stateUpdate') {
          this.updateCurrentState(e.data.data);
        }
      };
      
      this.worker.onerror = (error) => {
        console.error('[主线程] Worker错误:', error);
        this.setWorkerStatus('错误');
      };
      
      this.worker.postMessage({
        type: 'setParameters',
        params: this.params
      });
      
      this.setWorkerStatus('Web Worker');
      
    } catch (e) {
      console.warn('[主线程] Web Worker初始化失败，使用单线程模式:', e);
      this.initFallbackMode();
      this.setWorkerStatus('单线程');
    }
  }
  
  setWorkerStatus(status) {
    const element = document.getElementById('workerStatus');
    if (element) {
      element.textContent = status;
    }
  }
  
  initFallbackMode() {
    class FallbackSimulator {
      constructor() {
        this.params = { windShear: 0, instability: 0, humidity: 0 };
        this.state = {
          time: 0, vorticity: 0, maxVorticity: 0, windSpeed: 0,
          funnelLength: 0, mesocycloneX: 0, isTouchingGround: false,
          isDissipating: false, dissipationStartTime: 0, debris: [], pathPoints: [],
          pathRecordingStopped: false
        };
        this.running = false;
        this.lastPathTime = 0;
        this.dissipationThreshold = 0.7;
        this.pathRecordingStopped = false;
      }
      
      calculateVorticity() {
        const windShearFactor = this.params.windShear / 100;
        const instabilityFactor = this.params.instability / 100;
        const humidityFactor = this.params.humidity / 100;
        
        if (windShearFactor < 0.05) return 0;
        
        const baseVorticity = windShearFactor * 0.6 + instabilityFactor * 0.3 + humidityFactor * 0.1;
        const timeGrowth = Math.min(this.state.time * 0.002, 1);
        return baseVorticity * timeGrowth * 100;
      }
      
      calculateWindSpeed(v) { return v <= 0 ? 0 : v * 1.5 + 5; }
      calculateFunnelLength(v) { return v < 40 ? 0 : Math.min((v - 40) * 2, 100); }
      
      checkDissipation(rawVorticity) {
        if (!this.state.isDissipating && this.state.maxVorticity > 50) {
          return rawVorticity / this.state.maxVorticity < this.dissipationThreshold;
        }
        return false;
      }
      
      updatePhysics() {
        if (!this.running) return;
        this.state.time++;
        
        const rawVorticity = this.calculateVorticity();
        
        if (this.checkDissipation(rawVorticity)) {
          this.state.isDissipating = true;
          this.state.dissipationStartTime = this.state.time;
        }
        
        if (this.state.isDissipating) {
          const progress = (this.state.time - this.state.dissipationStartTime) / 100;
          this.state.vorticity = rawVorticity * Math.max(0, 1 - progress);
        } else {
          this.state.vorticity = rawVorticity;
        }
        
        this.state.maxVorticity = Math.max(this.state.maxVorticity, this.state.vorticity);
        this.state.funnelLength = this.calculateFunnelLength(this.state.vorticity);
        this.state.isTouchingGround = this.state.funnelLength >= 95;
        
        let baseWindSpeed = this.calculateWindSpeed(this.state.vorticity);
        this.state.windSpeed = this.state.isTouchingGround ? baseWindSpeed * 0.6 : baseWindSpeed;
        
        if (this.state.vorticity > 30 && !this.state.isDissipating) {
          let moveSpeed = 0.05 * (this.state.isTouchingGround ? 0.4 : 1);
          const angle = (this.state.time * moveSpeed) % (Math.PI * 2);
          const radius = 5 + this.state.vorticity * 0.5;
          this.state.mesocycloneX = Math.cos(angle) * radius;
        }
        
        if (this.state.isDissipating && !this.pathRecordingStopped) {
          this.pathRecordingStopped = true;
        }
        
        if (this.state.funnelLength > 30 && 
            this.state.time - this.lastPathTime >= 10 && 
            !this.state.isDissipating) {
          this.lastPathTime = this.state.time;
          this.state.pathPoints.push({
            x: this.state.mesocycloneX + (Math.random() - 0.5) * 20,
            y: 0,
            windSpeed: this.state.windSpeed,
            timestamp: this.state.time
          });
        }
      }
    }
    
    this.fallbackSimulator = new FallbackSimulator();
  }
  
  updateCurrentState(data) {
    const wasDissipating = this.currentState.isDissipating;
    
    this.currentState = {
      ...data,
      mesocycloneX: this.width / 2 + data.mesocycloneX
    };
    
    if (data.isDissipating && !wasDissipating && !this.dissipationReported) {
      console.log(`[主线程] 检测到龙卷风消散，最后路径时间=${data.dissipationStartTime}`);
      this.reportDissipation();
    }
  }
  
  initControls() {
    const windShearSlider = document.getElementById('windShear');
    const instabilitySlider = document.getElementById('instability');
    const humiditySlider = document.getElementById('humidity');
    
    windShearSlider.addEventListener('input', (e) => {
      this.params.windShear = parseInt(e.target.value);
      document.getElementById('windShearValue').textContent = this.params.windShear;
      this.sendParamsToWorker();
    });
    
    instabilitySlider.addEventListener('input', (e) => {
      this.params.instability = parseInt(e.target.value);
      document.getElementById('instabilityValue').textContent = this.params.instability;
      this.sendParamsToWorker();
    });
    
    humiditySlider.addEventListener('input', (e) => {
      this.params.humidity = parseInt(e.target.value);
      document.getElementById('humidityValue').textContent = this.params.humidity;
      this.sendParamsToWorker();
    });
    
    document.getElementById('startBtn').addEventListener('click', () => this.start());
    document.getElementById('stopBtn').addEventListener('click', () => this.stop());
    document.getElementById('resetBtn').addEventListener('click', () => this.reset());
  }
  
  sendParamsToWorker() {
    if (this.worker) {
      this.worker.postMessage({
        type: 'setParameters',
        params: this.params
      });
    } else if (this.fallbackSimulator) {
      this.fallbackSimulator.params = { ...this.params };
    }
  }
  
  async start() {
    if (this.isRunning) return;
    this.isRunning = true;
    this.dissipationReported = false;
    
    console.log('[主线程] 开始模拟');
    
    try {
      const response = await fetch('/api/params', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          wind_shear: this.params.windShear,
          instability: this.params.instability,
          humidity: this.params.humidity
        })
      });
      const paramsData = await response.json();
      
      const recordResponse = await fetch('/api/record/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          params_id: paramsData.id,
          start_time: 0
        })
      });
      const recordData = await recordResponse.json();
      this.currentRecordId = recordData.record_id;
      
      console.log(`[主线程] 后端记录已创建: record_id = ${this.currentRecordId}`);
    } catch (e) {
      console.warn('[主线程] 后端连接失败，使用本地模式:', e);
    }
    
    if (this.worker) {
      this.worker.postMessage({ type: 'start' });
    }
    
    this.animate();
  }
  
  async syncPathPoints() {
    if (!this.currentRecordId || 
        this.currentState.pathRecordingStopped) return;
    
    const newPoints = this.currentState.pathPoints.filter(p => 
      p.timestamp > this.lastPathSyncTime
    );
    
    if (newPoints.length > 0) {
      try {
        await fetch('/api/path/append', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            record_id: this.currentRecordId,
            points: newPoints
          })
        });
        this.lastPathSyncTime = Math.max(...newPoints.map(p => p.timestamp));
      } catch (e) {
        // 静默失败
      }
    }
  }
  
  async reportDissipation() {
    if (!this.currentRecordId || this.dissipationReported) return;
    this.dissipationReported = true;
    
    console.log(`[主线程] 报告消散信号到后端，截断路径记录`);
    
    try {
      await fetch('/api/record/dissipate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          record_id: this.currentRecordId,
          end_time: this.currentState.dissipationStartTime || this.currentState.time,
          max_vorticity: this.currentState.maxVorticity,
          max_wind_speed: this.currentState.windSpeed,
          funnel_length: this.currentState.funnelLength,
          duration: this.currentState.time
        })
      });
    } catch (e) {
      console.warn('[主线程] 报告消散信号失败:', e);
    }
  }
  
  async stop() {
    this.isRunning = false;
    
    if (this.worker) {
      this.worker.postMessage({ type: 'stop' });
    }
    
    if (this.animationFrameId) {
      cancelAnimationFrame(this.animationFrameId);
    }
    
    if (!this.dissipationReported === false && this.currentRecordId) {
      await this.reportDissipation();
    }
    
    console.log('[主线程] 模拟停止');
  }
  
  async reset() {
    await this.stop();
    
    if (this.worker) {
      this.worker.postMessage({ type: 'reset' });
    } else if (this.fallbackSimulator) {
      this.fallbackSimulator.state = {
        time: 0, vorticity: 0, maxVorticity: 0, windSpeed: 0,
        funnelLength: 0, mesocycloneX: 0, isTouchingGround: false,
        isDissipating: false, dissipationStartTime: 0, debris: [], pathPoints: [],
        pathRecordingStopped: false
      };
      this.fallbackSimulator.lastPathTime = 0;
      this.fallbackSimulator.pathRecordingStopped = false;
    }
    
    this.currentState = {
      time: 0, vorticity: 0, maxVorticity: 0, windSpeed: 0,
      funnelLength: 0, mesocycloneX: this.width / 2, isTouchingGround: false,
      isDissipating: false, dissipationStartTime: 0, pathPoints: [], debris: [],
      vortexGrid: [], pathRecordingStopped: false
    };
    
    this.currentRecordId = null;
    this.lastPathSyncTime = 0;
    this.dissipationReported = false;
    this.frameCount = 0;
    this.fps = 0;
    
    this.updateStatusDisplay();
    this.draw();
    
    console.log('[主线程] 模拟重置，涡度归零');
  }
  
  updateFps() {
    this.frameCount++;
    const now = performance.now();
    
    if (now - this.lastFpsUpdate >= 1000) {
      this.fps = this.frameCount;
      this.frameCount = 0;
      this.lastFpsUpdate = now;
    }
  }
  
  animate() {
    if (!this.isRunning) return;
    
    if (this.fallbackSimulator && this.fallbackSimulator.running) {
      this.fallbackSimulator.updatePhysics();
      this.updateCurrentState({
        ...this.fallbackSimulator.state,
        mesocycloneX: this.fallbackSimulator.state.mesocycloneX
      });
    }
    
    this.updateFps();
    this.updateStatusDisplay();
    this.draw();
    
    if (this.currentState.time % 60 === 0) {
      this.syncPathPoints();
    }
    
    this.animationFrameId = requestAnimationFrame(() => this.animate());
  }
  
  updateStatusDisplay() {
    const vorticityEl = document.getElementById('vorticityDisplay');
    if (vorticityEl) {
      let statusText = '';
      if (this.currentState.isDissipating) {
        statusText = ' (消散中)';
      } else if (this.currentState.isTouchingGround) {
        statusText = ' (触地)';
      }
      vorticityEl.textContent = this.currentState.vorticity.toFixed(1) + statusText;
    }
    
    const windSpeedEl = document.getElementById('windSpeedDisplay');
    if (windSpeedEl) windSpeedEl.textContent = this.currentState.windSpeed.toFixed(1);
    
    const funnelLengthEl = document.getElementById('funnelLengthDisplay');
    if (funnelLengthEl) funnelLengthEl.textContent = this.currentState.funnelLength.toFixed(0) + '%';
    
    const timeEl = document.getElementById('timeDisplay');
    if (timeEl) timeEl.textContent = (this.currentState.time / 60).toFixed(1) + 's';
    
    const fpsEl = document.getElementById('fpsDisplay');
    if (fpsEl) fpsEl.textContent = this.fps + ' FPS';
  }
  
  draw() {
    this.ctx.clearRect(0, 0, this.width, this.height);
    
    this.drawSky();
    this.drawGround();
    this.drawStormCloud();
    this.drawVortexGrid();
    this.drawMesocyclone();
    this.drawFunnelCloud();
    this.drawDamagePath();
    this.drawDebris();
    this.drawWindArrows();
  }
  
  drawSky() {
    const gradient = this.ctx.createLinearGradient(0, 0, 0, this.height);
    gradient.addColorStop(0, '#1a365d');
    gradient.addColorStop(0.3, '#3182ce');
    gradient.addColorStop(0.6, '#63b3ed');
    gradient.addColorStop(1, '#90cdf4');
    this.ctx.fillStyle = gradient;
    this.ctx.fillRect(0, 0, this.width, this.height);
  }
  
  drawGround() {
    const groundY = this.height - 50;
    const gradient = this.ctx.createLinearGradient(0, groundY, 0, this.height);
    gradient.addColorStop(0, '#2d5016');
    gradient.addColorStop(1, '#1a3409');
    this.ctx.fillStyle = gradient;
    this.ctx.fillRect(0, groundY, this.width, 50);
  }
  
  drawStormCloud() {
    const centerX = this.width / 2;
    const cloudTop = 30;
    const cloudBottom = 200;
    
    this.ctx.beginPath();
    this.ctx.moveTo(centerX - 300, cloudBottom);
    this.ctx.quadraticCurveTo(centerX - 250, cloudTop + 50, centerX - 150, cloudTop);
    this.ctx.quadraticCurveTo(centerX - 50, cloudTop - 30, centerX, cloudTop);
    this.ctx.quadraticCurveTo(centerX + 50, cloudTop - 30, centerX + 150, cloudTop);
    this.ctx.quadraticCurveTo(centerX + 250, cloudTop + 50, centerX + 300, cloudBottom);
    this.ctx.closePath();
    
    const cloudGradient = this.ctx.createLinearGradient(0, cloudTop, 0, cloudBottom);
    cloudGradient.addColorStop(0, '#4a5568');
    cloudGradient.addColorStop(0.5, '#2d3748');
    cloudGradient.addColorStop(1, '#1a202c');
    this.ctx.fillStyle = cloudGradient;
    this.ctx.fill();
  }
  
  drawVortexGrid() {
    if (!this.currentState.vortexGrid || this.currentState.vortexGrid.length === 0) return;
    
    const gridScale = 20;
    const offsetX = this.width / 2 - 15 * gridScale;
    const offsetY = 100;
    
    this.ctx.strokeStyle = 'rgba(100, 200, 255, 0.3)';
    this.ctx.lineWidth = 1;
    
    this.currentState.vortexGrid.forEach(cell => {
      if (Math.abs(cell.vx) < 0.001 && Math.abs(cell.vy) < 0.001) return;
      
      const x = offsetX + cell.x * gridScale;
      const y = offsetY + cell.y * gridScale;
      
      this.ctx.beginPath();
      this.ctx.moveTo(x, y);
      this.ctx.lineTo(x + cell.vx * 50, y + cell.vy * 50);
      this.ctx.stroke();
    });
  }
  
  drawMesocyclone() {
    const x = this.currentState.mesocycloneX;
    const y = 150;
    const vorticity = this.currentState.vorticity;
    const radius = 30 + vorticity * 0.5;
    
    this.ctx.beginPath();
    this.ctx.arc(x, y, radius, 0, Math.PI * 2);
    const gradient = this.ctx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, `rgba(100, 100, 120, ${0.3 + vorticity * 0.005})`);
    gradient.addColorStop(1, 'rgba(50, 50, 70, 0)');
    this.ctx.fillStyle = gradient;
    this.ctx.fill();
  }
  
  drawFunnelCloud() {
    const length = this.currentState.funnelLength;
    if (length <= 0) return;
    
    const topX = this.currentState.mesocycloneX;
    const topY = 180;
    const groundY = this.height - 50;
    const totalHeight = groundY - topY;
    const funnelHeight = totalHeight * (length / 100);
    const bottomY = topY + funnelHeight;
    
    const wobble = Math.sin(this.currentState.time * 0.1) * 5 * (length / 100);
    const bottomX = topX + wobble;
    
    this.ctx.beginPath();
    const topWidth = 40 + length * 0.3;
    const bottomWidth = 5 + length * 0.1;
    
    this.ctx.moveTo(topX - topWidth / 2, topY);
    
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const py = topY + funnelHeight * t;
      const width = topWidth * (1 - t) + bottomWidth * t;
      const px = topX + wobble * t - width / 2;
      this.ctx.lineTo(px, py);
    }
    
    for (let i = 10; i >= 0; i--) {
      const t = i / 10;
      const py = topY + funnelHeight * t;
      const width = topWidth * (1 - t) + bottomWidth * t;
      const px = topX + wobble * t + width / 2;
      this.ctx.lineTo(px, py);
    }
    
    this.ctx.closePath();
    
    const funnelGradient = this.ctx.createLinearGradient(topX, topY, bottomX, bottomY);
    if (this.currentState.isDissipating) {
      funnelGradient.addColorStop(0, 'rgba(100, 100, 120, 0.5)');
      funnelGradient.addColorStop(0.5, 'rgba(80, 80, 100, 0.4)');
      funnelGradient.addColorStop(1, 'rgba(60, 60, 80, 0.3)');
    } else {
      funnelGradient.addColorStop(0, '#4a5568');
      funnelGradient.addColorStop(0.5, '#2d3748');
      funnelGradient.addColorStop(1, '#1a202c');
    }
    this.ctx.fillStyle = funnelGradient;
    this.ctx.fill();
    
    if (this.currentState.isTouchingGround && !this.currentState.isDissipating) {
      this.ctx.beginPath();
      this.ctx.arc(bottomX, groundY, 20 + Math.sin(this.currentState.time * 0.2) * 5, 0, Math.PI * 2);
      const groundEffect = this.ctx.createRadialGradient(bottomX, groundY, 0, bottomX, groundY, 25);
      groundEffect.addColorStop(0, 'rgba(139, 69, 19, 0.6)');
      groundEffect.addColorStop(1, 'rgba(139, 69, 19, 0)');
      this.ctx.fillStyle = groundEffect;
      this.ctx.fill();
    }
  }
  
  drawDamagePath() {
    if (this.currentState.pathPoints.length < 2) return;
    
    const groundY = this.height - 50;
    const centerX = this.width / 2;
    
    this.ctx.beginPath();
    const firstPoint = this.currentState.pathPoints[0];
    this.ctx.moveTo(centerX + firstPoint.x, groundY);
    
    for (let i = 1; i < this.currentState.pathPoints.length; i++) {
      const point = this.currentState.pathPoints[i];
      this.ctx.lineTo(centerX + point.x, groundY);
    }
    
    this.ctx.strokeStyle = '#e17055';
    this.ctx.lineWidth = 15 + this.currentState.vorticity * 0.2;
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
    this.ctx.globalAlpha = 0.6;
    this.ctx.stroke();
    this.ctx.globalAlpha = 1;
    
    this.ctx.strokeStyle = '#d63031';
    this.ctx.lineWidth = 5;
    this.ctx.stroke();
    
    if (this.currentState.isDissipating) {
      const lastPoint = this.currentState.pathPoints[this.currentState.pathPoints.length - 1];
      this.ctx.beginPath();
      this.ctx.arc(centerX + lastPoint.x, groundY, 8, 0, Math.PI * 2);
      this.ctx.fillStyle = 'rgba(214, 48, 49, 0.8)';
      this.ctx.fill();
      this.ctx.strokeStyle = 'white';
      this.ctx.lineWidth = 2;
      this.ctx.stroke();
    }
  }
  
  drawDebris() {
    if (!this.currentState.debris) return;
    
    const centerX = this.width / 2;
    const groundY = this.height - 50;
    
    this.currentState.debris.forEach(d => {
      this.ctx.beginPath();
      this.ctx.arc(centerX + d.x, groundY - d.y, d.size, 0, Math.PI * 2);
      this.ctx.fillStyle = `rgba(139, 69, 19, ${d.life / 100})`;
      this.ctx.fill();
    });
  }
  
  drawWindArrows() {
    const windShear = this.params.windShear;
    
    this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
    this.ctx.lineWidth = 2;
    
    for (let y = 80; y < 200; y += 40) {
      const speed = windShear * 0.1 * (y / 200);
      const arrowLength = 20 + speed * 2;
      
      this.ctx.beginPath();
      this.ctx.moveTo(50, y);
      this.ctx.lineTo(50 + arrowLength, y);
      this.ctx.lineTo(50 + arrowLength - 8, y - 5);
      this.ctx.moveTo(50 + arrowLength, y);
      this.ctx.lineTo(50 + arrowLength - 8, y + 5);
      this.ctx.stroke();
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.tornadoSimulation = new TornadoSimulationOptimized();
});
