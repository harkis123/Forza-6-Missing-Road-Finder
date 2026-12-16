// An illustrative map with five test gaps. No game assets or remote tiles.
export function example() {
  const map = document.createElement('canvas');
  map.width = 1500;
  map.height = 900;
  const c = map.getContext('2d');
  c.fillStyle = '#172831';
  c.fillRect(0, 0, 1500, 900);
  function stroke(path, color, size) {
    c.strokeStyle = color;
    c.lineWidth = size;
    c.lineCap = c.lineJoin = 'round';
    c.stroke(typeof path === 'string' ? new Path2D(path) : path);
  }
  function fill(path, color) {
    c.fillStyle = color;
    c.fill(new Path2D(path));
  }
  const coast = 'M0 0 H1500 V126 Q1220 130 1270 280 T1100 450 Q1050 480 1080 600 T845 930 H0Z';
  stroke(coast, '#223742', 36);
  fill(coast, '#30403c');
  c.save();
  c.clip(new Path2D(coast));
  for (let i = 1; i < 32; i++) {
    c.beginPath();
    for (let j = 0; j <= 200; j++) {
      const t = j * Math.PI / 100;
      const r = i * 19 + 26 * Math.cos(5*t + i*.12) + 10 * Math.sin(8*t - i*.1);
      c.lineTo(220 + r * Math.cos(t), 250 + r * .8 * Math.sin(t));
    }
    c.lineWidth = 1.4;
    c.strokeStyle = '#40534c';
    c.stroke();
  }
  c.save();
  c.translate(765, 156);
  c.rotate(-.23);
  for (let x = -2; x < 10; x++) {
    for (let y = -2; y < 9; y++) {
      const w = 54 + (x % 3) * 2;
      if (x + y > 13 || (x < 0 && y > 5)) continue;
      c.fillStyle = '#50605f';
      c.fillRect(x*64,y*49,w,40);
      c.fillStyle = '#43514f';
      c.fillRect(x*64+4,y*49+4,20,32);
    }
  }
  c.restore();
  stroke('M-10 695 Q200 510 500 630 T1200 615', '#172831', 47);
  for (const p of [
    'M345 890 Q530 710 445 540 T610 339 Q790 375 780 200 T695 -40',
    'M-10 241 Q220 242 196 424 T477 537 L708 500 L1270 380',
    'M60 -15 Q250 146 390 120 T555 255 Q520 338 420 385 T166 730 L244 935',
    'M680 75 L1200 -35 M624 175 L1310 24 M721 266 L1310 137 M682 362 L1290 224',
    'M838 -35 L971 540 M954 -56 L1086 520 M1060 -75 L1196 450 M1160 -55 L1280 420',
    'M634 455 L706 686 Q721 780 918 760 M406 812 L680 861 L813 594 L993 555',
    'M50 790 C120 660 453 730 352 510 C260 315 552 375 590 212',
    'M-30 425 C250 530 306 160 500 270 S725 446 782 531',
  ]) stroke(p, '#90a5a3', 4);
  c.restore();
  const motorway = 'M-40 780 C380 888 573 410 766 404 S1150 314 1120 -40';
  stroke(motorway, '#15212a', 24);
  stroke(motorway, '#dfcba2', 16);
  stroke(motorway, '#34434a', 4);
  const routes = [
    'M52 -20 C-20 174 376 56 343 186 S78 156 112 325 S336 376 392 452 S331 858 637 928',
    'M425 -25 Q426 202 590 212 C798 221 490 555 760 557 S957 680 901 905',
    'M-30 518 Q123 638 316 527 T696 472 Q866 492 938 354 T1170 309 Q1324 232 1300 -15',
    'M208 909 Q329 683 493 722 S826 844 966 664 Q1059 554 1001 360 T895 -10'
  ];
  for (const path of routes) {
    stroke(path, '#233139', 14);
    stroke(path, '#e3ece5', 8);
  }
  for (const [x,y,text] of [[225,312,'HIGHLANDS'],[830,190,'OLD TOWN'],[666,665,'RIVERSIDE'],[1220,740,'THE BAY']]) {
    c.font = 'bold 20px Segoe UI, sans-serif';
    c.textAlign = 'center';
    c.letterSpacing = '3px';
    c.lineWidth = 6;
    c.strokeStyle = '#223039';
    c.strokeText(text, x, y);
    c.fillStyle = '#f3f5ef';
    c.fillText(text,x,y);
  }
  for (const [x,y] of [[392,452],[590,212],[760,557],[1001,360],[493,722]]) {
    c.beginPath();
    c.arc(x,y,15,0,Math.PI*2);
    c.fillStyle = '#33444b';
    c.fill();
    c.strokeStyle = '#e3ece5';
    c.lineWidth = 6;
    c.stroke();
  }
  for (const path of [
    'M112 325 C127 400 180 418 245 420',
    'M425 24 Q442 172 552 205',
    'M1001 360 Q979 282 957 201',
    'M610 740 Q742 757 831 736',
    'M671 526 Q694 557 760 557'
  ]) {
    stroke(path, '#293637', 20);
    stroke(path, '#808080', 11);
  }
  return map;
}
