"""Build both editable fitting models and shared web meshes. Run with blender -b --python scripts/atelier.py."""
from pathlib import Path
import bpy, math, json, struct
from math import sin,cos,pi,tau,exp,sqrt
from mathutils import Vector
from collections import defaultdict

base=Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
parts=defaultdict(lambda:[[],[],[]])
bones={}
def pivot(name,parent,xyz):
    global joint
    joint=name
    bones[name]=[parent,xyz]

def surface(mat,n,m,fn,wrap=True):
    verts,uv,faces=parts[joint,variant,mat]
    offset=len(verts)
    stride=n+int(not wrap)
    for j in range(m+1):
        for i in range(stride):
            u,v=i/n,j/m
            verts.append(tuple(fn((u-.5)*tau,v)))
            uv.append((u,v))
            if j:
                k=offset+j*stride+i
                h=k+1 if i+1<stride else k-i
                if h!=k-i or wrap:faces.append((k-stride,h-stride,h,k))

def curve(rows,t):
    v=max(0,min(len(rows)-1,t*(len(rows)-1)))
    i=min(len(rows)-2,int(v))
    f=v-i
    return [
      b+.5*f*(c-a+f*(2*a-5*b+4*c-d+f*(3*(b-c)+d-a)))
      for a,b,c,d in zip(rows[max(i-1,0)],rows[i],rows[i+1],rows[min(len(rows)-1,i+2)])]
def section(mat,rows,fold=0,n=32,offset=(0,0,0)):
    def p(a,v):
        y,x,z,*shift=curve(rows,v)
        f=1+fold*sin(12*a)*(.65+.35*cos(v*pi))
        return (offset[0]+x*sin(a)*f,offset[1]+y,offset[2]+z*cos(a)*f+(shift[0] if shift else 0))
    surface(mat,n,3*(len(rows)-1),p)
def orb(mat,x,y,z,w,h=None,d=None,n=12):
    def p(a,v):
        b=pi*(v-.5)
        return x+w*sin(a)*cos(b),y+(h or w)*sin(b),z+(d or w)*cos(a)*cos(b)
    surface(mat,n,max(n//2,5),p)
def strand(mat,path,width,angle=0,depth=.43):
    def p(a,v):
        x,y,z=curve(path,v)
        r=width*(.35+.65*sin(v*pi)**.6)*(1-v**3.25)+.0002
        return (x+r*(cos(angle)*sin(a)+depth*sin(angle)*cos(a)),y,z+r*(-sin(angle)*sin(a)+depth*cos(angle)*cos(a)))
    surface(mat,12,4*(len(path)-1),p,False)
def pipe(mat,path,r=.007,n=6):
    steps=4*(len(path)-1)
    frames=[]
    for j in range(steps+1):
        t=j/steps
        axis=(Vector(curve(path,t+.001))-Vector(curve(path,t-.001))).normalized()
        up=Vector((0,0,1)) if abs(axis.z)<.95 else Vector((0,1,0))
        dx=axis.cross(up).normalized()*r
        frames.append((Vector(curve(path,t)),dx,dx.cross(axis)))
    def p(a,t):
        pt,x,y=frames[round(t*steps)]
        return pt+x*sin(a)+y*cos(a)
    surface(mat,n,steps,p)

variant='all'
pivot('root',None,(0,0,0))
pivot('chest','root',(0,0,0))
section('skin',[(.87,.23,.19),(1.12,.166,.155),(1.27,.111,.12),(1.53,.135,.138)])
# Princess seams and gathered, high-neck blouse.
for male in (0,1):
    variant='body'+str(male)
    w=.055*male
    section('coat',[(-.21,.445,.292),(.04,.351+w,.232),(.26,.318+w,.221),(.49,.353+w,.25),(.73,.452+w,.312,.021),(.86,.463+w,.31,.019),(1.01,.515+w,.236),(1.095,.41,.198),(1.16,.16,.147)],.008,64)
    section('ivory',[(.51,.026,.031,.283),(.76,.11,.041,.308),(.98,.201,.056,.232),(1.104,.269,.066,.147),(1.166,.15,.116,.048)])
    section('ivory',[(1.098,.196,.177),(1.179,.154,.147),(1.26,.148,.141)],.04,64)
    for y in (1.20,1.24):section('gold',[(y,.16,.156),(y+.009,.16,.156)])
    section('dark',[(-.067,.403+w,.269),(.055,.368+w,.249),(.223,.344+w,.24)])
    for y,x,z in [(-.053,.403+w,.271),(.193,.352+w,.245)]:
        section('gold',[(y,x,z),(y+.015,x,z)])
    for s in (-1,1):
        lapel=[(.04,.44,.298),(.145,.735,.355),(.225,.943,.294),(.36,1.067,.188),(.157,1.159,.152)]
        pts=[(s*x,y,z) for x,y,z in lapel]
        pipe('gold',pts,.011)
        pipe('gold',[(s*.233,.227,.194),(s*.268,.45,.187),(s*.382,.714,.219),(s*.408,.935,.195)])
        if male:
            strand('dark',[(s*.197,1.149,.181),(s*.347,1.027,.259),(s*.264,.886,.317),(s*.166,.703,.359),(0,.298,.277)],.097,.52*s,.18)
        else:
            for j in range(7):
                x,y,z=curve(pts,j/9+.03)
                orb('pearl',x,y,z+.012,.019,n=8)
            for k in range(2):
                path=[(s*.017,.122-k*.034,.279),(s*.246,.033-k*.041,.236),(s*.388,.143-k*.04,.074)]
                pipe('gold',path,.005)
                for j in range(8):orb('pearl',*curve(path,j/8),.012,n=8)
            strand('dark',[(0,1.092,.28),(s*.111,1.096,.315),(s*.197,1.14,.301),(s*.245,1.161,.235)],.087,0,.48)
            strand('dark',[(0,1.095,.295),(s*.085,.962,.344),(s*.115,.8,.376),(s*.212,.713,.361)],.051)
        for j in range(3):orb('gold',s*(.08+.015*j),.28+.112*j,.232+j*.026,.022)
    if male:
        section('dark',[(.525,.002,.008,.383),(.65,.073,.015,.369),(.979,.041,.024,.331),(1.08,.067,.041,.291)])
    if male:
        for j in range(2):
            chain=[(.096,.617+j*.065,.366),(.365,.602+j*.06,.26),(.525,.932,.164)]
            pipe('gold',chain,.009)
        orb('gem',.478,.824,.218,.046,.077,.036)
    for y,z,r in [(1.081,.32,.071),(.082,.267,.068)]:
        orb('gold',0,y,z,r,.093,.032)
        orb('gem',0,y,z+.024,r*.73,.067,.026)
variant='all'
pivot('head','chest',(0,1.824,.024))
# Closed jaw, cheek planes, orbital depressions, nose bridge and mouth.
profile=[(-.505,.006,.014,.193),(-.478,.095,.127,.129),(-.423,.184,.199,.094),(-.359,.264,.268,.063),(-.287,.326,.336,.019),(-.195,.378,.383,-.008),(-.095,.41,.399,-.016),(.055,.427,.427,-.034),(.22,.403,.396,-.041),(.39,.313,.302,-.056),(.49,.18,.173,-.057),(.53,.004,.004,-.054)]
def face(a,t):
    y=-.505+1.035*t
    i=next(k for k in range(len(profile)-1) if profile[k+1][0]>=y-1e-6)
    _,w,d,z=curve(profile,(i+(y-profile[i][0])/(profile[i+1][0]-profile[i][0]))/(len(profile)-1))
    x=w*sin(a)
    z+=d*cos(a)
    if cos(a)>0:
        z+=.036*sin(a)**2*cos(a)
        z+=.05*exp(-(x/.049)**2-((y+.137)/.053)**2)+.019*exp(-(x/.046)**2-((y+.059)/.12)**2)
        z+=.012*exp(-(x/.087)**2-((y+.23)/.03)**2)-.014*exp(-((abs(x)-.152)/.094)**2-((y+.052)/.067)**2)
    return x,y,z
surface('face',88,60,face,False)
for s in (-1,1):
    orb('skin',s*.407,-.107,-.041,.066,.119,.063)
    variant='body0'
    orb('gold',s*.455,-.207,.006,.032)
    pipe('gold',[(s*.454,-.208,.013),(s*.468,-.285,.048),(s*.472,-.371,.084)])
    orb('gem',s*.472,-.382,.085,.029,.056,.027)
    variant='all'
orb('hair',0,.129,-.108,.472,.458,.478,40)
# A separate fringe, crown and temple sections leave room for the eyes.
for k in range(-9,10):
    x=k*.046
    tip=.076+.054*sin(3.83*k)-.151*(abs(x)/.41)**5
    q=-1 if k<-3 else 1
    def front(b,y):return (b,y,.453-1.14*b*b)
    path=[(-.073+.21*x,.587-.176*x*x,-.063),(.55*x-.074,.519-.52*x*x,.207-.49*x*x),(.8*x-.065,.356-.32*x*x,.401-.79*x*x),front(.94*x-.036,.183),front(x,.126),front(x+.064*q,tip)]
    strand('silk',path,.068 if k%2==0 else .035,x*1.99)
for style in range(4):
    variant='hair'+str(style)
    long=style==1
    if style==3:
        for j in range(-8,9):
            x=j*.054
            q=-1 if j<2 else 1
            strand('silk',[(.087,.568,-.077),(x*.41+.07,.565-.39*x*x,.173),(x*.79+.029,.376-.24*x*x,.421-.92*x*x),(x,.226,.492-1.12*x*x),(x+.063*q,.033+.068*sin(j*4.12),.469-1.34*x*x)],.085,x*1.63)
        for s in (-1,1):
            for j in range(7):
                strand('silk',[(s*.066,.562,-.15),(s*.351,.444,-.226+.04*j),(s*.43,.169,.035*j),(s*(.56+.04*sin(j*11)),.067-.055*j,.037*j)],.091,s*.723)
    if long:
        for j in range(-8,9):
            a=pi+j*.187
            strand('silk',[(sin(a)*r,y,r*cos(a)-.064) for r,y in ((.37,.32),(.447,-.32),(.514,-.72),(.574,-1.27),(.69,-1.92),(.685,-2.39+.18*sin(j*8)))],.156,a)
    for j in range(-10,11):
        a=pi+j*.201
        def polar(r,y,swing=0):return (sin(a)*r+swing,y,cos(a)*r-.075)
        path=[polar(.06,.581),polar(.363,.438),polar(.476,.153),polar(.489,-.123)]
        if long:
            path.extend([polar(.514,-.499),polar(.666,-.935,.056),polar(.69,-1.299,-.086),polar(.876,-1.701,-.079),polar(.9,-2.14,.151),polar(.77,-2.51+.212*sin(j*7),.073)])
        else:path.extend([polar(.481,-.17),polar(.407,-[.64,.58,.518,.399][style]+.1*sin(j*9.841))])
        strand('silk',path,.126,a,.57)
    for s in (-1,1):
        if style==2:
            orb('hair',s*.433,.348,-.148,.213,.22,.213,28)
            for j in range(5):
                strand('silk',[(s*.391,.55,-.14),(s*.567,.479,-.024),(s*.61,.341,-.012),(s*.512,.19,-.037),(s*.339,.228,.008)],.077,j*.47)
        for j in range(0 if style==3 else 5):
            f=j*.021
            path=[(s*.161,.53,.11),(s*.39,.277,.291),(s*(.397+f),-.052,.257),(s*(.342+f),-.294,.31)]
            if long:path.extend([(s*(.421+f),-.538,.39),(s*(.347+f),-.832,.44),(s*(.373+f),-1.071,.458),(s*(.546+f),-1.322,.403),(s*(.461+f),-1.621+.11*sin(j*4),.422)])
            else:path.append((s*(.358+f),-.589+.049*j+(.225 if style==3 else 0),.282))
            strand('silk',path,.046 if j%2==0 else .013,s*.718)
        if long:
            for j in range(11):
                f=j*.032
                strand('silk',[(s*.246,.48,-.25),(s*.482,.094,-.173),(s*.541,-.312,-.285),(s*(.54+f),-.736,-.397),(s*(.711+f),-1.18,-.284),(s*(.836+f+.093*sin(2*j)),-1.583+.194*cos(j),-.217),(s*(.784+f+.115*cos(j)),-2.048,-.28),(s*(.699+f),-2.376,-.353),(s*(.853+1.32*f),-2.96+.23*sin(2*j),-.435)],.088 if j%3 else .026,s*.38)
for side in (-1,1):
    s=str(side)
    variant='all'
    pivot('arm'+s,'chest',(side*.515,1.022,0))
    section('coat',[(-.888,.123,.131),(-.714,.139,.148),(-.273,.154,.171),(-.106,.17,.187),(.043,.134,.157),(.08,.012,.013)])
    variant='body0'
    section('coat',[(-.357,.149,.18),(-.302,.201,.207),(-.118,.234,.229),(.022,.211,.212),(.111,.126,.131),(.124,.02,.024)],.074,60)
    section('dark',[(-.374,.164,.179),(-.3,.189,.205)])
    for i in range(12):
        a=tau*i/12
        def stitch(angle,y,r):return (r*sin(angle),y,r*cos(angle))
        pipe('gold',[stitch(a-.26,-.188,.246),stitch(a,-.309,.216),stitch(a+.26,-.188,.246)])
        orb('pearl',*stitch(a,-.316,.218),.016,n=8)
    variant='body1'
    orb('gold',0,.034,0,.197,.072,.207)
    variant='all'
    pivot('elbow'+s,'arm'+s,(0,-.827,0))
    orb('coat',0,0,0,.127,.149,.141,20)
    section('coat',[(-.721,.093,.098),(-.481,.108,.121),(-.218,.134,.149),(-.101,.133,.14),(.033,.121,.131),(.114,.03,.036)])
    section('dark',[(-.745,.136,.141),(-.561,.126,.131)])
    for y in (-.746,-.589): section('gold',[(y,.137,.145),(y+.015,.137,.143)])
    section('ivory',[(-.83,.151,.161),(-.775,.128,.132),(-.725,.119,.127)],.083,60)
    orb('gold',0,-.654,.141,.034)
    pivot('palm'+s,'elbow'+s,(0,-.838,0))
    section('skin',[(-.212,.092,.037),(-.144,.105,.052),(-.049,.079,.053),(.045,.077,.06)])
    pipe('skin',[(-side*.046,-.052,0),(-side*.098,-.125,-.006),(-side*.133,-.199,-.043)],.031,10)
    orb('skin',-side*.133,-.199,-.043,.031)
    for i in range(4):
        pivot('f'+str(i)+s,'palm'+s,(side*(i-1.5)*.047,-.194,0))
        section('skin',[(-.223,.003,.004,-.045),(-.211,.017,.016,-.041),(-.147,.019,.02,-.022),(-.074,.023,.024,-.006),(.011,.024,.033)],n=10)
        orb('nail',0,-.184,-.012,.013,.023,.005,n=8)
    pivot('hip'+s,'root',(side*.214,-.163,0))
    variant='skirt'
    section('skin',[(-1.684,.152,.167),(-1.468,.192,.194),(-.923,.233,.234),(-.518,.221,.22)])
    variant='pants'
    section('trouser',[(-1.746,.181,.201),(-1.49,.207,.215),(-.58,.259,.256),(-.189,.25,.265),(.096,.168,.203)])
    variant='skirt'
    section('sock',[(-1.75,.158,.176),(-1.49,.201,.205),(-1.328,.211,.212)])
    section('dark',[(-1.41,.216,.219),(-1.342,.221,.224)])
    orb('gold',0,-1.39,.222,.032,.052,.015)
    variant='all'
    pivot('knee'+s,'hip'+s,(0,-1.693,0))
    variant='skirt'
    section('sock',[(-1.58,.101,.112),(-1.308,.106,.119),(-.96,.134,.15,-.015),(-.622,.164,.18,-.031),(-.368,.171,.179,-.024),(-.117,.15,.17),(.078,.164,.183)])
    variant='pants'
    section('trouser',[(-1.631,.153,.172),(-1.54,.17,.172),(-1.467,.152,.161),(-.771,.17,.19),(-.186,.187,.204),(.103,.184,.202)])
    variant='all'
    section('dark',[(-1.761,.128,.181,.032),(-1.598,.121,.145),(-1.453,.116,.131),(-1.343,.13,.138)])
    section('gold',[(-1.38,.129,.141),(-1.356,.131,.144)])
    orb('dark',0,-1.749,.124,.149,.132,.331,24)
    orb('sole',0,-1.851,.18,.153,.048,.291,20)
    orb('gold',0,-1.702,.411,.062,.022,.031)
    for i in range(3):orb('pearl',0,-1.422-i*.066,.147,.018,n=8)
pivot('waist','root',(0,0,0))
variant='pants'
section('trouser',[(-.408,.213,.067),(-.34,.305,.148),(-.124,.394,.216),(.031,.343,.222)])
# Scalloped overskirt and three independent hem layers.
for i,(w,length) in enumerate(((.881,1.244),(1.16,1.677),(1.311,3.21))):
    variant='bottom'+str(i)
    def skirt(a,v,extra=0,yoff=0):
        t=1-v
        r=.369+(w-.369)*(t**.78+.066*sin(t*pi))
        r*=1+t**.6*(.042*sin(a*18)+.017*sin(9*a+.46))
        y=-length*t+.013+(.047*sin(9*a+.46)-(.084 if i else .018)*(1-cos(a)))*t
        return (r+extra)*sin(a),y+yoff,(r+extra)*(.701+.145*t)*cos(a)
    surface('fabric',180,25,skirt,False)
    for j in range(3):
        def edge(a,v):
            return skirt(a,0,-.05+.14*(1-v)+.016*sin(54*a)-j*.009,.04-(1-v)*(.107+j*.061)+.023*sin(36*a))
        surface(['ivory','coat','ivory'][j],288,5,edge)
    for j in ([0,8] if i else range(9)):
        angles=[(j+k/12)*tau/9 for k in range(13)]
        pts=[skirt(a,.284-.129*sin(pi*k/12),.026) for k,a in enumerate(angles)]
        pipe('gold',pts)
        for k in (2,4,6,8,10):orb('pearl',*pts[k],.024 if k==6 else .012,n=8)
    if i:
        for s in (-1,1):
            def panel(a,v):
                t=(a/pi+1)/2
                return skirt(s*(.252+2.89*t+.646*(1-v)),v*(.95-.135*sin(t*pi))+.135*sin(t*pi),.046+.043*sin(t*6*pi))
            surface('coat',64,20,panel,False)
            for k in range(3):
                arc=[panel(-pi+.27+j*.105,(.51 if i==1 else .64)+.033*k-.156*sin(j*pi/12)) for j in range(13)]
                pipe('gold',arc,.005)
                if k==0:
                    for j in range(1,12,2):orb('pearl',*arc[j],.02,n=8)
            for t in (-pi,-pi+.12):pipe('gold',[panel(t,j/14) for j in range(15)],.012)
variant='seat'
section('fabric',[(-.51,.421,.413,.051),(-.237,.506,.446,.07),(.04,.364,.265)])
for s in (-1,1):orb('fabric',s*.236,-.304,.604,.258,.234,.804,20)

palette=dict(skin='ffddcd',face='ffe1d6',nail='ffa5a8',gold='f6c677',pearl='fff5db',gem='49c5c6',coat='992147',dark='352139',ivory='fff2e9',hair='562738',silk='763441',sole='251528',sock='ffffee',fabric='ffb7ce',trouser='182239')
materials={}
for k,col in palette.items():
    mat=bpy.data.materials.new(k)
    mat.diffuse_color=[(x/255)**2.2 for x in bytes.fromhex(col)]+[1]
    materials[k]=mat
# Keep the same local axes in Blender and in the renderer (Z up vs Y up).
def zup(v):return (v[0],-v[2],v[1])
def create_mesh(key):
    verts,uv,faces=parts[key]
    mesh=bpy.data.meshes.new('.'.join(key))
    mesh.from_pydata([zup(v) for v in verts],[],faces)
    mesh.update()
    layer=mesh.uv_layers.new(name='UVMap')
    layer.data.foreach_set('uv',[v for loop in mesh.loops for v in uv[loop.vertex_index]])
    mesh.materials.append(materials[key[2]])
    for p in mesh.polygons:p.use_smooth=True
    return mesh
out=base/"artwork/models"
meshes={key:create_mesh(key) for key in parts}
for male in (0,1):
    collection=bpy.data.collections.new(['Camellia','Orion'][male])
    bpy.context.scene.collection.children.link(collection)
    nodes={}
    for name,(parent,xyz) in bones.items():
        ob=bpy.data.objects.new(name,None)
        collection.objects.link(ob)
        ob.parent=nodes.get(parent)
        ob.location=zup(xyz)
        ob.empty_display_size=.045
        nodes[name]=ob
    nodes['root'].location.x=male*3.5
    nodes['head'].scale=(.85,.88,.88)
    nodes['root'].scale.x=1 if male else .926
    nodes['arm1'].location.x=.578 if male else .509
    nodes['arm-1'].location.x=-nodes['arm1'].location.x
    for s in (-1,1):
        nodes['arm'+str(s)].rotation_euler.y=-s*.27
        nodes['elbow'+str(s)].rotation_euler.x=-.25
    for key,mesh in meshes.items():
        if key[1] not in ('all','body'+str(male),'hair3' if male else 'hair1','pants' if male else 'skirt','pants' if male else 'bottom1'):continue
        obj=bpy.data.objects.new(mesh.name,mesh)
        collection.objects.link(obj)
        obj.parent=nodes[key[0]]
        role=key[2]
        tex=out/(str(male)+'-'+role+'.png')
        if tex.exists() or male and role in ('coat','dark','hair'):
            obj.material_slots[0].link='OBJECT'
            mat=materials[role].copy()
            obj.material_slots[0].material=mat
            if tex.exists():
                if not mat.node_tree: mat.use_nodes=True
                nodeset=mat.node_tree.nodes
                img=nodeset.new("ShaderNodeTexImage")
                img.image=bpy.data.images.load(str(tex),check_existing=True)
                img.image.pack()
                img.location=(-340,270)
                mat.node_tree.links.new(img.outputs["Color"],nodeset.get("Principled BSDF").inputs["Base Color"])
            else:mat.diffuse_color=(.022,.038,.121,1) if role=="coat" else (.012,.014,.03,1)
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            space=area.spaces.active
            space.overlay.show_overlays=False
            space.shading.color_type='TEXTURE'
            space.region_3d.view_location=(1.75,0,-.58)
            space.region_3d.view_distance=10
            space.region_3d.view_rotation=(.70710678,.70710678,0,0)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(base/'artwork/models/Atelier.blend'),compress=True)
# 10 bytes per vertex, 16-bit indices local to each material.
buf=bytearray()
records=[]
for key,mesh in meshes.items():
    _,uv,faces=parts[key]
    records.append([*key,len(mesh.vertices),len(faces)*6])
    for vert,(u,v) in zip(mesh.vertices,uv):
        x,y,z=vert.co
        buf.extend(struct.pack('<hhhHH',round(x*8192),round(z*8192),round(-y*8192),round(65535*u),round(65535*v)))
    for a,b,c,d in faces:buf.extend(struct.pack('<6H',a,b,c,a,c,d))
(base/'public/atelier.bin').write_bytes(buf)
(base/'public/atelier.js').write_text('export default '+json.dumps([bones,palette,records])+';\n')
