#!/usr/bin/env python3
"""
Generate a textured 3D glTF 2.0 Binary (.glb) model of 大耳 (Da Er, Holland Lop Bunny)
by sculpting smooth parametric anatomy and projecting fur colors directly from
the 3-view reference sprites (da_er_front.png, da_er_side.png, da_er_back.png).
"""
import json
import math
import os
import struct
from PIL import Image

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS_DIR = os.path.join(BASE_DIR, "assets")
OUT_GLB = os.path.join(ASSETS_DIR, "da_er_3d.glb")

# Load reference images for color projection
img_front = Image.open(os.path.join(ASSETS_DIR, "da_er_front.png")).convert("RGBA")
img_side = Image.open(os.path.join(ASSETS_DIR, "da_er_side.png")).convert("RGBA")
img_back = Image.open(os.path.join(ASSETS_DIR, "da_er_back.png")).convert("RGBA")


def sample_image(im, u, v, fallback=(0.95, 0.94, 0.92)):
    """Bilinear-ish clamped sample from RGBA image; returns linear RGB tuple."""
    w, h = im.size
    u = max(0.02, min(0.98, u))
    v = max(0.02, min(0.98, v))
    px = int(u * (w - 1))
    py = int(v * (h - 1))
    r, g, b, a = im.getpixel((px, py))
    if a < 120:
        return fallback
    # Convert sRGB to linear for glTF vertex colors
    return ((r / 255.0) ** 2.2, (g / 255.0) ** 2.2, (b / 255.0) ** 2.2)


def srgb_to_lin(rgb):
    return tuple((c ** 2.2) for c in rgb)


def add_ellipsoid(
    verts, normals, colors, indices,
    cx, cy, cz, rx, ry, rz,
    seg_u=28, seg_v=20,
    rot_x=0.0, rot_y=0.0, rot_z=0.0,
    color_fn=None,
    deform_fn=None
):
    base_idx = len(verts)
    crx, srx = math.cos(rot_x), math.sin(rot_x)
    cry, sry = math.cos(rot_y), math.sin(rot_y)
    crz, srz = math.cos(rot_z), math.sin(rot_z)

    def rotate_vec(x, y, z):
        # X rotation
        y1 = y * crx - z * srx
        z1 = y * srx + z * crx
        x1 = x
        # Y rotation
        x2 = x1 * cry + z1 * sry
        z2 = -x1 * sry + z1 * cry
        y2 = y1
        # Z rotation
        x3 = x2 * crz - y2 * srz
        y3 = x2 * srz + y2 * crz
        z3 = z2
        return x3, y3, z3

    for iv in range(seg_v + 1):
        v = iv / seg_v
        phi = v * math.pi  # 0 (top) to pi (bottom)
        sp = math.sin(phi)
        cp = math.cos(phi)

        for iu in range(seg_u + 1):
            u = iu / seg_u
            theta = u * math.pi * 2.0
            st = math.sin(theta)
            ct = math.cos(theta)

            lx = sp * ct * rx
            ly = cp * ry
            lz = sp * st * rz

            if deform_fn:
                lx, ly, lz = deform_fn(lx, ly, lz, u, v)

            # Local normal approximation
            nx = sp * ct / max(1e-4, rx)
            ny = cp / max(1e-4, ry)
            nz = sp * st / max(1e-4, rz)
            nlen = math.sqrt(nx * nx + ny * ny + nz * nz) or 1.0
            nx, ny, nz = nx / nlen, ny / nlen, nz / nlen

            rxp, ryp, rzp = rotate_vec(lx, ly, lz)
            wx, wy, wz = cx + rxp, cy + ryp, cz + rzp
            rnx, rny, rnz = rotate_vec(nx, ny, nz)

            verts.append((wx, wy, wz))
            normals.append((rnx, rny, rnz))
            if color_fn:
                c = color_fn(wx, wy, wz, rnx, rny, rnz, u, v)
            else:
                c = srgb_to_lin((0.94, 0.93, 0.91))
            colors.append(c)

    stride = seg_u + 1
    for iv in range(seg_v):
        for iu in range(seg_u):
            a = base_idx + iv * stride + iu
            b = a + 1
            c = a + stride
            d = c + 1
            indices.extend([a, c, b, b, c, d])


def fur_color_body(wx, wy, wz, nx, ny, nz, u, v):
    """Project real 大耳 spotted fur pattern from side/back/front photos onto 3D body."""
    # Side view: head is at left (u=0 -> +Z), tail at right (u=1 -> -Z)
    u_side = (0.82 - wz) / 1.65
    v_side = (1.05 - wy) / 1.05
    c_side = sample_image(img_side, u_side, v_side, fallback=srgb_to_lin((0.92, 0.91, 0.89)))

    # Back view: x in [-0.55, 0.55], y in [0.0, 1.0]
    u_back = (wx + 0.52) / 1.04
    v_back = (1.02 - wy) / 1.02
    c_back = sample_image(img_back, u_back, v_back, fallback=srgb_to_lin((0.42, 0.39, 0.36)))

    # Blend smoothly based on normal Z
    back_w = max(0.0, min(1.0, (-nz - 0.15) * 1.4))
    # Keep chest/belly snowy white like 大耳
    if wy < 0.28 and wz > -0.1:
        white = srgb_to_lin((0.96, 0.95, 0.93))
        return white

    r = c_side[0] * (1 - back_w) + c_back[0] * back_w
    g = c_side[1] * (1 - back_w) + c_back[1] * back_w
    b = c_side[2] * (1 - back_w) + c_back[2] * back_w
    return (r, g, b)


def fur_color_head(wx, wy, wz, nx, ny, nz, u, v):
    """Project real 大耳 front face markings (butterfly nose patch, white blaze) onto 3D head."""
    # Front view: x in [-0.45, 0.45], y in [0.28, 1.05]
    u_front = (wx + 0.46) / 0.92
    v_front = (1.06 - wy) / 0.86
    c_front = sample_image(img_front, u_front, v_front, fallback=srgb_to_lin((0.95, 0.94, 0.92)))

    u_side = (0.85 - wz) / 1.65
    v_side = (1.08 - wy) / 1.08
    c_side = sample_image(img_side, u_side, v_side, fallback=srgb_to_lin((0.92, 0.91, 0.89)))

    front_w = max(0.0, min(1.0, (nz + 0.25) * 1.15))
    return (
        c_side[0] * (1 - front_w) + c_front[0] * front_w,
        c_side[1] * (1 - front_w) + c_front[1] * front_w,
        c_side[2] * (1 - front_w) + c_front[2] * front_w,
    )


def fur_color_ear(wx, wy, wz, nx, ny, nz, u, v):
    """Dark charcoal-brown velvety Holland Lop ears with soft lighter base."""
    # Top of ear slightly lighter mottled grey-brown, lower tip rich dark lop brown
    t = max(0.0, min(1.0, v))
    r = 0.34 * (1 - t) + 0.16 * t
    g = 0.31 * (1 - t) + 0.14 * t
    b = 0.29 * (1 - t) + 0.13 * t
    return srgb_to_lin((r, g, b))


def build_da_er_mesh():
    verts, normals, colors, indices = [], [], [], []

    # 1. Plump Chubby Bunny Body
    def deform_body(lx, ly, lz, u, v):
        # Slightly wider/rounder haunches at the back (-Z), tapered chest at front (+Z)
        if lz < 0:
            lx *= 1.0 + (-lz) * 0.14
            ly *= 1.0 + (-lz) * 0.08
        # Flat-ish comfy bottom so paws sit nicely
        if ly < -0.22:
            ly = -0.22 + (ly + 0.22) * 0.45
        return lx, ly, lz

    add_ellipsoid(
        verts, normals, colors, indices,
        cx=0.0, cy=0.38, cz=-0.16,
        rx=0.44, ry=0.36, rz=0.58,
        seg_u=36, seg_v=26,
        color_fn=fur_color_body,
        deform_fn=deform_body
    )

    # 2. Cute Rounded Holland Lop Head
    def deform_head(lx, ly, lz, u, v):
        # Fuller lower cheeks for adorable lop bunny silhouette
        if ly < 0:
            lx *= 1.0 + (-ly) * 0.18
        return lx, ly, lz

    add_ellipsoid(
        verts, normals, colors, indices,
        cx=0.0, cy=0.66, cz=0.36,
        rx=0.33, ry=0.31, rz=0.33,
        seg_u=32, seg_v=24,
        color_fn=fur_color_head,
        deform_fn=deform_head
    )

    # 3. Fluffy Cheek Puffs (gives the iconic chubby Holland Lop muzzle)
    for side in (-1, 1):
        add_ellipsoid(
            verts, normals, colors, indices,
            cx=side * 0.12, cy=0.57, cz=0.58,
            rx=0.14, ry=0.12, rz=0.13,
            seg_u=18, seg_v=14,
            color_fn=fur_color_head
        )

    # 4. Signature Long Floppy Lop Ears (大耳垂耳!)
    for side in (-1, 1):
        def deform_ear(lx, ly, lz, u, v, s=side):
            # Wider paddle-like tip at bottom (v near 1), curved slightly outward
            t = v
            lx *= 0.85 + 0.3 * math.sin(t * math.pi)
            lz *= 0.8 + 0.45 * math.sin(t * math.pi)
            lx += s * 0.045 * (t * t)
            return lx, ly, lz

        add_ellipsoid(
            verts, normals, colors, indices,
            cx=side * 0.34, cy=0.47, cz=0.34,
            rx=0.085, ry=0.32, rz=0.14,
            seg_u=22, seg_v=20,
            rot_z=side * 0.22,
            rot_x=0.10,
            color_fn=fur_color_ear,
            deform_fn=deform_ear
        )

    # 5. Glossy Dark Eyes + Cute White Catchlights
    dark_eye = srgb_to_lin((0.04, 0.03, 0.03))
    bright_spec = srgb_to_lin((1.0, 1.0, 1.0))
    for side in (-1, 1):
        add_ellipsoid(
            verts, normals, colors, indices,
            cx=side * 0.19, cy=0.72, cz=0.61,
            rx=0.055, ry=0.058, rz=0.048,
            seg_u=14, seg_v=12,
            color_fn=lambda *_: dark_eye
        )
        add_ellipsoid(
            verts, normals, colors, indices,
            cx=side * 0.195, cy=0.742, cz=0.652,
            rx=0.017, ry=0.017, rz=0.014,
            seg_u=10, seg_v=8,
            color_fn=lambda *_: bright_spec
        )

    # 6. Tiny Cute Pink Nose
    pink_nose = srgb_to_lin((0.94, 0.62, 0.68))
    add_ellipsoid(
        verts, normals, colors, indices,
        cx=0.0, cy=0.61, cz=0.69,
        rx=0.045, ry=0.032, rz=0.032,
        seg_u=12, seg_v=10,
        color_fn=lambda *_: pink_nose
    )

    # 7. Fluffy Cotton Tail (white with soft dark grey top)
    def tail_color(wx, wy, wz, nx, ny, nz, u, v):
        if ny > 0.35:
            return srgb_to_lin((0.36, 0.34, 0.32))
        return srgb_to_lin((0.96, 0.95, 0.94))

    add_ellipsoid(
        verts, normals, colors, indices,
        cx=0.0, cy=0.22, cz=-0.76,
        rx=0.14, ry=0.13, rz=0.16,
        seg_u=18, seg_v=14,
        color_fn=tail_color
    )

    # 8. Four Creamy-White Bunny Paws
    paw_white = srgb_to_lin((0.94, 0.92, 0.88))
    for side in (-1, 1):
        # Front paws
        add_ellipsoid(
            verts, normals, colors, indices,
            cx=side * 0.15, cy=0.11, cz=0.28,
            rx=0.095, ry=0.11, rz=0.13,
            seg_u=14, seg_v=10,
            color_fn=lambda *_: paw_white
        )
        # Hind paws
        add_ellipsoid(
            verts, normals, colors, indices,
            cx=side * 0.25, cy=0.10, cz=-0.34,
            rx=0.12, ry=0.095, rz=0.20,
            seg_u=14, seg_v=10,
            color_fn=lambda *_: paw_white
        )

    return verts, normals, colors, indices


def write_glb(path, verts, normals, colors, indices):
    pos_bytes = bytearray()
    norm_bytes = bytearray()
    col_bytes = bytearray()

    min_p = [1e9, 1e9, 1e9]
    max_p = [-1e9, -1e9, -1e9]

    for (x, y, z), (nx, ny, nz), (r, g, b) in zip(verts, normals, colors):
        pos_bytes.extend(struct.pack("<fff", x, y, z))
        norm_bytes.extend(struct.pack("<fff", nx, ny, nz))
        col_bytes.extend(struct.pack("<fff", r, g, b))
        min_p[0] = min(min_p[0], x); max_p[0] = max(max_p[0], x)
        min_p[1] = min(min_p[1], y); max_p[1] = max(max_p[1], y)
        min_p[2] = min(min_p[2], z); max_p[2] = max(max_p[2], z)

    idx_bytes = bytearray()
    for idx in indices:
        idx_bytes.extend(struct.pack("<I", idx))

    def pad4(b):
        rem = len(b) % 4
        if rem:
            b.extend(b"\x00" * (4 - rem))

    pad4(pos_bytes)
    pad4(norm_bytes)
    pad4(col_bytes)
    pad4(idx_bytes)

    off_pos = 0
    off_norm = off_pos + len(pos_bytes)
    off_col = off_norm + len(norm_bytes)
    off_idx = off_col + len(col_bytes)
    bin_blob = bytes(pos_bytes + norm_bytes + col_bytes + idx_bytes)

    gltf = {
        "asset": {"version": "2.0", "generator": "NEON OVERDRIVE DaEr 3D Sculptor"},
        "scene": 0,
        "scenes": [{"nodes": [0]}],
        "nodes": [{"mesh": 0, "name": "DaEr_Bunny_3D"}],
        "materials": [
            {
                "name": "DaEr_Fur_Material",
                "pbrMetallicRoughness": {
                    "baseColorFactor": [1.0, 1.0, 1.0, 1.0],
                    "metallicFactor": 0.05,
                    "roughnessFactor": 0.78
                }
            }
        ],
        "meshes": [
            {
                "name": "DaEr_Mesh",
                "primitives": [
                    {
                        "attributes": {
                            "POSITION": 0,
                            "NORMAL": 1,
                            "COLOR_0": 2
                        },
                        "indices": 3,
                        "material": 0
                    }
                ]
            }
        ],
        "buffers": [{"byteLength": len(bin_blob)}],
        "bufferViews": [
            {"buffer": 0, "byteOffset": off_pos, "byteLength": len(pos_bytes), "target": 34962},
            {"buffer": 0, "byteOffset": off_norm, "byteLength": len(norm_bytes), "target": 34962},
            {"buffer": 0, "byteOffset": off_col, "byteLength": len(col_bytes), "target": 34962},
            {"buffer": 0, "byteOffset": off_idx, "byteLength": len(idx_bytes), "target": 34963}
        ],
        "accessors": [
            {
                "bufferView": 0,
                "componentType": 5126,
                "count": len(verts),
                "type": "VEC3",
                "min": min_p,
                "max": max_p
            },
            {
                "bufferView": 1,
                "componentType": 5126,
                "count": len(normals),
                "type": "VEC3"
            },
            {
                "bufferView": 2,
                "componentType": 5126,
                "count": len(colors),
                "type": "VEC3"
            },
            {
                "bufferView": 3,
                "componentType": 5125,
                "count": len(indices),
                "type": "SCALAR"
            }
        ]
    }

    json_bytes = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    if len(json_bytes) % 4:
        json_bytes += b" " * (4 - (len(json_bytes) % 4))

    total_len = 12 + 8 + len(json_bytes) + 8 + len(bin_blob)
    header = struct.pack("<III", 0x46546C67, 2, total_len)
    json_chunk = struct.pack("<II", len(json_bytes), 0x4E4F534A) + json_bytes
    bin_chunk = struct.pack("<II", len(bin_blob), 0x004E4942) + bin_blob

    with open(path, "wb") as f:
        f.write(header)
        f.write(json_chunk)
        f.write(bin_chunk)

    print(f"Generated {path}: {len(verts)} vertices, {len(indices)//3} triangles, {total_len/1024:.1f} KB")


if __name__ == "__main__":
    v, n, c, idx = build_da_er_mesh()
    write_glb(OUT_GLB, v, n, c, idx)
