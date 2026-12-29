"""Public auction data only. Never reads game files or a character profile."""
import auction_sources
import json
import os
from pathlib import Path
import re
import subprocess
import time


def targets(data):
    items = {i['id']: i for i in data['items']}
    flasks = {k for k, v in items.items() if v['name'].endswith(' 영약')
              and v.get('recipe', {}).get('prof') == 'alchemy'}
    parts = {p['id'] for k in flasks for p in items[k]['recipe']['parts']}
    if data['market'] != 'KR 호드 PvP' or not flasks or not parts or not parts <= items.keys():
        raise ValueError('Missing flask catalog')
    return items, flasks, parts


def merge(data, updates):
    items, flasks, parts = targets(data)
    changed = 0
    for k, quote in updates.items():
        if k not in flasks | parts:
            raise ValueError('Unexpected item')
        history = items[k]['history']
        if history:
            prev = history[-1]
            delta = quote['t'] - prev['t']
            if delta <= 0:
                continue
            if (delta <= auction_sources.SKEW and prev.get('min', 0) == quote.get('min', 0)
                    and prev.get('qty') == quote['qty']):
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
    _, flasks, parts = targets(json.loads(file.read_text()))
    local = local_quotes(raw, time.time()) if raw else {}
    if not set(local) <= flasks | parts:
        raise ValueError('Unexpected local item')
    updates = auction_sources.collect(flasks | parts, local)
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
