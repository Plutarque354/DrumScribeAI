import io, sys, zipfile, os, unittest, subprocess
from pathlib import Path
from fastapi.testclient import TestClient
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root))
from engine.app import app, ffmpeg
api=TestClient(app)
headers={'origin':'http://127.0.0.1:8765','x-drumscribe':'1'}
demo=(root/'public/studio-take.mp3').read_bytes()
def post(content,sep=False):
    return api.post('/process',files={'file':('audio',content)},headers=headers,params={'separate':sep})

class Engine(unittest.TestCase):
    def test_info(self):
        self.assertTrue(api.get('/health').json()['ffmpeg'])
    def test_invalid(self):
        self.assertEqual(post(b'bad input').status_code,422)
    def test_origin(self):
        self.assertEqual(api.post('/process',files={'file':('bad',demo)}).status_code,403)
    def test_convert(self):
        data=post(demo)
        self.assertEqual(data.status_code,200,data.text[:80] if data.status_code!=200 else '')
        archive=zipfile.ZipFile(io.BytesIO(data.content))
        self.assertEqual(archive.read('converted.wav')[:4],b'RIFF')
    @unittest.skipUnless(os.getenv("TEST_DEMUCS"),"Optional model")
    def test_separate(self):
        data=post(demo,True)
        self.assertEqual(data.status_code,200,data.text[:250] if data.status_code!=200 else '')
        z=zipfile.ZipFile(io.BytesIO(data.content))
        self.assertEqual(set(z.namelist()),{'converted.wav','drums.wav','backing.wav'})
        self.assertNotEqual(z.read('backing.wav'),z.read('drums.wav'))
if __name__=='__main__':
    unittest.main()
