export const C = {
  bg: '#EEF2F8', card: '#FFFFFF', text: '#14213D', sub: '#5B6B84',
  blue: '#1F5FD6', blueSoft: '#E4ECFB',
  green: '#16875A', greenSoft: '#DDF3E8',
  amber: '#B45F06', amberSoft: '#FDEBCF',
  red: '#C0392B', redSoft: '#FCE4E1',
  line: '#E3E8F0',
};

export const statusStyle = (s: string) =>
  s === 'CRITICAL' ? { fg: C.red, bg: C.redSoft, label: 'Nghiêm trọng' }
  : s === 'WARNING' ? { fg: C.amber, bg: C.amberSoft, label: 'Cảnh báo' }
  : s === 'NORMAL' ? { fg: C.green, bg: C.greenSoft, label: 'Bình thường' }
  : { fg: C.sub, bg: C.line, label: 'Chưa có dữ liệu' };