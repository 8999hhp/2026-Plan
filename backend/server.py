#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
PROJETOS 2026 — 共享状态服务
================================================================
给前端四个季度站点提供「全局共享一份」的数据存储。

读取路径（缓存旁路 / cache-aside）：
    前端 -> nginx /api/ -> 本程序 -> 先读 Redis
                                  -> 未命中则读 MySQL，回写 Redis -> 返回

写入路径（写穿 / write-through）：
    前端 -> nginx /api/ -> 本程序 -> 更新 MySQL（版本 +1）-> 刷新 Redis -> 返回

数据模型：
    单个 JSON 文档 { data: { <localStorage key>: <string value> } }
    前端把需要跨设备共享的 localStorage 键同步进来，逐键合并，
    因此两个人同时改不同的键不会互相覆盖。

运行：
    生产：由 systemd 启动，见 backend/projetos-2026.service
    本地自测：PROJ2026_DEMO=1 python3 backend/server.py --demo
             （内存存储，不连 MySQL/Redis，用来验证 API 逻辑）

环境变量：
    PROJ2026_DB_HOST / PROJ2026_DB_PORT / PROJ2026_DB_USER
    PROJ2026_DB_PASSWORD / PROJ2026_DB_NAME
    PROJ2026_REDIS_HOST / PROJ2026_REDIS_PORT / PROJ2026_REDIS_DB
    PROJ2026_CACHE_TTL   Redis 缓存秒数，默认 300
    PROJ2026_BIND        监听地址，默认 127.0.0.1（只经 nginx 对外）
    PROJ2026_PORT        监听端口，默认 8765
================================================================
"""
import json
import os
import sys
import threading
import time
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

# ---------------------------------------------------------------- 配置
DB_HOST = os.getenv('PROJ2026_DB_HOST', '127.0.0.1')
DB_PORT = int(os.getenv('PROJ2026_DB_PORT', '3306'))
DB_USER = os.getenv('PROJ2026_DB_USER', 'proj2026')
DB_PASSWORD = os.getenv('PROJ2026_DB_PASSWORD', '')
DB_NAME = os.getenv('PROJ2026_DB_NAME', 'proj2026')
REDIS_HOST = os.getenv('PROJ2026_REDIS_HOST', '127.0.0.1')
REDIS_PORT = int(os.getenv('PROJ2026_REDIS_PORT', '6379'))
REDIS_DB = int(os.getenv('PROJ2026_REDIS_DB', '0'))
CACHE_TTL = int(os.getenv('PROJ2026_CACHE_TTL', '300'))
BIND = os.getenv('PROJ2026_BIND', '127.0.0.1')
PORT = int(os.getenv('PROJ2026_PORT', '8765'))
CACHE_KEY = 'proj2026:state:v1'

# 只允许这些 localStorage 键进入云端，防止把本地技术状态同步出去
ALLOW_PREFIXES = (
    'proj2026:text:',
    'proj2026:items:',
    'proj2026:sections:',
    'proj2026:ms:',          # 扫雷棋盘与最佳成绩（v0.10.1 补齐，之前漏配导致成绩无法上云）
    'proj2026:q1:', 'proj2026:q2:', 'proj2026:q3:', 'proj2026:q4:',
)
ALLOW_EXACT = ('proj2026:qnames', 'proj2026:qnames-history')
MAX_KEY_LEN = 200
MAX_VALUE_LEN = 200_000     # 单值上限（HTML 片段一般远小于此）
MAX_BODY = 2 * 1024 * 1024  # 请求体上限 2MB
MAX_OPS = 2000


def syncable(key):
    """键是否在允许同步的白名单内。"""
    if not isinstance(key, str) or not key or len(key) > MAX_KEY_LEN:
        return False
    if key in ALLOW_EXACT:
        return True
    if key.startswith(ALLOW_PREFIXES):
        # 迁移标记等技术键不同步
        return 'sig-migrated' not in key
    return False


def now_str():
    return datetime.now(timezone.utc).isoformat(timespec='seconds')


# ---------------------------------------------------------------- 存储层
class Store:
    """MySQL 持久化 + Redis 缓存；demo 模式用内存模拟两者。"""

    def __init__(self, demo=False):
        self.demo = demo
        self.lock = threading.RLock()
        self.redis = None
        self.redis_ok = False
        self.conn = None
        self.demo_doc = {'data': {}, 'version': 0, 'updatedAt': now_str()}
        self.demo_cache = None

        if demo:
            return

        import pymysql
        import redis as redis_lib

        try:
            self.redis = redis_lib.Redis(
                host=REDIS_HOST, port=REDIS_PORT, db=REDIS_DB,
                socket_connect_timeout=2, socket_timeout=2,
                decode_responses=True)
            self.redis.ping()
            self.redis_ok = True
        except Exception as exc:
            print('[warn] Redis 不可用，将只走数据库: %s' % exc, file=sys.stderr)
            self.redis = None

        self._pymysql = pymysql
        self._init_db()

    # ---------- MySQL ----------
    def _connect(self):
        return self._pymysql.connect(
            host=DB_HOST, port=DB_PORT, user=DB_USER,
            password=DB_PASSWORD, database=DB_NAME,
            charset='utf8mb4', autocommit=False,
            connect_timeout=5, read_timeout=5, write_timeout=5)

    def _init_db(self):
        conn = self._connect()
        try:
            with conn.cursor() as cur:
                cur.execute("""
                    CREATE TABLE IF NOT EXISTS proj2026_state (
                        id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
                        payload LONGTEXT NOT NULL,
                        version INT UNSIGNED NOT NULL DEFAULT 0,
                        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
                                   ON UPDATE CURRENT_TIMESTAMP
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
                """)
                cur.execute(
                    "INSERT IGNORE INTO proj2026_state (id, payload, version) VALUES (1, %s, 0)",
                    ('{}',))
            conn.commit()
        finally:
            conn.close()

    def _db_load(self):
        conn = self._connect()
        try:
            with conn.cursor() as cur:
                cur.execute(
                    'SELECT payload, version, updated_at FROM proj2026_state WHERE id=1')
                row = cur.fetchone()
            if not row:
                return {'data': {}, 'version': 0, 'updatedAt': now_str()}
            payload, version, updated_at = row
            try:
                data = json.loads(payload or '{}')
            except (ValueError, TypeError):
                data = {}
            if not isinstance(data, dict):
                data = {}
            stamp = updated_at.isoformat(timespec='seconds') if hasattr(updated_at, 'isoformat') else str(updated_at)
            return {'data': data, 'version': int(version or 0), 'updatedAt': stamp}
        finally:
            conn.close()

    def _db_save(self, data, version):
        conn = self._connect()
        try:
            with conn.cursor() as cur:
                cur.execute(
                    'UPDATE proj2026_state SET payload=%s, version=%s WHERE id=1',
                    (json.dumps(data, ensure_ascii=False, separators=(',', ':')), version))
            conn.commit()
        finally:
            conn.close()

    # ---------- 缓存 ----------
    def _cache_get(self):
        if self.demo:
            return self.demo_cache
        if not self.redis_ok:
            return None
        try:
            raw = self.redis.get(CACHE_KEY)
            if raw:
                obj = json.loads(raw)
                if isinstance(obj, dict) and isinstance(obj.get('data'), dict):
                    return obj
        except Exception:
            pass
        return None

    def _cache_set(self, doc):
        if self.demo:
            self.demo_cache = json.loads(json.dumps(doc))
            return
        if not self.redis_ok:
            return
        try:
            self.redis.setex(CACHE_KEY, CACHE_TTL,
                             json.dumps(doc, ensure_ascii=False, separators=(',', ':')))
        except Exception:
            pass

    # ---------- 对外方法 ----------
    def load(self):
        """先查 Redis；未命中查 MySQL 并回填 Redis。返回 (doc, source)。"""
        with self.lock:
            hit = self._cache_get()
            if hit is not None:
                return hit, ('demo-cache' if self.demo else 'redis')
            if self.demo:
                doc = json.loads(json.dumps(self.demo_doc))
                self._cache_set(doc)
                return doc, 'demo-db'
            doc = self._db_load()
            self._cache_set(doc)
            return doc, 'db'

    def apply(self, ops):
        """逐键合并写入；返回 (完整文档, 变更键数)。"""
        with self.lock:
            if self.demo:
                doc = json.loads(json.dumps(self.demo_doc))
            else:
                doc = self._db_load()   # 以库为准，避免旧缓存覆盖并发写入

            data = dict(doc.get('data') or {})
            changed = 0
            for key, value in ops.items():
                if not syncable(key):
                    continue
                if value is None:
                    if key in data:
                        del data[key]
                        changed += 1
                elif isinstance(value, str):
                    if len(value) > MAX_VALUE_LEN:
                        continue
                    if data.get(key) != value:
                        data[key] = value
                        changed += 1

            if changed:
                out = {
                    'data': data,
                    'version': int(doc.get('version', 0)) + 1,
                    'updatedAt': now_str(),
                }
                if self.demo:
                    self.demo_doc = json.loads(json.dumps(out))
                else:
                    self._db_save(data, out['version'])
                self._cache_set(out)
                return out, changed

            # 没变化也刷新一次缓存，保证缓存与库一致
            self._cache_set(doc)
            return doc, 0

    def health(self):
        doc, _ = self.load()
        return {
            'ok': True,
            'service': 'proj2026-state',
            'mode': 'demo' if self.demo else 'production',
            'db': 'memory' if self.demo else 'mysql',
            'redis': 'memory' if self.demo else ('connected' if self.redis_ok else 'unavailable'),
            'version': doc.get('version', 0),
            'keys': len(doc.get('data') or {}),
            'updatedAt': doc.get('updatedAt'),
            'time': now_str(),
        }


STORE = None


# ---------------------------------------------------------------- HTTP
class Handler(BaseHTTPRequestHandler):
    server_version = 'Proj2026State/1.0'

    def log_message(self, fmt, *args):
        sys.stderr.write('[%s] %s\n' % (
            datetime.now().strftime('%Y-%m-%d %H:%M:%S'), fmt % args))

    def _headers(self, status, ctype='application/json; charset=utf-8'):
        self.send_response(status)
        self.send_header('Content-Type', ctype)
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.end_headers()

    def _send(self, status, obj):
        body = json.dumps(obj, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
        self._headers(status)
        self.wfile.write(body)

    def _path(self):
        return urlparse(self.path).path.rstrip('/') or '/'

    def do_OPTIONS(self):
        self._headers(204)

    def do_GET(self):
        path = self._path()
        try:
            if path == '/api/health':
                self._send(200, STORE.health())
            elif path == '/api/state':
                doc, source = STORE.load()
                self._send(200, {
                    'ok': True, 'version': doc.get('version', 0),
                    'data': doc.get('data') or {},
                    'updatedAt': doc.get('updatedAt'), 'source': source,
                })
            else:
                self._send(404, {'ok': False, 'error': 'not found'})
        except Exception as exc:
            self._send(500, {'ok': False, 'error': str(exc)})

    def do_POST(self):
        path = self._path()
        if path != '/api/state':
            self._send(404, {'ok': False, 'error': 'not found'})
            return
        try:
            length = int(self.headers.get('Content-Length') or '0')
        except ValueError:
            length = 0
        if length <= 0 or length > MAX_BODY:
            self._send(413, {'ok': False, 'error': 'invalid body size'})
            return
        raw = self.rfile.read(length)
        try:
            payload = json.loads(raw.decode('utf-8'))
        except (ValueError, UnicodeDecodeError):
            self._send(400, {'ok': False, 'error': 'invalid json'})
            return
        ops = payload.get('ops') if isinstance(payload, dict) else None
        if not isinstance(ops, dict) or not ops or len(ops) > MAX_OPS:
            self._send(400, {'ok': False, 'error': 'invalid ops'})
            return
        try:
            doc, changed = STORE.apply(ops)
            self._send(200, {
                'ok': True, 'changed': changed,
                'version': doc.get('version', 0),
                'updatedAt': doc.get('updatedAt'),
            })
        except Exception as exc:
            self._send(500, {'ok': False, 'error': str(exc)})


def main():
    global STORE
    demo = '--demo' in sys.argv or os.getenv('PROJ2026_DEMO') == '1'
    try:
        STORE = Store(demo=demo)
    except Exception as exc:
        print('[fatal] 存储初始化失败: %s' % exc, file=sys.stderr)
        sys.exit(1)

    httpd = ThreadingHTTPServer((BIND, PORT), Handler)
    httpd.daemon_threads = True
    print('[ok] proj2026-state listening on %s:%s mode=%s' % (
        BIND, PORT, 'demo' if demo else 'production'), flush=True)
    try:
        httpd.serve_forever(poll_interval=0.5)
    except KeyboardInterrupt:
        pass
    finally:
        httpd.server_close()


if __name__ == '__main__':
    main()
