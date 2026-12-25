"""blender -b -t 2 -P art/heroes.py. Coordinates below are Three.js (Y up)."""
import bpy, math, os, random
from mathutils import Vector
from math import sin, cos, pi
root=os.path.dirname(os.path.abspath(__file__))
V=Vector
def space(v): return (v[0],-v[2],v[1])
def rgb(hex):
 return tuple(((int(hex[i:i+2],16)/255+.055)/1.055)**2.4 for i in [0,2,4])+(1,)
gold='ffb439'; light='ffe294'; dark='865124'; silver='becbea'; steel='657696'; blue='2a3756'; black='141423'; white='ffefd2'; teal='46faff'; red='e11d33'; wine='7e1232'; hide='5f3329'; bone='edd4a7'
def start(name,center):
 global verts,faces,cols,part,pivot
 part=name;pivot=V(center);verts=[];faces=[];cols=[]
def end():
 mesh=bpy.data.meshes.new(part)
 mesh.from_pydata(verts,[],faces)
 mesh.update()
 ob=bpy.data.objects.new(part,mesh);bpy.context.collection.objects.link(ob)
 ob.location=space(pivot)
 attr=mesh.color_attributes.new(name="Color",type="FLOAT_COLOR",domain="CORNER")
 for f,c in zip(mesh.polygons,cols):
  for i in f.loop_indices:attr.data[i].color=c
 # one vertex-colored material per animated piece
 mesh.materials.append(mat)
def face(c,*points):
 i=len(verts); verts.extend([space(V(p)-pivot) for p in points])
 faces.append(list(range(i,i+len(points))));cols.append(rgb(c))
def ring(c,rings):
 face(c,*rings[0][::-1])
 for a,b in zip(rings,rings[1:]):
  for i in range(len(a)):face(c,a[i-1],a[i],b[i],b[i-1])
 face(c,*rings[-1])
def loft(c,x,z,rows,n=10):
 loops=[]
 for y,w,d,*p in rows:
  loops.append([(x+(p[0] if p else 0)+w*sin(a*2*pi/n),y,z+(p[1] if p else 0)+d*cos(a*2*pi/n)) for a in range(n)])
 ring(c,loops)
def orb(c,x,y,z,w,h,d,n=9):
 loft(c,x,z,[(y+h*a,w*b,d*b) for a,b in [(-1,.03),(-.72,.74),(-.14,1),(.48,.93),(.84,.6),(1,.06)]],n)
def bar(c,a,b,r,s=None,n=7):
 a,b=V(a),V(b);u=(b-a).normalized();v=u.orthogonal().normalized();w=u.cross(v)
 if s==None:s=r
 ring(c,[[p+(v*cos(2*pi*i/n)+w*sin(2*pi*i/n))*k for i in range(n)] for p,k in [(a,r),(b,s)]])
def poly(c,points,d=.02):
 # convex relief
 mid=sum([V(p) for p in points],V((0,0,0)))/len(points)+V((0,0,d))
 for i,p in enumerate(points):face(c,points[i-1],p,mid)
def gem(x,y,z,r,c):
 for k,col in [(1,light),(.73,c)]:
  poly(col,[(x,y+1.35*r*k,z),(x+r*k,y,z),(x,y-1.35*r*k,z),(x-r*k,y,z)],r*k*.54)
  z+=r*.23
def scarf(c):
 loft(c,0,0,[(1.94,.39,.39),(2.09,.57,.45),(2.19,.5,.44),(2.27,.45,.4)],12)
 for y in [2.03,2.1]:
  poly(c, [(-.42,y+.06,.27),(-.01,y-.12,.45),(.45,y+.1,.27),(.24,y+.16,.39)],.055)
def helmet():
 loft(black,0,0,[(2.15,.33,.31),(2.27,.49,.42),(2.64,.52,.52),(2.77,.43,.43)],12)
 loft(silver,0,0,[(2.61,.54,.555),(2.79,.52,.51),(2.97,.39,.37),(3.04,.2,.19)],12)
 loft(gold,0,0,[(2.62,.55,.57),(2.68,.54,.55)],12)
 for s in [-1,1]:
  # cheek guards and wedge shaped oculars
  poly(steel,[(0,2.08,.46),(.43*s,2.22,.28),(.51*s,2.58,.26),(.34*s,2.49,.47),(0,2.42,.59)],.068)
  poly(silver,[(.05*s,2.14,.49),(.35*s,2.24,.38),(.37*s,2.47,.454),(.07*s,2.41,.591)],.032)
  poly(gold,[(0,2.05,.47),(.47*s,2.21,.298),(.46*s,2.26,.32),(0,2.115,.5)])
  poly(black,[(0,2.4,.604),(.4*s,2.48,.48),(.47*s,2.67,.384),(0,2.615,.62)])
  poly(teal,[(.08*s,2.516,.63),(.345*s,2.572,.53),(.25*s,2.496,.571),(.126*s,2.475,.62)])
  poly(gold,[(0,2.525,.665),(.46*s,2.64,.39),(.49*s,2.745,.36),(0,2.615,.635)])
  poly(silver,[(.045*s,2.63,.628),(.43*s,2.75,.41),(.31*s,2.93,.36),(.056*s,3.012,.23)])
  for k in range(3):
   x=(.145+k*.061)*s
   bar(blue,(x,2.23+k*.017,.506-k*.024),(x,2.33+k*.016,.559-k*.022),.013)
  bar(gold,(.47*s,2.54,.14),(.558*s,2.54,.14),.13)
  bar(steel,(.553*s,2.54,.14),(.57*s,2.54,.14),.066)
 poly(gold,[(0,2.047,.488),(.047,2.5,.642),(.064,2.65,.644),(0,3.06,.213),(-.064,2.65,.644),(-.047,2.5,.642)],.054)
 gem(0,2.72,.62,.084,'eb3732')
 loft(gold,0,0,[(3,.204,.2),(3.11,.165,.16),(3.17,.145,.16)])
 for i in range(7):
  x=(i-3)*.045;dz=.025*abs(i-3)
  pts=[(x,3.1,0),(x,3.28-dz,.02),(x+.04,3.41-dz,-.24),(x+.1,3.35-dz,-.62),(x+.22,3.1-dz,-.98),(x+.32,2.93-dz,-1.34)]
  for j in range(len(pts)-1):bar([wine,red,'ff3435','b91329',red,'ff4836',wine][i],pts[j],pts[j+1],.083,.004 if j==4 else .084)
def cape(c):
 start("Cape",(0,2,-.25))
 random.seed(8)
 low=[]
 for j in range(13):
  u=(j-6)/6
  low.append((u*1.04+.42,.18+random.random()*.18,-1.08+sin(j*3)*.14+.24*u*u))
 last=None
 for t,cc in [(0,c),(.87,c),(.91,c),(.942,gold),(1,c)]:
  row=[]
  for j,p in enumerate(low):
   u=(j-6)/6
   row.append((u*.52*(1-t)+p[0]*t,2.12*(1-t)+p[1]*t,-.17*(1-t)+p[2]*t**1.48-.092*(j%2)))
  if last:
   for j in range(12):face(cc,last[j],row[j],row[j+1],last[j+1])
  last=row
 end()
def sword(hand):
 def p(l,w,z=0):return (hand[0]-.618*l+.786*w,hand[1]-.786*l-.618*w,hand[2]+z+.13*l)
 bar(hide,p(-.49,0),p(.26,0),.067)
 bar(gold,p(-.54,0),p(-.35,0),.065,.124)
 for j in range(7):bar(gold,p(-.34+.084*j,0),p(-.32+.084*j,0),.073)
 for s in [-1,1]:
  poly(gold,[p(.22,0,.115),p(.25,s*.28),p(.13,s*.47),p(.34,s*.4),p(.41,0,.08)],.042)
  face(silver if s>0 else steel,p(.37,0,.105),p(.38,.182*s),p(1.43,.134*s),p(1.74,0,.02))
  face('f6ffff',p(.37,.178*s),p(.38,.211*s),p(1.45,.16*s),p(1.74,0,.02),p(1.43,.132*s))
  poly(gold,[p(.35,0,.13),p(.4,.212*s,.02),p(.63,.16*s,.04),p(.54,0,.14)])
 bar(teal,p(.62,0,.122),p(1.55,0,.058),.018,.006)
 gem(*p(.315,0,.17),.099,teal)
def shield():
 for size,z,col in [(1,.69,gold),(.93,.73,blue),(.84,.76,steel),(.78,.789,blue)]:
  poly(col,[(.935+x*size,1.31+y*size,z-x*.35) for x,y in [(0,.68),(.52,.46),(.47,-.23),(0,-.8),(-.47,-.23),(-.52,.46)]],.165)
 for s in [-1,1]:
  poly(gold,[(.94,1.71,.89),(.94+s*.311,1.56,.915-s*.112),(.94+s*.16,1.33,.94-s*.05),(.94,1.189,.969)],.055)
 gem(.935,1.32,.97,.16,'e22623')
def staff(necro,x,y,z):
 col='d266ff' if necro else '50faff'
 bar(hide,(x-.09,.06,z),(x,2.57,z),.045,.085)
 for i in [.065,1.04,1.64,2.39,2.52]:bar(gold,(x-.09+.036*i,i,z),(x-.086+.036*i,i+.074,z),.094)
 for s in [-1,1]:
  bar(gold,(x,2.45,z),(x+s*.245,2.72,z),.085,.072)
  bar(bone if necro else light,(x+s*.245,2.72,z),(x+s*.22,3.04,z),.08,.006)
 loft(col,x,z,[(2.61,.005,.005),(2.91,.158,.158),(3.19,.006,.006)],6)
def hood(c,skull=False):
 loft(c,0,-.03,[(2.05,.55,.47),(2.49,.53,.52),(2.85,.41,.42),(3.08,.16,.2,0,-.19),(3.13,.024,.01,0,-.4)])
 for s in [-1,1]:
  bar(gold if not skull else bone,(0,2.89,.38),(.363*s,2.65,.35),.048,.052)
  bar(gold if not skull else bone,(.363*s,2.65,.35),(.49*s,2.05,.25),.049,.021)
  if skull:
   bar(bone,(s*.32,2.61,.06),(s*.68,2.91,.1),.124,.092)
   bar(bone,(s*.68,2.91,.1),(s*.57,3.24,.11),.092,.005)
 orb(bone if skull else 'ffc18a',0,2.42,.325,.345,.39,.26)
 for s in [-1,1]:
  orb(black,s*.139,2.46,.563,.107 if skull else .055,.087,.032)
  orb('ef68ff' if skull else '3fcec2',s*.14,2.46,.596,.039,.037,.014)
  bar(black,(s*.042,2.51,.59),(s*.225,2.566,.544),.02,.022)
  if not skull:
   for i in range(3):
    bar('ca4c14',(s*(.23+.055*i),2.6,.491-i*.06),(s*(.29+.08*i),1.85+i*.16,.49-i*.06),.084,.018)
   bar('ff7b26',(s*.23,2.753,.41),(-s*.12,2.572,.585),.113,.016)
 if skull:
  bar(black,(0,2.34,.586),(0,2.276,.566),.018,.052)
  for j in range(-2,3):bar(white,(j*.051,2.25,.54),(j*.05,2.12,.51),.027)
 else:bar(wine,(-.071,2.26,.554),(.071,2.26,.554),.014)
 gem(0,2.868,.388,.092,'ae2dfa' if skull else teal)
def hat(c):
 orb(black,0,2.39,.047,.46,.463,.455)
 for s in [-1,1]:
  poly(teal,[(s*.065,2.46,.533),(s*.29,2.52,.448),(s*.197,2.406,.507),(s*.11,2.41,.532)])
  for i in range(3):bar(silver,(s*(.31+i*.041),2.637,.33-i*.068),(s*(.56+i*.054),1.88+i*.1,.23-i*.04),.118,.009)
  bar(white,(0,2.331,.528),(s*.39,2.217,.46),.066,.022)
 for j in range(-3,4):bar(white,(j*.077,2.242,.409),(j*.069,1.65+abs(j)*.103,.66),.114,.012)
 loft(gold,0,0,[(2.56,.97,.91),(2.608,1,.95)],14)
 loft(c,0,0,[(2.605,1,.95),(2.722,.52,.5),(3.04,.416,.4),(3.384,.22,.21,.115,-.05),(3.49,.112,.118,.3,-.08),(3.35,.002,.003,.55,-.12)],14)
 loft(gold,0,0,[(2.706,.56,.54),(2.79,.53,.525),(2.9,.482,.48)])
 gem(0,2.86,.525,.16,teal)
def build(hero,c,trim):
 global mat
 bpy.ops.wm.read_factory_settings(use_empty=True)
 bpy.context.preferences.filepaths.save_version=0
 mat=bpy.data.materials.new('Pigment');mat.use_nodes=True;mat.use_backface_culling=False
 nodes=mat.node_tree.nodes;vc=nodes.new("ShaderNodeVertexColor");vc.layer_name='Color'
 mat.node_tree.links.new(vc.outputs[0],nodes.get("Principled BSDF").inputs['Base Color'])
 k=hero=='knight';r=hero=='archer';n=hero=='necro';m=hero=='mage'
 cape(c)
 start('Body',(0,1.08,0))
 loft(blue,0,0,[(.81,.49,.32),(1.32,.414,.28),(1.89,.576,.35),(2.09,.39,.29)])
 if n or m:
  loft(c,0,0,[(.18,.742,.51),(.46,.656,.48),(1.24,.39,.28)])
  loft(gold,0,0,[(.201,.75,.534),(.26,.741,.53)])
 loft(steel if k else c,0,0,[(.83,.56,.388),(1.39,.403,.329),(1.754,.566,.406),(1.97,.59,.403),(2.051,.42,.29)])
 for s in [-1,1]:
  poly(silver if k else trim,[(0,1.39,.391),(s*.514,1.584,.23),(s*.565,1.92,.234),(0,1.971,.487)],.072)
  bar(gold,(0,1.38,.398),(s*.51,1.59,.23),.038)
  bar(gold,(0,1.56,.506),(s*.36,1.719,.414),.021)
 for i in range(3):
  y=1.28+i*.097
  loft(steel if k else hide,0,0,[(y,.49,.372),(y+.104,.45,.352)])
 for y,col,h in [(1.13,gold,.209),(1.159,hide,.157)]:loft(col,0,0,[(y,.495,.392),(y+h,.466,.39)])
 poly(c,[(-.218,1.21,.394),(-.19,.688,.429),(0,.502,.49),(.19,.7,.42),(.211,1.21,.4)])
 gem(0,1.22,.44,.126,blue)
 gem(0,.851,.49,.081,gold)
 scarf(c);gem(0,1.963,.469,.118,'ed1d29' if k else teal)
 if r:
  for i in range(4):
   a=(.464+i*.1,2.77-i*.067,-.476)
   bar(hide,(.15,1,-.41),a,.025);bar(white,a,(a[0]+.046,a[1]+.22,a[2]),.072,.022)
 end()
 start("Head",(0,2.1,0))
 if k:helmet()
 elif m:hat(c)
 else:hood(c,n)
 end()
 for s in [-1,1]:
  x=.285*s;z=-.1*s
  start('LegL' if s<0 else 'LegR',(x,1,z))
  bar(black,(x,.96,z),(x*1.35,.17,z),.217,.164)
  loft(steel if k else hide,x*1.35,z+.093,[(.015,.247,.32),(.152,.24,.347),(.307,.205,.226,0,-.074)],8)
  loft(black,x*1.35,z+.092,[(.014,.251,.33),(.085,.254,.349)],8)
  loft(silver if k else hide,x*1.26,z,[(.19,.185,.213),(.533,.194,.219),(.622,.223,.232)],8)
  loft(gold,x*1.26,z,[(.543,.224,.24),(.611,.229,.241)],8)
  orb(steel if k else trim,x*1.18,.686,z+.122,.188,.181,.159)
  gem(x*1.18,.686,z+.282,.059,gold)
  end()
  x=(.635 if k else .551)*s
  start('ArmL' if s<0 else 'ArmR',(x,1.912,0))
  pos=(s*(.87 if k else .78),1.284 if k else 1.386,.593)
  bar(blue,(x,1.86,0),(x*1.34,1.301,.11),.233,.173)
  bar(steel if k else hide,(x*1.34,1.36,.1),pos,.219,.16)
  for j in [0,.121]:
   bar(gold,(x*1.34,1.34,.32+j),(x*1.34,1.34,.367+j),.209,.208)
  for j in range(2 if k else 1):
   y=1.544+.217*j;w=.352 if k else .284
   loft(gold,x*1.097,0,[(y,w,.355),(y+.077,w+.016,.382)],9)
   loft(silver if k else trim,x*1.097,0,[(y+.072,w+.013,.38),(y+.266,w*.871,.32),(y+.362,.147,.162)],9)
   gem(x*1.097,y+.181,.351,.069,gold)
  orb(blue,*pos,.195,.179,.172)
  for i in range(4):
   bar(steel if k else hide,(pos[0]-.123+i*.08,pos[1]-.062,.744),(pos[0]-.123+i*.08,pos[1]+.088,.744),.052)
  if k:
   if s==-1:sword(pos)
   else:shield()
  elif s<0 and r:
   for j in [-1,1]:
    a=V(pos)
    for dx,dy in [(-.22,.37),(-.264,.629),(-.11,.94),(-.21,1.11)]:
     b=V((pos[0]+dx,pos[1]+dy*j,.602-dx))
     bar(gold if abs(dy)>.6 else hide,a,b,.065,.044);a=b
    bar(white,a,(pos[0]+.079,1.34,.61),.012)
  elif s<0:staff(n,*pos)
  elif not r:
   orb('de61ff' if n else '48efff',pos[0],1.713,.642,.153,.211,.157,6)
  end()
 bpy.ops.wm.save_as_mainfile(filepath=os.path.join(root,hero+'.blend'),compress=True)
 bpy.ops.export_scene.gltf(filepath=os.path.join(root,'..','public','models',hero+'.glb'),export_format='GLB',export_animations=False)
for args in [('knight',red,silver),('archer','117649','45ad6a'),('mage','2044bf','4273dc'),('necro','582093','892eda')]:build(*args)
