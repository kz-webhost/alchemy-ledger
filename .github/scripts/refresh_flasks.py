"""Public auction data only. Never reads game files or a character profile."""
import datetime as dt
import json
import os
from pathlib import Path
import re
import subprocess
import time
import urllib.parse

BUDGET = 20  # macOS reserves the other 260 searches in each rolling hour
LEDGER = Path('.quota')
GAP = 6.4


def targets(data):
    items = {i['id']: i for i in data['items']}
    flasks = {k for k, v in items.items() if v['name'].endswith(' 영약')
              and v.get('recipe', {}).get('prof') == 'alchemy'}
    parts = {p['id'] for k in flasks for p in items[k]['recipe']['parts']}
    if data['market'] != 'KR 호드 PvP' or not flasks or not parts or not parts <= items.keys():
        raise ValueError('Missing flask catalog')
    return items, flasks, parts


def parse(html, query):
    chunks = re.findall(r'self\.__next_f\.push\(\[1,"(.*?)"\]\)</script>', html, re.S)
    text = ''.join(json.loads('"' + s + '"') for s in chunks)
    pos = text.index('"rows":')
    obj, _ = json.JSONDecoder().raw_decode(text[text.rindex('{"houses":', 0, pos):])
    if (obj.get('house') != 'kr-113' or obj.get('limited') or obj.get('unavailable') or not obj.get('ready')
            or obj.get('query') != query or obj.get('page') != 1 or not isinstance(obj.get('rows'), list)):
        raise ValueError('Unavailable, limited or mismatched auction response')
    house = next(h for h in obj['houses'] if h['region'] == 'kr' and str(h['id']) == '113'
                 and h['faction'].lower() == 'horde')
    stamp = int(dt.datetime.fromisoformat(house['fetchedAt'].replace('Z', '+00:00')).timestamp())
    if not time.time() - 86400 <= stamp <= time.time() + 60:
        raise ValueError('Invalid snapshot time')
    return stamp, obj


HEADERS = {
    "User-Agent": ("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
                   "(KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36"),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "ko-KR,ko;q=0.9",
    "Sec-Fetch-Mode": "navigate",
    "Sec-Fetch-Dest": "document",
    "Sec-Fetch-Site": "none",
    "Upgrade-Insecure-Requests": "1",
}


def fetch(query):
    url = 'https://wowf.io/ko/auction-house?' + urllib.parse.urlencode({'h': 'kr-113', 'q': query})
    # Use HTTP/2 with response compression on the hosted Linux runner.
    # No automatic redirects or retries: each search must debit the shared budget.
    cmd = ['curl', '--silent', '--show-error', '--compressed', '--http2',
           '--max-time', '20', '--write-out', '\n%{http_code}']
    for key, value in HEADERS.items():
        cmd.extend(['--header', f'{key}: {value}'])
    response = subprocess.check_output(cmd + [url])
    body, status = response.rsplit(b'\n', 1)
    if status != b'200':
        raise OSError(f'WOWF HTTP {int(status)}')
    return parse(body.decode('utf-8'), query)


def save_quota(times):
    # This orphan branch contains only reservation timestamps. Reserve before
    # sending so a cancelled run cannot cause an extra burst on retry.
    (LEDGER / 'requests.json').write_text(json.dumps(times) + '\n')
    def git(*args):
        subprocess.run(['git', '-C', str(LEDGER), *args], check=True)
    git('add', 'requests.json')
    git('commit', '-qm', 'Update search budget')
    git('push', '-q', 'origin', 'HEAD:flask-quota')


class Searches:
    def __init__(self):
        self.previous = [t for t in json.loads((LEDGER / 'requests.json').read_text())
                         if t > time.time() - 3600]
        self.times = []
        self.reserved = 0

    def __call__(self, query):
        if not self.reserved:
            self.reserved = min(13, BUDGET - len(self.previous))
            if self.reserved <= 0:
                return None
            self.deadline = time.time() + 290
            save_quota(self.previous + [self.deadline] * self.reserved)
        if len(self.times) >= self.reserved:
            return None
        while True:
            now = time.time()
            if now >= self.deadline:
                return None
            # Seconds 0..111 in each five-minute block belong to Actions.
            pause = max(0, max(self.previous + self.times, default=0) + GAP - now)
            if now % 300 > 111:
                pause = max(pause, 300 - now % 300)
            if pause <= 0:
                break
            if now + pause >= self.deadline:
                return None
            time.sleep(pause)
        self.times.append(now)
        return fetch(query)

    def close(self):
        if self.reserved:
            save_quota(self.previous + self.times)
        print(f'WOWF searches: {len(self.times)}')


def collect(data, search):
    items, flasks, parts = targets(data)
    updates = {}
    latest = {k: max((p['t'] for p in items[k]['history']), default=0) for k in flasks | parts}
    def read(query, ids):
        result = search(query)
        if result is None:
            return None
        stamp, obj = result
        for row in obj['rows']:
            k = row['id']
            if k not in ids or row['name'] != items[k]['name']:
                continue
            qty, price = row.get('quantity'), row.get('min')
            if not (type(qty) is int and qty >= 0 and type(price) is int and price >= 0
                    and (qty == 0) == (price == 0)):
                raise ValueError('Invalid quote')
            if stamp > latest[k]:
                updates[k] = {'t': stamp, 'min': price, 'qty': qty}
        if (len(ids) == 1 and obj.get('total') == len(obj['rows'])
                and all(r['id'] not in ids for r in obj['rows'])):
            k = next(iter(ids))
            if stamp > latest[k]:
                updates[k] = {'t': stamp, 'qty': 0}
        return stamp

    stamp = read('영약', flasks)
    if stamp is not None:
        # A repeated upstream snapshot normally costs just one search.
        for k in sorted(flasks | parts, key=lambda i: (latest[i], i)):
            if latest[k] < stamp and k not in updates and read(items[k]['name'], {k}) is None:
                break
    return updates


def merge(data, updates):
    items, flasks, parts = targets(data)
    changed = 0
    for k, quote in updates.items():
        if k not in flasks | parts:
            raise ValueError('Unexpected item')
        history = items[k]['history']
        if history and quote['t'] <= history[-1]['t']:
            continue
        cutoff = quote['t'] - 30 * 86400
        items[k]['history'] = [p for p in history if p['t'] >= cutoff] + [quote]
        data['flaskUpdated'] = max(data.get('flaskUpdated', 0), quote['t'])
        changed += 1
    return changed


def local_quotes(raw, now):
    result = {}
    for item, quote in json.loads(raw).items():
        price = quote.get('min', 0)
        if (set(quote) - {'t', 'qty', 'min'} or not item.isdecimal()
                or not all(type(n) is int and 0 <= n < 2**53 for n in quote.values())
                or (quote['qty'] == 0) != (price == 0)
                or quote['t'] > now + 60):
            raise ValueError('Invalid local quote')
        if quote['t'] > now - 86400:
            result[int(item)] = quote
    return result


if __name__ == '__main__':
    file = Path('data.json')
    raw = os.getenv('FLASK_SNAPSHOT')
    if raw:
        updates = local_quotes(raw, time.time())
    else:
        searches = Searches()
        try:
            updates = collect(json.loads(file.read_text()), searches)
        except (OSError, subprocess.CalledProcessError) as error:
            print(f"::warning::{error}. Keeping latest verified quotes.")
            if json.loads(file.read_text()).get('flaskUpdated', 0) < time.time() - 5400:
                raise
            updates = {}
        finally:
            searches.close()
    # Refresh before merging, so game knowledge commits made while waiting survive.
    subprocess.run(['git', 'pull', '--ff-only', 'origin', 'main'], check=True)
    data = json.loads(file.read_text())
    count = merge(data, updates)
    print(f'New observations: {count}')
    if count:
        file.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n')
        index = Path('index.html')
        index.write_text(re.sub(r'(<meta name="data-version" content=")\d+',
                                lambda m: m[1] + str(int(time.time())), index.read_text()))
