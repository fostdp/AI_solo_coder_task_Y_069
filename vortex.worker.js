class VortexSimulator {
  constructor() {
    this.params = {
      windShear: 0,
      instability: 0,
      humidity: 0
    };
    
    this.state = {
      time: 0,
      vorticity: 0,
      maxVorticity: 0,
      windSpeed: 0,
      funnelLength: 0,
      mesocycloneX: 0,
      isTouchingGround: false,
      isDissipating: false,
      dissipationStartTime: 0,
      debris: [],
      pathPoints: []
    };
    
    this.running = false;
    this.vortexGrid = this.createVortexGrid();
    this.lastPathTime = 0;
    this.dissipationThreshold = 0.7;
    this.pathRecordingStopped = false;
    
    console.log('[Worker] 涡度模拟器初始化完成，初始涡度=0');
  }
  
  createVortexGrid() {
    const grid = [];
    for (let y = 0; y < 30; y++) {
      grid[y] = [];
      for (let x = 0; x < 30; x++) {
        grid[y][x] = {
          vx: 0,
          vy: 0,
          vorticity: 0,
          pressure: 1
        };
      }
    }
    return grid;
  }
  
  setParameters(params) {
    this.params = { ...this.params, ...params };
    console.log(`[Worker] 参数更新: 风切变=${this.params.windShear}, 不稳定=${this.params.instability}, 湿度=${this.params.humidity}`);
  }
  
  calculateVorticity() {
    const { windShear, instability, humidity } = this.params;
    const { time } = this.state;
    
    const windShearFactor = windShear / 100;
    const instabilityFactor = instability / 100;
    const humidityFactor = humidity / 100;
    
    if (windShearFactor < 0.05) {
      return 0;
    }
    
    const baseVorticity = windShearFactor * 0.6 + instabilityFactor * 0.3 + humidityFactor * 0.1;
    const timeGrowth = Math.min(time * 0.002, 1);
    
    return baseVorticity * timeGrowth * 100;
  }
  
  calculateWindSpeed(vorticity) {
    if (vorticity <= 0) return 0;
    return vorticity * 1.5 + 5;
  }
  
  calculateFunnelLength(vorticity) {
    const threshold = 40;
    if (vorticity < threshold) return 0;
    return Math.min((vorticity - threshold) * 2, 100);
  }
  
  updateVortexGrid() {
    const centerX = 15;
    const centerY = 10;
    const { vorticity } = this.state;
    
    for (let y = 0; y < 30; y++) {
      for (let x = 0; x < 30; x++) {
        const dx = x - centerX;
        const dy = y - centerY;
        const dist = Math.sqrt(dx * dx + dy * dy);
        
        if (dist < 15 && vorticity > 10) {
          const angle = Math.atan2(dy, dx);
          const rotationSpeed = vorticity * 0.002;
          
          this.vortexGrid[y][x].vx = Math.cos(angle + Math.PI / 2) * rotationSpeed;
          this.vortexGrid[y][x].vy = Math.sin(angle + Math.PI / 2) * rotationSpeed;
          this.vortexGrid[y][x].vorticity = vorticity * (1 - dist / 15);
          this.vortexGrid[y][x].pressure = 1 - (vorticity / 100) * 0.3 * (1 - dist / 15);
        } else {
          this.vortexGrid[y][x].vx *= 0.95;
          this.vortexGrid[y][x].vy *= 0.95;
          this.vortexGrid[y][x].vorticity *= 0.95;
        }
      }
    }
  }
  
  checkDissipation(rawVorticity) {
    const { maxVorticity, isDissipating } = this.state;
    
    if (!isDissipating && maxVorticity > 50) {
      const vorticityRatio = rawVorticity / maxVorticity;
      if (vorticityRatio < this.dissipationThreshold) {
        console.log(`[Worker] 开始消散! 当前涡度=${rawVorticity.toFixed(1)}, 最大涡度=${maxVorticity.toFixed(1)}, 比率=${(vorticityRatio * 100).toFixed(0)}%`);
        return true;
      }
    }
    
    return false;
  }
  
  recordPathPoint() {
    if (this.pathRecordingStopped) {
      return;
    }
    
    const { time, funnelLength, mesocycloneX, windSpeed, isDissipating } = this.state;
    
    if (isDissipating) {
      if (!this.pathRecordingStopped) {
        console.log(`[Worker] 检测到消散信号，停止路径记录! 时间=${time}`);
        this.pathRecordingStopped = true;
      }
      return;
    }
    
    if (funnelLength > 30 && time - this.lastPathTime >= 10) {
      this.lastPathTime = time;
      this.state.pathPoints.push({
        x: mesocycloneX + (Math.random() - 0.5) * 20,
        y: 0,
        windSpeed: windSpeed,
        timestamp: time
      });
      
      if (this.state.pathPoints.length > 200) {
        this.state.pathPoints.shift();
      }
    }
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
      const dissipationProgress = (this.state.time - this.state.dissipationStartTime) / 100;
      const decayFactor = Math.max(0, 1 - dissipationProgress);
      this.state.vorticity = rawVorticity * decayFactor;
    } else {
      this.state.vorticity = rawVorticity;
    }
    
    if (this.state.vorticity > this.state.maxVorticity) {
      this.state.maxVorticity = this.state.vorticity;
    }
    
    this.state.funnelLength = this.calculateFunnelLength(this.state.vorticity);
    this.state.isTouchingGround = this.state.funnelLength >= 95;
    
    let baseWindSpeed = this.calculateWindSpeed(this.state.vorticity);
    if (this.state.isTouchingGround) {
      baseWindSpeed *= 0.6;
    }
    this.state.windSpeed = baseWindSpeed;
    
    if (this.state.vorticity > 30 && !this.state.isDissipating) {
      let moveSpeed = 0.05;
      if (this.state.isTouchingGround) {
        moveSpeed *= 0.4;
      }
      const angle = (this.state.time * moveSpeed) % (Math.PI * 2);
      const radius = 5 + this.state.vorticity * 0.5;
      this.state.mesocycloneX = Math.cos(angle) * radius;
    }
    
    this.recordPathPoint();
    
    if (this.state.funnelLength > 50 && Math.random() < 0.3 && !this.state.isDissipating) {
      this.state.debris.push({
        x: this.state.mesocycloneX + (Math.random() - 0.5) * 40,
        y: 0,
        vx: (Math.random() - 0.5) * 5,
        vy: -Math.random() * 5 - 2,
        size: 2 + Math.random() * 4,
        life: 100
      });
    }
    
    this.state.debris = this.state.debris.filter(d => {
      d.vy += 0.1;
      d.x += d.vx;
      d.y += d.vy;
      d.life--;
      return d.life > 0 && d.y < 100;
    });
    
    this.updateVortexGrid();
  }
  
  getState() {
    return {
      time: this.state.time,
      vorticity: this.state.vorticity,
      maxVorticity: this.state.maxVorticity,
      windSpeed: this.state.windSpeed,
      funnelLength: this.state.funnelLength,
      mesocycloneX: this.state.mesocycloneX,
      isTouchingGround: this.state.isTouchingGround,
      isDissipating: this.state.isDissipating,
      dissipationStartTime: this.state.dissipationStartTime,
      debris: [...this.state.debris],
      pathPoints: [...this.state.pathPoints],
      pathRecordingStopped: this.pathRecordingStopped,
      vortexGrid: this.getVortexGridData()
    };
  }
  
  getVortexGridData() {
    const simplified = [];
    for (let y = 0; y < 30; y += 3) {
      for (let x = 0; x < 30; x += 3) {
        simplified.push({
          x, y,
          vx: this.vortexGrid[y][x].vx,
          vy: this.vortexGrid[y][x].vy,
          vorticity: this.vortexGrid[y][x].vorticity
        });
      }
    }
    return simplified;
  }
  
  start() {
    if (this.running) return;
    this.running = true;
    this.pathRecordingStopped = false;
    
    console.log('[Worker] 模拟开始，涡度初始化为0');
    
    const simulate = () => {
      if (!this.running) return;
      
      this.updatePhysics();
      
      self.postMessage({
        type: 'stateUpdate',
        data: this.getState()
      });
      
      setTimeout(simulate, 16);
    };
    
    simulate();
  }
  
  stop() {
    this.running = false;
    console.log('[Worker] 模拟停止');
  }
  
  reset() {
    this.stop();
    
    this.state = {
      time: 0,
      vorticity: 0,
      maxVorticity: 0,
      windSpeed: 0,
      funnelLength: 0,
      mesocycloneX: 0,
      isTouchingGround: false,
      isDissipating: false,
      dissipationStartTime: 0,
      debris: [],
      pathPoints: []
    };
    
    this.vortexGrid = this.createVortexGrid();
    this.lastPathTime = 0;
    this.pathRecordingStopped = false;
    
    console.log('[Worker] 模拟重置，涡度归零');
  }
}

const simulator = new VortexSimulator();

self.onmessage = (e) => {
  switch (e.data.type) {
    case 'setParameters':
      simulator.setParameters(e.data.params);
      break;
    case 'start':
      simulator.start();
      break;
    case 'stop':
      simulator.stop();
      break;
    case 'reset':
      simulator.reset();
      break;
    case 'getState':
      self.postMessage({
        type: 'stateUpdate',
        data: simulator.getState()
      });
      break;
    default:
      console.warn('[Worker] 未知消息类型:', e.data.type);
  }
};

self.onerror = (error) => {
  console.error('[Worker] 错误:', error);
};
