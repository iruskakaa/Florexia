/* Florexia - ortak karakter çizimi (parlak 3B görünümlü, şapkasız) */
(function () {
  const F = window.F;

  function hex(c) {
    c = String(c || '#000000').replace('#', '');
    if (c.length === 3) c = c[0] + c[0] + c[1] + c[1] + c[2] + c[2];
    return [parseInt(c.slice(0, 2), 16) || 0, parseInt(c.slice(2, 4), 16) || 0, parseInt(c.slice(4, 6), 16) || 0];
  }
  function mix(c, target, t) {
    const a = hex(c);
    return 'rgb(' + Math.round(a[0] + (target[0] - a[0]) * t) + ',' + Math.round(a[1] + (target[1] - a[1]) * t) + ',' + Math.round(a[2] + (target[2] - a[2]) * t) + ')';
  }
  const lighten = (c, t) => mix(c, [255, 255, 255], t);
  const darken = (c, t) => mix(c, [0, 0, 0], t);

  function rr(c, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rad, y);
    c.lineTo(x + w - rad, y); c.quadraticCurveTo(x + w, y, x + w, y + rad);
    c.lineTo(x + w, y + h - rad); c.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    c.lineTo(x + rad, y + h); c.quadraticCurveTo(x, y + h, x, y + h - rad);
    c.lineTo(x, y + rad); c.quadraticCurveTo(x, y, x + rad, y);
    c.closePath();
  }

  function drawHair(c, hair) {
    c.fillStyle = '#3a2418';
    c.beginPath(); c.arc(0, -49, 17, Math.PI * 1.04, Math.PI * 1.96); c.closePath(); c.fill();
    if (hair === 'hair_long') {
      rr(c, -18.5, -54, 6.5, 30, 3.2); c.fill();
      rr(c, 12, -54, 6.5, 30, 3.2); c.fill();
    } else if (hair === 'hair_bun') {
      c.beginPath(); c.arc(0, -67, 7, 0, Math.PI * 2); c.fill();
    } else if (hair === 'hair_spiky') {
      for (let i = -2; i <= 2; i++) {
        c.beginPath();
        c.moveTo(i * 7 - 4.5, -63); c.lineTo(i * 7, -75); c.lineTo(i * 7 + 4.5, -63);
        c.closePath(); c.fill();
      }
    } else if (hair === 'hair_mohawk') {
      rr(c, -4.5, -76, 9, 26, 4.5); c.fill();
    } else if (hair === 'hair_twin') {
      c.beginPath(); c.arc(-19, -58, 7, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.arc(19, -58, 7, 0, Math.PI * 2); c.fill();
    }
  }

  F.drawChar = function (c, o) {
    const dead = !!o.dead;
    const body = dead ? '#d9dcee' : (o.body || '#ff7fb0');
    const head = dead ? '#eef0fa' : (o.head || '#ffe0bd');
    const shoes = dead ? '#bfc2d8' : (o.shoes || '#3b3b44');
    const hair = dead ? null : o.hair;
    const t = o.t || 0;
    const moving = !!o.moving;
    const walk = o.walk || 0;
    const bob = moving ? -Math.abs(Math.sin(walk * 2)) * 2.2 : Math.sin(t / 800) * 0.9;
    const swing = moving ? Math.sin(walk * 2) * 3.5 : 0;

    c.save();
    c.translate(o.x, o.y);
    if (o.scale) c.scale(o.scale, o.scale);
    if (dead) c.globalAlpha *= 0.62;

    // gölge
    c.fillStyle = 'rgba(0,0,0,0.28)';
    c.beginPath(); c.ellipse(0, 4, 19, 6.5, 0, 0, Math.PI * 2); c.fill();
    c.translate(0, bob);

    // bacaklar
    c.fillStyle = darken(body, 0.14);
    rr(c, -10.5 + swing * 0.35, -14, 9.5, 20, 4.7); c.fill();
    rr(c, 1 - swing * 0.35, -14, 9.5, 20, 4.7); c.fill();
    // ayakkabılar
    c.fillStyle = shoes;
    rr(c, -12 + swing * 0.35, 1, 12.5, 8, 4); c.fill();
    rr(c, -0.5 - swing * 0.35, 1, 12.5, 8, 4); c.fill();

    // kollar
    c.fillStyle = darken(body, 0.22);
    c.save(); c.translate(-16, -33); c.rotate(0.32 + (moving ? swing * 0.05 : 0));
    rr(c, -5, -3, 10.5, 24, 5.2); c.fill(); c.restore();
    c.save(); c.translate(16, -33); c.rotate(-0.32 - (moving ? swing * 0.05 : 0));
    rr(c, -5.5, -3, 10.5, 24, 5.2); c.fill(); c.restore();

    // gövde
    let g = c.createRadialGradient(-7, -34, 2, 0, -25, 36);
    g.addColorStop(0, lighten(body, 0.5));
    g.addColorStop(0.45, body);
    g.addColorStop(1, darken(body, 0.32));
    c.fillStyle = g;
    rr(c, -15.5, -42, 31, 34, 15.5); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.22)';
    c.beginPath(); c.ellipse(-7, -33, 5, 8, -0.5, 0, Math.PI * 2); c.fill();

    // kafa
    g = c.createRadialGradient(-6, -56, 2, 0, -49, 25);
    g.addColorStop(0, lighten(head, 0.55));
    g.addColorStop(0.5, head);
    g.addColorStop(1, darken(head, 0.3));
    c.fillStyle = g;
    c.beginPath(); c.arc(0, -49, 16.5, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.5)';
    c.beginPath(); c.ellipse(-7, -58, 4.6, 3.2, -0.6, 0, Math.PI * 2); c.fill();

    // yüz
    if (dead) {
      c.strokeStyle = '#7f84a8'; c.lineWidth = 2; c.lineCap = 'round';
      c.beginPath();
      c.moveTo(-9, -52); c.lineTo(-4, -47); c.moveTo(-4, -52); c.lineTo(-9, -47);
      c.moveTo(4, -52); c.lineTo(9, -47); c.moveTo(9, -52); c.lineTo(4, -47);
      c.stroke();
    } else {
      c.fillStyle = '#2b1b26';
      c.beginPath(); c.ellipse(-5.6, -49.5, 2, 2.6, 0, 0, Math.PI * 2); c.ellipse(5.6, -49.5, 2, 2.6, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.85)';
      c.beginPath(); c.arc(-6.2, -50.4, 0.75, 0, Math.PI * 2); c.arc(5, -50.4, 0.75, 0, Math.PI * 2); c.fill();
      c.strokeStyle = 'rgba(60,25,35,0.55)'; c.lineWidth = 1.4; c.lineCap = 'round';
      c.beginPath(); c.arc(0, -45.5, 3.2, 0.18 * Math.PI, 0.82 * Math.PI); c.stroke();
    }

    // saç (şapka yok)
    if (hair) drawHair(c, hair);

    // silah
    if (o.weapon && !dead) {
      c.fillStyle = o.weapon.color || '#2b2b33';
      if (o.weapon.type === 'knife') {
        c.beginPath(); c.moveTo(13, -24); c.lineTo(35, -34); c.lineTo(36, -29); c.lineTo(15, -19); c.closePath(); c.fill();
        c.fillStyle = 'rgba(20,10,25,0.7)'; rr(c, 10, -23, 8, 5, 2); c.fill();
      } else {
        rr(c, 13, -30, 19, 7, 3); c.fill();
        rr(c, 15, -24, 6, 10, 2.5); c.fill();
      }
    }
    c.restore();
  };
})();
