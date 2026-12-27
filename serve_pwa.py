"""Loopback-only test server with deployment headers. HTTPS hosting needed on real devices."""
import argparse,http.server,os
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument('--dir',default='dist-web');p.add_argument('--port',type=int,default=8898);a=p.parse_args()
os.chdir(Path(a.dir).resolve())
class Handler(http.server.SimpleHTTPRequestHandler):
 def end_headers(self):
  self.send_header('Cross-Origin-Opener-Policy','same-origin')
  self.send_header('Cross-Origin-Embedder-Policy','require-corp')
  self.send_header('Cross-Origin-Resource-Policy','same-origin')
  self.send_header('X-Content-Type-Options','nosniff')
  self.send_header('Cache-Control','no-store')
  self.send_header('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-eval' 'wasm-unsafe-eval' 'unsafe-inline' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self' data:; worker-src 'self' blob:; connect-src 'self' blob: data: https://*.supabase.co https://www.googleapis.com https://tempfile.org; object-src 'none'; frame-src 'self' blob:; frame-ancestors 'self'; base-uri 'self'; form-action 'self'")
  super().end_headers()
 def log_message(self,*args):pass
 extensions_map={**http.server.SimpleHTTPRequestHandler.extensions_map,'.wasm':'application/wasm','.mjs':'text/javascript','.js':'text/javascript','.webmanifest':'application/manifest+json','.gz':'application/gzip'}
http.server.ThreadingHTTPServer(('127.0.0.1',a.port),Handler).serve_forever()
