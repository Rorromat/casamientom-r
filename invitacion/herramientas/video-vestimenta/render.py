"""Render reproducible de la guía de vestimenta (57 s, vertical 1080×1920)."""
import argparse, functools, http.server, pathlib, shutil, socketserver, subprocess, threading
from playwright.sync_api import sync_playwright
HERE = pathlib.Path(__file__).resolve().parent
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
def main():
    args=argparse.ArgumentParser()
    args.add_argument('--still')
    args.add_argument('--fps', type=int, default=30)
    args.add_argument('--out', default='out/dress-code.mp4')
    opts=args.parse_args()
    (HERE/'out').mkdir(exist_ok=True)
    srv=socketserver.ThreadingTCPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(HERE)))
    threading.Thread(target=srv.serve_forever,daemon=True).start()
    with sync_playwright() as p:
        br=p.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--hide-scrollbars','--force-color-profile=srgb'])
        page=br.new_page(viewport={'width':1080,'height':1920},device_scale_factor=1)
        failures=[]
        page.on('pageerror',lambda err: failures.append(str(err)))
        page.goto(f'http://127.0.0.1:{srv.server_address[1]}/index.html?render',wait_until='networkidle')
        page.wait_for_function('window.READY_OK === true',timeout=120000)
        missing=page.evaluate('Array.from(document.images).filter(i=>!i.complete || i.naturalWidth===0).map(i=>i.src)')
        if failures or missing: raise RuntimeError((failures,missing))
        print('Ready; assets and timeline loaded',flush=True)
        if opts.still:
            for t in opts.still.split(','):
                page.evaluate('seek('+t+')')
                page.screenshot(path=str(HERE/'out'/f'still_{float(t):05.1f}.png'))
            br.close(); srv.shutdown(); return
        n=round(page.evaluate('window.DUR')*opts.fps)
        ff=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','image2pipe','-framerate',str(opts.fps),'-i','-','-c:v','libx264','-preset','medium','-crf','20','-pix_fmt','yuv420p','-movflags','+faststart',str(HERE/opts.out)],stdin=subprocess.PIPE)
        for i in range(n):
            page.evaluate('seek('+str(i/opts.fps)+')')
            ff.stdin.write(page.screenshot(type='jpeg',quality=95))
            if i%150==0: print(f'Frame {i}/{n}',flush=True)
        ff.stdin.close()
        if ff.wait()!=0: raise RuntimeError('ffmpeg failed')
        br.close()
    srv.shutdown()
    print('Completed',opts.out,flush=True)
if __name__=='__main__': main()
