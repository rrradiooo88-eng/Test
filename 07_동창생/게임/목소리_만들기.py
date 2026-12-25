# 대본의 대사를 목소리 파일로 만든다. 수퍼토닉 3를 내 컴퓨터에서 돌리므로 돈이 들지 않는다.
# 쓰는 법: python 목소리_만들기.py [몇 번째 일꾼] [일꾼 수]. ffmpeg가 있어야 한다. 이미 만든 것은 건너뛴다.
import hashlib, json, os, re, subprocess, sys
import numpy as np
from supertonic import TTS
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '.목소리'); BASE = os.path.expanduser('~/.cache/supertonic3/voice_styles/')
# 바탕 목소리 둘, 섞는 정도, 목청(1보다 크면 어리게), 빠르기
CAST = {
 '유진': ('F2', 'F2', 0, 1, .95), '정아': ('F4', 'F4', 0, 1, 1.12), '소라': ('F2', 'F4', .5, 1.07, .92), '은실': ('F1', 'F4', .5, 1.04, 1.06), '윤미': ('F3', 'F4', .5, 1.04, 1.14), '선생님': ('F5', 'F5', 0, .97, .98), '수진': ('F1', 'F1', 0, .95, .92),
 '혜란': ('F1', 'F2', .5, 1.03, 1.02), '은하수': ('F3', 'F3', 0, .92, 1.02), '미숙': ('F1', 'F5', .5, 1.08, 1.1), '미란': ('F4', 'F5', .5, .96, 1.18), '남순': ('F1', 'F3', .5, .98, 1), '미령': ('F3', 'F5', .5, 1.08, 1.18), '보경': ('F2', 'F5', .5, .93, .92),
 '어머니': ('F5', 'F5', 0, .9, 1.05), '과일 할머니': ('F1', 'F1', 0, .82, .9), '안내원': ('F4', 'F5', .5, 1.02, 1.1), '옥수탕 주인': ('F3', 'F3', 0, .87, 1.05), '꼬마': ('F2', 'F2', 0, 1.25, 1.05),
 '병철': ('M2', 'M2', 0, 1.02, 1.12), '버스 기사': ('M3', 'M3', 0, .97, 1), '닭집 아저씨': ('M4', 'M4', 0, .97, 1.05), '역무원': ('M5', 'M5', 0, .96, .95), '세탁소 아저씨': ('M1', 'M1', 0, .94, 1), '만리장성 주인': ('M3', 'M1', .5, .92, 1.05), '수위': ('M5', 'M4', .5, .9, .95), '경비 아저씨': ('M4', 'M1', .5, .92, .95), '은실 아버지': ('M1', 'M3', .5, .95, .98), '반장': ('M2', 'M3', .5, 1.08, 1.12), '동창': ('M4', 'M2', .4, 1.06, 1.1), '원장': ('M5', 'M1', .5, .9, 1), '대여점 주인': ('M4', 'M4', 0, .9, 1.1), '원장 조카': ('M3', 'M3', 0, 1.06, 1.05),
 '춤 선생': ('F4', 'F3', .3, .9, 1.1), '은하수 어머니': ('F1', 'F5', .3, .8, .92), '은실 어머니': ('F5', 'F4', .4, .92, 1), '반장 누나': ('F3', 'F1', .4, 1, 1.15),
}
spoken = lambda t: re.sub(r'^\.\.\.', '', re.sub(r'\([^)]*\)', '', t)).strip()
def lines():
    seen = {}
    for l in [x for f in ('대본', '대본2_동창', '대본3_연상', '대본4_큰일') for x in open(os.path.join(HERE, f + '.txt'), encoding='utf8')]:
        m = re.match(r'\s*([가-힣]+(?: [가-힣]+)?): (.*)', l)
        if m and m[1] not in ('기태', '화면') and re.search('[가-힣]', spoken(m[2])):
            if m[1] not in CAST: raise SystemExit('목소리를 안 정한 사람: ' + m[1])
            seen[m[1] + '|' + spoken(m[2])] = (m[1], spoken(m[2]))
    for n in range(0, 72): seen[f'미숙|잔액이 {n}만 원 남으셨네요!'] = ('미숙', f'잔액이 {n}만 원 남으셨네요!')
    seen['보경|오늘은 여기까지. 신도 쉬셔야 돼.'] = ('보경', '오늘은 여기까지. 신도 쉬셔야 돼.')
    return {k: v for k, v in seen.items() if v}
path = lambda who, t: os.path.join(OUT, hashlib.md5((repr(CAST[who]) + t).encode()).hexdigest() + '.mp3')
if __name__ == '__main__':
    L = list(lines().values())
    if len(sys.argv) > 1 and sys.argv[1] == '세기': print(len(L), '개 가운데', sum(not os.path.exists(path(*x)) for x in L), '개가 없다'); raise SystemExit
    os.makedirs(OUT, exist_ok=True); me, of = (int(sys.argv[1]), int(sys.argv[2])) if len(sys.argv) > 2 else (0, 1); tts = TTS(); styles = {}
    for i, (who, t) in enumerate(L):
        f = path(who, t)
        if i % of != me or os.path.exists(f): continue
        a, b, w, pitch, speed = CAST[who]
        if who not in styles:
            A, B = json.load(open(BASE + a + '.json')), json.load(open(BASE + b + '.json'))
            for k in ('style_ttl', 'style_dp'): A[k]['data'] = (np.array(A[k]['data']) * (1 - w) + np.array(B[k]['data']) * w).tolist()
            j = os.path.join(OUT, f'{me}.json'); json.dump(A, open(j, 'w')); styles[who] = tts.get_voice_style_from_path(j)
        wav, _ = tts.synthesize(t, voice_style=styles[who], lang='ko', speed=speed / pitch, total_steps=8); y = np.squeeze(wav).astype(np.float32); y = y / max(.05, abs(y).max()) * .6
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(int(44100 * pitch)), '-ac', '1', '-i', '-', '-ar', '24000', '-b:a', '40k', f + f'.{me}.mp3'], input=y.tobytes(), check=True); os.replace(f + f'.{me}.mp3', f)
    print('끝', me)
