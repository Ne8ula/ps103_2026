from pathlib import Path
import io, json, struct, zipfile
from lxml import etree as ET
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

d=Path(__file__).resolve().parent
root=d.parent.parent
P='http://schemas.openxmlformats.org/presentationml/2006/main'
R='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
PK='http://schemas.openxmlformats.org/package/2006/relationships'
CT='http://schemas.openxmlformats.org/package/2006/content-types'
q=lambda ns,tag:'{'+ns+'}'+tag
def eot(family,style,source,axis=None):
    font=TTFont(root/'public/fonts'/source)
    if axis:
        font=instantiateVariableFont(font,{'wght':axis},inplace=False)
        names=font['name']
        for name_id,value in [(1,family),(2,style),(4,family+(' Bold' if style=='Bold' else '')),(6,family.replace(' ','')+'-'+style),(16,family),(17,style)]:
            for record in list(names.names):
                if record.nameID==name_id:
                    names.setName(value,name_id,record.platformID,record.platEncID,record.langID)
        if style=='Bold':
            font['OS/2'].fsSelection=(font['OS/2'].fsSelection|32)&~64
            font['head'].macStyle |= 1
        else:
            font['OS/2'].fsSelection=(font['OS/2'].fsSelection|64)&~32
            font['head'].macStyle &= ~1
    raw=io.BytesIO();font.save(raw);data=raw.getvalue()
    f=TTFont(io.BytesIO(data));o=f['OS/2'];names=f['name']
    def enc(value):
        v=value.encode('utf-16-le')
        return struct.pack('<H',len(v))+v+b'\0\0'
    strings=b''.join(enc(x) for x in [family,style,names.getDebugName(5) or 'Version 1',names.getDebugName(4) or family])+b'\0\0'
    head=bytearray(82)
    struct.pack_into('<4I',head,0,len(head)+len(strings)+len(data),len(data),0x20001,0)
    head[16:26]=bytes(getattr(o.panose,k) for k in o.panose.__dict__)
    struct.pack_into('<BBIHH',head,26,1,0,o.usWeightClass,o.fsType,0x504c)
    struct.pack_into('<7I',head,36,o.ulUnicodeRange1,o.ulUnicodeRange2,o.ulUnicodeRange3,o.ulUnicodeRange4,o.ulCodePageRange1,o.ulCodePageRange2,f['head'].checkSumAdjustment)
    return bytes(head)+strings+data

files={}
with zipfile.ZipFile(d/'candidate.pptx') as z:
    for n in z.namelist():files[n]=z.read(n)
def read(path):return ET.fromstring(files[path])
def save(path,el):files[path]=ET.tostring(el,encoding='UTF-8',xml_declaration=True,standalone=True)
prespath='ppt/presentation.xml';relpath='ppt/_rels/presentation.xml.rels'
p,rels,ct=read(prespath),read(relpath),read('[Content_Types].xml')
p.set('embedTrueTypeFonts','1');p.set('saveSubsetFonts','0')
lst=ET.Element(q(P,'embeddedFontLst'))
pos=next((i for i,e in enumerate(p) if ET.QName(e).localname in ['custShowLst','photoAlbum','custDataLst','kinsoku','defaultTextStyle','modifyVerifier','extLst']),len(p))
p.insert(pos,lst)
ET.SubElement(ct,q(CT,'Default'),Extension='fntdata',ContentType='application/x-fontdata')
j=0
for fam,items in [('Space Grotesk',[('Regular','SpaceGrotesk.ttf',500),('Bold','SpaceGrotesk.ttf',700)]),('Space Mono',[('Regular','SpaceMono-Regular.ttf',None)]),('Silkscreen',[('Regular','Silkscreen-Regular.ttf',None)])]:
    ef=ET.SubElement(lst,q(P,'embeddedFont'));ET.SubElement(ef,q(P,'font'),typeface=fam)
    for sty,source,w in items:
        j+=1;rid=f'rIdBrandFont{j}';name=f'fonts/brand{j}.fntdata'
        files['ppt/'+name]=eot(fam,sty,source,w)
        ET.SubElement(rels,q(PK,'Relationship'),Id=rid,Type=R+'/font',Target=name)
        ET.SubElement(ef,q(P,sty.lower()),{q(R,'id'):rid})
save('[Content_Types].xml',ct);save(prespath,p);save(relpath,rels)
layout=json.loads((d/'layout.json').read_text(encoding='utf8'))
for n,rows in enumerate(layout,1):
    slidepath=f'ppt/slides/slide{n}.xml';slide=read(slidepath)
    pics=slide.findall('.//'+q(P,'pic'))
    detail=[r for r in rows if r['kind']=='img']
    for pic,info in zip(pics[1:],detail,strict=True):
        prop=pic.find('.//'+q(P,'cNvPr'));prop.set('descr',info['alt'])
        prop.set('name',f'Demo video frame {n-6}' if 7<=n<=9 else info['alt'])
    save(slidepath,slide)
with zipfile.ZipFile(d/'embedded.pptx','w',compression=zipfile.ZIP_DEFLATED) as z:
    for path,data in files.items():z.writestr(path,data)
