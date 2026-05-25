const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');

const dbPath = path.join(__dirname, 'tornado.db');
const dbExists = fs.existsSync(dbPath);

const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('[数据库] 连接失败:', err.message);
  } else {
    console.log('[数据库] 连接成功');
  }
});

db.serialize(() => {
  console.log('[数据库] 初始化表结构...');
  
  db.run(`CREATE TABLE IF NOT EXISTS atmospheric_params (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    wind_shear REAL NOT NULL DEFAULT 0,
    instability REAL NOT NULL DEFAULT 0,
    humidity REAL NOT NULL DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS tornado_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    params_id INTEGER,
    max_vorticity REAL DEFAULT 0,
    max_wind_speed REAL DEFAULT 0,
    funnel_length REAL DEFAULT 0,
    path_length REAL DEFAULT 0,
    path_width REAL DEFAULT 0,
    duration INTEGER DEFAULT 0,
    start_time INTEGER DEFAULT 0,
    end_time INTEGER DEFAULT 0,
    is_dissipated INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (params_id) REFERENCES atmospheric_params(id)
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS path_points (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    record_id INTEGER,
    x REAL NOT NULL,
    y REAL NOT NULL,
    wind_speed REAL DEFAULT 0,
    timestamp INTEGER NOT NULL,
    FOREIGN KEY (record_id) REFERENCES tornado_records(id)
  )`);

  console.log('[数据库] 表结构初始化完成');
});

class DatabaseService {
  static async runQuery(sql, params = []) {
    return new Promise((resolve, reject) => {
      db.run(sql, params, function(err) {
        if (err) reject(err);
        else resolve({ lastID: this.lastID, changes: this.changes });
      });
    });
  }

  static async getQuery(sql, params = []) {
    return new Promise((resolve, reject) => {
      db.get(sql, params, (err, row) => {
        if (err) reject(err);
        else resolve(row);
      });
    });
  }

  static async allQuery(sql, params = []) {
    return new Promise((resolve, reject) => {
      db.all(sql, params, (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
  }

  static async saveAtmosphericParams(windShear, instability, humidity) {
    const result = await this.runQuery(
      'INSERT INTO atmospheric_params (wind_shear, instability, humidity) VALUES (?, ?, ?)',
      [windShear, instability, humidity]
    );
    console.log(`[数据库] 保存大气参数 #${result.lastID}`);
    return result.lastID;
  }

  static async createTornadoRecord(paramsId, startTime) {
    const result = await this.runQuery(
      'INSERT INTO tornado_records (params_id, start_time) VALUES (?, ?)',
      [paramsId, startTime]
    );
    console.log(`[数据库] 创建龙卷风记录 #${result.lastID}, 开始时间: ${startTime}`);
    return result.lastID;
  }

  static async updateTornadoRecord(recordId, data) {
    const { 
      max_vorticity, max_wind_speed, funnel_length, 
      path_length, path_width, duration, end_time, is_dissipated 
    } = data;
    
    const setClauses = [];
    const params = [];
    
    if (max_vorticity !== undefined) { setClauses.push('max_vorticity = ?'); params.push(max_vorticity); }
    if (max_wind_speed !== undefined) { setClauses.push('max_wind_speed = ?'); params.push(max_wind_speed); }
    if (funnel_length !== undefined) { setClauses.push('funnel_length = ?'); params.push(funnel_length); }
    if (path_length !== undefined) { setClauses.push('path_length = ?'); params.push(path_length); }
    if (path_width !== undefined) { setClauses.push('path_width = ?'); params.push(path_width); }
    if (duration !== undefined) { setClauses.push('duration = ?'); params.push(duration); }
    if (end_time !== undefined) { setClauses.push('end_time = ?'); params.push(end_time); }
    if (is_dissipated !== undefined) { setClauses.push('is_dissipated = ?'); params.push(is_dissipated ? 1 : 0); }
    
    if (setClauses.length === 0) return false;
    
    params.push(recordId);
    await this.runQuery(
      `UPDATE tornado_records SET ${setClauses.join(', ')} WHERE id = ?`,
      params
    );
    console.log(`[数据库] 更新龙卷风记录 #${recordId}, 消散: ${is_dissipated || false}`);
    return true;
  }

  static async insertPathPoints(recordId, points) {
    if (!points || points.length === 0) return 0;
    
    return new Promise((resolve, reject) => {
      db.serialize(() => {
        const stmt = db.prepare(
          'INSERT INTO path_points (record_id, x, y, wind_speed, timestamp) VALUES (?, ?, ?, ?, ?)'
        );
        
        let inserted = 0;
        points.forEach(p => {
          stmt.run([recordId, p.x, p.y, p.windSpeed || 0, p.timestamp || 0], (err) => {
            if (!err) inserted++;
          });
        });
        
        stmt.finalize((err) => {
          if (err) reject(err);
          else {
            console.log(`[数据库] 插入 ${inserted} 个路径点到记录 #${recordId}`);
            resolve(inserted);
          }
        });
      });
    });
  }

  static async truncatePathPointsAfterTimestamp(recordId, timestamp) {
    const result = await this.runQuery(
      'DELETE FROM path_points WHERE record_id = ? AND timestamp > ?',
      [recordId, timestamp]
    );
    console.log(`[数据库] 截断路径点 #${recordId}, 删除 ${result.changes} 个点(时间 > ${timestamp})`);
    return result.changes;
  }

  static async getTornadoRecords(limit = 10) {
    return await this.allQuery(`
      SELECT r.*, a.wind_shear, a.instability, a.humidity
      FROM tornado_records r
      JOIN atmospheric_params a ON r.params_id = a.id
      ORDER BY r.created_at DESC LIMIT ?
    `, [limit]);
  }

  static async getPathPoints(recordId) {
    return await this.allQuery(
      'SELECT * FROM path_points WHERE record_id = ? ORDER BY timestamp',
      [recordId]
    );
  }
}

module.exports = { db, DatabaseService };
