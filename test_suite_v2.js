class TornadoTestSuite {
    constructor() {
        this.results = [];
        this.passed = 0;
        this.failed = 0;
    }

    log(testName, condition, expected, actual) {
        const result = {
            test: testName,
            passed: condition,
            expected: expected,
            actual: actual
        };
        this.results.push(result);
        if (condition) {
            this.passed++;
            console.log(`  ✓ PASS: ${testName}`);
        } else {
            this.failed++;
            console.log(`  ✗ FAIL: ${testName}`);
            console.log(`     预期: ${expected}`);
            console.log(`     实际: ${actual}`);
        }
    }

    printSummary() {
        console.log('\n' + '='.repeat(60));
        console.log('  测试报告汇总');
        console.log('='.repeat(60));
        console.log(`  总计: ${this.results.length} 个测试`);
        console.log(`  ✓ 通过: ${this.passed}`);
        console.log(`  ✗ 失败: ${this.failed}`);
        console.log(`  成功率: ${((this.passed / this.results.length) * 100).toFixed(1)}%`);
        console.log('='.repeat(60) + '\n');
    }
}

class TornadoSimulationTest {
    constructor() {
        this.testSuite = new TornadoTestSuite();
        
        this.simulationState = {
            time: 0,
            vorticity: 0,
            maxVorticity: 0,
            windSpeed: 0,
            funnelLength: 0,
            mesocycloneX: 450,
            isTouchingGround: false,
            isDissipating: false,
            dissipationTime: 0,
            pathPoints: []
        };
        
        this.params = {
            windShear: 50,
            instability: 60,
            humidity: 70
        };
    }

    calculateVorticity(windShear, instability, humidity) {
        const windShearFactor = windShear / 100;
        const instabilityFactor = instability / 100;
        const humidityFactor = humidity / 100;
        
        const windShearThreshold = windShearFactor < 0.05 ? 0 : windShearFactor;
        const baseVorticity = windShearThreshold * 0.6 + instabilityFactor * 0.3 + humidityFactor * 0.1;
        
        return windShearFactor < 0.05 ? 0 : baseVorticity * 100;
    }

    calculateWindSpeed(vorticity) {
        return vorticity * 1.5 + 5;
    }

    test1_VerticalWindShear() {
        console.log('\n  测试 1: 垂直风切变增强时中气旋旋转速率验证');
        console.log('  ' + '-'.repeat(58));

        const testCases = [
            { windShear: 0, instability: 80, humidity: 70, desc: '无风切变' },
            { windShear: 25, instability: 80, humidity: 70, desc: '低风切变' },
            { windShear: 50, instability: 80, humidity: 70, desc: '中风切变' },
            { windShear: 75, instability: 80, humidity: 70, desc: '高风切变' },
            { windShear: 100, instability: 80, humidity: 70, desc: '极高风切变' }
        ];

        const results = testCases.map(tc => ({
            ...tc,
            vorticity: this.calculateVorticity(tc.windShear, tc.instability, tc.humidity)
        }));

        results.forEach(r => {
            console.log(`    ${r.desc.padEnd(12)} | 风切变: ${String(r.windShear).padStart(3)} | 涡度: ${r.vorticity.toFixed(2)}`);
        });

        this.testSuite.log(
            '风切变为0时涡度为0',
            results[0].vorticity === 0,
            '涡度 = 0',
            `涡度 = ${results[0].vorticity}`
        );

        const monotonicallyIncreasing = results.every((r, i) => 
            i === 0 || r.vorticity >= results[i - 1].vorticity
        );
        this.testSuite.log(
            '风切变增大时涡度单调递增',
            monotonicallyIncreasing,
            '涡度随风切变单调递增',
            results.map(r => r.vorticity.toFixed(1)).join(' → ')
        );

        const maxIncrease = results[results.length - 1].vorticity - results[0].vorticity;
        this.testSuite.log(
            '风切变从0到100时涡度显著增加',
            maxIncrease > 40,
            '涡度增量 > 40',
            `涡度增量 = ${maxIncrease.toFixed(1)}`
        );

        const midIncrease = results[2].vorticity - results[1].vorticity;
        this.testSuite.log(
            '风切变每增加25%时涡度有可测量增长',
            midIncrease > 5,
            '涡度增量 > 5 (每25%风切变)',
            `涡度增量 = ${midIncrease.toFixed(1)}`
        );
    }

    test2_InstabilityUpdraft() {
        console.log('\n  测试 2: 不稳定能量与上升气流强度关系验证');
        console.log('  ' + '-'.repeat(58));

        const testCases = [
            { windShear: 60, instability: 0, humidity: 70, desc: '无不稳定' },
            { windShear: 60, instability: 25, humidity: 70, desc: '低不稳定' },
            { windShear: 60, instability: 50, humidity: 70, desc: '中不稳定' },
            { windShear: 60, instability: 75, humidity: 70, desc: '高不稳定' },
            { windShear: 60, instability: 100, humidity: 70, desc: '极高不稳定' }
        ];

        const results = testCases.map(tc => ({
            ...tc,
            vorticity: this.calculateVorticity(tc.windShear, tc.instability, tc.humidity),
            windSpeed: this.calculateWindSpeed(this.calculateVorticity(tc.windShear, tc.instability, tc.humidity))
        }));

        results.forEach(r => {
            console.log(`    ${r.desc.padEnd(12)} | 不稳定: ${String(r.instability).padStart(3)} | 涡度: ${r.vorticity.toFixed(2).padStart(5)} | 风速: ${r.windSpeed.toFixed(1)} m/s`);
        });

        this.testSuite.log(
            '无不稳定能量时仍有基础涡度(风切变贡献)',
            results[0].vorticity > 30,
            '涡度 > 30',
            `涡度 = ${results[0].vorticity.toFixed(1)}`
        );

        const instabilityContribution = results[4].vorticity - results[0].vorticity;
        this.testSuite.log(
            '不稳定能量对涡度有显著贡献',
            instabilityContribution > 15,
            '不稳定贡献 > 15',
            `不稳定贡献 = ${instabilityContribution.toFixed(1)}`
        );

        const windSpeedCorrelation = results.every((r, i) => 
            i === 0 || r.windSpeed >= results[i - 1].windSpeed
        );
        this.testSuite.log(
            '风速与不稳定能量正相关',
            windSpeedCorrelation,
            '风速随不稳定能量增加而增加',
            results.map(r => r.windSpeed.toFixed(1)).join(' → ')
        );

        const windSpeedAtMax = results[4].windSpeed;
        this.testSuite.log(
            '高不稳定能量时风速可达强风级别',
            windSpeedAtMax > 80,
            '风速 > 80 m/s',
            `风速 = ${windSpeedAtMax.toFixed(1)} m/s`
        );
    }

    test3_GroundInteraction() {
        console.log('\n  测试 3: 龙卷风触地后路径受地形影响偏转验证');
        console.log('  ' + '-'.repeat(58));

        this.simulationState = {
            time: 0,
            vorticity: 70,
            maxVorticity: 70,
            windSpeed: 100,
            funnelLength: 0,
            mesocycloneX: 450,
            isTouchingGround: false,
            isDissipating: false,
            dissipationTime: 0,
            pathPoints: []
        };

        const airbornePositions = [];
        const groundPositions = [];

        for (let t = 0; t < 50; t++) {
            this.simulationState.time = t;
            
            if (t < 25) {
                this.simulationState.funnelLength = 50 + t * 1.8;
                this.simulationState.isTouchingGround = false;
            } else {
                this.simulationState.funnelLength = 98;
                this.simulationState.isTouchingGround = true;
            }

            let moveSpeed = 0.05;
            if (this.simulationState.isTouchingGround) {
                moveSpeed *= 0.4;
            }
            const angle = (t * moveSpeed) % (Math.PI * 2);
            const radius = 5 + this.simulationState.vorticity * 0.5;
            this.simulationState.mesocycloneX = 450 + Math.cos(angle) * radius;

            const pos = { time: t, x: this.simulationState.mesocycloneX, grounded: this.simulationState.isTouchingGround };
            
            if (!this.simulationState.isTouchingGround) {
                airbornePositions.push(pos);
            } else {
                groundPositions.push(pos);
            }
        }

        const airborneMovement = airbornePositions.slice(-10).reduce((sum, p, i, arr) => {
            if (i === 0) return 0;
            return sum + Math.abs(p.x - arr[i - 1].x);
        }, 0) / 9;

        const groundMovement = groundPositions.slice(-10).reduce((sum, p, i, arr) => {
            if (i === 0) return 0;
            return sum + Math.abs(p.x - arr[i - 1].x);
        }, 0) / 9;

        console.log(`    空中阶段(前25步)平均移动量: ${airborneMovement.toFixed(3)} 单位/步`);
        console.log(`    触地阶段(后25步)平均移动量: ${groundMovement.toFixed(3)} 单位/步`);
        console.log(`    减速比率: ${((1 - groundMovement / airborneMovement) * 100).toFixed(1)}%`);

        this.testSuite.log(
            '触地后移动量显著减少(>30%减速)',
            groundMovement < airborneMovement * 0.7,
            `移动量 < ${(airborneMovement * 0.7).toFixed(3)}`,
            `移动量 = ${groundMovement.toFixed(3)}`
        );

        this.testSuite.log(
            '地面摩擦减速幅度符合预期范围(30-70%)',
            (1 - groundMovement / airborneMovement) >= 0.3 && (1 - groundMovement / airborneMovement) <= 0.7,
            '减速幅度在30%-70%范围内',
            `减速幅度 = ${((1 - groundMovement / airborneMovement) * 100).toFixed(1)}%`
        );

        const airborneVariance = airbornePositions.slice(-10).reduce((sum, p, i, arr) => {
            if (i === 0) return 0;
            const diff = Math.abs(p.x - arr[i - 1].x);
            return sum + (diff - airborneMovement) ** 2;
        }, 0) / 9;

        const groundVariance = groundPositions.slice(-10).reduce((sum, p, i, arr) => {
            if (i === 0) return 0;
            const diff = Math.abs(p.x - arr[i - 1].x);
            return sum + (diff - groundMovement) ** 2;
        }, 0) / 9;

        this.testSuite.log(
            '触地后移动速度降低(路径更慢)',
            groundMovement < airborneMovement,
            '地面移动量 < 空中移动量',
            `地面:${groundMovement.toFixed(3)} < 空中:${airborneMovement.toFixed(3)}`
        );

        const funnelLengthAtTouchdown = this.simulationState.funnelLength;
        this.testSuite.log(
            '触地时漏斗云长度接近地面(≥95%)',
            funnelLengthAtTouchdown >= 95,
            '漏斗云长度 ≥ 95%',
            `漏斗云长度 = ${funnelLengthAtTouchdown}%`
        );
    }

    test4_PathRecordingIntegrity() {
        console.log('\n  测试 4: 后端路径记录坐标序列完整性验证');
        console.log('  ' + '-'.repeat(58));

        this.simulationState.pathPoints = [];
        this.simulationState.isDissipating = false;
        this.simulationState.funnelLength = 90;
        this.simulationState.vorticity = 60;
        this.simulationState.maxVorticity = 60;

        for (let t = 0; t < 100; t++) {
            this.simulationState.time = t;
            
            if (t < 80) {
                this.simulationState.vorticity = 60 + Math.sin(t * 0.1) * 10;
            } else {
                this.simulationState.vorticity = Math.max(5, 60 - (t - 80) * 2);
                if (this.simulationState.maxVorticity > 50 && this.simulationState.vorticity < this.simulationState.maxVorticity * 0.3) {
                    this.simulationState.isDissipating = true;
                    this.simulationState.dissipationTime++;
                }
            }

            this.simulationState.mesocycloneX = 450 + Math.sin(t * 0.05) * 40;

            if (this.simulationState.funnelLength > 30 && t % 10 === 0 && !this.simulationState.isDissipating) {
                const pathPoint = {
                    x: this.simulationState.mesocycloneX + (Math.random() - 0.5) * 20,
                    y: 550,
                    windSpeed: this.simulationState.vorticity * 1.5,
                    timestamp: t
                };
                this.simulationState.pathPoints.push(pathPoint);
            }
        }

        const pathPoints = this.simulationState.pathPoints;
        console.log(`    记录的路径点数量: ${pathPoints.length}`);
        console.log(`    消散状态触发: ${this.simulationState.isDissipating}`);
        if (pathPoints.length > 0) {
            console.log(`    时间戳范围: ${pathPoints[0]?.timestamp} → ${pathPoints[pathPoints.length - 1]?.timestamp}`);
        }

        this.testSuite.log(
            '消散机制正常触发',
            this.simulationState.isDissipating,
            'isDissipating = true',
            `isDissipating = ${this.simulationState.isDissipating}`
        );

        this.testSuite.log(
            '消散后停止记录路径',
            pathPoints[pathPoints.length - 1]?.timestamp < 80,
            '最后记录时间 < 80',
            `最后记录时间 = ${pathPoints[pathPoints.length - 1]?.timestamp}`
        );

        this.testSuite.log(
            '路径点数量正确(消散后停止)',
            pathPoints.length >= 7 && pathPoints.length <= 8,
            '7-8 个路径点',
            `${pathPoints.length} 个路径点`
        );

        const timestampsValid = pathPoints.every((p, i) => {
            if (i === 0) return p.timestamp === 0;
            return p.timestamp === pathPoints[i - 1].timestamp + 10;
        });
        this.testSuite.log(
            '时间戳序列完整且连续(每10步间隔)',
            timestampsValid,
            '时间戳间隔 = 10步',
            `时间戳序列: ${pathPoints.map(p => p.timestamp).join(', ')}`
        );

        const coordinatesValid = pathPoints.every(p => 
            p.x >= 350 && p.x <= 550 && p.y === 550
        );
        this.testSuite.log(
            '坐标值在合理范围内(X: 350-550, Y: 550)',
            coordinatesValid,
            'X ∈ [350,550], Y = 550',
            `X范围: ${Math.min(...pathPoints.map(p => p.x)).toFixed(1)} - ${Math.max(...pathPoints.map(p => p.x)).toFixed(1)}`
        );

        const windSpeedValid = pathPoints.every(p => p.windSpeed > 0);
        this.testSuite.log(
            '每个路径点都包含有效的风速数据',
            windSpeedValid,
            '风速 > 0',
            `风速范围: ${Math.min(...pathPoints.map(p => p.windSpeed)).toFixed(1)} - ${Math.max(...pathPoints.map(p => p.windSpeed)).toFixed(1)} m/s`
        );

        const monotonicTime = pathPoints.every((p, i) => 
            i === 0 || p.timestamp > pathPoints[i - 1].timestamp
        );
        this.testSuite.log(
            '时间戳严格单调递增',
            monotonicTime,
            '时间戳递增',
            `时间戳序列长度: ${pathPoints.length}`
        );

        console.log('\n    路径点坐标序列:');
        pathPoints.forEach((p, i) => {
            console.log(`      [${i}] t=${String(p.timestamp).padStart(3)} | X=${p.x.toFixed(1).padStart(6)} | 风速=${p.windSpeed.toFixed(1).padStart(5)} m/s`);
        });
    }

    test5_HumidityEffect() {
        console.log('\n  测试 5: 湿度对龙卷风形成的辅助作用');
        console.log('  ' + '-'.repeat(58));

        const testCases = [
            { windShear: 60, instability: 60, humidity: 0, desc: '极干燥' },
            { windShear: 60, instability: 60, humidity: 50, desc: '中等湿度' },
            { windShear: 60, instability: 60, humidity: 100, desc: '极高湿度' }
        ];

        const results = testCases.map(tc => ({
            ...tc,
            vorticity: this.calculateVorticity(tc.windShear, tc.instability, tc.humidity)
        }));

        results.forEach(r => {
            console.log(`    ${r.desc.padEnd(10)} | 湿度: ${String(r.humidity).padStart(3)} | 涡度: ${r.vorticity.toFixed(2)}`);
        });

        const humidityEffect = results[2].vorticity - results[0].vorticity;
        this.testSuite.log(
            '湿度对涡度有正向贡献',
            humidityEffect > 5,
            '湿度贡献 > 5',
            `湿度贡献 = ${humidityEffect.toFixed(1)}`
        );

        this.testSuite.log(
            '湿度贡献小于风切变贡献',
            humidityEffect < 30,
            '湿度贡献 < 风切变贡献',
            `湿度贡献 = ${humidityEffect.toFixed(1)} (风切变主导)`
        );
    }

    runAllTests() {
        console.log('='.repeat(60));
        console.log('  龙卷风形成模拟系统 - 综合测试套件');
        console.log('='.repeat(60));

        this.test1_VerticalWindShear();
        this.test2_InstabilityUpdraft();
        this.test3_GroundInteraction();
        this.test4_PathRecordingIntegrity();
        this.test5_HumidityEffect();

        this.testSuite.printSummary();

        return this.testSuite.failed === 0;
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { TornadoSimulationTest, TornadoTestSuite };
    
    if (require.main === module) {
        const test = new TornadoSimulationTest();
        const allPassed = test.runAllTests();
        process.exit(allPassed ? 0 : 1);
    }
} else {
    console.log('在浏览器环境中运行测试...');
    const test = new TornadoSimulationTest();
    test.runAllTests();
}
