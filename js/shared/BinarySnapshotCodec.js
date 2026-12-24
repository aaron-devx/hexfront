// 10 Hz position packets: uint16 id, int16 x/z (1/80 stud, so the board may reach 400 studs from the centre), uint8 height, uint8 yaw = 8 bytes per moving unit.
export const HEADER = 8, REC = 8;
export function encodeSnapshot(tick, list) {
  const b = new ArrayBuffer(HEADER + list.length * REC), v = new DataView(b); v.setUint32(0, tick, true); v.setUint16(4, list.length, true); let o = HEADER;
  for (const u of list) { v.setUint16(o, u.id & 65535, true); v.setInt16(o + 2, Math.round(u.x * 80), true); v.setInt16(o + 4, Math.round(u.z * 80), true); v.setUint8(o + 6, Math.max(0, Math.min(255, Math.round((u.y + 3) * 12)))); v.setUint8(o + 7, Math.round(((u.yaw / (Math.PI * 2)) % 1 + 1) * 256) & 255); o += REC; }
  return b;
}
export function decodeSnapshot(buf, cb) {
  const v = new DataView(buf), n = v.getUint16(4, true); let o = HEADER;
  for (let i = 0; i < n; i++, o += REC) cb(v.getUint16(o, true), v.getInt16(o + 2, true) / 80, v.getInt16(o + 4, true) / 80, v.getUint8(o + 6) / 12 - 3, v.getUint8(o + 7) / 256 * Math.PI * 2);
  return v.getUint32(0, true);
}
