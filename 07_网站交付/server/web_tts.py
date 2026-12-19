"""Dedicated AI TTS service for SAIG 2026 projects (Doubao Seed-TTS 2.0 + MiniMax speech-2.8-hd)."""
import base64, hashlib, json, os, re, sqlite3, socketserver, threading, urllib.request, urllib.error
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler
from pathlib import Path

DOUBAO_TTS_KEY = os.environ.pop('DOUBAO_SPEECH_KEY', '').strip()
MINIMAX_TTS_KEY = os.environ.pop('MINIMAX_API_KEY', '').strip()
TTS_DAILY_CHARS = int(os.environ.get('TTS_DAILY_CHARS', '300000') or '300000')
STATE_DIR = Path(os.environ.get('STATE_DIRECTORY', '/var/lib/saig26-tts'))
DB = STATE_DIR / 'tts-usage.db'
TTS_CACHE_DIR = STATE_DIR / 'cache'
TTS_CACHE_MAX = 2500
SOCKET = Path('/run/saig26-tts/tts.sock')
TTS_SLOTS = threading.BoundedSemaphore(12)
TTS_INFLIGHT = {}
TTS_INFLIGHT_LOCK = threading.Lock()

TTS_SECRET_RE = re.compile(
    r'sk-[a-z0-9_-]{10,}|-----BEGIN|'
    r'(?<!\d)[1-9]\d{5}(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[\dXx](?!\d)|'
    r'(?<!\d)1[3-9]\d{9}(?!\d)',
    re.I,
)

TTS_VOICES = {
    ('zh', 'default'): ('doubao', 'zh_female_vv_uranus_bigtts'),
    ('zh', 'warm'): ('doubao', 'zh_female_vv_uranus_bigtts'),
    ('zh', 'elder'): ('doubao', 'zh_male_liufei_uranus_bigtts'),
    ('zh', 'narrator'): ('doubao', 'zh_male_liufei_uranus_bigtts'),
    ('en', 'default'): ('doubao', 'en_female_dacey_uranus_bigtts'),
    ('en', 'warm'): ('doubao', 'en_female_dacey_uranus_bigtts'),
    ('en', 'elder'): ('minimax', 'English_Trustworthy_Man'),
    ('en', 'narrator'): ('minimax', 'English_Trustworthy_Man'),
}
TTS_FALLBACK = {
    'zh': ('minimax', 'Chinese (Mandarin)_Sincere_Adult'),
    'en': ('minimax', 'English_Trustworthy_Man'),
}

class Limit(Exception):
    pass

class RefuseRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None

def _clean_tts_text(raw):
    s = str(raw or '')
    s = re.sub(r'```[\s\S]*?(?:```|$)', ' ', s)
    s = re.sub(r'\[(?:SRC|G)-[^\]]+\]', '', s)
    s = re.sub(r'\[\[card:?[\w-]*\]\]', '', s)
    s = re.sub(r'\[([^\]]+)\]\([^)]*\)', r'\1', s)
    s = re.sub(r'https?://\S+', '', s)
    s = re.sub(r'^\s*[-*•]\s+', '', s, flags=re.M)
    s = re.sub(r'[*#>`_~|]', '', s)
    s = re.sub(r'\s+', ' ', s).strip()
    return s[:600]

def _tts_charge(day, chars):
    STATE_DIR.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(DB, timeout=4) as db:
        db.execute('BEGIN IMMEDIATE')
        db.execute('CREATE TABLE IF NOT EXISTS tts_daily(day TEXT PRIMARY KEY,chars INTEGER NOT NULL,calls INTEGER NOT NULL)')
        db.execute('INSERT OR IGNORE INTO tts_daily VALUES (?,0,0)', (day,))
        used, _ = db.execute('SELECT chars,calls FROM tts_daily WHERE day=?', (day,)).fetchone()
        if used + chars > TTS_DAILY_CHARS:
            raise Limit()
        db.execute('UPDATE tts_daily SET chars=chars+?,calls=calls+1 WHERE day=?', (chars, day))

def _tts_prune_cache():
    try:
        files = list(TTS_CACHE_DIR.glob('*.mp3'))
        if len(files) <= TTS_CACHE_MAX + 100:
            return
        files.sort(key=lambda p: p.stat().st_mtime)
        for p in files[:len(files) - TTS_CACHE_MAX]:
            p.unlink(missing_ok=True)
            p.with_suffix('.prov').unlink(missing_ok=True)
    except OSError:
        pass

def _stream_doubao(text, voice, rate):
    if not DOUBAO_TTS_KEY:
        raise RuntimeError('no-doubao-key')
    body = {
        'user': {'uid': 'saig26-web'},
        'req_params': {
            'text': text,
            'speaker': voice,
            'audio_params': {
                'format': 'mp3',
                'sample_rate': 24000,
                'speech_rate': max(-50, min(100, int(rate))),
            },
        },
    }
    req = urllib.request.Request(
        'https://openspeech.bytedance.com/api/v3/tts/unidirectional',
        json.dumps(body, ensure_ascii=False).encode(),
        {'Content-Type': 'application/json', 'X-Api-Key': DOUBAO_TTS_KEY, 'X-Api-Resource-Id': 'seed-tts-2.0'},
    )
    client = urllib.request.build_opener(urllib.request.ProxyHandler({}), RefuseRedirect())
    got_audio = False
    completed = False
    try:
        with client.open(req, timeout=18) as resp:
            for raw_line in resp:
                line = raw_line.decode('utf-8', errors='ignore').strip()
                if not line:
                    continue
                d = json.loads(line)
                code = d.get('code', 0)
                if code not in (0, 20000000):
                    raise RuntimeError(f'doubao-{code}')
                if code == 20000000:
                    completed = True
                b64 = d.get('data')
                if b64:
                    chunk = base64.b64decode(b64)
                    if chunk:
                        got_audio = True
                        yield chunk
    except urllib.error.HTTPError as ex:
        if ex.code == 429:
            raise Limit()
        raise RuntimeError(f'doubao-http-{ex.code}')
    if not got_audio:
        raise RuntimeError('doubao-empty')
    if not completed:
        raise RuntimeError('doubao-truncated')

def _tts_doubao(text, voice, rate):
    return b''.join(_stream_doubao(text, voice, rate))

def _stream_minimax(text, voice, lang, rate):
    if not MINIMAX_TTS_KEY:
        raise RuntimeError('no-minimax-key')
    speed = round(max(0.5, min(2.0, 1.0 + int(rate) / 100.0)), 2)
    body = {
        'model': 'speech-2.8-hd',
        'text': text,
        'stream': True,
        'stream_options': {'exclude_aggregated_audio': True},
        'language_boost': 'English' if lang == 'en' else 'Chinese',
        'voice_setting': {'voice_id': voice, 'speed': speed, 'vol': 1, 'pitch': 0},
        'audio_setting': {'sample_rate': 32000, 'format': 'mp3', 'channel': 1},
    }
    req = urllib.request.Request(
        'https://api.minimaxi.com/v1/t2a_v2',
        json.dumps(body, ensure_ascii=False).encode(),
        {'Content-Type': 'application/json', 'Authorization': 'Bearer ' + MINIMAX_TTS_KEY},
    )
    client = urllib.request.build_opener(urllib.request.ProxyHandler({}), RefuseRedirect())
    got_audio = False
    completed = False
    try:
        with client.open(req, timeout=22) as resp:
            for raw_line in resp:
                line = raw_line.decode('utf-8', errors='ignore').strip()
                if not line or line.startswith(':'):
                    continue
                if line.startswith('data:'):
                    payload = line[5:].strip()
                elif line.startswith('{'):
                    payload = line
                else:
                    continue
                if not payload:
                    continue
                if payload == '[DONE]':
                    completed = True
                    continue
                d = json.loads(payload)
                sc = (d.get('base_resp') or {}).get('status_code', 0)
                if sc:
                    raise RuntimeError(f'minimax-{sc}')
                data_obj = d.get('data') or {}
                status = data_obj.get('status')
                if status == 2:
                    completed = True
                    if got_audio:
                        break
                hex_audio = data_obj.get('audio') or ''
                if hex_audio:
                    chunk = bytes.fromhex(hex_audio)
                    if chunk:
                        got_audio = True
                        yield chunk
                if status == 2:
                    break
    except urllib.error.HTTPError as ex:
        if ex.code == 429:
            raise Limit()
        raise RuntimeError(f'minimax-http-{ex.code}')
    if not got_audio:
        raise RuntimeError('minimax-empty')
    if not completed:
        raise RuntimeError('minimax-truncated')

def _tts_minimax(text, voice, lang, rate):
    if not MINIMAX_TTS_KEY:
        raise RuntimeError('no-minimax-key')
    speed = round(max(0.5, min(2.0, 1.0 + int(rate) / 100.0)), 2)
    body = {
        'model': 'speech-2.8-hd',
        'text': text,
        'stream': False,
        'language_boost': 'English' if lang == 'en' else 'Chinese',
        'voice_setting': {'voice_id': voice, 'speed': speed, 'vol': 1, 'pitch': 0},
        'audio_setting': {'sample_rate': 32000, 'format': 'mp3', 'channel': 1},
    }
    req = urllib.request.Request(
        'https://api.minimaxi.com/v1/t2a_v2',
        json.dumps(body, ensure_ascii=False).encode(),
        {'Content-Type': 'application/json', 'Authorization': 'Bearer ' + MINIMAX_TTS_KEY},
    )
    client = urllib.request.build_opener(urllib.request.ProxyHandler({}), RefuseRedirect())
    try:
        with client.open(req, timeout=22) as resp:
            d = json.load(resp)
    except urllib.error.HTTPError as ex:
        if ex.code == 429:
            raise Limit()
        raise RuntimeError(f'minimax-http-{ex.code}')
    sc = (d.get('base_resp') or {}).get('status_code', 0)
    if sc:
        raise RuntimeError(f'minimax-{sc}')
    hex_audio = (d.get('data') or {}).get('audio') or ''
    out = bytes.fromhex(hex_audio) if hex_audio else b''
    if not out:
        raise RuntimeError('minimax-empty')
    return out

def _resolve_tts_plan(lang, role):
    plan = []
    primary = TTS_VOICES.get((lang, role)) or TTS_VOICES.get((lang, 'default')) or ('doubao', 'zh_female_vv_uranus_bigtts')
    fallback = TTS_FALLBACK.get(lang) or TTS_FALLBACK['zh']
    default_doubao = TTS_VOICES.get((lang, 'default')) or ('doubao', 'zh_female_vv_uranus_bigtts')
    for prov, voice in (primary, fallback, default_doubao):
        if prov == 'doubao' and DOUBAO_TTS_KEY and (prov, voice) not in plan:
            plan.append((prov, voice))
        if prov == 'minimax' and MINIMAX_TTS_KEY and (prov, voice) not in plan:
            plan.append((prov, voice))
    return plan

def _prepare_tts(data):
    text = _clean_tts_text(data.get('text', ''))
    if not text:
        raise ValueError('empty')
    if TTS_SECRET_RE.search(text):
        raise ValueError('privacy')
    lang = 'en' if str(data.get('lang', 'zh')).lower().startswith('en') else 'zh'
    role = str(data.get('role', 'warm') or 'warm').strip().lower()
    if role not in ('default', 'warm', 'elder', 'narrator'):
        role = 'warm'
    try:
        rate = max(-50, min(100, int(round(float(data.get('rate', 0))))))
    except (TypeError, ValueError):
        rate = 0
    plan = _resolve_tts_plan(lang, role)
    if not plan:
        raise RuntimeError('no-tts-provider')
    key_str = f'{lang}|{role}|{rate}|{text}'
    cache_hash = hashlib.sha256(key_str.encode('utf-8')).hexdigest()
    TTS_CACHE_DIR.mkdir(parents=True, exist_ok=True)
    cache_file = TTS_CACHE_DIR / f'{cache_hash}.mp3'
    meta_file = TTS_CACHE_DIR / f'{cache_hash}.prov'
    return text, lang, rate, plan, cache_hash, cache_file, meta_file

def synth_tts(data):
    text, lang, rate, plan, cache_hash, cache_file, meta_file = _prepare_tts(data)
    if cache_file.is_file() and cache_file.stat().st_size > 128:
        prov = meta_file.read_text().strip() if meta_file.is_file() else plan[0][0]
        try:
            os.utime(cache_file, None)
        except OSError:
            pass
        return cache_file.read_bytes(), prov, 'hit'
    with TTS_INFLIGHT_LOCK:
        lock = TTS_INFLIGHT.get(cache_hash)
        if lock is None:
            lock = threading.Lock()
            TTS_INFLIGHT[cache_hash] = lock
    try:
        with lock:
            if cache_file.is_file() and cache_file.stat().st_size > 128:
                prov = meta_file.read_text().strip() if meta_file.is_file() else plan[0][0]
                return cache_file.read_bytes(), prov, 'hit'
            day = datetime.now(timezone(timedelta(hours=8))).date().isoformat()
            _tts_charge(day, len(text))
            last_err = None
            for prov, voice in plan:
                try:
                    audio = _tts_doubao(text, voice, rate) if prov == 'doubao' else _tts_minimax(text, voice, lang, rate)
                    tmp = TTS_CACHE_DIR / f'{cache_hash}.{threading.get_ident()}.tmp'
                    tmp.write_bytes(audio)
                    tmp.replace(cache_file)
                    try:
                        meta_file.write_text(prov)
                    except OSError:
                        pass
                    _tts_prune_cache()
                    return audio, prov, 'miss'
                except Limit:
                    raise
                except Exception as err:
                    last_err = err
                    print('TTS', prov, type(err).__name__, str(err)[:60], flush=True)
            raise last_err or RuntimeError('tts-failed')
    finally:
        with TTS_INFLIGHT_LOCK:
            if TTS_INFLIGHT.get(cache_hash) is lock and not lock.locked():
                TTS_INFLIGHT.pop(cache_hash, None)

class Handler(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    def log_message(self, *args):
        pass
    def reply(self, code, obj):
        blob = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(blob)))
        self.end_headers()
        self.wfile.write(blob)
    def reply_audio(self, audio, provider, cache_tag):
        self.send_response(200)
        self.send_header('Content-Type', 'audio/mpeg')
        self.send_header('Content-Length', str(len(audio)))
        self.send_header('X-TTS-Provider', provider)
        self.send_header('X-TTS-Cache', cache_tag)
        self.end_headers()
        self.wfile.write(audio)
        self.wfile.flush()
    def _handle_tts_stream(self, data):
        try:
            text, lang, rate, plan, cache_hash, cache_file, meta_file = _prepare_tts(data)
        except ValueError:
            return self.reply(422, {})
        except Exception as err:
            print('TTS', 'fail', type(err).__name__, str(err)[:60], flush=True)
            return self.reply(502, {})
        if cache_file.is_file() and cache_file.stat().st_size > 128:
            prov = meta_file.read_text().strip() if meta_file.is_file() else plan[0][0]
            try:
                os.utime(cache_file, None)
            except OSError:
                pass
            try:
                return self.reply_audio(cache_file.read_bytes(), prov, 'hit')
            except (BrokenPipeError, ConnectionResetError):
                self.close_connection = True
                return
        try:
            day = datetime.now(timezone(timedelta(hours=8))).date().isoformat()
            _tts_charge(day, len(text))
        except Limit:
            return self.reply(429, {})
        last_err = None
        for prov, voice in plan:
            headers_sent = False
            collected = []
            gen = _stream_doubao(text, voice, rate) if prov == 'doubao' else _stream_minimax(text, voice, lang, rate)
            try:
                for chunk in gen:
                    if not headers_sent:
                        self.send_response(200)
                        self.send_header('Content-Type', 'audio/mpeg')
                        self.send_header('Transfer-Encoding', 'chunked')
                        self.send_header('Cache-Control', 'no-store')
                        self.send_header('X-TTS-Provider', prov)
                        self.send_header('X-TTS-Cache', 'miss')
                        self.end_headers()
                        headers_sent = True
                    self.wfile.write(f'{len(chunk):x}\r\n'.encode('ascii') + chunk + b'\r\n')
                    self.wfile.flush()
                    collected.append(chunk)
                if headers_sent:
                    self.wfile.write(b'0\r\n\r\n')
                    self.wfile.flush()
                    audio = b''.join(collected)
                    if audio:
                        tmp = TTS_CACHE_DIR / f'{cache_hash}.{threading.get_ident()}.tmp'
                        try:
                            tmp.write_bytes(audio)
                            tmp.replace(cache_file)
                            meta_file.write_text(prov)
                        except OSError:
                            try:
                                tmp.unlink(missing_ok=True)
                            except OSError:
                                pass
                        _tts_prune_cache()
                    return
            except (BrokenPipeError, ConnectionResetError):
                self.close_connection = True
                return
            except Limit:
                if headers_sent:
                    self.close_connection = True
                    return
                return self.reply(429, {})
            except Exception as err:
                last_err = err
                print('TTS', 'stream', prov, type(err).__name__, str(err)[:60], flush=True)
                if headers_sent:
                    self.close_connection = True
                    return
            finally:
                gen.close()
        print('TTS', 'fail', type(last_err).__name__ if last_err else 'RuntimeError', str(last_err or 'tts-failed')[:60], flush=True)
        self.reply(502, {})
    def do_GET(self):
        if self.path in ('/health', '/tts/health'):
            provs = []
            if DOUBAO_TTS_KEY:
                provs.append('doubao')
            if MINIMAX_TTS_KEY:
                provs.append('minimax')
            cached = len(list(TTS_CACHE_DIR.glob('*.mp3'))) if TTS_CACHE_DIR.is_dir() else 0
            return self.reply(200, {'ok': True, 'available': bool(provs), 'providers': provs, 'cache': cached})
        return self.reply(404, {})
    def do_POST(self):
        if self.path not in ('/tts', '/tts/stream'):
            return self.reply(404, {})
        try:
            n = int(self.headers.get('Content-Length', '0'))
        except ValueError:
            return self.reply(400, {})
        if not 0 < n <= 4096:
            return self.reply(413, {})
        try:
            data = json.loads(self.rfile.read(n))
        except (json.JSONDecodeError, UnicodeDecodeError, ValueError):
            return self.reply(400, {})
        if not isinstance(data, dict):
            return self.reply(400, {})
        if not (DOUBAO_TTS_KEY or MINIMAX_TTS_KEY):
            return self.reply(503, {'error': 'no-tts-provider'})
        if not TTS_SLOTS.acquire(timeout=10):
            return self.reply(429, {})
        try:
            if self.path == '/tts/stream':
                self._handle_tts_stream(data)
                return
            try:
                audio, provider, cache_tag = synth_tts(data)
            except Limit:
                self.reply(429, {})
            except ValueError:
                self.reply(422, {})
            except Exception as err:
                print('TTS', 'fail', type(err).__name__, str(err)[:60], flush=True)
                self.reply(502, {})
            else:
                self.reply_audio(audio, provider, cache_tag)
        finally:
            TTS_SLOTS.release()

class Server(socketserver.ThreadingUnixStreamServer):
    request_queue_size = 32
    daemon_threads = True
    def handle_error(self, *args):
        pass

if __name__ == '__main__':
    if not (DOUBAO_TTS_KEY or MINIMAX_TTS_KEY):
        raise SystemExit(1)
    os.umask(0o077)
    SOCKET.parent.mkdir(parents=True, exist_ok=True)
    SOCKET.unlink(missing_ok=True)
    with Server(str(SOCKET), Handler) as service:
        SOCKET.chmod(0o660)
        service.serve_forever()
