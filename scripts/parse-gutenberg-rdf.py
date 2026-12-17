"""Reads Project Gutenberg's RDF catalog (rdf-files.tar.bz2) and prints one JSON array of books.

    curl -O https://www.gutenberg.org/cache/epub/feeds/rdf-files.tar.bz2
    python3 scripts/parse-gutenberg-rdf.py rdf-files.tar.bz2 > catalog-all.json
"""
import json, re, sys, tarfile
import xml.etree.ElementTree as ET

NS = {'rdf': 'http://www.w3.org/1999/02/22-rdf-syntax-ns#', 'dcterms': 'http://purl.org/dc/terms/',
      'pgterms': 'http://www.gutenberg.org/2009/pgterms/', 'dcam': 'http://purl.org/dc/dcam/'}
ABOUT = '{%s}about' % NS['rdf']
RES = '{%s}resource' % NS['rdf']

def year(e):
    return int(e.text) if e is not None and e.text and e.text.lstrip('-').isdigit() else None

out = []
with tarfile.open(sys.argv[1], 'r|bz2') as tf:
    for m in tf:
        if not m.name.endswith('.rdf'):
            continue
        try:
            eb = ET.parse(tf.extractfile(m)).getroot().find('pgterms:ebook', NS)
        except ET.ParseError:
            continue
        if eb is None:
            continue
        texts = lambda p: [e.text for e in eb.findall(p, NS) if e.text]
        subjects = []
        for d in eb.findall('dcterms:subject/rdf:Description', NS):
            v, member = d.find('rdf:value', NS), d.find('dcam:memberOf', NS)
            if v is not None and (member is None or member.get(RES, '').endswith('LCSH')):
                subjects.append(v.text)
        authors = []
        for a in eb.findall('dcterms:creator/pgterms:agent', NS):
            n = a.find('pgterms:name', NS)
            authors.append({'name': n.text if n is not None else '', 'birth': year(a.find('pgterms:birthdate', NS)), 'death': year(a.find('pgterms:deathdate', NS))})
        size, has_txt, has_images = 0, False, False
        for f in eb.findall('dcterms:hasFormat/pgterms:file', NS):
            u = f.get(ABOUT) or ''
            if re.search(r'/pg\d+\.txt$|\.txt\.utf-8$', u):
                has_txt = True
                e = f.find('dcterms:extent', NS)
                if e is not None and e.text.isdigit():
                    size = max(size, int(e.text))
            if 'images' in u or u.endswith('-h.zip'):
                has_images = True
        dl = eb.find('pgterms:downloads', NS)
        summary = texts('pgterms:marc520')
        out.append({'id': int(eb.get(ABOUT).split('/')[-1]), 'title': (texts('dcterms:title') or [''])[0], 'authors': authors,
                    'lang': texts('dcterms:language/rdf:Description/rdf:value'), 'type': texts('dcterms:type/rdf:Description/rdf:value'),
                    'subjects': subjects, 'shelves': texts('pgterms:bookshelf/rdf:Description/rdf:value'),
                    'downloads': int(dl.text) if dl is not None else 0, 'rights': (texts('dcterms:rights') or [''])[0],
                    'summary': summary[0] if summary else '', 'txt': has_txt, 'images': has_images, 'bytes': size})
json.dump(out, sys.stdout)
