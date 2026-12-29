import json,sys,os,glob,collections
from fontTools.ttLib import TTFont
from fontTools import subset
src,repo,out=sys.argv[1:4]
cmap=set(TTFont(src).getBestCmap())
# characters the published pages use today
used=collections.Counter()
def walk(v):
    if isinstance(v,str): used.update(v)
    elif isinstance(v,list):
        for x in v: walk(x)
    elif isinstance(v,dict):
        for x in v.values(): walk(x)
for f in glob.glob(os.path.join(repo,'data','**','*.json'),recursive=True):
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
miss=sorted(usedset-cmap,key=lambda c:-used[chr(c)])
print('used',len(usedset),'A',len(A),'B',len(B),'C',len(C),'not in font',len(miss),''.join(chr(c) for c in miss[:80]))
def ranges(s):
    s=sorted(s);o=[];a=b=s[0]
    for c in s[1:]:
        if c==b+1: b=c
        else: o.append((a,b));a=b=c
    o.append((a,b))
    return ','.join('U+%X'%a if a==b else 'U+%X-%X'%(a,b) for a,b in o)
os.makedirs(out,exist_ok=True)
meta=[]
for name,s in (('a',A),('b',B),('c',C)):
    opt=subset.Options();opt.flavor='woff2';opt.layout_features=['*'];opt.name_IDs=['*'];opt.notdef_outline=True
    f=subset.load_font(src,opt);sub=subset.Subsetter(opt);sub.populate(unicodes=s);sub.subset(f)
    p=os.path.join(out,'klee-one-%s.woff2'%name);subset.save_font(f,p,opt)
    meta.append({'file':'klee-one-%s.woff2'%name,'range':ranges(s)})
    print(name,len(s),os.path.getsize(p))
json.dump({'family':'Klee One','weight':'400','license':'SIL Open Font License 1.1','source':'https://github.com/fontworks-fonts/Klee','faces':meta},open(os.path.join(out,'klee-one.json'),'w'),separators=(',',':'))
print('json',os.path.getsize(os.path.join(out,'klee-one.json')))
