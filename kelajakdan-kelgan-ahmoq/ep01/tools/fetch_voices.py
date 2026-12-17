"""Download ElevenLabs takes listed in a creative_get_flow_run_status JSON dump.
usage: python3 fetch_voices.py status.json GENID=LINEID[_take] ...
"""
import json, sys, subprocess, os
out = os.path.join(os.path.dirname(__file__), '..', 'audio', 'raw')
d = json.load(open(sys.argv[1]))
want = dict(a.split('=') for a in sys.argv[2:])
for g in d['generation_links']:
    gid = g['generation_id']
    if gid not in want: continue
    dst = os.path.join(out, want[gid] + '.mp3')
    if os.path.exists(dst): continue
    for url in (g.get('fallback_download_url'), g.get('download_url')):
        if not url: continue
        r = subprocess.run(['curl', '-sfL', '-o', dst, url])
        if r.returncode == 0 and os.path.getsize(dst) > 1000:
            print('ok', want[gid]); break
    else:
        print('FAIL', want[gid])
