"""Bounded RSS/Atom parsing. Text only; no external entities, files or network."""
import sys, json, re
from xml.etree import ElementTree as ET
from html.parser import HTMLParser

MAX=8*1024*1024
class Text(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts=[]
        self.hidden=0
    def handle_starttag(self,tag,attrs):
        if tag in ('script','style'): self.hidden+=1
        elif tag in ('p','div','br','li','h1','h2','h3','tr','section'): self.parts.append('\n')
    def handle_endtag(self,tag):
        if tag in ('script','style'): self.hidden=max(0,self.hidden-1)
    def handle_data(self,data):
        if not self.hidden: self.parts.append(data)

def tag(e): return e.tag.rsplit('}',1)[-1]
def children(e,name): return [c for c in e if tag(c)==name]
def value(e,names):
    for n in names:
        for c in children(e,n):
            v=''.join(c.itertext()).strip()
            if v: return v
    return ''
def body(e):
    for name in ('encoded','content','description','summary'):
        for c in children(e,name):
            raw=''.join(c.itertext()) if not len(c) else ET.tostring(c,encoding='unicode')
            if raw.strip():
                p=Text();p.feed(raw);p.close()
                text=''.join(p.parts).strip()
                if text: return text,name
    return '', 'none'
def main():
    raw=sys.stdin.buffer.read(MAX+1)
    if len(raw)>MAX: raise ValueError('Feed exceeds limit')
    s=raw.decode('utf-8-sig',errors='strict')
    if re.search(r'<!\s*(?:DOCTYPE|ENTITY)\b',s,re.I): raise ValueError('DTD forbidden')
    root=ET.fromstring(s)
    if tag(root)=='rss':
        channels=children(root,'channel')
        if len(channels)!=1: raise ValueError('Invalid RSS channel')
        entries=children(channels[0],'item')
    elif tag(root)=='feed': entries=children(root,'entry')
    else: raise ValueError('Unsupported feed')
    if len(entries)>2000: raise ValueError('Too many feed entries')
    out=[]
    for e in entries:
        links=children(e,'link')
        link=next((x.attrib['href'] for x in links if x.attrib.get('rel','alternate')=='alternate' and 'href' in x.attrib),'')
        if not link: link=value(e,['link'])
        text,kind=body(e)
        out.append(dict(title=value(e,['title']),link=link,body=text,body_kind=kind,published=value(e,['published','pubDate']),updated=value(e,['updated','modified']),entry_id=value(e,['guid','id'])))
    print(json.dumps(out,ensure_ascii=True,separators=(',',':')))
if __name__=='__main__':
    try: main()
    except Exception:
        print('Feed parsing failed',file=sys.stderr)
        sys.exit(1)
