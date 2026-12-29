"""Public WoW Forever auction APIs. Only KR PvP Horde, copper per unit."""
import datetime as dt
import json
import subprocess
import time
from urllib.parse import urlencode

AZEROTH = 'https://api.azerothauctions.com/v1/public/'
FOREVER = 'https://forever-ah.com/v1/houses/37/market'
SKEW = 300  # sites report slightly different times for a single Blizzard update


def fetch(url, key=None):
    cmd = ['curl', '--silent', '--show-error', '--fail', '--compressed',
           '--max-time', '25', '-H', 'X-Client: AlchemyLedger/1.0']
    if key:
        cmd.extend(['-H', 'Authorization: Bearer ' + key])
    return json.loads(subprocess.check_output(cmd + [url]))


def timestamp(raw, now):
    value = dt.datetime.fromisoformat(raw.replace('Z', '+00:00'))
    if value.tzinfo is None or not now - 7200 <= value.timestamp() <= now + 60:
        raise ValueError('Missing timezone, stale or future snapshot')
    return int(value.timestamp())


def quote(stamp, price, qty):
    if any(type(n) is not int or not 0 < n < 2**53 for n in (price, qty)):
        raise ValueError('Invalid unit price or quantity')
    return {'t': stamp, 'min': price, 'qty': qty}


def forever(ids, now):
    params = urlencode({'ids': ','.join(map(str, sorted(ids)))})
    data = fetch(FOREVER + '?' + params)
    house = data['house']
    if (house['region'], house['ruleset_id'], house['house_id'], house['house_type']) != ('kr', 2, 113, 'real'):
        raise ValueError('Wrong auction house')
    stamp = timestamp(data['as_of'], now)
    result = {}
    for row in data['rows']:
        iid, cur = row['item']['item_id'], row['current']
        if iid in ids and cur and timestamp(cur['ts'], now) == stamp:
            result[iid] = quote(stamp, cur['min_unit'], cur['quantity'])
    # Omitted items have no quote. They are never inferred to have zero listings.
    return result


def azeroth(ids, now):
    # The service publishes a rotating public credential for all clients.
    key = fetch(AZEROTH + 'key')['key']
    params = urlencode({'region': 'kr', 'house': 'pvp-horde', 'ids': ','.join(map(str, sorted(ids)))})
    reply = fetch(AZEROTH + 'forever/prices?' + params, key)
    data, meta = reply['data'], reply['meta']
    if (meta['version'], meta['region'], data['scope']) != ('forever', 'kr', 'pvp-horde'):
        raise ValueError('Wrong auction house')
    result, empty = {}, set()
    for row in data['items']:
        iid, cur = row['id'], row['current']
        if iid not in ids or iid in data['unknown_ids']:
            continue
        if cur is None:
            empty.add(iid)
            continue
        result[iid] = quote(timestamp(cur['updated_at'], now), int(cur['min']), cur['quantity'])
    # Only explicit null for a known item in a complete, single-time batch
    # means no listings. Never use the API response generation time.
    stamps = {q['t'] for q in result.values()}
    if len(stamps) == 1 and set(result) | empty == ids:
        for iid in empty:
            result[iid] = {'t': next(iter(stamps)), 'min': 0, 'qty': 0}
    return result


def combine(*batches):
    """Prefer the latest snapshot. Within a single snapshot prefer a positive listing."""
    merged = {}
    for batch in batches:
        for iid, row in batch.items():
            old = merged.get(iid)
            if old and abs(old['t'] - row['t']) <= SKEW:
                if old['qty'] or not row['qty']:
                    continue
            elif old and old['t'] > row['t']:
                continue
            merged[iid] = row
    return merged


def collect(ids, local):
    batches = [local]
    for source in (azeroth, forever):
        try:
            rows = source(ids, time.time())
            print(f'{source.__name__}: {len(rows)}/{len(ids)} quotes')
            batches.append(rows)
        except (OSError, ValueError, KeyError, TypeError, AttributeError, subprocess.CalledProcessError) as error:
            print(f'::warning::{source.__name__} unavailable ({type(error).__name__})')
    if not any(batches):
        raise RuntimeError('No valid auction snapshots. Existing prices retained.')
    return combine(*batches)
