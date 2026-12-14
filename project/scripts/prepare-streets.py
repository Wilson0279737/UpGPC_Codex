"""Optional data refresh. Use the public US Census TIGER/Line file from
https://www2.census.gov/geo/tiger/TIGER2025/ADDRFEAT/tl_2025_26049_addrfeat.zip
Run python scripts/prepare-streets.py path/to/archive.zip in project.
Only street names and ZIPs are exported, never occupants or house numbers.
"""
import struct
import sys
import zipfile
from pathlib import Path

with zipfile.ZipFile(sys.argv[1]) as archive:
    dbf = archive.read(next(n for n in archive.namelist() if n.endswith('.dbf')))
count, start, size = struct.unpack_from('<IHH', dbf, 4)
fields = {}
offset = 1
for i in range(32, start-1, 32):
    name = dbf[i:i+11].rstrip(b'\0').decode()
    width = dbf[i+16]
    fields[name] = slice(offset, offset+width)
    offset += width

roads = {}
for i in range(start, start+count*size, size):
    row = dbf[i:i+size]
    if row.startswith(b'*'):
        continue
    road = row[fields['FULLNAME']].decode('latin-1').strip()
    if not road or row[fields['ROAD_MTFCC']] not in (b'S1400', b'S1200'):
        continue
    for side in ('ZIPL','ZIPR'):
        code = row[fields[side]].decode().strip()
        if len(code) == 5 and code.isdigit():
            roads.setdefault(road, set()).add(code)
if len(roads) < 1000:
    raise ValueError('Unexpected address data')
Path('public/genesee-streets.txt').write_text(''.join(
    name + '|' + ' '.join(sorted(roads[name])) + '\n' for name in sorted(roads)
), encoding='utf-8')
