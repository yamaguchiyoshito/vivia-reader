#!/usr/bin/env python3
"""Finds the words this library keeps using without ever naming them (増, DESIGN.md) and stores
them in data/unnamed-words.json. Reads only data/railway.json and data/shelf.json (titles, links,
excerpts): no network, no credentials, no page body. The library sync does not run this: the file
is as of the day it was built.

  pip install janome wordfreq
  python3 scripts/build-unnamed-words.py [--out data/unnamed-words.json] [--lift 2.45] [--least 3]

A word is kept when it is a noun (kanji only, two characters or more, or a katakana run of three
or more) found in the title or excerpt of at least --least pages, when no page has it as its title
and no page links to it (compared as Cosense compares: case, spaces and underscores ignored), and
when it is far more frequent here than in general Japanese: log10((pages/all pages)/general
frequency) >= --lift. The general frequency is wordfreq's 'large' Japanese list.
"""
import argparse, collections, json, math, re, time
from janome.tokenizer import Tokenizer
from wordfreq import get_frequency_dict

ap = argparse.ArgumentParser()
ap.add_argument('--out', default='data/unnamed-words.json')
ap.add_argument('--lift', type=float, default=2.45)
ap.add_argument('--least', type=int, default=3)
A = ap.parse_args()

rail = json.load(open('data/railway.json'))
shelf = {book['id']: book for book in json.load(open('data/shelf.json'))}
norm = lambda s: re.sub(r'[\s_]', '', s).lower()
titles = {norm(page['title']) for page in rail}
linked = {norm(link) for page in rail for link in page['links']}
general = get_frequency_dict('ja', wordlist='large')
KINDS = ('一般', 'サ変接続', '固有名詞', '形容動詞語幹', '副詞可能')
KANJI, KATAKANA = re.compile(r'[一-龥々]{2,}'), re.compile(r'[ァ-ヴー]{3,}')
tokenizer = Tokenizer()

def nouns(text):
    found = set()
    for token in tokenizer.tokenize(text):
        kind = token.part_of_speech.split(',')
        if kind[0] == '名詞' and kind[1] in KINDS and (KANJI.fullmatch(token.surface) or KATAKANA.fullmatch(token.surface)):
            found.add(token.surface)
    return found

pages = collections.defaultdict(list)
for page in rail:
    for word in nouns(page['title'] + '\n' + shelf.get(page['id'], {}).get('excerpt', '')):
        pages[word].append(page['id'])
words = []
for word, ids in pages.items():
    if len(ids) < A.least or norm(word) in titles or norm(word) in linked:
        continue
    frequency = general.get(word, 0)
    if not frequency:
        continue   # a word the general list does not know cannot be compared
    lift = math.log10(len(ids) / len(rail) / frequency)
    if lift >= A.lift:
        words.append({'term': word, 'pages': ids, 'lift': round(lift, 2)})
words.sort(key=lambda w: (-len(w['pages']), w['term']))
json.dump({'schemaVersion': 1, 'asOf': int(time.time()), 'pageCount': len(rail), 'words': words},
          open(A.out, 'w'), ensure_ascii=False, separators=(',', ':'))
open(A.out, 'a').write('\n')
print('unnamed words', json.dumps({'pages': len(rail), 'words': len(words), 'out': A.out}))
