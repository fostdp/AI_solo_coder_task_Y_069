class TornadoSimulation {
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
        
        this.simulationState = {
            running: false,
            time: 0,
            vorticity: 0,
            maxVorticity: 0,
            windSpeed: 0,
            maxWindSpeed: 0,
            funnelLength: 0,
            mesocycloneX: this.width / 2,
            mesocycloneY: 150,
            pathPoints: [],
            debris: [],
            airParticles: [],
            isTouchingGround: false,
            isDissipating: false,
            dissipationTime: 0
        };
        
        this.currentParamsId = null;
        this.initControls();
        this.initAirParticles();
        this.draw();
    }
    
    initControls() {
        const windShearSlider = document.getElementById('windShear');
        const instabilitySlider = document.getElementById('instability');
        const humiditySlider = document.getElementById('humidity');
        
        windShearSlider.addEventListener('input', (e) => {
            this.params.windShear = parseInt(e.target.value);
            document.getElementById('windShearValue').textContent = this.params.windShear;
        });
        
        instabilitySlider.addEventListener('input', (e) => {
            this.params.instability = parseInt(e.target.value);
            document.getElementById('instabilityValue').textContent = this.params.instability;
        });
        
        humiditySlider.addEventListener('input', (e) => {
            this.params.humidity = parseInt(e.target.value);
            document.getElementById('humidityValue').textContent = this.params.humidity;
        });
        
        document.getElementById('startBtn').addEventListener('click', () => this.start());
        document.getElementById('stopBtn').addEventListener('click', () => this.stop());
        document.getElementById('resetBtn').addEventListener('click', () => this.reset());
    }
    
    initAirParticles() {
        this.simulationState.airParticles = [];
        for (let i = 0; i < 100; i++) {
            this.simulationState.airParticles.push({
                x: Math.random() * this.width,
                y: Math.random() * this.height,
                vx: 0,
                vy: 0,
                type: Math.random() > 0.5 ? 'up' : 'down',
                size: 2 + Math.random() * 3
            });
        }
    }
    
    calculateVorticity() {
        const windShearFactor = this.params.windShear / 100;
        const instabilityFactor = this.params.instability / 100;
        const humidityFactor = this.params.humidity / 100;
        
        const windShearThreshold = windShearFactor < 0.05 ? 0 : windShearFactor;
        
        const baseVorticity = windShearThreshold * 0.6 + instabilityFactor * 0.3 + humidityFactor * 0.1;
        const timeGrowth = Math.min(this.simulationState.time * 0.002, 1);
        
        const vorticity = baseVorticity * timeGrowth * 100;
        
        return windShearFactor < 0.05 ? 0 : vorticity;
    }
    
    calculateWindSpeed(vorticity) {
        return vorticity * 1.5 + Math.random() * 10;
    }
    
    calculateFunnelLength(vorticity) {
        const threshold = 40;
        if (vorticity < threshold) return 0;
        return Math.min((vorticity - threshold) * 2, 100);
    }
    
    updatePhysics() {
        this.simulationState.time++;
        
        const rawVorticity = this.calculateVorticity();
        
        if (this.simulationState.maxVorticity > 50 && rawVorticity < this.simulationState.maxVorticity * 0.3) {
            this.simulationState.isDissipating = true;
            this.simulationState.dissipationTime++;
        }
        
        if (this.simulationState.isDissipating) {
            this.simulationState.vorticity = Math.max(0, rawVorticity * (1 - this.simulationState.dissipationTime * 0.01));
        } else {
            this.simulationState.vorticity = rawVorticity;
        }
        
        this.simulationState.maxVorticity = Math.max(this.simulationState.maxVorticity, this.simulationState.vorticity);
        
        this.simulationState.funnelLength = this.calculateFunnelLength(this.simulationState.vorticity);
        
        this.simulationState.isTouchingGround = this.simulationState.funnelLength >= 95;
        
        let baseWindSpeed = this.calculateWindSpeed(this.simulationState.vorticity);
        if (this.simulationState.isTouchingGround) {
            baseWindSpeed *= 0.6;
        }
        this.simulationState.windSpeed = baseWindSpeed;
        this.simulationState.maxWindSpeed = Math.max(this.simulationState.maxWindSpeed, this.simulationState.windSpeed);
        
        if (this.simulationState.vorticity > 30 && !this.simulationState.isDissipating) {
            let moveSpeed = 0.05;
            if (this.simulationState.isTouchingGround) {
                moveSpeed *= 0.4;
            }
            const angle = (this.simulationState.time * moveSpeed) % (Math.PI * 2);
            const radius = 5 + this.simulationState.vorticity * 0.5;
            this.simulationState.mesocycloneX = this.width / 2 + Math.cos(angle) * radius;
            
            if (this.simulationState.funnelLength > 30 && this.simulationState.time % 10 === 0 && !this.simulationState.isDissipating) {
                const groundY = this.height - 50;
                const pathPoint = {
                    x: this.simulationState.mesocycloneX + (Math.random() - 0.5) * 20,
                    y: groundY,
                    windSpeed: this.simulationState.windSpeed,
                    timestamp: this.simulationState.time
                };
                this.simulationState.pathPoints.push(pathPoint);
                
                if (this.simulationState.pathPoints.length > 200) {
                    this.simulationState.pathPoints.shift();
                }
            }
        }
        
        this.updateAirParticles();
        this.updateDebris();
        this.updateStatusDisplay();
    }
    
    updateAirParticles() {
        const centerX = this.simulationState.mesocycloneX;
        const centerY = this.simulationState.mesocycloneY;
        const vorticity = this.simulationState.vorticity;
        
        this.simulationState.airParticles.forEach(p => {
            const dx = p.x - centerX;
            const dy = p.y - centerY;
            const dist = Math.sqrt(dx * dx + dy * dy);
            
            if (dist < 300 && vorticity > 10) {
                const angle = Math.atan2(dy, dx);
                const rotationSpeed = vorticity * 0.02;
                const inwardPull = 0.5;
                
                p.vx += Math.cos(angle + Math.PI / 2) * rotationSpeed - dx * inwardPull * 0.01;
                p.vy += Math.sin(angle + Math.PI / 2) * rotationSpeed - dy * inwardPull * 0.01;
                
                if (p.type === 'up') {
                    p.vy -= 0.3 * (this.params.instability / 100);
                } else {
                    p.vy += 0.2;
                }
            } else {
                p.vx += (Math.random() - 0.5) * 0.5 * (this.params.windShear / 50);
                if (p.type === 'up') p.vy -= 0.1;
                else p.vy += 0.05;
            }
            
            p.vx *= 0.98;
            p.vy *= 0.98;
            
            p.x += p.vx;
            p.y += p.vy;
            
            if (p.x < 0) p.x = this.width;
            if (p.x > this.width) p.x = 0;
            if (p.y < 0) p.y = this.height * 0.3;
            if (p.y > this.height - 50) p.y = this.height * 0.3;
        });
        
        if (this.simulationState.funnelLength > 50 && Math.random() < 0.3) {
            this.simulationState.debris.push({
                x: this.simulationState.mesocycloneX + (Math.random() - 0.5) * 40,
                y: this.height - 50,
                vx: (Math.random() - 0.5) * 5,
                vy: -Math.random() * 5 - 2,
                size: 2 + Math.random() * 4,
                life: 100
            });
        }
    }
    
    updateDebris() {
        this.simulationState.debris = this.simulationState.debris.filter(d => {
            d.vy += 0.1;
            d.x += d.vx;
            d.y += d.vy;
            d.life--;
            return d.life > 0 && d.y < this.height;
        });
    }
    
    updateStatusDisplay() {
        document.getElementById('windSpeedDisplay').textContent = this.simulationState.windSpeed.toFixed(1);
        document.getElementById('funnelLengthDisplay').textContent = this.simulationState.funnelLength.toFixed(0) + '%';
        document.getElementById('timeDisplay').textContent = (this.simulationState.time / 60).toFixed(1) + 's';
        
        let statusText = '';
        if (this.simulationState.isDissipating) {
            statusText = ' <span style="color: #a0aec0;">(消散中)</span>';
        } else if (this.simulationState.isTouchingGround) {
            statusText = ' <span style="color: #f6ad55;">(触地)</span>';
        }
        document.getElementById('vorticityDisplay').innerHTML = this.simulationState.vorticity.toFixed(1) + statusText;
    }
    
    draw() {
        this.ctx.clearRect(0, 0, this.width, this.height);
        
        this.drawSky();
        this.drawGround();
        this.drawStormCloud();
        this.drawAirParticles();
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
        
        this.ctx.fillStyle = '#22543d';
        for (let i = 0; i < this.width; i += 15) {
            const height = 3 + Math.random() * 5;
            this.ctx.fillRect(i, groundY - height, 3, height);
        }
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
        
        if (this.params.humidity > 50) {
            this.ctx.strokeStyle = 'rgba(160, 174, 192, 0.3)';
            this.ctx.lineWidth = 2;
            for (let i = 0; i < 20; i++) {
                const rx = centerX - 200 + Math.random() * 400;
                const ry = 150 + Math.random() * 100;
                this.ctx.beginPath();
                this.ctx.moveTo(rx, ry);
                this.ctx.lineTo(rx + (Math.random() - 0.5) * 20, ry + 20 + Math.random() * 30);
                this.ctx.stroke();
            }
        }
    }
    
    drawAirParticles() {
        this.simulationState.airParticles.forEach(p => {
            this.ctx.beginPath();
            this.ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            
            if (p.type === 'up') {
                this.ctx.fillStyle = 'rgba(100, 180, 255, 0.6)';
            } else {
                this.ctx.fillStyle = 'rgba(100, 110, 120, 0.6)';
            }
            this.ctx.fill();
        });
    }
    
    drawMesocyclone() {
        const x = this.simulationState.mesocycloneX;
        const y = this.simulationState.mesocycloneY;
        const vorticity = this.simulationState.vorticity;
        const radius = 30 + vorticity * 0.5;
        
        if (vorticity > 5) {
            for (let i = 0; i < 8; i++) {
                const angle = (this.simulationState.time * 0.05 + i * Math.PI / 4) % (Math.PI * 2);
                const spiralRadius = radius * (0.3 + i * 0.1);
                const sx = x + Math.cos(angle) * spiralRadius;
                const sy = y + Math.sin(angle) * spiralRadius;
                
                this.ctx.beginPath();
                this.ctx.arc(sx, sy, 5, 0, Math.PI * 2);
                this.ctx.fillStyle = `rgba(200, 200, 200, ${0.3 + vorticity * 0.005})`;
                this.ctx.fill();
            }
        }
        
        this.ctx.beginPath();
        this.ctx.arc(x, y, radius, 0, Math.PI * 2);
        const gradient = this.ctx.createRadialGradient(x, y, 0, x, y, radius);
        gradient.addColorStop(0, `rgba(100, 100, 120, ${0.3 + vorticity * 0.005})`);
        gradient.addColorStop(1, 'rgba(50, 50, 70, 0)');
        this.ctx.fillStyle = gradient;
        this.ctx.fill();
    }
    
    drawFunnelCloud() {
        const length = this.simulationState.funnelLength;
        if (length <= 0) return;
        
        const topX = this.simulationState.mesocycloneX;
        const topY = this.simulationState.mesocycloneY + 30;
        const groundY = this.height - 50;
        const totalHeight = groundY - topY;
        const funnelHeight = totalHeight * (length / 100);
        const bottomY = topY + funnelHeight;
        
        const wobble = Math.sin(this.simulationState.time * 0.1) * 5 * (length / 100);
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
        if (this.simulationState.isDissipating) {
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
        
        this.ctx.strokeStyle = this.simulationState.isDissipating ? 'rgba(150, 150, 150, 0.3)' : 'rgba(0, 0, 0, 0.3)';
        this.ctx.lineWidth = 2;
        this.ctx.stroke();
        
        if (this.simulationState.isTouchingGround && !this.simulationState.isDissipating) {
            this.ctx.beginPath();
            this.ctx.arc(bottomX, groundY, 20 + Math.sin(this.simulationState.time * 0.2) * 5, 0, Math.PI * 2);
            const groundEffect = this.ctx.createRadialGradient(bottomX, groundY, 0, bottomX, groundY, 25);
            groundEffect.addColorStop(0, 'rgba(139, 69, 19, 0.6)');
            groundEffect.addColorStop(1, 'rgba(139, 69, 19, 0)');
            this.ctx.fillStyle = groundEffect;
            this.ctx.fill();
        }
        
        if (length > 60) {
            const debrisCount = Math.floor((length - 60) / 5);
            for (let i = 0; i < debrisCount; i++) {
                const t = 0.7 + Math.random() * 0.3;
                const px = topX + wobble * t + (Math.random() - 0.5) * 30;
                const py = topY + funnelHeight * t;
                
                this.ctx.beginPath();
                this.ctx.arc(px, py, 2 + Math.random() * 3, 0, Math.PI * 2);
                this.ctx.fillStyle = `rgba(139, 69, 19, ${0.5 + Math.random() * 0.3})`;
                this.ctx.fill();
            }
        }
    }
    
    drawDamagePath() {
        if (this.simulationState.pathPoints.length < 2) return;
        
        const groundY = this.height - 50;
        
        this.ctx.beginPath();
        this.ctx.moveTo(this.simulationState.pathPoints[0].x, groundY);
        
        for (let i = 1; i < this.simulationState.pathPoints.length; i++) {
            this.ctx.lineTo(this.simulationState.pathPoints[i].x, groundY);
        }
        
        this.ctx.strokeStyle = '#e17055';
        this.ctx.lineWidth = 15 + this.simulationState.vorticity * 0.2;
        this.ctx.lineCap = 'round';
        this.ctx.lineJoin = 'round';
        this.ctx.globalAlpha = 0.6;
        this.ctx.stroke();
        this.ctx.globalAlpha = 1;
        
        this.ctx.strokeStyle = '#d63031';
        this.ctx.lineWidth = 5;
        this.ctx.stroke();
    }
    
    drawDebris() {
        this.simulationState.debris.forEach(d => {
            this.ctx.beginPath();
            this.ctx.arc(d.x, d.y, d.size, 0, Math.PI * 2);
            this.ctx.fillStyle = `rgba(139, 69, 19, ${d.life / 100})`;
            this.ctx.fill();
        });
    }
    
    drawWindArrows() {
        const windShear = this.params.windShear;
        
        this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
        this.ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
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
    
    async start() {
        if (this.simulationState.running) return;
        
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
            const data = await response.json();
            this.currentParamsId = data.id;
        } catch (e) {
            console.log('无法保存参数:', e);
        }
        
        this.simulationState.running = true;
        this.animate();
    }
    
    stop() {
        this.simulationState.running = false;
        this.saveRecord();
    }
    
    async saveRecord() {
        if (!this.currentParamsId) return;
        
        try {
            const response = await fetch('/api/record', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    params_id: this.currentParamsId,
                    max_vorticity: this.simulationState.maxVorticity,
                    max_wind_speed: this.simulationState.maxWindSpeed,
                    funnel_length: this.simulationState.funnelLength,
                    path_length: this.simulationState.pathPoints.length * 0.5,
                    path_width: 15 + this.simulationState.maxVorticity * 0.2,
                    duration: this.simulationState.time / 60
                })
            });
            const data = await response.json();
            
            if (this.simulationState.pathPoints.length > 0) {
                await fetch('/api/path', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        record_id: data.id,
                        points: this.simulationState.pathPoints
                    })
                });
            }
        } catch (e) {
            console.log('无法保存记录:', e);
        }
    }
    
    reset() {
        this.simulationState = {
            running: false,
            time: 0,
            vorticity: 0,
            maxVorticity: 0,
            windSpeed: 0,
            maxWindSpeed: 0,
            funnelLength: 0,
            mesocycloneX: this.width / 2,
            mesocycloneY: 150,
            pathPoints: [],
            debris: [],
            airParticles: [],
            isTouchingGround: false,
            isDissipating: false,
            dissipationTime: 0
        };
        this.currentParamsId = null;
        this.initAirParticles();
        this.updateStatusDisplay();
        this.draw();
    }
    
    animate() {
        if (!this.simulationState.running) return;
        
        this.updatePhysics();
        this.draw();
        requestAnimationFrame(() => this.animate());
    }
}

document.addEventListener('DOMContentLoaded', () => {
    new TornadoSimulation();
});
