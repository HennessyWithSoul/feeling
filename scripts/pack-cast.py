"""Compact Mint's single-mesh GLBs into local geometry and diffuse textures."""
import struct,json,sys
from pathlib import Path
source=Path(sys.argv[1])
out=Path('public/cast')
out.mkdir(exist_ok=True)
for i,line in enumerate(Path('artwork/models/cast.txt').read_text().splitlines(),1):
    slug,name=line.split()
    raw=(source/(slug+'.glb')).read_bytes()
    size=struct.unpack_from('<I',raw,12)[0]
    doc=json.loads(raw[20:20+size])
    def view(k):
        info=doc['bufferViews'][k]
        p=28+size+info.get('byteOffset',0)
        return raw[p:p+info['byteLength']]
    def accessor(k,fmt):
        info=doc['accessors'][k]
        data=view(info['bufferView'])
        assert len(data)==info['count']*struct.calcsize('<'+fmt)
        return list(struct.iter_unpack('<'+fmt,data))
    mesh=doc['meshes'][0]['primitives'][0]
    a=mesh['attributes']
    verts=accessor(a['POSITION'],'fff')
    normals=accessor(a['NORMAL'],'fff')
    uv=accessor(a['TEXCOORD_0'],'ff')
    idx=accessor(mesh['indices'],'I')
    assert len(verts)<65536 and len(verts)==len(normals)==len(uv)
    buf=bytearray(struct.pack('<II',len(verts),len(idx)))
    for p,n,t in zip(verts,normals,uv):
        buf.extend(struct.pack('<3h3bx2H',*(round(v*30000) for v in p),*(round(v*127) for v in n),*(round(v*65535) for v in t)))
    for v, in idx:buf.extend(struct.pack('<H',v))
    img=doc['images'][doc['textures'][doc['materials'][0]['pbrMetallicRoughness']['baseColorTexture']['index']]['source']]
    assert img['mimeType']=='image/jpeg'
    (out/f'{i}.bin').write_bytes(buf)
    (out/f'{i}.jpg').write_bytes(view(img['bufferView']))
