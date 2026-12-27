"""One download for all tools here. Public servers refuse or drop a request now and then; that must not end a build."""
import sys, time, urllib.error, urllib.request

def download(url, tries=6):
    for attempt in range(1, tries + 1):
        try: return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'folio-build'}), timeout=120).read()
        except Exception as error:  # also a connection that breaks off in the middle
            lasting = isinstance(error, urllib.error.HTTPError) and error.code < 500 and error.code not in (408, 429)
            if lasting or attempt == tries: raise SystemExit(f'{url}: {error}')
            print(f'{url}: {error}, trying again', file=sys.stderr, flush=True); time.sleep(2 ** attempt)
