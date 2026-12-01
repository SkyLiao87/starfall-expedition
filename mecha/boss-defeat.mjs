// All times are seconds since the confirmed defeat. Geometry and audio use these same beats.
// C8 uses the same recording at its original pitch. Each successive part is louder.
export const BOSS_DEFEAT_BEATS = [
  {start:0,    life:.32, width:.70, aspect:.86, side:.93, offset:.35, height:1.84, plates:2,  chips:3,  pitch:1,    volume:.73},
  {start:.51,  life:.36, width:.86, aspect:.88, side:-1.1, offset:.65, height:1.44, plates:4,  chips:7,  pitch:1,    volume:.857},
  {start:1.06, life:.45, width:1.13,aspect:1.02,side:.31, offset:.28, height:1.02, plates:7,  chips:11, pitch:1,    volume:1.002},
  {start:1.80, life:.42, width:1.02,aspect:.64, side:-.72,offset:.59, height:.34,  plates:10, chips:15, pitch:1,    volume:1.17},
];
export const BOSS_DEFEAT_BODY_END = 2.35;
export const BOSS_DEFEAT_SETTLE = 2.88;
export const BOSS_DEFEAT_LIFE = 3.26;
export const BOSS_DEFEAT_REDUCED = .24;
