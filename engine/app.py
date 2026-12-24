"""Optional local media bridge. No remote fetch, storage service or user-supplied paths."""
from pathlib import Path
import io, os, shutil, subprocess, tempfile, webbrowser, zipfile, threading, sys, importlib.util
import imageio_ffmpeg, uvicorn
from fastapi import FastAPI, HTTPException, UploadFile, Request
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import Response

app = FastAPI(docs_url=None, redoc_url=None)
allowed = ['http://127.0.0.1:8765','http://localhost:8765','http://localhost:5173','http://127.0.0.1:5173','http://127.0.0.1:4173','https://plutarque354.github.io']
allowed += list(filter(None,os.getenv("DRUMSCRIBE_ORIGINS","").split(",")))
ffmpeg = shutil.which('ffmpeg') or imageio_ffmpeg.get_ffmpeg_exe()
queue = threading.Lock()
def has_demucs():
    return importlib.util.find_spec("demucs") is not None

@app.middleware('http')
async def guard(req: Request, call_next):
    if req.method=='POST' and (req.headers.get('origin') not in allowed or req.headers.get('x-drumscribe')!='1'):
        return Response('Open the local studio to process media',status_code=403)
    return await call_next(req)

app.add_middleware(CORSMiddleware, allow_origins=allowed,allow_methods=['GET','POST'], allow_headers=['X-DrumScribe','Content-Type'])
app.add_middleware(TrustedHostMiddleware,allowed_hosts=['localhost','127.0.0.1','testserver'])

@app.get('/health')
def health():
    return {'engine':'DrumScribe','ffmpeg':True,'separation':has_demucs()}

def isolate(path):
    import torch, soundfile as sf, numpy as np
    from demucs.pretrained import get_model
    from demucs.apply import apply_model
    device='cuda' if torch.cuda.is_available() else 'cpu'
    if device=='cpu':
        torch.set_num_threads(min(6,os.cpu_count() or 1))
    model=get_model('htdemucs').eval().to(device)
    samples,sr=sf.read(path,always_2d=True,dtype='float32')
    audio=torch.from_numpy(samples.T.copy())
    ref=audio.mean(0)
    scale=ref.std().clamp_min(1e-6)
    with torch.no_grad():
        pred=apply_model(model,((audio-ref.mean())/scale)[None],device=device,shifts=0,split=True,overlap=.25)[0]
    drums=pred[model.sources.index('drums')].cpu()*scale
    for name,stem in [('drums',drums),('backing',audio-drums)]:
        sf.write(path.parent/(name+'.wav'),stem.T.numpy(),sr,subtype='PCM_16')

@app.post('/process')
def process(file:UploadFile,separate:bool=False):
    if separate and not has_demucs():
        raise HTTPException(409,'Run Install-Separation.cmd, restart the engine and retry.')
    if not queue.acquire(blocking=False):
        raise HTTPException(429,'The engine is busy. Wait for the current project.')
    try:
        with tempfile.TemporaryDirectory(prefix='drumscribe-') as tmp:
            root=Path(tmp)
            with open(root/'media','wb') as f:
                shutil.copyfileobj(file.file,f)
            out=root/'converted.wav'
            cmd=[ffmpeg,'-nostdin','-v','error','-protocol_whitelist','file,pipe','-format_whitelist','mov,matroska,webm,mp3,wav,flac,ogg,aac,aiff,avi,mov,mp4,m4a,3gp,3g2,mj2','-i',str(root/'media'),'-map','0:a:0','-ac','2','-ar','44100','-c:a','pcm_s16le',str(out)]
            proc=subprocess.run(cmd,capture_output=True,timeout=600)
            if proc.returncode:
                raise HTTPException(422,'FFmpeg could not decode the audio. Check the file format and audio track.')
            if separate:
                try:
                    isolate(out)
                except Exception as err:
                    raise HTTPException(500,'Demucs failed. Check model download, free memory and PyTorch installation. '+type(err).__name__)
            data=io.BytesIO()
            with zipfile.ZipFile(data,'w') as archive:
                for p in root.glob('*.wav'):
                    archive.write(p,p.name)
            return Response(data.getvalue(),media_type='application/zip')
    finally:
        queue.release()

dist=Path(__file__).resolve().parents[1]/'dist'
if dist.exists():
    app.mount('/',StaticFiles(directory=dist,html=True))
if __name__=='__main__':
    if '--open' in sys.argv:
        threading.Timer(1.5,lambda:webbrowser.open('http://127.0.0.1:8765/')).start()
    uvicorn.run(app,host='127.0.0.1',port=8765)

