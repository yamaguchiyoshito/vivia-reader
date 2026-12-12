import json, urllib.request, urllib.parse, pathlib, datetime, time
ROOT = pathlib.Path(__file__).resolve().parents[1] / "analytics"
ROOT.mkdir(exist_ok=True)
def read(name, default):
    p = ROOT / name
    return json.loads(p.read_text()) if p.exists() else default
def write(name, value):
    p = ROOT / name
    tmp = p.with_suffix(".tmp")
    tmp.write_text(json.dumps(value, ensure_ascii=False, separators=(",", ":"))+"\n")
    tmp.replace(p)
def collect():
    pages = {}
    skip = 0
    total = None
    for _ in range(1000):
        url = "https://scrapbox.io/api/pages/vivia?" + urllib.parse.urlencode({"skip":skip,"limit":100,"sort":"created"})
        req = urllib.request.Request(url, headers={"User-Agent":"vivia-reader-observatory/1.0","Accept":"application/json"})
        with urllib.request.urlopen(req, timeout=30) as response:
            data = json.load(response)
        batch = data["pages"]
        count = data.get("count")
        if isinstance(count,int):
            if total is not None and count != total: raise ValueError("Page count changed during collection")
            total = count
        for p in batch:
            if p["id"] in pages: raise ValueError("Duplicate page")
            v = p.get("views")
            if type(v) is not int or v < 0: raise ValueError("Invalid views counter")
            pages[p["id"]] = {"title":p["title"],"views":v,"created":p["created"]}
        skip += len(batch)
        if total is not None and skip >= total: break
        if not batch or len(batch)<100: break
        time.sleep(0.4)
    else: raise ValueError("Pagination limit")
    if not pages or (total is not None and len(pages)!=total): raise ValueError("Incomplete snapshot")
    return pages
def delta(old,new,now):
    changes = []
    resets = 0
    for k,p in new.items():
        if k not in old: continue
        d = p["views"]-old[k]["views"]
        if d<0: resets+=1
        if d>0: changes.append({"id":k,"title":p["title"],"delta":d,"ageDays":max(0,int((now.timestamp()-p["created"])/86400))})
    return changes,resets
def main():
    pages=collect()
    now=datetime.datetime.now(datetime.timezone.utc)
    stamp=now.isoformat()
    previous=read("latest.json",None)
    history=read("history.json",[])
    if previous:
        changes,resets=delta(previous["pages"],pages,now)
        history.append({"start":previous["at"],"end":stamp,"changes":changes,"resets":resets,"new":len(pages.keys()-previous["pages"].keys()),"removed":len(previous["pages"].keys()-pages.keys())})
    cutoff=now-datetime.timedelta(days=90)
    history=[h for h in history if datetime.datetime.fromisoformat(h["end"])>=cutoff]
    write("history.json",history)
    write("latest.json",{"at":stamp,"pages":pages})
if __name__=="__main__": main()
