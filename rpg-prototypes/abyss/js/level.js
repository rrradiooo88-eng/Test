// Level layouts: the surface camp and procedurally dug mine floors.
'use strict';
var Level = (function () {
  function rnd(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function grid(w, h, c) { var g = []; for (var y = 0; y < h; y++) { g.push([]); for (var x = 0; x < w; x++) g[y].push(c); } return g; }
  function fill(g, x0, y0, x1, y1, c) { for (var y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (var x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) if (g[y] && g[y][x] !== undefined) g[y][x] = c; }

  /* ---------- surface camp ---------- */
  function camp() {
    var W = 26, H = 21, g = grid(W, H, '.');
    fill(g, 0, 0, W - 1, 3, '#'); fill(g, 0, 0, 1, H - 1, '#'); fill(g, W - 2, 0, W - 1, H - 1, '#');
    fill(g, 11, 0, 14, 3, ':'); // mine mouth cut into the cliff
    fill(g, 12, 4, 13, 18, ':'); fill(g, 4, 10, 21, 11, ':');
    fill(g, 8, 8, 17, 13, '=');
    var props = [
      ['arch', 12.5, 3.4], ['save', 15, 5], ['lamp', 10, 5], ['lamp', 16, 7],
      ['fire', 12.5, 10.5], ['shop', 6, 7.2], ['stall', 7.5, 13.4], ['cottage', 19, 7.2], ['crates', 9, 6], ['cart', 17, 5], ['beam', 11, 4], ['beam', 14.6, 4],
      ['well', 20, 14], ['pine', 3, 15], ['pine', 22, 17], ['oak', 4, 18], ['pine', 23, 12], ['oak', 21, 19.2], ['bush', 9, 16], ['bush', 16, 16],
      ['fence', 7, 18], ['fence', 8, 18], ['fence', 17, 18], ['fence', 18, 18], ['grass', 6, 16], ['grass', 18, 15], ['grass', 3, 11], ['rock', 23, 5], ['lamp', 6, 11.6], ['lamp', 19, 12.2],
      ['sign', 14.5, 14.6], ['crates', 22, 9.6]
    ];
    var solid = [[5, 7, 3, 2], [19, 7, 3, 2], [7, 13, 2, 1], [20, 14, 1, 1], [12, 10, 2, 1], [15, 5, 1, 1], [9, 6, 1, 1], [17, 5, 1, 1], [10, 5, 1, 1], [16, 7, 1, 1],
      [3, 15, 1, 1], [22, 17, 1, 1], [4, 18, 1, 1], [23, 12, 1, 1], [21, 19, 1, 1], [9, 16, 1, 1], [16, 16, 1, 1], [7, 18, 2, 1], [17, 18, 2, 1], [6, 11, 1, 1], [19, 12, 1, 1], [14, 14, 1, 1], [22, 9, 1, 1], [23, 5, 1, 1], [11, 4, 1, 1], [14, 4, 1, 1]];
    var npcs = [
      { id: 'elder', f: 0, x: 10.5, y: 11.6, name: '마루 할머니' },
      { id: 'merchant', f: 1, x: 6.5, y: 9.6, name: '상인 브론' },
      { id: 'smith', f: 4, x: 17.5, y: 9.4, name: '대장장이 소라' },
      { id: 'guard', f: 5, x: 11, y: 6, name: '파수꾼 덕배' },
      { id: 'girl', f: 7, x: 15.5, y: 12.6, name: '꼬마 미미', wander: 1 }
    ];
    return { kind: 'camp', g: g.map(function (r) { return r.join(''); }), props: props, solid: solid, npcs: npcs, start: [12.5, 7.5], entrance: [12.5, 2.6], name: '광부 야영지', sub: '심연 갱도 입구' };
  }

  /* ---------- mine floors ---------- */
  function mine(floor) {
    var boss = floor % 5 === 0;
    var W = boss ? 34 : 46, H = boss ? 40 : 46, g = grid(W, H, 'R'), rooms = [];
    if (boss) {
      rooms.push({ x: 13, y: 32, w: 8, h: 5 });
      rooms.push({ x: 6, y: 6, w: 22, h: 17, arena: 1 });
      fill(g, 16, 23, 17, 31, ',');
    } else {
      for (var t = 0; t < 120 && rooms.length < 12; t++) {
        var r = { w: rnd(6, 11), h: rnd(5, 9) }; r.x = rnd(2, W - r.w - 3); r.y = rnd(3, H - r.h - 3);
        if (rooms.every(function (o) { return r.x > o.x + o.w + 2 || r.x + r.w + 2 < o.x || r.y > o.y + o.h + 2 || r.y + r.h + 2 < o.y; })) rooms.push(r);
      }
    }
    rooms.forEach(function (r) { r.cx = r.x + Math.floor(r.w / 2); r.cy = r.y + Math.floor(r.h / 2); fill(g, r.x, r.y, r.x + r.w - 1, r.y + r.h - 1, ','); });
    function corridor(a, b) {
      var x = a.cx, y = a.cy, hFirst = Math.random() < .5;
      function carve(x, y) { fill(g, x, y, x + 1, y + 1, ','); }
      if (hFirst) { while (x !== b.cx) { carve(x, y); x += Math.sign(b.cx - x); } while (y !== b.cy) { carve(x, y); y += Math.sign(b.cy - y); } }
      else { while (y !== b.cy) { carve(x, y); y += Math.sign(b.cy - y); } while (x !== b.cx) { carve(x, y); x += Math.sign(b.cx - x); } }
      carve(x, y);
    }
    if (!boss) {
      // connect with a minimum spanning tree plus a couple of loops
      var inT = [0], edges = [];
      while (inT.length < rooms.length) {
        var best = null;
        inT.forEach(function (i) { rooms.forEach(function (r, j) { if (inT.indexOf(j) >= 0) return; var d = Math.abs(r.cx - rooms[i].cx) + Math.abs(r.cy - rooms[i].cy); if (!best || d < best.d) best = { i: i, j: j, d: d }; }); });
        inT.push(best.j); edges.push([best.i, best.j]);
      }
      for (var e = 0; e < 2; e++) edges.push([rnd(0, rooms.length - 1), rnd(0, rooms.length - 1)]);
      edges.forEach(function (ed) { if (ed[0] !== ed[1]) corridor(rooms[ed[0]], rooms[ed[1]]); });
    }
    // flood distances from the first room to choose the far room for the stairs
    var dist = {}, q = [[rooms[0].cx, rooms[0].cy]]; dist[rooms[0].cx + ',' + rooms[0].cy] = 0;
    while (q.length) { var c = q.shift(), d0 = dist[c[0] + ',' + c[1]]; [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (v) { var nx = c[0] + v[0], ny = c[1] + v[1], k = nx + ',' + ny; if (g[ny] && g[ny][nx] === ',' && dist[k] === undefined) { dist[k] = d0 + 1; q.push([nx, ny]); } }); }
    var far = rooms[1] || rooms[0];
    rooms.forEach(function (r) { if ((dist[r.cx + ',' + r.cy] || 0) > (dist[far.cx + ',' + far.cy] || 0)) far = r; });

    var props = [], solid = [], spawns = [], chests = [], used = {};
    function free(x, y) { return g[y] && g[y][x] === ',' && !used[x + ',' + y]; }
    function nearDoor(r, x, y) { // tiles beside a corridor opening stay clear
      for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) { var nx = x + dx, ny = y + dy; var inside = nx >= r.x && nx < r.x + r.w && ny >= r.y && ny < r.y + r.h; if (!inside && g[ny] && g[ny][nx] === ',') return true; }
      return false;
    }
    function edgeSpot(r) {
      for (var t = 0; t < 30; t++) {
        var side = rnd(0, 3), x, y;
        if (side === 0) { x = rnd(r.x, r.x + r.w - 1); y = r.y; } else if (side === 1) { x = rnd(r.x, r.x + r.w - 1); y = r.y + r.h - 1; }
        else if (side === 2) { x = r.x; y = rnd(r.y, r.y + r.h - 1); } else { x = r.x + r.w - 1; y = rnd(r.y, r.y + r.h - 1); }
        if (free(x, y) && !nearDoor(r, x, y)) return [x, y];
      }
      return null;
    }
    function place(type, x, y, isSolid) { props.push([type, x, y]); used[x + ',' + y] = 1; if (isSolid) solid.push([x, y, 1, 1]); }
    var start = rooms[0];
    var up = [start.cx, start.cy]; place('save', up[0], up[1] - 1, true);
    var stairs = null;
    if (!boss) {
      stairs = [far.cx + 0.5, far.y + 0.4];
      props.push(['arch', far.cx + 0.5, far.y - 0.2]); used[far.cx + ',' + far.y] = used[(far.cx + 1) + ',' + far.y] = 1;
    }
    rooms.forEach(function (r, i) {
      var decor = r.arena ? 14 : rnd(2, 5);
      for (var k = 0; k < decor; k++) {
        var s = edgeSpot(r); if (!s) continue;
        var t = pick(floor >= 4 ? ['crystal', 'crystal', 'stalag', 'beam', 'shroom'] : floor >= 2 ? ['shroom', 'shroom', 'stalag', 'beam', 'cart', 'crystal'] : ['stalag', 'beam', 'cart', 'crystal', 'lamp', 'shroom']);
        place(t, s[0], s[1], t !== 'shroom');
      }
      if (!r.arena && i > 0 && Math.random() < 0.38) { var cs = edgeSpot(r); if (cs) { chests.push(cs); used[cs[0] + ',' + cs[1]] = 1; solid.push([cs[0], cs[1], 1, 1]); } }
      if (i === 0 || r.arena) return;
      // a pack of monsters near the middle of the room
      var pool = FLOOR_MOBS[Math.min(floor, FLOOR_MOBS.length) - 1], n = rnd(2, 3) + Math.min(4, Math.floor(floor / 2)) + (r.w * r.h > 60 ? 1 : 0);
      var champ = Math.random() < 0.14 + floor * 0.02, type = pick(pool);
      for (var m = 0; m < n; m++) {
        var mx = r.cx + (Math.random() - .5) * (r.w - 3), my = r.cy + (Math.random() - .5) * (r.h - 3);
        spawns.push({ type: champ ? type : pick(pool), x: mx, y: my, champ: champ && m === 0, minion: champ && m > 0 });
      }
    });
    if (boss) spawns.push({ type: 'boss', x: 17, y: 12 });
    var name = floor <= 5 ? FLOOR_NAMES[floor - 1] : '끝없는 심연';
    return { kind: 'mine', floor: floor, boss: boss, g: g.map(function (r) { return r.join(''); }), props: props, solid: solid, chests: chests, spawns: spawns, start: [up[0] + 0.5, up[1] + 1.2], waypoint: [up[0], up[1] - 1], stairs: stairs, name: name, sub: '지하 ' + floor + '층' };
  }
  return { camp: camp, mine: mine };
})();
