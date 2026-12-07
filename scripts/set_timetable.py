"""
Insert or replace a line's `timetable:` block in src/cities/<city>.ts.
Usage (from other scripts): set_tt(city, line_id, tt_dict, service=(first, last) | None)
"""
import json, re


def lit(o, ind=8):
    return json.dumps(o, ensure_ascii=False).replace('"', "'")


def set_tt(city, lid, tt, service=None):
    p = f'src/cities/{city}.ts'
    s = open(p).read()
    i = s.index(f"id: '{lid}'")
    m = re.compile(r"service: \{ first: '[^']*', last: '[^']*' \},").search(s, i)
    assert m and m.start() - i < 800, (city, lid)
    svc = m.group(0) if not service else f"service: {{ first: '{service[0]}', last: '{service[1]}' }},"
    body = [f"      timetable: {{", f"        source: {lit(tt['source'])}, asOf: {lit(tt['asOf'])},"]
    if tt.get('estimated'):
        body.append('        estimated: true,')
    for d in ('weekday', 'saturday', 'sunday'):
        if d in tt:
            body.append(f"        {d}: {lit(tt[d])},")
    body.append('      },')
    rest = s[m.end():]
    old = re.match(r"\n\s*timetable: \{.*?\n      \},", rest, re.S)
    if old:
        rest = rest[old.end():]
    s = s[:m.start()] + svc + '\n' + '\n'.join(body) + rest
    open(p, 'w').write(s)
