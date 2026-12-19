"""Shared checksum for a website revision (metadata + relative paths + file bytes)."""
from hashlib import sha256
import json
import unicodedata,re

SUITE_RE=re.compile(r'T0[1-5]')
T01_SUITE_FILE_RE=re.compile(
    r'(?:suite\.json|package\.json|[a-zA-Z0-9_-]+\.(?:mjs|js|cjs)|'
    r'(?:public|lib|vision|src|assets)/[\w./-]+\.(?:css|js|mjs|cjs|html|json|svg|png|woff2|ico)|'
    r'samples/[\w./-]+\.(?:png|svg|json)|data/[\w./-]+\.json)'
)

def digest(files):
    h=sha256()
    for key,p in sorted(files.items()):
        h.update(key.encode('utf8')+b'\0'+sha256(p.read_bytes()).digest())
    return h.hexdigest()

def version(folder):
    files={}
    if folder.is_symlink() or not (folder/'app').is_dir():
        raise ValueError('缺少网站目录')
    for p in folder.rglob('*'):
        key=unicodedata.normalize('NFC',p.relative_to(folder).as_posix())
        if (p.is_symlink() or any(s.startswith('.') for s in p.parts[len(folder.parts):])
                or '\\' in key or not (key=='info.json' or key=='app' or key.startswith('app/'))):
            raise ValueError('非法网站路径 '+key)
        if p.is_dir():continue
        if not p.is_file() or key in files:raise ValueError('异常文件 '+key)
        files[key]=p
    if 'info.json' not in files:raise ValueError('缺少网站信息')
    return digest(files)

def verify(folder,i,v):
    if version(folder)!=v:raise ValueError('网站内容校验失败 #'+i)
    info=json.loads((folder/'info.json').read_text())
    if SUITE_RE.fullmatch(i):
        if (info.get('suite')!=i or info.get('mode')!='node'
                or not str(info.get('name','')).startswith(i+'-')
                or not (folder/'app'/'server.mjs').is_file()
                or not (folder/'app'/'public'/'index.html').is_file()):
            raise ValueError('整合体入口或元数据错误 '+i)
        if i=='T01':
            if info.get('syntheticOnly') is not True:
                raise ValueError('T01 整合体仅接受合成样例版')
            for f in (folder/'app').rglob('*'):
                rel=f.relative_to(folder/'app').as_posix()
                if f.is_file() and not T01_SUITE_FILE_RE.fullmatch(rel):
                    raise ValueError('T01 整合体文件类型受限 '+rel)
        return info
    entry={'node':'server.mjs','python':'启动智能版.command','static':'index.html'}[info['mode']]
    if not info['name'].startswith(i+'-') or not (folder/'app'/entry).is_file():
        raise ValueError('题号或入口错误 #'+i)
    if int(i)<=10:
        if info.get('syntheticOnly') is not True or info['name']!=i+'-demo' or info['mode']!='node' or info['shots']:
            raise ValueError('仅接受公开模拟版')
        for f in (folder/'app').rglob('*'):
            rel=f.relative_to(folder/'app').as_posix()
            if f.is_file() and not re.fullmatch(r'(?:[a-zA-Z0-9_-]+\.mjs|(?:public|lib|vision)/[\w./-]+\.(?:css|js|mjs|html)|samples/(?:[\w/-]+\.png|(?:manifest|index)\.json)|data/seed\.json)',rel):
                raise ValueError('模拟版文件类型错误 '+rel)
    return info
