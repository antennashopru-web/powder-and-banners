#!/usr/bin/env python3
"""Скачивает модели со Sketchfab (CC BY 4.0) в skf/. Токен берётся из SKETCHFAB_TOKEN и отправляется только на api.sketchfab.com."""
import json, os, sys, time, urllib.request
MODELS = {
    'cannon': '5ce4c3b2ece04e6c960ce14dd12bb0fe', 'mortar': '34bdf984f4424a87af5b9e44ffb31859',
    'horse': '6d0f9c1ce82f41048a282b6c47a50684', 'hall': 'e2c47838ebde464bbcea521c0ff5ce9e', 'house': '5fe4f1fd877f4ebd884c1c0248b28e20', 'store': 'ec96a821b1f142869b39b327698b68a5', 'barracks': '2b2a4053721c4afe9651662f449587e7', 'stable': '3366ee69c2dd4908a99f386e07faa1d6', 'foundry': '6e8297ae714547448cc6f7da8acbb247', 'arsenal': '3eb9e3b600264e2f99100fc43619497e', 'academy': 'b5eaf6f238b1490a80c682ed238a7230',
    'tower': '6c821f2aae3b4e8db5d94c6f48fb568b', 'soldier': '7fc4d303a8654908aa56711c6e3078d8', 'windmill': '92f751dab03e4a2792348a21b3673ec1', 'rock': '70fd18ec2a4a4d378d9d8c1ba878dcbc',
    'elk': '787834f9caa2474d9f1814b807c072d7', 'bear': 'bffc3c87d2d148ff8533e1cc8a11c9f1', 'boar': '30e7851e9ab14d51aff4bcd7d93836bb', 'wolf': '79bd16a8c36a45c78ccd13b84b7ca99c',
    'cabin': '60cc73cec4744fbda8395bbb9c5193ec', 'whouse': '570438bab7f94bbba71fb86b8a89bde6', 'mine': '4b5cb8b903754de4a3665b841090347b',
    'pine': 'dc3fbd9205cf4027a4455d1f415e0478', 'leaf': 'd799c08100974e1ba352fcd646cb0694', 'birch': '5f9aa7c0a3cf4298a4cac9d4cea59643',
    'castlewall': 'fca85f8450604e6f98952a2739f92672', 'cave': 'aa059550ba7543b9b5eb37d7fc19363d',
    'barrel': 'ef2024160ce640558614d2d34d1e3c47', 'crates': 'ddecbe4586594bddb4822a90c0cba222', 'wbarrow': 'b6b571899d484eb1b0f8798d1ba30d80',
    'well': '885951c7fc0646f4bb5b136475ee2f6c', 'sack': '9f4cc3c241b641f0aac43e1ffe497559', 'logs': '0bad9fd158ab4cc187857609f710a440',
    'wrack': 'c7ab4de9a61c49879a8d9083d0792567', 'coins': '08339009c87642abbcbbcb282a7153a5',
    'dragon': 'f301bd397cd6492b9df719313ecc51fe', 'musket': '8dd65888025f4b34bc2d5cf7b8cc0347', 'spear': '1c074105edcd442ca0432c05f080505d',
    'mortier': 'a931843c33b048359019263b70168207', 'siegetower': '7d08a2eb197346f5aed2dc088b17c4d6',
    'grass': '62618c3260b142cfb7ef499d75a8d21a', 'fern': '42cb7fad10ba44ecbc9ae9cf5fdd63b6', 'daisy': '0748471f99f2416a8b66b522c293720f',
}
def sg2mr(d):
    """Материалы KHR_materials_pbrSpecularGlossiness (лось, медведь, кабан) → обычные, иначе three.js не видит текстуру."""
    import struct
    magic, ver, total = struct.unpack('<III', d[:12]); l, t = struct.unpack('<II', d[12:20]); j = json.loads(d[20:20 + l]); rest = d[20 + l:]
    if 'KHR_materials_pbrSpecularGlossiness' not in j.get('extensionsUsed', []): return d
    for m in j.get('materials', []):
        e = m.get('extensions', {}).pop('KHR_materials_pbrSpecularGlossiness', None)
        if e is None: continue
        p = m.setdefault('pbrMetallicRoughness', {})
        if 'diffuseTexture' in e: p['baseColorTexture'] = e['diffuseTexture']
        if 'diffuseFactor' in e: p['baseColorFactor'] = e['diffuseFactor']
        p['metallicFactor'] = 0; p['roughnessFactor'] = 0.9
        if not m['extensions']: del m['extensions']
    for k in ('extensionsUsed', 'extensionsRequired'):
        if k in j:
            j[k] = [x for x in j[k] if x != 'KHR_materials_pbrSpecularGlossiness']
            if not j[k]: del j[k]
    b = json.dumps(j, separators=(',', ':')).encode(); b += b' ' * ((4 - len(b) % 4) % 4)
    return struct.pack('<III', magic, ver, 20 + len(b) + len(rest)) + struct.pack('<II', len(b), t) + b + rest
tok = os.environ.get('SKETCHFAB_TOKEN') or sys.exit('нужен SKETCHFAB_TOKEN')
os.makedirs(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'skf'), exist_ok=True)
def get(url, auth):
    for k in range(6):
        try:
            req = urllib.request.Request(url, headers={'Authorization': 'Token ' + tok} if auth else {})
            return urllib.request.urlopen(req, timeout=120).read()
        except urllib.error.HTTPError as e:
            if e.code != 429: raise
            time.sleep(10 * (k + 1))
    raise RuntimeError('rate limit')
only = set(sys.argv[1:])
for name, uid in MODELS.items():
    if only and name not in only: continue
    info = json.loads(get('https://api.sketchfab.com/v3/models/' + uid, False))
    assert info['license']['label'] == 'CC Attribution', (name, info['license']['label'])
    d = json.loads(get('https://api.sketchfab.com/v3/models/%s/download' % uid, True))
    data = get(d['glb']['url'], False)
    data = sg2mr(data)
    open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'skf', name + '.glb'), 'wb').write(data)
    print(name, info['name'], '—', info['user']['displayName'], len(data))
