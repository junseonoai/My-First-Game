/* 바람골 농장 — 게임 데이터 (아이템, 작물, 물고기, 주민, 꾸러미) */
'use strict';

const SEASONS = ['봄', '여름', '가을', '겨울'];
const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일'];
const DAYS_PER_SEASON = 28;
const DAY_START = 6 * 60;      // 오전 6:00
const DAY_END = 26 * 60;       // 새벽 2:00
const REAL_SEC_PER_10MIN = 5;  // 실제 5초 = 게임 속 10분

const TOOL_LEVELS = ['낡은', '구리', '강철', '황금'];
const TOOL_COLORS = [0x8a8f96, 0xd07a3a, 0xc9d3dc, 0xf2c94c];
const TOOLS = {
  hoe:   { name: '괭이',     desc: '땅을 갈아 밭을 만들어요. 강화하면 한 번에 더 넓게 갈 수 있어요.' },
  can:   { name: '물뿌리개', desc: '갈아 둔 밭에 물을 줘요. 물가에서 쓰면 물을 채워요.' },
  axe:   { name: '도끼',     desc: '나무와 그루터기, 나뭇가지를 베어요.' },
  pick:  { name: '곡괭이',   desc: '돌과 광석을 캐요. 단단한 바위는 강화된 곡괭이가 필요해요.' },
  sword: { name: '검',       desc: '슬라임을 물리치고 잡초를 베어요. B 버튼으로 휘둘러요.' },
  rod:   { name: '낚싯대',   desc: '물가를 바라보고 던져요. 입질이 오면 바로 버튼을 눌러요.' },
};
const TOOL_ORDER = ['hoe', 'can', 'axe', 'pick', 'sword', 'rod'];
const CAN_CAPACITY = [20, 35, 50, 70];

// 작물: seasons 심을 수 있는 계절, days 다 자라는 날, regrow 다시 열리는 날(0=한 번), seed 씨앗 값, sell 판매가
const CROPS = {
  turnip:     { name: '순무',   seasons: [0],    days: 4,  regrow: 0, seed: 20,  sell: 35,  energy: 10, c1: 0xf4efe4, c2: 0xa04fb0 },
  potato:     { name: '감자',   seasons: [0],    days: 6,  regrow: 0, seed: 50,  sell: 80,  energy: 12, c1: 0xb98a55, c2: 0x8a6238 },
  strawberry: { name: '딸기',   seasons: [0],    days: 8,  regrow: 4, seed: 100, sell: 60,  energy: 15, c1: 0xe8322f, c2: 0xffffff },
  cabbage:    { name: '양배추', seasons: [0],    days: 10, regrow: 0, seed: 80,  sell: 175, energy: 20, c1: 0x9fd46a, c2: 0x6fae3e },
  tomato:     { name: '토마토', seasons: [1],    days: 9,  regrow: 4, seed: 50,  sell: 60,  energy: 12, c1: 0xe3342b, c2: 0x3d8f2f },
  corn:       { name: '옥수수', seasons: [1, 2], days: 12, regrow: 4, seed: 150, sell: 50,  energy: 10, c1: 0xf6d34a, c2: 0x9ec74a },
  melon:      { name: '수박',   seasons: [1],    days: 11, regrow: 0, seed: 80,  sell: 250, energy: 30, c1: 0x2f7d32, c2: 0x173f19 },
  pepper:     { name: '고추',   seasons: [1],    days: 5,  regrow: 3, seed: 40,  sell: 40,  energy: 6,  c1: 0xd8261d, c2: 0x3f8f2c },
  pumpkin:    { name: '호박',   seasons: [2],    days: 12, regrow: 0, seed: 100, sell: 320, energy: 25, c1: 0xf08a24, c2: 0x6b8f2a },
  eggplant:   { name: '가지',   seasons: [2],    days: 5,  regrow: 5, seed: 20,  sell: 60,  energy: 10, c1: 0x5a2a7a, c2: 0x3e7f30 },
  yam:        { name: '고구마', seasons: [2],    days: 8,  regrow: 0, seed: 60,  sell: 120, energy: 18, c1: 0xb44a5a, c2: 0x7a2f3c },
};

const FISH = {
  crucian:   { name: '붕어',   sell: 30,  where: ['pond', 'river'], seasons: [0, 1, 2, 3], night: 'any', diff: 0.30, len: [10, 28], c1: 0xb39a52, c2: 0x6f5f2e },
  carp:      { name: '잉어',   sell: 45,  where: ['pond'],          seasons: [0, 1, 2],    night: 'any', diff: 0.38, len: [30, 70], c1: 0xc0843a, c2: 0x7a4f22 },
  trout:     { name: '송어',   sell: 65,  where: ['river'],         seasons: [0, 2, 3],    night: 'day', diff: 0.55, len: [25, 50], c1: 0xd9a3a8, c2: 0x6f8a8f },
  catfish:   { name: '메기',   sell: 120, where: ['river', 'pond'], seasons: [0, 1, 2],    night: 'night', diff: 0.70, len: [40, 90], c1: 0x4a4f45, c2: 0x2a2d26 },
  sweetfish: { name: '은어',   sell: 80,  where: ['river'],         seasons: [1],          night: 'day', diff: 0.60, len: [15, 28], c1: 0xbfd2b8, c2: 0x6f8f5f },
  smelt:     { name: '빙어',   sell: 50,  where: ['pond', 'river'], seasons: [3],          night: 'any', diff: 0.42, len: [8, 15],  c1: 0xe4eef2, c2: 0x9fb8c4 },
  mandarin:  { name: '쏘가리', sell: 220, where: ['river'],         seasons: [1, 2],       night: 'any', diff: 0.85, len: [25, 55], c1: 0xd8b43a, c2: 0x3a3424, rare: true },
};

// 아이템 사전
const ITEMS = {};
function defItem(id, o) { ITEMS[id] = Object.assign({ id, stack: 99, sell: 0, kind: 'misc' }, o); }

for (const [k, c] of Object.entries(CROPS)) {
  defItem(k, { name: c.name, kind: 'crop', sell: c.sell, energy: c.energy, hp: 0, model: 'crop_' + k,
    desc: `${SEASONS[c.seasons[0]]}에 거두는 작물. 출하하면 ${c.sell}G.` });
  defItem('s_' + k, { name: c.name + ' 씨앗', kind: 'seed', crop: k, sell: Math.floor(c.seed / 2), model: 'seed',
    tint: c.c1, desc: `${c.seasons.map(s => SEASONS[s]).join('·')}에 심어요. ${c.days}일이면 자라요${c.regrow ? `, 그 뒤로 ${c.regrow}일마다 또 열려요` : ''}.` });
}
for (const [k, f] of Object.entries(FISH)) {
  defItem(k, { name: f.name, kind: 'fish', sell: f.sell, energy: 15, hp: 1, model: 'fish', tint: f.c1, tint2: f.c2,
    desc: `${f.where.map(w => (w === 'pond' ? '숲속 연못' : '남쪽 강')).join('·')}에서 잡혀요.` });
}

defItem('leek',       { name: '달래',       kind: 'forage', sell: 30,  energy: 12, model: 'leek',      desc: '봄 숲에서 나는 향긋한 나물.' });
defItem('dandelion',  { name: '민들레',     kind: 'forage', sell: 25,  energy: 8,  model: 'flower', tint: 0xf4d23a, desc: '봄에 피는 노란 꽃. 잎은 먹을 수 있어요.' });
defItem('berry',      { name: '산딸기',     kind: 'forage', sell: 40,  energy: 10, model: 'berry',     desc: '여름 숲의 새콤한 열매.' });
defItem('wildflower', { name: '들꽃',       kind: 'forage', sell: 35,  energy: 0,  model: 'flower', tint: 0xe86fb0, desc: '여름 들판에 피는 분홍 꽃.' });
defItem('mushroom',   { name: '버섯',       kind: 'forage', sell: 50,  energy: 15, model: 'mushroom',  desc: '가을 숲 그늘에서 자라요.' });
defItem('chestnut',   { name: '밤',         kind: 'forage', sell: 45,  energy: 12, model: 'chestnut',  desc: '가을에 떨어지는 알밤.' });
defItem('winterroot', { name: '겨울뿌리',   kind: 'forage', sell: 60,  energy: 14, model: 'root',      desc: '눈 아래에서 캐는 뿌리.' });
defItem('holly',      { name: '호랑가시',   kind: 'forage', sell: 55,  energy: 0,  model: 'holly',     desc: '겨울에도 푸른 잎과 빨간 열매.' });

defItem('wood',    { name: '나무',        kind: 'material', sell: 2,   model: 'wood',  desc: '나무를 베면 얻어요. 쓸 곳이 많아요.' });
defItem('fiber',   { name: '섬유',        kind: 'material', sell: 1,   model: 'fiber', desc: '잡초를 베면 얻는 질긴 풀.' });
defItem('jelly',   { name: '슬라임 젤리', kind: 'material', sell: 8,   model: 'jelly', desc: '말랑말랑. 밤의 숲에서 슬라임을 물리치면 나와요.' });
defItem('stone',   { name: '돌',          kind: 'mineral',  sell: 2,   model: 'ore', tint: 0x9a9a92, desc: '흔한 돌. 꾸러미에 필요해요.' });
defItem('copper',  { name: '구리 광석',   kind: 'mineral',  sell: 5,   model: 'ore', tint: 0xd07a3a, desc: '도구를 구리로 강화할 때 써요.' });
defItem('iron',    { name: '철 광석',     kind: 'mineral',  sell: 10,  model: 'ore', tint: 0xc9d3dc, desc: '채석장에서 캐요. 강철 강화에 필요해요.' });
defItem('gold',    { name: '금 광석',     kind: 'mineral',  sell: 25,  model: 'ore', tint: 0xf2c94c, desc: '채석장 깊은 곳의 반짝이는 광석.' });
defItem('crystal', { name: '수정',        kind: 'mineral',  sell: 80,  model: 'crystal', desc: '보랏빛으로 빛나는 귀한 돌.' });

defItem('bread',    { name: '빵',     kind: 'food', sell: 30, energy: 50, hp: 2, model: 'bread',    desc: '든든한 빵. 기력 +50, 하트 1칸.' });
defItem('riceball', { name: '주먹밥', kind: 'food', sell: 15, energy: 25, hp: 1, model: 'riceball', desc: '간단한 주먹밥. 기력 +25, 하트 반 칸.' });

defItem('sprinkler',  { name: '스프링클러',      kind: 'place', sell: 50,  model: 'sprinkler',  tint: 0xd07a3a, desc: '밭에 두면 매일 아침 위·아래·양옆 4칸에 물을 줘요.' });
defItem('sprinkler2', { name: '고급 스프링클러', kind: 'place', sell: 120, model: 'sprinkler', tint: 0xf2c94c, desc: '매일 아침 둘레 8칸에 물을 줘요.' });

// 상점
const SHOP_FOOD = [['riceball', 60], ['bread', 120]];
const BACKPACK = [{ size: 27, price: 1500 }, { size: 36, price: 5000 }];

// 대장간
const UPGRADE_COST = [null, { gold: 500, ore: 'copper', n: 5 }, { gold: 1500, ore: 'iron', n: 5 }, { gold: 4000, ore: 'gold', n: 5 }];
const CRAFTS = [
  { id: 'sprinkler',  gold: 100, need: [['copper', 2], ['iron', 1]] },
  { id: 'sprinkler2', gold: 300, need: [['iron', 3], ['gold', 1]] },
];

// 바위 종류
const ROCKS = {
  stone:   { hp: 2,  drop: [['stone', 1, 2]],             tint: 0x8d8a82, spot: null },
  copper:  { hp: 3,  drop: [['copper', 1, 2], ['stone', 0, 1]], tint: 0x8a837a, spot: 0xd8803a },
  iron:    { hp: 5,  drop: [['iron', 1, 2], ['stone', 0, 1]],   tint: 0x7f7c78, spot: 0xe0e6ea },
  gold:    { hp: 7,  drop: [['gold', 1, 2]],             tint: 0x7a746a, spot: 0xf7d14a },
  crystal: { hp: 6,  drop: [['crystal', 1, 1]],          tint: 0x6f6a78, spot: 0xb48af2 },
  boulder: { hp: 10, drop: [['stone', 6, 8], ['copper', 2, 3]], tint: 0x77736b, spot: null, minLevel: 1 },
};

// 마을의 종 꾸러미
const BUNDLES = [
  { id: 'spring', name: '봄의 꾸러미',     items: [['turnip', 3], ['potato', 3], ['strawberry', 2], ['cabbage', 1]], reward: { heart: 1, gold: 300 } },
  { id: 'summer', name: '여름의 꾸러미',   items: [['tomato', 3], ['corn', 3], ['melon', 1], ['pepper', 3]], reward: { item: ['sprinkler2', 3] } },
  { id: 'fall',   name: '가을의 꾸러미',   items: [['pumpkin', 1], ['eggplant', 3], ['yam', 3]], reward: { heart: 1, gold: 800 } },
  { id: 'forest', name: '숲의 꾸러미',     items: [['wood', 30], ['fiber', 10], ['leek', 1], ['mushroom', 1]], reward: { item: ['sprinkler', 4] } },
  { id: 'mine',   name: '광부의 꾸러미',   items: [['stone', 30], ['copper', 8], ['iron', 5], ['gold', 2]], reward: { energy: 30 } },
  { id: 'fish',   name: '낚시꾼의 꾸러미', items: [['crucian', 1], ['carp', 1], ['trout', 1], ['catfish', 1]], reward: { heart: 1, gold: 500 } },
];

// 주민
const NPCS = {
  dodam: {
    name: '도담 할아버지', look: { skin: 0xe6b98f, shirt: 0x6f7f5a, pants: 0x4a3f33, hair: 0xe8e4dc, hat: null, beard: true, height: 0.92 },
    loves: ['pumpkin', 'yam'], likes: ['mushroom', 'chestnut', 'potato', 'bread'], hates: ['jelly', 'stone'],
    schedule: [[0, 'home_dodam'], [7 * 60, 'towerBench'], [19 * 60, 'home_dodam']],
    intro: ['오, 자네가 그 편지를 받고 온 새 농부로구먼! 나는 이 바람골의 촌장, 도담이라네.'],
    lines: [
      '바람의 종이 울리던 시절엔 계절마다 바람이 이 골짜기를 한 바퀴 돌았지. 그립구먼.',
      '밭은 매일 물을 줘야 자란다네. 비 오는 날은 하늘이 대신 해 주지.',
      '농사일도 좋지만 쉬엄쉬엄 하게. 기력이 다하면 아무것도 못 하니.',
      '종탑 앞 제단에 골짜기의 선물을 바치면 종을 되살릴 수 있다는 전설이 있지.',
      '젊을 땐 나도 숲 너머 채석장에서 광석을 캤다네. 그 큰 바위 때문에 지금은 못 들어가지만.',
    ],
    season: [['봄바람이 좋구먼. 순무는 빨리 자라니 처음 심기 좋다네.'], ['여름엔 물을 더 잘 챙기게. 수박 하나면 꽤 벌이가 된다네.'], ['가을 호박만큼 탐스러운 게 또 있을까.'], ['겨울엔 밭이 쉰다네. 숲과 채석장, 낚시로 시간을 보내게.']],
    rain: ['비가 오는구먼. 오늘은 물뿌리개를 쉬게 해도 되겠어.'],
    close: ['자네가 온 뒤로 마을에 다시 활기가 도는 것 같구먼. 고맙네.', '내 손주 녀석이 있었으면 자네 같았을 게야. 허허.'],
    react: { love: '이, 이건…! 내가 제일 좋아하는 거라네. 정말 고맙구먼!', like: '허허, 고맙네. 잘 쓰겠네.', neutral: '마음만으로도 고맙구먼.', hate: '음… 이건 좀… 마음만 받겠네.' },
  },
  boram: {
    name: '보람', look: { skin: 0xf0c8a0, shirt: 0xe07a3a, pants: 0x3a5a8a, hair: 0x5a3220, hat: null, apron: 0xf4ead2, height: 0.88 },
    loves: ['strawberry', 'cabbage'], likes: ['turnip', 'dandelion', 'wildflower', 'berry'], hates: ['jelly', 'stone', 'fiber'],
    schedule: [[0, 'home_boram'], [8 * 60 + 30, 'shopCounter'], [17 * 60, 'plazaW'], [20 * 60, 'home_boram']],
    wedSchedule: [[0, 'home_boram'], [10 * 60, 'riverBank'], [15 * 60, 'plazaW'], [20 * 60, 'home_boram']],
    intro: ['어서 오세요! 보람 잡화점의 보람이에요. 씨앗이 필요하면 언제든지 들르세요!'],
    lines: [
      '오늘도 날씨가 좋네요! 씨앗 사러 오셨어요?',
      '가게는 아침 8시 반부터 저녁 5시까지예요. 수요일은 쉬어요!',
      '계절이 바뀌면 다른 씨앗이 들어와요. 계절이 지나면 작물은 시들어 버리니 조심하세요.',
      '배낭이 작아서 불편하시죠? 가게에서 큰 배낭으로 바꿔 드려요.',
      '빵 한 조각이면 기운이 쑥 나요. 저희 가게 빵이 제일 맛있다니까요?',
    ],
    season: [['봄에는 딸기가 최고예요! 한 번 심으면 계속 열려요.'], ['여름 고추는 금방 자라서 좋아요.'], ['가을엔 호박이 제일 비싸게 팔려요!'], ['겨울엔 씨앗이 안 들어와서 가게가 한가해요…']],
    rain: ['비 오는 날엔 손님이 없어서 심심해요.'],
    close: ['{name} 님 덕분에 가게 매상이 쑥쑥 올라요! 고마워요.', '나중에 같이 강가에 소풍 가요. 도시락은 제가 쌀게요!'],
    react: { love: '어머, 이거 제가 정말 좋아하는 거예요! 어떻게 아셨어요?!', like: '와, 고마워요! 잘 먹을게요.', neutral: '선물이요? 고맙습니다!', hate: '아… 이건… 음, 고마워요…' },
  },
  musoe: {
    name: '무쇠', look: { skin: 0xc98f62, shirt: 0x5a4a3a, pants: 0x2f2a26, hair: 0x2a2220, hat: null, apron: 0x6a4a2a, beard: true, height: 1.05, wide: 1.2 },
    loves: ['gold', 'crystal'], likes: ['copper', 'iron', 'potato', 'bread'], hates: ['wildflower', 'dandelion'],
    schedule: [[0, 'home_musoe'], [8 * 60, 'anvil'], [18 * 60, 'plazaE'], [21 * 60, 'home_musoe']],
    intro: ['…대장장이 무쇠다. 도구 손볼 일 있으면 광석이랑 돈 챙겨서 와.'],
    lines: [
      '도구는 하룻밤이면 강화해 준다. 내일 아침에 찾으러 와라.',
      '구리 곡괭이면 채석장 앞 큰 바위 정도는 부술 수 있지.',
      '스프링클러? 광석만 가져오면 만들어 주지.',
      '쇠는 두드릴수록 단단해진다. 사람도 마찬가지고.',
      '…할 말 있나? 없으면 일이나 해.',
    ],
    season: [['봄이라고 쇠가 물러지진 않아.'], ['여름 화로 앞은 지옥이다.'], ['가을은 일하기 딱 좋지.'], ['겨울엔 화로 옆이 제일 따뜻하지. 쉬다 가.']],
    rain: ['비 오는 날엔 쇠가 녹슬기 쉬워. 도구 잘 말려 둬.'],
    close: ['…네 도구는 특별히 신경 써서 벼려 주지.', '너, 제법이군. 바람골에 잘 왔다.'],
    react: { love: '…! 이 빛깔… 좋은 물건이다. 고맙다.', like: '흠, 쓸 만하군. 받아 두지.', neutral: '…뭐, 고맙다.', hate: '이런 걸 어디다 쓰라고.' },
  },
  hanui: {
    name: '하늬', look: { skin: 0xf2cfa8, shirt: 0x3f8f8a, pants: 0x6a4a7a, hair: 0x2a1f3a, hat: null, ponytail: true, height: 0.82 },
    loves: ['trout', 'berry'], likes: ['wildflower', 'crucian', 'mushroom', 'riceball'], hates: ['stone', 'jelly'],
    schedule: [[0, 'home_hanui'], [8 * 60, 'pond'], [12 * 60, 'riverBank'], [16 * 60, 'plazaS'], [20 * 60, 'home_hanui']],
    intro: ['안녕! 나는 하늬야. 숲이랑 물가가 제일 좋아. 너도 낚시 좋아해?'],
    lines: [
      '숲속 연못엔 잉어가, 남쪽 강엔 송어가 살아!',
      '밤이 되면 숲에 슬라임이 나와. 검을 꼭 챙겨!',
      '입질이 오면 바로 당겨야 해. 그다음엔 물고기를 막대 안에 붙잡아 두는 거야!',
      '메기는 밤이나 비 오는 날에 잘 잡혀.',
      '바람이 불던 시절엔 연싸움 대회도 했대. 나도 해 보고 싶다!',
    ],
    season: [['봄 숲엔 달래랑 민들레가 많아!'], ['여름엔 산딸기를 따 먹으면서 숲을 돌아다녀.'], ['가을 숲엔 버섯이랑 밤이 떨어져 있어!'], ['겨울 연못에서 빙어가 잡힌대!']],
    rain: ['비 오는 날은 물고기가 더 잘 물어!'],
    close: ['너랑 같이 있으면 시간 가는 줄 모르겠어!', '다음엔 쏘가리 잡는 법 알려 줄게. 비밀이야!'],
    react: { love: '우와아! 이거 내가 제일 좋아하는 거야! 고마워!!', like: '헤헤, 고마워!', neutral: '나 주는 거야? 고마워!', hate: '으… 이건 별로야.' },
  },
};

// 하루 부탁 거리
const REQUEST_POOL = [
  { npc: 'boram', season: [0], item: 'turnip', n: 5 }, { npc: 'boram', season: [0], item: 'leek', n: 2 },
  { npc: 'boram', season: [1], item: 'tomato', n: 3 }, { npc: 'boram', season: [2], item: 'eggplant', n: 3 },
  { npc: 'musoe', season: [0, 1, 2, 3], item: 'copper', n: 5 }, { npc: 'musoe', season: [0, 1, 2, 3], item: 'wood', n: 20 },
  { npc: 'musoe', season: [0, 1, 2, 3], item: 'iron', n: 3 },
  { npc: 'hanui', season: [0, 1, 2], item: 'crucian', n: 1 }, { npc: 'hanui', season: [0, 2, 3], item: 'trout', n: 1 },
  { npc: 'hanui', season: [1], item: 'berry', n: 3 }, { npc: 'hanui', season: [3], item: 'smelt', n: 2 },
  { npc: 'dodam', season: [0], item: 'potato', n: 3 }, { npc: 'dodam', season: [2], item: 'pumpkin', n: 1 },
  { npc: 'dodam', season: [2], item: 'mushroom', n: 2 }, { npc: 'dodam', season: [3], item: 'winterroot', n: 2 },
  { npc: 'dodam', season: [0, 1, 2, 3], item: 'stone', n: 15 }, { npc: 'boram', season: [1], item: 'corn', n: 3 },
];

const FORAGE_BY_SEASON = [['leek', 'dandelion'], ['berry', 'wildflower'], ['mushroom', 'chestnut'], ['winterroot', 'holly']];

// 한국어 조사
function josa(word, a, b) {
  const ch = word.charCodeAt(word.length - 1);
  if (ch < 0xac00 || ch > 0xd7a3) return word + b;
  return word + (((ch - 0xac00) % 28) ? a : b);
}
function itemName(id) {
  if (TOOLS[id]) return TOOLS[id].name;
  return ITEMS[id] ? ITEMS[id].name : id;
}
