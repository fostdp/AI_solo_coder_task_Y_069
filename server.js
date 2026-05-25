const express = require('express');
const cors = require('cors');
const { DatabaseService } = require('./database');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.static(__dirname));

const logger = (req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    console.log(`[API] ${req.method} ${req.path} ${res.statusCode} (${duration}ms)`);
  });
  next();
};
app.use(logger);

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.post('/api/params', async (req, res) => {
  try {
    const { wind_shear = 0, instability = 0, humidity = 0 } = req.body;
    
    if (wind_shear < 0 || wind_shear > 100 ||
        instability < 0 || instability > 100 ||
        humidity < 0 || humidity > 100) {
      return res.status(400).json({ 
        error: '参数值必须在0-100范围内' 
      });
    }
    
    const id = await DatabaseService.saveAtmosphericParams(
      wind_shear, instability, humidity
    );
    
    res.json({ 
      success: true, 
      id, 
      wind_shear, 
      instability, 
      humidity 
    });
  } catch (err) {
    console.error('[API] /api/params 错误:', err.message);
    res.status(500).json({ error: '保存大气参数失败', details: err.message });
  }
});

app.get('/api/params', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 10;
    const rows = await DatabaseService.allQuery(
      'SELECT * FROM atmospheric_params ORDER BY created_at DESC LIMIT ?',
      [limit]
    );
    res.json({ success: true, data: rows, count: rows.length });
  } catch (err) {
    console.error('[API] /api/params GET 错误:', err.message);
    res.status(500).json({ error: '获取参数记录失败', details: err.message });
  }
});

app.post('/api/record/start', async (req, res) => {
  try {
    const { params_id, start_time = 0 } = req.body;
    
    if (!params_id) {
      return res.status(400).json({ error: '缺少params_id参数' });
    }
    
    const recordId = await DatabaseService.createTornadoRecord(
      params_id, 
      start_time
    );
    
    res.json({ 
      success: true, 
      record_id: recordId,
      message: '龙卷风记录已创建'
    });
  } catch (err) {
    console.error('[API] /api/record/start 错误:', err.message);
    res.status(500).json({ error: '创建龙卷风记录失败', details: err.message });
  }
});

app.post('/api/record/update', async (req, res) => {
  try {
    const { record_id, ...data } = req.body;
    
    if (!record_id) {
      return res.status(400).json({ error: '缺少record_id参数' });
    }
    
    await DatabaseService.updateTornadoRecord(record_id, data);
    
    res.json({ 
      success: true, 
      record_id,
      updated: Object.keys(data)
    });
  } catch (err) {
    console.error('[API] /api/record/update 错误:', err.message);
    res.status(500).json({ error: '更新龙卷风记录失败', details: err.message });
  }
});

app.post('/api/record/dissipate', async (req, res) => {
  try {
    const { record_id, end_time, max_vorticity, max_wind_speed, funnel_length, duration } = req.body;
    
    if (!record_id) {
      return res.status(400).json({ error: '缺少record_id参数' });
    }
    
    await DatabaseService.updateTornadoRecord(record_id, {
      max_vorticity,
      max_wind_speed,
      funnel_length,
      duration,
      end_time,
      is_dissipated: true
    });
    
    if (end_time !== undefined) {
      const deleted = await DatabaseService.truncatePathPointsAfterTimestamp(
        record_id, 
        end_time
      );
      console.log(`[消散处理] 记录 #${record_id}, 删除 ${deleted} 个过时路径点`);
    }
    
    res.json({ 
      success: true, 
      record_id,
      is_dissipated: true,
      end_time,
      message: '龙卷风消散信号已处理，路径记录已截断'
    });
  } catch (err) {
    console.error('[API] /api/record/dissipate 错误:', err.message);
    res.status(500).json({ error: '处理消散信号失败', details: err.message });
  }
});

app.post('/api/path/append', async (req, res) => {
  try {
    const { record_id, points } = req.body;
    
    if (!record_id) {
      return res.status(400).json({ error: '缺少record_id参数' });
    }
    
    if (!points || !Array.isArray(points) || points.length === 0) {
      return res.json({ success: true, inserted: 0, message: '没有路径点需要插入' });
    }
    
    const validPoints = points.filter(p => 
      p.x !== undefined && 
      p.y !== undefined && 
      p.timestamp !== undefined
    );
    
    const inserted = await DatabaseService.insertPathPoints(record_id, validPoints);
    
    res.json({ 
      success: true, 
      record_id,
      inserted,
      total: validPoints.length
    });
  } catch (err) {
    console.error('[API] /api/path/append 错误:', err.message);
    res.status(500).json({ error: '追加路径点失败', details: err.message });
  }
});

app.post('/api/path', async (req, res) => {
  try {
    const { record_id, points } = req.body;
    
    if (!record_id) {
      return res.status(400).json({ error: '缺少record_id参数' });
    }
    
    if (!points || !Array.isArray(points) || points.length === 0) {
      return res.json({ success: true, count: 0 });
    }
    
    const count = await DatabaseService.insertPathPoints(record_id, points);
    
    res.json({ success: true, count });
  } catch (err) {
    console.error('[API] /api/path 错误:', err.message);
    res.status(500).json({ error: '保存路径点失败', details: err.message });
  }
});

app.get('/api/records', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 10;
    const rows = await DatabaseService.getTornadoRecords(limit);
    
    res.json({ 
      success: true, 
      data: rows, 
      count: rows.length 
    });
  } catch (err) {
    console.error('[API] /api/records 错误:', err.message);
    res.status(500).json({ error: '获取龙卷风记录失败', details: err.message });
  }
});

app.get('/api/path/:record_id', async (req, res) => {
  try {
    const { record_id } = req.params;
    const rows = await DatabaseService.getPathPoints(record_id);
    
    res.json({ 
      success: true, 
      record_id: parseInt(record_id),
      data: rows, 
      count: rows.length 
    });
  } catch (err) {
    console.error('[API] /api/path/:id 错误:', err.message);
    res.status(500).json({ error: '获取路径点失败', details: err.message });
  }
});

app.get('/api/stats', async (req, res) => {
  try {
    const paramsCount = await DatabaseService.getQuery(
      'SELECT COUNT(*) as count FROM atmospheric_params'
    );
    const recordsCount = await DatabaseService.getQuery(
      'SELECT COUNT(*) as count FROM tornado_records'
    );
    const dissipatedCount = await DatabaseService.getQuery(
      'SELECT COUNT(*) as count FROM tornado_records WHERE is_dissipated = 1'
    );
    const pathPointsCount = await DatabaseService.getQuery(
      'SELECT COUNT(*) as count FROM path_points'
    );
    
    res.json({
      success: true,
      stats: {
        params_saved: paramsCount.count,
        tornado_records: recordsCount.count,
        dissipated_records: dissipatedCount.count,
        path_points_total: pathPointsCount.count
      }
    });
  } catch (err) {
    console.error('[API] /api/stats 错误:', err.message);
    res.status(500).json({ error: '获取统计数据失败', details: err.message });
  }
});

app.use((err, req, res, next) => {
  console.error('[服务器] 未处理的错误:', err.stack);
  res.status(500).json({ error: '服务器内部错误' });
});

app.listen(PORT, () => {
  console.log('='.repeat(50));
  console.log(`🌪️  龙卷风模拟服务器 v2.0`);
  console.log(`📡 运行地址: http://localhost:${PORT}`);
  console.log(`💾 数据库: SQLite (tornado.db)`);
  console.log('='.repeat(50));
  console.log('新增API端点:');
  console.log('  POST /api/record/start    - 创建龙卷风记录');
  console.log('  POST /api/record/update   - 更新龙卷风状态');
  console.log('  POST /api/record/dissipate - 处理消散信号(截断路径)');
  console.log('  POST /api/path/append     - 追加路径点');
  console.log('  GET  /api/stats           - 系统统计数据');
  console.log('='.repeat(50));
});
