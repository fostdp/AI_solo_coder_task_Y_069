# 🌪️ 龙卷风形成模拟全栈应用

## 项目简介

这是一个基于物理模拟的龙卷风形成可视化应用，用户可以调节大气参数，观察超级单体风暴中龙卷风的形成过程。

## 技术栈

- **前端**: HTML5 Canvas + JavaScript (ES6+)
- **后端**: Node.js + Express
- **数据库**: SQLite3
- **样式**: CSS3 + 渐变效果

## 功能特性

### 🎛️ 参数调节
- **风切变 (Wind Shear)**: 影响垂直方向风速变化，是龙卷风形成的关键因素
- **不稳定能量 (Instability)**: 影响大气对流强度
- **湿度 (Humidity)**: 影响云层形成和降水

### 📊 实时监测
- 涡度强度 (Vorticity) - 衡量空气旋转程度
- 最大风速 (m/s)
- 漏斗云延伸长度 (%)
- 模拟时间

### 🎨 可视化效果
- 超级单体风暴剖面
- 中气旋旋转动画
- 漏斗云向下延伸过程
- 地面破坏路径显示
- 空气粒子流动效果
- 风切变指示箭头
- 碎片飞溅效果

## 物理模型

### 简化涡度方程
```
涡度 = 风切变 × 0.6 + 不稳定能量 × 0.3 + 湿度 × 0.1
```

### 龙卷风形成条件
- 当涡度 > 40时，漏斗云开始形成
- 漏斗云长度随涡度增加而增长
- 当漏斗云延伸到地面时，形成完整龙卷风

## 项目结构

```
Y_069/
├── package.json          # 项目配置和依赖
├── server.js             # Express服务器和API
├── database.js           # SQLite数据库配置
├── index.html            # 前端页面
├── simulation.js         # 核心模拟逻辑和Canvas渲染
├── tornado.db            # SQLite数据库文件（运行时生成）
└── node_modules/         # 依赖包（运行npm install后生成）
```

## API接口

### 大气参数
- `POST /api/params` - 保存模拟参数
- `GET /api/params` - 获取历史参数记录

### 龙卷风记录
- `POST /api/record` - 保存模拟结果记录
- `GET /api/records` - 获取历史模拟记录

### 路径数据
- `POST /api/path` - 保存龙卷风路径点
- `GET /api/path/:id` - 获取指定记录的路径数据

## 安装运行

### 前置要求
- Node.js (v14+)
- npm 或 yarn

### 安装步骤

1. **安装依赖**
```bash
npm install
```

2. **启动服务器**
```bash
npm start
```

3. **访问应用**
打开浏览器访问: `http://localhost:3000`

### 常见问题

**Q: PowerShell 禁止运行脚本？**
```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
```

**Q: 模块未找到？**
确保已运行 `npm install` 安装所有依赖。

**Q: 数据库文件未生成？**
首次运行时会自动创建 `tornado.db` 文件。

## 使用说明

1. **设置参数**: 拖动三个滑块调整大气参数
2. **开始模拟**: 点击「开始模拟」按钮启动物理计算
3. **观察过程**: 观察中气旋形成、漏斗云向下延伸
4. **记录数据**: 模拟数据自动保存到数据库
5. **重置**: 点击「重置」可以重新开始

## 科学背景

龙卷风形成的三个必要条件：
1. **风切变**: 垂直方向风速变化产生水平涡管
2. **抬升力**: 不稳定大气使水平涡管变为垂直
3. **水汽**: 充足的湿度提供能量和可见性

## 开发说明

### 核心类结构
```javascript
class TornadoSimulation {
  - constructor()       // 初始化画布和状态
  - calculateVorticity() // 涡度计算
  - updatePhysics()     // 物理更新循环
  - draw()              // 渲染主循环
  - start()/stop()/reset() // 控制方法
}
```

### 渲染管道
1. 天空背景 → 地面 → 风暴云
2. 空气粒子 → 中气旋 → 漏斗云
3. 破坏路径 → 碎片 → UI叠加层

## 许可证

MIT License
