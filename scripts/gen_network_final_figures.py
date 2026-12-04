#!/usr/bin/env python3
"""Vẽ các hình minh họa cho đề "Ôn tập chuyên sâu Mạng nâng cao".

Chạy: python3 scripts/gen_network_final_figures.py
Ảnh được ghi vào backend/assets/network_final_questions/.
Các hình trích từ slide được cắt từ backend/assets/network_course_slides/*.pdf
(cần poppler-utils: pdftoppm).
"""

from __future__ import annotations

import math
import subprocess
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "backend" / "assets" / "network_final_questions"
SLIDES = ROOT / "backend" / "assets" / "network_course_slides"
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
FONT_B = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
MONO = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"

INK = (30, 41, 59)
BLUE = (37, 99, 235)
GREEN = (22, 163, 74)
RED = (220, 38, 38)
GRAY = (148, 163, 184)
LIGHT = (241, 245, 249)
SCALE = 2  # vẽ gấp đôi rồi thu nhỏ cho nét mịn


def f(size: int, bold: bool = False, mono: bool = False) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(MONO if mono else (FONT_B if bold else FONT), size * SCALE)


class Canvas:
    def __init__(self, w: int, h: int, bg=(255, 255, 255)):
        self.w, self.h = w, h
        self.img = Image.new("RGB", (w * SCALE, h * SCALE), bg)
        self.d = ImageDraw.Draw(self.img)

    def s(self, *xs):
        return [int(x * SCALE) for x in xs]

    def line(self, p, q, color=INK, width=2, dash=False):
        if dash:
            self._dashed(p, q, color, width)
        else:
            self.d.line(self.s(*p, *q), fill=color, width=width * SCALE)

    def _dashed(self, p, q, color, width, seg=8, gap=6):
        dist = math.dist(p, q)
        if dist == 0:
            return
        ux, uy = (q[0] - p[0]) / dist, (q[1] - p[1]) / dist
        t = 0.0
        while t < dist:
            a = (p[0] + ux * t, p[1] + uy * t)
            e = min(t + seg, dist)
            b = (p[0] + ux * e, p[1] + uy * e)
            self.d.line(self.s(*a, *b), fill=color, width=width * SCALE)
            t += seg + gap

    def circle(self, c, r, fill=None, outline=INK, width=2, dash=False):
        if dash:
            steps = 72
            for i in range(0, steps, 2):
                a0, a1 = 2 * math.pi * i / steps, 2 * math.pi * (i + 1) / steps
                p = (c[0] + r * math.cos(a0), c[1] + r * math.sin(a0))
                q = (c[0] + r * math.cos(a1), c[1] + r * math.sin(a1))
                self.d.line(self.s(*p, *q), fill=outline, width=width * SCALE)
            return
        self.d.ellipse(self.s(c[0] - r, c[1] - r, c[0] + r, c[1] + r), fill=fill, outline=outline, width=width * SCALE)

    def text(self, xy, text, size=14, bold=False, color=INK, anchor="mm", mono=False):
        self.d.text((xy[0] * SCALE, xy[1] * SCALE), text, font=f(size, bold, mono), fill=color, anchor=anchor)

    def rect(self, box, fill=None, outline=INK, width=2, radius=0):
        b = self.s(*box)
        if radius:
            self.d.rounded_rectangle(b, radius=radius * SCALE, fill=fill, outline=outline, width=width * SCALE)
        else:
            self.d.rectangle(b, fill=fill, outline=outline, width=width * SCALE)

    def arrow(self, p, q, color=INK, width=2, head=9):
        self.line(p, q, color, width)
        ang = math.atan2(q[1] - p[1], q[0] - p[0])
        for da in (math.radians(155), math.radians(-155)):
            tip = (q[0] + head * math.cos(ang + da), q[1] + head * math.sin(ang + da))
            self.line(q, tip, color, width)

    def node(self, c, label, r=20, fill=(219, 234, 254), outline=BLUE, size=14, bold=True):
        self.circle(c, r, fill=fill, outline=outline, width=2)
        self.text(c, label, size, bold)

    def save(self, name: str):
        OUT.mkdir(parents=True, exist_ok=True)
        img = self.img.resize((self.w, self.h), Image.LANCZOS)
        img.save(OUT / name, optimize=True)
        print("ghi", name, img.size)


def label_on_edge(cv: Canvas, p, q, text, size=13, color=RED):
    mx, my = (p[0] + q[0]) / 2, (p[1] + q[1]) / 2
    w = 8 * len(text) + 10
    cv.rect((mx - w / 2, my - 11, mx + w / 2, my + 11), fill=(255, 255, 255), outline=(255, 255, 255), width=1)
    cv.text((mx, my), text, size, True, color)


def table(cv: Canvas, x, y, headers, rows, widths, row_h=34, title=None, hl=None):
    if title:
        cv.text((x + sum(widths) / 2, y - 18), title, 15, True)
    cx = x
    for h, w in zip(headers, widths):
        cv.rect((cx, y, cx + w, y + row_h), fill=(226, 232, 240), outline=INK, width=1)
        cv.text((cx + w / 2, y + row_h / 2), h, 14, True)
        cx += w
    for ri, row in enumerate(rows, start=1):
        cx = x
        for ci, (val, w) in enumerate(zip(row, widths)):
            fill = (254, 249, 195) if hl and ri - 1 in hl else (255, 255, 255)
            cv.rect((cx, y + ri * row_h, cx + w, y + (ri + 1) * row_h), fill=fill, outline=INK, width=1)
            cv.text((cx + w / 2, y + ri * row_h + row_h / 2), str(val), 15)
            cx += w


# ----------------------------------------------------------------- hình tự vẽ
def fig_dijkstra():
    cv = Canvas(560, 400)
    P = {"A": (90, 200), "B": (270, 80), "C": (270, 320), "D": (470, 80), "E": (470, 320)}
    E = [("A", "B", 4), ("A", "C", 2), ("B", "C", 1), ("B", "D", 5), ("C", "D", 8), ("C", "E", 10), ("D", "E", 2)]
    for a, b, w in E:
        cv.line(P[a], P[b], INK, 3)
    for a, b, w in E:
        label_on_edge(cv, P[a], P[b], str(w))
    for k, c in P.items():
        cv.node(c, k, r=24, size=18)
    cv.text((280, 380), "Đồ thị vô hướng, số ghi trên cạnh là trọng số (chi phí) của liên kết", 13, color=(71, 85, 105))
    cv.save("netfinal_dijkstra.png")


def fig_cluster():
    cv = Canvas(660, 380)
    cl = [
        ("Cluster 1", (130, 175), "M1", [("N1", (70, 100)), ("N2", (60, 235)), ("N3", (190, 250))], (255, 237, 213)),
        ("Cluster 2", (330, 175), "M2", [("N4", (270, 95)), ("N5", (400, 110))], (220, 252, 231)),
        ("Cluster 3", (530, 175), "M3", [("N6", (470, 255)), ("N7", (600, 105))], (219, 234, 254)),
    ]
    for name, m, ml, nodes, col in cl:
        cv.circle(m, 118, outline=GRAY, width=2, dash=True)
        cv.text((m[0], m[1] - 138 if name != "Cluster 1" else m[1] - 138), name, 14, True, (71, 85, 105))
    cv.line((130, 175), (330, 175), BLUE, 4)
    cv.line((330, 175), (530, 175), BLUE, 4)
    for name, m, ml, nodes, col in cl:
        for nl, c in nodes:
            cv.line(m, c, INK, 2)
    for name, m, ml, nodes, col in cl:
        for nl, c in nodes:
            cv.node(c, nl, r=19, fill=(255, 255, 255), outline=INK, size=13)
        cv.node(m, ml, r=24, fill=col, outline=BLUE, size=15)
    cv.text((330, 360), "M: nút chủ (master)   N: nút thường   đường xanh dày: liên kết giữa các nút chủ", 13, color=(71, 85, 105))
    cv.save("netfinal_cluster.png")


def fig_aodv_topology():
    cv = Canvas(640, 360)
    P = {"S": (70, 190), "A": (220, 90), "B": (220, 290), "C": (390, 190), "D": (560, 190), "E": (360, 40)}
    E = [("S", "A"), ("S", "B"), ("A", "C"), ("B", "C"), ("C", "D"), ("A", "E")]
    for a, b in E:
        cv.line(P[a], P[b], INK, 3)
    for k, c in P.items():
        fill = (187, 247, 208) if k == "S" else (254, 202, 202) if k == "D" else (219, 234, 254)
        cv.node(c, k, r=24, fill=fill, size=18)
    cv.text((70, 232), "nguồn", 13, color=GREEN)
    cv.text((560, 232), "đích", 13, color=RED)
    cv.text((320, 345), "Các nút nối với nhau bằng đường thẳng là hàng xóm của nhau (nghe được nhau)", 13, color=(71, 85, 105))
    cv.save("netfinal_aodv_topology.png")


def fig_aodv_table_rrep():
    cv = Canvas(640, 260)
    table(cv, 30, 50, ["Des", "Next", "Seq#", "Hop Count"], [(4, 4, 78, 1), (3, 2, 128, 2), (2, 2, 114, 1)],
          [70, 70, 80, 110], title="Bảng định tuyến hiện tại của Node 1")
    cv.rect((380, 40, 625, 170), fill=(255, 251, 235), outline=(217, 119, 6), width=2, radius=8)
    cv.text((502, 62), "Node 1 vừa nhận RREP", 14, True, (146, 64, 14))
    for i, t in enumerate(["Dest: Node 3", "Src: Node 1", "Hop Count: 2", "Seq#: 136"]):
        cv.text((400, 90 + i * 20), t, 14, anchor="lm", mono=True)
    cv.text((320, 235), "Seq# càng lớn thì thông tin về đích càng mới", 13, color=(71, 85, 105))
    cv.save("netfinal_aodv_table_rrep.png")


def fig_aodv_broken_link():
    cv = Canvas(660, 280)
    table(cv, 20, 50, ["Des", "Next", "Seq#", "Hop Count"], [(3, 1, 128, 3), (2, 1, 140, 2), (5, 5, 90, 1)],
          [60, 60, 70, 100], title="Bảng định tuyến của Node 4")
    cv.node((470, 150), "Node 4", r=34, fill=(219, 234, 254), size=13)
    cv.node((600, 150), "Node 1", r=34, fill=(254, 226, 226), outline=RED, size=13)
    cv.line((504, 150), (566, 150), RED, 3, dash=True)
    cv.text((535, 128), "✕", 24, True, RED)
    cv.node((470, 240), "Node 5", r=27, fill=(220, 252, 231), outline=GREEN, size=11)
    cv.line((470, 184), (470, 213), GREEN, 3)
    cv.text((510, 240), "vẫn liên lạc tốt", 12, color=GREEN, anchor="lm")
    cv.text((535, 95), "Node 4 mất liên lạc với Node 1", 13, True, RED)
    cv.save("netfinal_aodv_broken_link.png")


def fig_aodv_table_B():
    cv = Canvas(640, 300)
    table(cv, 20, 50, ["Des", "Next", "Seq#", "Hop Count"],
          [("D", "C", 10, 3), ("F", "C", 7, 2), ("E", "E", 4, 1), ("A", "A", 9, 1)],
          [60, 60, 70, 100], title="Bảng định tuyến của Node B")
    cv.rect((390, 60, 625, 170), fill=(254, 242, 242), outline=RED, width=2, radius=8)
    cv.text((507, 82), "B nhận RERR từ C", 14, True, RED)
    cv.text((407, 112), "Unreachable:", 14, anchor="lm", mono=True)
    cv.text((407, 134), "  D (seq 11), F (seq 8)", 14, anchor="lm", mono=True)
    cv.text((320, 280), "Các chữ cái là tên nút mạng", 13, color=(71, 85, 105))
    cv.save("netfinal_aodv_table_B.png")


def fig_olsr_mpr():
    cv = Canvas(640, 400)
    X = (320, 330)
    ang = {"A": 160, "B": 115, "C": 70, "D": 25}
    ang2 = {"P": 180, "Q": 137, "R": 92, "S": 47}

    def pos(a, r):
        return (X[0] + r * math.cos(math.radians(a)), X[1] - r * math.sin(math.radians(a)))

    N1 = {k: pos(a, 130) for k, a in ang.items()}
    N2 = {k: pos(a, 250) for k, a in ang2.items()}
    for k in N1:
        cv.line(X, N1[k], INK, 3)
    for a, b in [("A", "P"), ("A", "Q"), ("B", "Q"), ("B", "R"), ("C", "R"), ("C", "S"), ("D", "S")]:
        cv.line(N1[a], N2[b], BLUE, 2)
    for k, c in N1.items():
        cv.node(c, k, r=20, fill=(220, 252, 231), outline=GREEN, size=15)
    for k, c in N2.items():
        cv.node(c, k, r=20, fill=(254, 249, 195), outline=(202, 138, 4), size=15)
    cv.node(X, "X", r=26, fill=(187, 247, 208), outline=GREEN, size=19)
    cv.text((320, 385), "Xanh: hàng xóm cấp 1 của X   Vàng: hàng xóm cấp 2 của X (đường xanh dương: liên kết đối xứng)", 12, color=(71, 85, 105))
    cv.save("netfinal_olsr_mpr.png")


def fig_ns2_code():
    code = [
        "set ns [new Simulator]",
        "",
        '$ns at 0.1   "$cbr start"',
        '$ns at 1.0   "$ftp start"',
        '$ns at 124.0 "$cbr stop"',
        '$ns at 124.5 "$ftp stop"',
        "",
        "$ns run",
    ]
    cv = Canvas(520, 60 + 26 * len(code), bg=(30, 41, 59))
    for i, line in enumerate(code):
        cv.text((24, 34 + i * 26), line, 17, color=(226, 232, 240), anchor="lm", mono=True)
    cv.save("netfinal_ns2_code.png")


def fig_simgrid_xml():
    code = [
        '<process host="Tremblay" function="master">',
        '  <argument value="20"/>        <!-- Number of tasks -->',
        '  <argument value="50000000"/>  <!-- Computation size of tasks -->',
        '  <argument value="1000000"/>   <!-- Communication size of tasks -->',
        '  <argument value="Jupiter"/>   <!-- First slave -->',
        '  <argument value="Fafard"/>    <!-- Second slave -->',
        '  <argument value="Ginette"/>   <!-- Third slave -->',
        "</process>",
        "",
        '<host id="Tremblay" power="98095000"/>',
        '<host id="Jupiter"  power="76296000"/>',
        '<link id="6" bandwidth="41279125" latency="5.9904e-05"/>',
    ]
    cv = Canvas(640, 40 + 24 * len(code), bg=(248, 250, 252))
    for i, line in enumerate(code):
        cv.text((20, 28 + i * 24), line, 15, color=(30, 41, 59), anchor="lm", mono=True)
    cv.save("netfinal_simgrid_xml.png")


def fig_starlink_path():
    cv = Canvas(700, 330)
    sat = (350, 60)
    cv.rect((300, 40, 400, 80), fill=(219, 234, 254), outline=BLUE, width=2, radius=8)
    cv.text(sat, "Vệ tinh LEO", 14, True)
    cv.text((350, 98), "(khoảng 550 km)", 12, color=(71, 85, 105))
    # người dùng
    cv.rect((30, 215, 190, 290), fill=(220, 252, 231), outline=GREEN, width=2, radius=8)
    cv.text((110, 238), "Nhà người dùng", 14, True)
    cv.text((110, 262), "chảo + router Wi-Fi", 12)
    # gateway
    cv.rect((520, 215, 680, 290), fill=(254, 249, 195), outline=(202, 138, 4), width=2, radius=8)
    cv.text((600, 238), "Trạm gateway", 14, True)
    cv.text((600, 262), "(mặt đất)", 12)
    # Internet
    cv.rect((505, 10, 695, 60), fill=(241, 245, 249), outline=INK, width=2, radius=25)
    cv.text((600, 35), "Mạng mặt đất / Internet", 12, True)
    cv.arrow((150, 212), (305, 82), BLUE, 3)
    cv.text((190, 140), "1", 18, True, BLUE)
    cv.arrow((395, 82), (545, 212), BLUE, 3)
    cv.text((510, 140), "2", 18, True, BLUE)
    cv.arrow((600, 212), (600, 64), INK, 3)
    cv.text((625, 140), "3", 18, True, INK)
    cv.text((350, 315), "Các mũi tên đánh số là các chặng truyền dữ liệu khi người dùng gửi đi", 12, color=(71, 85, 105))
    cv.save("netfinal_starlink_path.png")


# ------------------------------------------------------------- hình từ slide
def crop_slide(pdf: str, page: int, box_pct: tuple[float, float, float, float], name: str, dpi: int = 130):
    with tempfile.TemporaryDirectory() as tmp:
        base = Path(tmp) / "p"
        subprocess.run(["pdftoppm", "-r", str(dpi), "-f", str(page), "-l", str(page), "-png",
                        str(SLIDES / pdf), str(base)], check=True)
        png = next(Path(tmp).glob("p*.png"))
        im = Image.open(png).convert("RGB")
        w, h = im.size
        l, t, r, b = box_pct
        im = im.crop((int(l * w), int(t * h), int(r * w), int(b * h)))
        OUT.mkdir(parents=True, exist_ok=True)
        im.save(OUT / name, optimize=True)
        print("ghi", name, im.size)


def slide_img(pdf: str, page: int, box_pct: tuple[float, float, float, float], dpi: int = 110) -> Image.Image:
    with tempfile.TemporaryDirectory() as tmp:
        base = Path(tmp) / "p"
        subprocess.run(["pdftoppm", "-r", str(dpi), "-f", str(page), "-l", str(page), "-png",
                        str(SLIDES / pdf), str(base)], check=True)
        im = Image.open(next(Path(tmp).glob("p*.png"))).convert("RGB")
    w, h = im.size
    l, t, r, b = box_pct
    return im.crop((int(l * w), int(t * h), int(r * w), int(b * h)))


def fig_rerr_situations():
    """Ghép ba hình minh họa tình huống phát RERR từ slide AODV (không kèm chữ giải thích)."""
    parts = [
        ("(a)", slide_img("network_k74_6.pdf", 15, (0.0, 0.18, 0.375, 0.90))),
        ("(b)", slide_img("network_k74_6.pdf", 16, (0.0, 0.19, 0.52, 0.98))),
        ("(c)", slide_img("network_k74_6.pdf", 17, (0.0, 0.19, 1.0, 0.60))),
    ]
    width = 520
    scaled = []
    for tag, im in parts:
        r = width / im.width
        scaled.append((tag, im.resize((width, int(im.height * r)), Image.LANCZOS)))
    gap, label_w = 14, 56
    total_h = sum(im.height for _, im in scaled) + gap * (len(scaled) - 1)
    canvas = Image.new("RGB", (label_w + width, total_h), "white")
    d = ImageDraw.Draw(canvas)
    y = 0
    for tag, im in scaled:
        canvas.paste(im, (label_w, y))
        d.text((8, y + im.height // 2), tag, font=ImageFont.truetype(FONT_B, 26), fill=(30, 41, 59), anchor="lm")
        d.rectangle((label_w, y, label_w + width - 1, y + im.height - 1), outline=(203, 213, 225), width=2)
        y += im.height + gap
    OUT.mkdir(parents=True, exist_ok=True)
    canvas.save(OUT / "netfinal_slide_rerr_situations.png", optimize=True)
    print("ghi netfinal_slide_rerr_situations.png", canvas.size)


def main():
    fig_dijkstra()
    fig_cluster()
    fig_aodv_topology()
    fig_aodv_table_rrep()
    fig_aodv_broken_link()
    fig_aodv_table_B()
    fig_olsr_mpr()
    fig_ns2_code()
    fig_starlink_path()
    fig_simgrid_xml()
    fig_rerr_situations()
    crop_slide("network_k74_3.pdf", 27, (0.02, 0.17, 0.98, 0.92), "netfinal_slide_csma_timing.png", dpi=110)
    crop_slide("network_k74_3.pdf", 33, (0.02, 0.15, 0.98, 0.55), "netfinal_slide_nav_fragment.png", dpi=110)
    crop_slide("network_k74_5.pdf", 36, (0.0, 0.16, 0.39, 0.63), "netfinal_slide_dijkstra.png", dpi=110)
    crop_slide("network_k74_5.pdf", 42, (0.0, 0.02, 0.40, 0.285), "netfinal_slide_bf1.png", dpi=110)
    crop_slide("network_k74_5.pdf", 43, (0.42, 0.11, 0.86, 0.45), "netfinal_slide_bf2.png", dpi=110)
    crop_slide("network_k74_5.pdf", 17, (0.18, 0.46, 0.85, 0.97), "netfinal_slide_manet_pin.png", dpi=110)
    crop_slide("network_k74_6.pdf", 5, (0.0, 0.22, 1.0, 0.88), "netfinal_slide_aodv_flow.png")
    crop_slide("network_k74_4.pdf", 4, (0.05, 0.46, 0.97, 0.93), "netfinal_slide_wsn.png")
    crop_slide("network_k74_3.pdf", 6, (0.12, 0.185, 0.72, 0.50), "netfinal_slide_exposed.png")


if __name__ == "__main__":
    main()
