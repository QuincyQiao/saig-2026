// 虚构校园「豚豚大学」：楼栋代号与平面坐标（单位：米），与任何真实高校无关。
export const CAMPUS_NAME = '豚豚大学（虚构校园）';

export const BUILDINGS = [
  { id: 'MH1', name: '薄荷苑1栋', zone: '北区宿舍', x: 0, y: 0 },
  { id: 'MH3', name: '薄荷苑3栋', zone: '北区宿舍', x: 85, y: 42 },
  { id: 'MH4', name: '薄荷苑4栋', zone: '北区宿舍', x: 140, y: 70 },
  { id: 'MH7', name: '薄荷苑7栋', zone: '北区宿舍', x: 240, y: -60 },
  { id: 'QY2', name: '青柚苑2栋', zone: '东区宿舍', x: 860, y: 60 },
  { id: 'QY5', name: '青柚苑5栋', zone: '东区宿舍', x: 960, y: 240 },
  { id: 'YS3', name: '云杉苑3栋', zone: '南区宿舍', x: 140, y: 920 },
  { id: 'YS8', name: '云杉苑8栋', zone: '南区宿舍', x: 330, y: 1040 },
  { id: 'XH6', name: '星湖苑6栋', zone: '西区宿舍', x: -680, y: 440 },
  { id: 'BHST', name: '薄荷食堂', zone: '北区', x: 90, y: 260 },
  { id: 'QYST', name: '青柚食堂', zone: '东区', x: 720, y: 180 },
  { id: 'LIB', name: '豚豚图书馆', zone: '中心区', x: 420, y: 500 },
  { id: 'JX1', name: '一号教学楼', zone: '中心区', x: 580, y: 660 },
  { id: 'JX3', name: '三号教学楼', zone: '中心区', x: 240, y: 720 },
  { id: 'KD', name: '快递驿站', zone: '中心区', x: 300, y: 320 },
  { id: 'TYG', name: '体育馆', zone: '西区', x: -320, y: 820 },
  { id: 'CKL', name: '创客楼', zone: '东区', x: 1120, y: 640 },
  { id: 'GATE', name: '校门口', zone: '中心区', x: 275, y: 845 },
  { id: 'CENTRE', name: '校园服务台', zone: '中心区', x: 390, y: 477 },
  { id: 'XYS', name: '校医务室', zone: '西区', x: -220, y: 200 }
];

const byId = new Map(BUILDINGS.map((b) => [b.id, b]));

export function getBuilding(id) {
  return byId.get(id) || null;
}

export function findBuildingInText(text = '') {
  // Prefer the stated destination over the pickup landmark.
  const destination=String(text).split(/送至|带至|送到|带到|拿到|放到|归还到|运到/).at(-1);
  if(destination!==text){
    const end=findBuildingInText(destination);
    if(end)return end;
  }
  for(const b of BUILDINGS)if(text.includes(b.name)||text.includes(b.name.replace('苑','')))return b;
  if(/(?:薄荷|云杉|青柚|星湖)苑?\s*\d+栋/.test(text))return null;
  const landmarks = [
    ['校门','GATE'],['学校门口','GATE'],['校园服务','CENTRE'],['图书馆', 'LIB'], ['驿站', 'KD'], ['快递', 'KD'], ['医务室', 'XYS'],
    ['校医院', 'XYS'], ['体育馆', 'TYG'], ['操场', 'TYG'], ['创客', 'CKL'],
    ['东区', 'QY2'], ['南区', 'YS3'], ['西区', 'XH6'], ['北区', 'MH1'],
    ['教学楼', 'JX1'], ['薄荷苑','MH1'],['青柚苑','QY2'],['云杉苑','YS3'],['星湖苑','XH6'], ['食堂', 'BHST']
  ];
  for (const [kw, id] of landmarks) {
    if (text.includes(kw)) return byId.get(id) || null;
  }
  return null;
}

export function distanceMeters(aId, bId) {
  const a = byId.get(aId);
  const b = byId.get(bId);
  if (!a || !b) return Infinity;
  return Math.round(Math.hypot(a.x - b.x, a.y - b.y));
}
