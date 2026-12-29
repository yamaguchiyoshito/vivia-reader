"""Cut a Japanese font into the parts the Reader's 試読 loads on demand.
usage: subset-fonts.py <font.ttf> <slug> <family> <label> <repo> <out dir>
parts: l = the label's own characters (for the card), a = kana and what the pages use today,
b = the rest of JIS level 1, c = JIS level 2. The ranges go into <slug>.json."""
import json,sys,os,glob,collections
from fontTools.ttLib import TTFont
from fontTools import subset
src,slug,family,label,repo,out=sys.argv[1:7]
cmap=set(TTFont(src).getBestCmap())
used=collections.Counter()
def walk(v):
    if isinstance(v,str): used.update(v)
    elif isinstance(v,list):
        for x in v: walk(x)
    elif isinstance(v,dict):
        for x in v.values(): walk(x)
for f in sorted(glob.glob(os.path.join(repo,'data','**','*.json'),recursive=True)):
    try: walk(json.load(open(f,encoding='utf-8')))
    except Exception as e: print('skip',f,e)
def jis(rows):
    s=set()
    for r in rows:
        for c in range(1,95):
            try: s.add(ord(bytes([0xA0+r,0xA0+c]).decode('euc_jp')))
            except Exception: pass
    return s
nonkanji=jis(range(1,9))|set(range(0x20,0x7f))|set(range(0xa0,0x100))|{0x2014,0x2015,0x2026,0x2018,0x2019,0x201c,0x201d,0x3000,0xff5e,0x301c}
l1=jis(range(16,48));l2=jis(range(48,85))
usedset={ord(c) for c in used}
A=(nonkanji|(usedset&(l1|l2))|{c for c in usedset if c<0x3000 or 0xff00<=c<=0xffef})&cmap
B=(l1-A)&cmap
C=(l2-A)&cmap
L={ord(c) for c in label}&cmap
assert len(L)==len(set(label)),'label not covered: '+label
def ranges(s):
    s=sorted(s);o=[];a=b=s[0]
    for c in s[1:]:
        if c==b+1: b=c
        else: o.append((a,b));a=b=c
    o.append((a,b))
    return ','.join('U+%X'%a if a==b else 'U+%X-%X'%(a,b) for a,b in o)
os.makedirs(out,exist_ok=True)
meta=[];sizes={}
for name,s in (('l',L),('a',A),('b',B),('c',C)):
    if not s: continue
    opt=subset.Options();opt.flavor='woff2';opt.layout_features=['*'] if name!='l' else [];opt.notdef_outline=True
    f=subset.load_font(src,opt);sub=subset.Subsetter(opt);sub.populate(unicodes=s);sub.subset(f)
    p=os.path.join(out,'%s-%s.woff2'%(slug,name));subset.save_font(f,p,opt);sizes[name]=os.path.getsize(p)
    if name!='l': meta.append({'file':'%s-%s.woff2'%(slug,name),'range':ranges(s)})
json.dump({'family':family,'faces':meta},open(os.path.join(out,slug+'.json'),'w'),separators=(',',':'))
print(slug,sizes,'missing used',len(usedset-cmap))
