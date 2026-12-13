import * as THREE from "three";

type T = { title?: string; lines: [string, string][]; total: string; vat?: string; ref?: string; stamp?: string; tint?: string };

// Draws a thermal ticket onto a canvas texture.
export function ticketTexture(t: T) {
  const W = 512, H = 820;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  g.fillStyle = t.tint ?? "#fdfcf8"; g.fillRect(0, 0, W, H);
  // paper grain
  for (let i = 0; i < 2200; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.035})`; g.fillRect(Math.random() * W, Math.random() * H, 1.5, 1.5); }
  g.fillStyle = "#16080d"; g.textBaseline = "top";
  g.font = "bold 30px 'Courier New', monospace"; g.textAlign = "center";
  g.fillText(t.title ?? "DEMO SHAWARMA HOUSE", W / 2, 46);
  g.font = "22px 'Courier New', monospace";
  g.fillText("(fake) · PICKUP · OLAYA", W / 2, 88);
  if (t.ref) { g.font = "bold 76px 'Courier New', monospace"; g.fillText(`#${t.ref}`, W / 2, 132); }
  const dash = (y: number) => { g.setLineDash([10, 8]); g.lineWidth = 2; g.beginPath(); g.moveTo(34, y); g.lineTo(W - 34, y); g.stroke(); g.setLineDash([]); };
  dash(232);
  g.textAlign = "left"; g.font = "24px 'Courier New', monospace";
  t.lines.forEach(([a, b], i) => { g.fillText(a, 36, 262 + i * 44); g.textAlign = "right"; g.fillText(b, W - 36, 262 + i * 44); g.textAlign = "left"; });
  const y = 262 + t.lines.length * 44 + 26;
  dash(y);
  if (t.vat) { g.fillText("VAT 15% incl.", 36, y + 26); g.textAlign = "right"; g.fillText(t.vat, W - 36, y + 26); g.textAlign = "left"; }
  g.font = "bold 34px 'Courier New', monospace";
  g.fillText("TOTAL SAR", 36, y + 76); g.textAlign = "right"; g.fillText(t.total, W - 36, y + 76);
  g.textAlign = "center"; g.font = "20px 'Courier New', monospace";
  g.fillText("phone order · read back · confirmed", W / 2, H - 120);
  // barcode
  for (let x = 90; x < W - 90; x += 4) if (Math.random() > 0.38) g.fillRect(x, H - 86, Math.random() > 0.7 ? 3 : 1.5, 48);
  if (t.stamp) {
    g.save(); g.translate(W / 2, 420); g.rotate(-0.22);
    g.strokeStyle = "#0e9f6e"; g.fillStyle = "#0e9f6e"; g.lineWidth = 7;
    g.strokeRect(-170, -56, 340, 112); g.font = "bold 64px 'Courier New', monospace"; g.textAlign = "center"; g.textBaseline = "middle";
    g.globalAlpha = 0.85; g.fillText(t.stamp, 0, 4); g.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
