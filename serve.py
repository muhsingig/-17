# Local dev server with caching off:  python serve.py  → http://localhost:5317
import http.server, socketserver, sys
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 5317
class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()
socketserver.TCPServer.allow_reuse_address = True
with socketserver.TCPServer(('', PORT), H) as s:
    print(f'Serving on http://localhost:{PORT}')
    s.serve_forever()
