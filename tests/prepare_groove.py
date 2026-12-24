"""Convert paired local Groove-style WAV/MID takes to annotation manifests.
Usage: python tests/prepare_groove.py my-paired-takes benchmark-data
"""
import json,sys
from pathlib import Path
import mido
base,out=map(Path,sys.argv[1:3])
out.mkdir(parents=True,exist_ok=True)
family={36:[35,36],38:[37,38,39,40],48:[41,43,45,47,48,50],42:[22,26,42,44,46],49:[49,51,52,53,55,57,59]}
keys={k:g for g,notes in family.items() for k in notes}
count=0
for mid in sorted(base.rglob('*.mid')):
    audio=mid.with_suffix('.wav')
    if not audio.is_file():continue
    midi=mido.MidiFile(mid)
    t=0
    tempo=500000
    meter=(4,4)
    hits=[]
    constant=True
    for msg in midi:
        t+=msg.time
        if msg.type=='set_tempo':
            constant &= t==0 or msg.tempo==tempo
            if not t:tempo=msg.tempo
        if msg.type=='time_signature':
            current=(msg.numerator,msg.denominator)
            constant &= t==0 or current==meter
            if not t:meter=current
        if msg.type=='note_on' and msg.velocity and msg.note in keys:
            hits.append({'t':t,'k':keys[msg.note]})
    reference={'audio':str(audio.resolve()),'hits':hits}
    if constant:
        reference['bpm']=mido.tempo2bpm(tempo)
        step=tempo*1e-6*meter[0]*4/meter[1]
        reference['downbeats']=[i*step for i in range(int((midi.length-.04)/step)+1)]
    (out/f'{count:05}.json').write_text(json.dumps(reference))
    count+=1
print('Prepared',count,'local audio and annotation pairs')
