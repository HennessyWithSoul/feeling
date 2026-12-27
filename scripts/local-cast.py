"""Build local-only Three.js meshes from the supplied PMX archives."""
import csv, hashlib, io, json, struct, zipfile
from pathlib import Path
from PIL import Image

root = Path('genshin-models')
out = root / '.local-cast'
out.mkdir(exist_ok=True)
names = '芙宁娜 雷电将军 钟离 纳西妲 万叶 温迪 胡桃-宿雪桃红 夜兰 申鹤 那维莱特 阿蕾奇诺 娜维娅 莱欧斯利 林尼 玛薇卡 丝柯克 菲谢尔 闲云 砂糖 班尼特'.split()
rows = list(csv.DictReader((root / 'manifest.tsv').open(), delimiter='\t'))

def build(i, name):
    row = next(r for r in rows if r['name']==name and r['path'].endswith('.zip'))
    archive = root / row['path']
    assert hashlib.sha256(archive.read_bytes()).hexdigest()==row['sha256']
    z = zipfile.ZipFile(archive)
    paths = {p.replace('\\','/').lower():p for p in z.namelist()}
    pmx = max((p for p in paths if p.endswith('.pmx') and '__macosx' not in p), key=lambda p:z.getinfo(paths[p]).file_size)
    read = io.BytesIO(z.read(paths[pmx])).read
    def unpack(fmt):
        return struct.unpack('<'+fmt,read(struct.calcsize('<'+fmt)))
    def num(size=4):
        return int.from_bytes(read(size),'little',signed=True)
    assert read(4)==b'PMX '
    read(4)
    enc, extra, vs, ts, _, bs, _, _ = read(num(1))
    def string():
        return read(num()).decode('utf8' if enc else 'utf-16le')
    for _ in range(4): string()
    n = num()
    pos, uv, joints, weights = [bytearray() for _ in range(4)]
    for _ in range(n):
        x,y,d = unpack('3f')
        pos.extend(struct.pack('<3f', x,y,-d))
        read(12)
        uv.extend(read(8))
        read(extra*16)
        kind = num(1)
        ids = [max(0,num(bs)) for _ in range([1,2,4,2,4][kind])]
        if kind==0: w=[1]
        elif kind in (1,3):
            a, = unpack('f')
            w=[a,1-a]
            if kind==3: read(36)
        else: w=unpack('4f')
        joints.extend(struct.pack('<4H', *ids,*([0]*(4-len(ids)))))
        weights.extend(struct.pack('<4f', *w,*([0]*(4-len(w)))))
        read(4)
    count=num()
    indices=struct.pack('<%dI'%count,*unpack(str(count)+{1:'B',2:'H',4:'I'}[vs]))
    textures=[string().replace('\\','/').lower().lstrip('./') for _ in range(num())]
    mats=[]
    start=0
    for _ in range(num()):
        label=string()
        string()
        alpha=unpack('4f')[3]
        read(28+1+20)
        tex=num(ts)
        read(ts+1)
        read(ts if num(1)==0 else 1)
        string()
        length=num()
        if alpha>0 and tex>=0:
            mats.append([start,length,tex])
        start+=length
    assert start==count
    bones=[]
    for _ in range(num()):
        label=string()
        string()
        x,y,d=unpack('3f')
        bones.append([label,x,y,-d,num(bs)])
        read(4)
        flags=unpack('H')[0]
        read(bs if flags&1 else 12)
        if flags&768: read(bs+4)
        if flags&1024: read(12)
        if flags&2048: read(24)
        if flags&8192: read(4)
        if flags&32:
            read(bs+8)
            for _ in range(num()):
                read(bs)
                if num(1): read(24)
    assert {"頭","左目","右腕","右手首","左腕","左手首","左ひじ","右ひじ"} <= {b[0] for b in bones}
    for t in {m[2] for m in mats}:
        path=next(p for p in paths if p.endswith(textures[t]))
        image=Image.open(io.BytesIO(z.read(paths[path]))).convert('RGBA')
        image.thumbnail((1536,1536))
        image.save(out/f'{i}-{t}.webp',quality=94,method=2)
    (out/f'{i}.bin').write_bytes(pos+uv+joints+weights+indices)
    (out/f'{i}.json').write_text(json.dumps(dict(n=n,mats=mats,bones=bones),ensure_ascii=False))
    print(i,name,n,len(mats),len(bones), [b[0] for b in bones if b[0] in '頭 左腕 左ひじ 左手首 右腕 右ひじ 右手首 左目'.split()],flush=True)

if __name__=='__main__':
    import sys
    for i,name in enumerate(names,1):
        if len(sys.argv)>1 and str(i) not in sys.argv: continue
        try: build(i,name)
        except Exception as e: raise RuntimeError(name) from e
    if all((out/f'{i}.json').exists() for i in range(1,21)):
        (out/'names.json').write_text(json.dumps(names,ensure_ascii=False))
