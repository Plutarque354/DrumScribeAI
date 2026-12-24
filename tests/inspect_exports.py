"""Compare the demo's three score formats without using alphaTab. pip install mido."""
from pathlib import Path
import sys, zipfile, json, mido
import xml.etree.ElementTree as ET
from fractions import Fraction as F
root = Path(sys.argv[1])/'Studio-Take'
with zipfile.ZipFile(root.with_suffix('.gp')) as archive:
    assert archive.testzip() is None and archive.read('VERSION')==b'7.0'
    gp = ET.fromstring(archive.read('Content/score.gpif'))
assert gp.findtext('GPVersion').startswith('7')
assert gp.findtext('Score/Title')=='Studio Take'
assert gp.findtext('Score/Artist')=='DrumScribe Sessions'
def objects(tag):
    return {e.attrib['id']:e for e in gp.findall(tag+'s/'+tag)}
voices,beats,notes,rhythms=[objects(k) for k in ('Voice','Beat','Note','Rhythm')]
articulations=[int(e.text) for e in gp.findall('.//Articulation/OutputMidiNumber')]
gp_notes=[]
for i,bar in enumerate(gp.findall('Bars/Bar')):
    for voice_id in bar.findtext('Voices').split():
        time=F(i*4)
        for beat_id in voices[voice_id].findtext('Beats').split():
            beat=beats[beat_id]
            r=rhythms[beat.find('Rhythm').attrib['ref']]
            length=F(4,{'Quarter':4,'Eighth':8,'16th':16,'32nd':32,'64th':64}[r.findtext('NoteValue')])
            for note_id in beat.findtext('Notes','').split():
                k=articulations[int(notes[note_id].findtext('InstrumentArticulation'))]
                gp_notes.append((time,k,length))
            time+=length
        assert time==F((i+1)*4)
mid=mido.MidiFile(root.with_suffix('.mid'))
m_notes=[]
pos=0
held={}
for msg in mid.tracks[0]:
    pos+=msg.time
    if msg.type=='set_tempo':assert abs(mido.tempo2bpm(msg.tempo)-105)<.1
    if msg.type=='note_on' and msg.velocity:
        assert msg.channel==9
        held[msg.note]=pos
    if msg.type=='note_off':
        at=held.pop(msg.note)
        m_notes.append((F(at,mid.ticks_per_beat), msg.note,F(pos-at,mid.ticks_per_beat)))
xml=ET.parse(root.with_suffix('.musicxml')).getroot()
ids={i.attrib['id']:int(i.findtext('midi-unpitched'))-1 for i in xml.findall('.//midi-instrument')}
xml_notes=[]
for i,bar in enumerate(xml.findall('part/measure')):
    d=int(bar.findtext('attributes/divisions'))
    t=F(i*4)
    for e in bar:
        if e.tag=='backup':t-=F(int(e.findtext('duration')),d)
        if e.tag!='note':continue
        length=F(int(e.findtext('duration')),d)
        if e.find('chord') is None:
            at=t
            t+=length
        if e.find('unpitched') is not None:
            xml_notes.append((at,ids[e.find('instrument').attrib['id']],length))
    assert t==F((i+1)*4)
assert sorted(gp_notes)==sorted(m_notes)==sorted(xml_notes)
assert len(gp_notes)==len(json.loads(root.with_suffix('.json').read_text()))
print(len(gp_notes),'onsets, mappings and durations match in GP7, MusicXML and MIDI in',i+1,'measures')
