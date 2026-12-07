#!/usr/bin/env python3
"""
Generate a realistic, high-detail 3D glTF 2.0 Binary (.glb) model of 大耳 (Da Er)
with an embedded 1024x1024 photographic UV texture projected directly from
the 3-view reference photos (da_er_front.png, da_er_side.png, da_er_back.png).
"""
import io
import json
import math
import os
import struct
from PIL import Image, ImageFilter

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS_DIR = os.path.join(BASE_DIR, "assets")
OUT_GLB = os.path.join(ASSETS_DIR, "da_er_3d.glb")

# Load high-res 3-view reference sprites
img_front = Image.open(os.path.join(ASSETS_DIR, "da_er_front.png")).convert("RGBA")
img_side = Image.open(os.path.join(ASSETS_DIR, "da_er_side.png")).convert("RGBA")
img_back = Image.open(os.path.join(ASSETS_DIR, "da_er_back.png")).convert("RGBA")

# Preload pixel accessors for fast bilinear sampling
px_front, wf, hf = img_front.load(), img_front.size[0], img_front.size[1]
px_side, ws, hs = img_side.load(), img_side.size[0], img_side.size[1]
px_back, wb, hb = img_back.load(), img_back.size[0], img_back.size[1]


def bilerp_rgba(px, w, h, u, v):
    u = max(0.0, min(1.0, u)) * (w - 1)
    v = max(0.0, min(1.0, v)) * (h - 1)
    x0 = int(u); y0 = int(v)
    x1 = min(w - 1, x0 + 1); y1 = min(h - 1, y0 + 1)
    fx = u - x0; fy = v - y0

    c00 = px[x0, y0]; c10 = px[x1, y0]
    c01 = px[x0, y1]; c11 = px[x1, y1]
    out = []
    for k in range(4):
        top = c00[k] * (1 - fx) + c10[k] * fx
        bot = c01[k] * (1 - fx) + c11[k] * fx
        out.append(top * (1 - fy) + bot * fy)
    return out


def project_photo_color(x, y, z, nx, ny, nz):
    """
    Tri-view photographic projection from 大耳's real front, side, and back photos.
    World coords:
      x in [-0.46, 0.46] (right = +X)
      y in [ 0.00, 1.00] (up    = +Y)
      z in [-0.76, 0.78] (front = +Z, nose at +0.78, tail at -0.76)
    """
    # Front photo: u goes left->right (-x -> +x), v goes top->bottom (y=1 -> y=0)
    uf = (x + 0.44) / 0.88
    vf = (1.00 - y) / 1.00
    cf = bilerp_rgba(px_front, wf, hf, uf, vf)

    # Side photo: bunny faces LEFT in photo (nose at u=0 -> z=+0.78, tail at u=1 -> z=-0.76)
    us = (0.78 - z) / 1.54
    vs = (1.00 - y) / 1.00
    cs = bilerp_rgba(px_side, ws, hs, us, vs)

    # Back photo: looking at back from -Z, left of image is -X, right is +X
    ub = (x + 0.44) / 0.88
    vb = (0.96 - y) / 0.96
    cb = bilerp_rgba(px_back, wb, hb, ub, vb)

    # Smooth view weights based on surface normal + position
    w_front = max(0.0, nz) ** 1.6 * (1.0 if z > 0.05 else 0.15) * (cf[3] / 255.0)
    w_back = max(0.0, -nz) ** 1.6 * (1.0 if z < -0.05 else 0.15) * (cb[3] / 255.0)
    w_side = (abs(nx) ** 1.2 + max(0.0, ny) * 0.65 + 0.25) * (cs[3] / 255.0)

    # Boost front photo strongly on the face/muzzle area so 大耳's real face is razor sharp
    if z > 0.35 and y > 0.38 and cf[3] > 180:
        w_front *= 3.2

    # Boost back photo on the rear rump/tail
    if z < -0.25 and cb[3] > 180:
        w_back *= 2.4

    wsum = w_front + w_back + w_side
    if wsum < 1e-4:
        return (238, 235, 230)

    r = (cf[0] * w_front + cs[0] * w_side + cb[0] * w_back) / wsum
    g = (cf[1] * w_front + cs[1] * w_side + cb[1] * w_back) / wsum
    b = (cf[2] * w_front + cs[2] * w_side + cb[2] * w_back) / wsum
    return (int(max(0, min(255, r))), int(max(0, min(255, g))), int(max(0, min(255, b))))


def eval_bunny_surface(theta, phi):
    """
    Smooth unified anatomical Holland Lop bunny body + head + cheeks + rump + tail.
    Uses spherical parameterization (theta in [0, 2pi], phi in [0, pi]) mapped along
    the bunny's spine with realistic Lop proportions matching da_er_reference_sheet.jpg.
    """
    # Map sphere direction (dx, dy, dz) where dz=+1 is nose, dz=-1 is tail, dy=+1 is top
    sp = math.sin(phi)
    cp = math.cos(phi)
    dx = sp * math.sin(theta)
    dy = cp
    dz = sp * math.cos(theta)

    # Base realistic Holland Lop envelope: length 1.50, height 0.96, width 0.84
    z = dz * 0.74
    # Center y around 0.47, lift head slightly forward, lower belly flat on ground
    y = 0.47 + dy * 0.42
    x = dx * 0.42

    # Shape head/neck/rump along Z axis
    if z > 0.15:
        # Head region (z from 0.15 to 0.74)
        t = (z - 0.15) / 0.59
        # Slightly lift head & forehead
        y += 0.14 * math.sin(t * math.pi * 0.85)
        # Taper width gracefully into rounded Lop head + plump cheeks
        cheek_bulge = 0.06 * math.exp(-((z - 0.52) / 0.18) ** 2) * max(0.0, -dy + 0.3)
        x *= (0.88 - 0.16 * t) + cheek_bulge
        # Gently round the snout/nose tip
        if z > 0.55:
            snout_t = (z - 0.55) / 0.19
            y -= 0.05 * snout_t
    else:
        # Plump haunches / rear torso (z from -0.74 to 0.15)
        t = (-z + 0.15) / 0.89
        # Round fluffy rump arch
        arch = math.sin(max(0.0, min(1.0, t)) * math.pi)
        if dy > 0:
            y += 0.09 * arch
        x *= 0.96 + 0.12 * arch

    # Soft neck indentation between head and shoulders (subtle, fluffy)
    neck = math.exp(-((z - 0.22) / 0.11) ** 2)
    if dy > 0.2:
        y -= 0.045 * neck * dy
    x *= 1.0 - 0.06 * neck

    # Flatten underside smoothly so bunny sits comfortably on hover-pod (y >= 0.03)
    if y < 0.12:
        y = 0.03 + (y + 0.12) * 0.32
        y = max(0.03, y)

    # Subtle organic fur micro-fluffiness (high-freq organic displacement)
    fluff = (
        0.008 * math.sin(theta * 14.0 + phi * 10.0)
        + 0.006 * math.cos(theta * 23.0 - phi * 17.0)
    )
    x += dx * fluff
    y += dy * fluff
    z += dz * fluff

    return x, y, z


def build_uv_part_grid(seg_u, seg_v, pos_fn, uv_rect):
    """Build a UV-mapped quad-triangulated surface grid with exact finite-diff normals."""
    u0, v0, u1, v1 = uv_rect
    verts = []
    normals = []
    uvs = []
    indices = []

    grid = []
    for iv in range(seg_v + 1):
        row = []
        fv = iv / seg_v
        for iu in range(seg_u + 1):
            fu = iu / seg_u
            row.append(pos_fn(fu, fv))
        grid.append(row)

    for iv in range(seg_v + 1):
        fv = iv / seg_v
        for iu in range(seg_u + 1):
            fu = iu / seg_u
            p = grid[iv][iu]
            # Finite-difference tangent & bitangent for smooth normals
            p_u0 = grid[iv][max(0, iu - 1)]
            p_u1 = grid[iv][min(seg_u, iu + 1)]
            p_v0 = grid[max(0, iv - 1)][iu]
            p_v1 = grid[min(seg_v, iv + 1)][iu]

            tu = (p_u1[0] - p_u0[0], p_u1[1] - p_u0[1], p_u1[2] - p_u0[2])
            tv = (p_v1[0] - p_v0[0], p_v1[1] - p_v0[1], p_v1[2] - p_v0[2])
            # Cross product tv x tu (outward)
            nx = tv[1] * tu[2] - tv[2] * tu[1]
            ny = tv[2] * tu[0] - tv[0] * tu[2]
            nz = tv[0] * tu[1] - tv[1] * tu[0]
            nlen = math.sqrt(nx * nx + ny * ny + nz * nz)
            if nlen < 1e-6:
                nx, ny, nz = (0.0, 1.0, 0.0)
            else:
                nx, ny, nz = nx / nlen, ny / nlen, nz / nlen

            verts.append(p)
            normals.append((nx, ny, nz))
            uvs.append((u0 + fu * (u1 - u0), v0 + fv * (v1 - v0)))

    stride = seg_u + 1
    for iv in range(seg_v):
        for iu in range(seg_u):
            a = iv * stride + iu
            b = a + 1
            c = a + stride
            d = c + 1
            indices.extend([a, c, b, b, c, d])

    return verts, normals, uvs, indices


def build_realistic_da_er():
    all_verts, all_normals, all_uvs, all_indices = [], [], [], []
    tex_size = 1024
    atlas = Image.new("RGB", (tex_size, tex_size), (236, 233, 228))
    atlas_px = atlas.load()

    def append_part(seg_u, seg_v, pos_fn, uv_rect, color_fn, flip_normal=False):
        base = len(all_verts)
        v, n, uv, idx = build_uv_part_grid(seg_u, seg_v, pos_fn, uv_rect)
        if flip_normal:
            n = [(-nx, -ny, -nz) for (nx, ny, nz) in n]
            idx = [idx[i + k] for i in range(0, len(idx), 3) for k in (0, 2, 1)]
        all_verts.extend(v)
        all_normals.extend(n)
        all_uvs.extend(uv)
        all_indices.extend([i + base for i in idx])

        # Bake crisp photographic texture directly into the UV rect on the 1024x1024 atlas
        u0, v0, u1, v1 = uv_rect
        px0 = max(0, int(u0 * tex_size) - 2)
        px1 = min(tex_size - 1, int(u1 * tex_size) + 2)
        py0 = max(0, int(v0 * tex_size) - 2)
        py1 = min(tex_size - 1, int(v1 * tex_size) + 2)
        du = max(1e-6, u1 - u0)
        dv = max(1e-6, v1 - v0)

        for py in range(py0, py1 + 1):
            fv = max(0.0, min(1.0, (py / tex_size - v0) / dv))
            for px_i in range(px0, px1 + 1):
                fu = max(0.0, min(1.0, (px_i / tex_size - u0) / du))
                wx, wy, wz = pos_fn(fu, fv)
                # Quick normal approximation via small offset
                p_u = pos_fn(min(1.0, fu + 0.008), fv)
                p_v = pos_fn(fu, min(1.0, fv + 0.008))
                tu = (p_u[0] - wx, p_u[1] - wy, p_u[2] - wz)
                tv = (p_v[0] - wx, p_v[1] - wy, p_v[2] - wz)
                nx = tv[1] * tu[2] - tv[2] * tu[1]
                ny = tv[2] * tu[0] - tv[0] * tu[2]
                nz = tv[0] * tu[1] - tv[1] * tu[0]
                nl = math.sqrt(nx * nx + ny * ny + nz * nz) or 1.0
                nx, ny, nz = nx / nl, ny / nl, nz / nl
                if flip_normal:
                    nx, ny, nz = -nx, -ny, -nz
                atlas_px[px_i, py] = color_fn(wx, wy, wz, nx, ny, nz, fu, fv)

    # Smooth geometric normal without fluff oscillation for clean seamless photo projection
    def eval_bunny_smooth(fu, fv):
        theta = fu * math.pi * 2.0
        phi = 0.015 + fv * (math.pi - 0.03)
        sp = math.sin(phi)
        cp = math.cos(phi)
        return (sp * math.sin(theta), cp, sp * math.cos(theta))

    # 1. Main Unified Fluffy Body + Head (high-res 72x52 mesh, upper 68% of atlas)
    append_part(
        72, 52,
        lambda fu, fv: eval_bunny_surface(fu * math.pi * 2.0, 0.015 + fv * (math.pi - 0.03)),
        (0.02, 0.02, 0.98, 0.66),
        lambda x, y, z, nx, ny, nz, fu, fv: project_photo_color(x, y, z, *eval_bunny_smooth(fu, fv))
    )

    # 2. Signature Long Floppy Holland Lop Ears (Left & Right)
    for idx_e, side in enumerate((-1, 1)):
        def ear_pos(fu, fv, s=side):
            theta = fu * math.pi * 2.0
            phi = 0.02 + fv * (math.pi - 0.04)
            sp, cp = math.sin(phi), math.cos(phi)
            w_profile = 0.65 + 0.55 * math.sin(fv * math.pi)
            lx = sp * math.cos(theta) * 0.068 * w_profile
            ly = cp * 0.27
            lz = sp * math.sin(theta) * 0.135 * w_profile
            drape = fv * fv
            wx = s * (0.33 + 0.075 * drape) + lx
            wy = 0.53 + ly
            wz = 0.40 + lz + 0.03 * drape
            return wx, wy, wz

        def ear_col(x, y, z, nx, ny, nz, fu, fv):
            root = max(0.0, 1.0 - fv * 2.4)
            fur_grain = 6 * math.sin(fu * 75.0) * math.cos(fv * 90.0)
            r = int(max(24, min(215, 58 + root * 62 + fur_grain)))
            g = int(max(20, min(210, 52 + root * 56 + fur_grain)))
            b = int(max(18, min(205, 48 + root * 50 + fur_grain)))
            return (r, g, b)

        rect = (0.02, 0.69, 0.24, 0.98) if idx_e == 0 else (0.26, 0.69, 0.48, 0.98)
        append_part(28, 24, ear_pos, rect, ear_col)

    # 3. Fluffy Cotton Tail at Rear
    def tail_pos(fu, fv):
        theta = fu * math.pi * 2.0
        phi = 0.02 + fv * (math.pi - 0.04)
        sp, cp = math.sin(phi), math.cos(phi)
        return (
            sp * math.sin(theta) * 0.125,
            0.18 + cp * 0.115,
            -0.75 + sp * math.cos(theta) * 0.145
        )

    def tail_col(x, y, z, nx, ny, nz, fu, fv):
        if fv < 0.34:
            t = fv / 0.34
            return (int(86 + t * 150), int(80 + t * 155), int(75 + t * 156))
        return (242, 239, 234)

    append_part(22, 16, tail_pos, (0.50, 0.69, 0.68, 0.98), tail_col)

    # 4. Subtle Flush Realistic Bunny Eyes (seated cleanly at exact anatomical eye socket, no bulge!)
    for idx_eye, side in enumerate((-1, 1)):
        def eye_pos(fu, fv, s=side):
            theta = fu * math.pi * 2.0
            phi = 0.02 + fv * (math.pi - 0.04)
            sp, cp = math.sin(phi), math.cos(phi)
            # Flattened natural cornea nestled flush into side of Lop head (x≈±0.21, y≈0.74, z≈0.49)
            return (
                s * 0.212 + sp * math.sin(theta) * 0.024,
                0.738 + cp * 0.038,
                0.492 + sp * math.cos(theta) * 0.040
            )

        def eye_col(x, y, z, nx, ny, nz, fu, fv):
            # Deep dark-brown rabbit eye with soft subtle specular highlight
            out_x = x * (1 if idx_eye == 1 else -1)
            if ny > 0.35 and nz > 0.35 and out_x > 0.218:
                return (238, 238, 245)
            # Subtle warm dark-brown iris edge vs obsidian pupil
            if abs(ny) > 0.65:
                return (48, 34, 26)
            return (18, 12, 10)

        rect = (0.70, 0.69, 0.80, 0.82) if idx_eye == 0 else (0.82, 0.69, 0.92, 0.82)
        append_part(18, 14, eye_pos, rect, eye_col)

    # Note: Nose is rendered directly by 大耳's real photographed Y-shaped pink nose & fuzzy muzzle
    # from da_er_front.png (no artificial protruding pink ball!).

    # 5. Front Paws (tucked cleanly under chest)
    for idx_p, side in enumerate((-1, 1)):
        def paw_pos(fu, fv, s=side):
            theta = fu * math.pi * 2.0
            phi = 0.02 + fv * (math.pi - 0.04)
            sp, cp = math.sin(phi), math.cos(phi)
            return (
                s * 0.14 + sp * math.sin(theta) * 0.09,
                0.08 + cp * 0.08,
                0.24 + sp * math.cos(theta) * 0.13
            )

        append_part(16, 12, paw_pos, (0.84, 0.84, 0.98, 0.98), lambda *_: (236, 231, 222))

    # Gentle sharpen pass so realistic fur strands stay crisp
    atlas = atlas.filter(ImageFilter.UnsharpMask(radius=1.0, percent=85, threshold=2))

    # Encode atlas as compact high-quality JPEG inside GLB
    tex_buf = io.BytesIO()
    atlas.save(tex_buf, format="JPEG", quality=90, optimize=True)
    tex_bytes = tex_buf.getvalue()

    # Save debug preview of atlas to scratch for inspection
    scratch_dir = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/a08a513e-a73b-4782-a959-43ea61a244e5/scratch"
    os.makedirs(scratch_dir, exist_ok=True)
    atlas.save(os.path.join(scratch_dir, "da_er_uv_atlas.jpg"), quality=90)

    return all_verts, all_normals, all_uvs, all_indices, tex_bytes


def write_textured_glb(path, verts, normals, uvs, indices, tex_bytes):
    pos_b = bytearray()
    norm_b = bytearray()
    uv_b = bytearray()
    idx_b = bytearray()

    min_p = [1e9, 1e9, 1e9]
    max_p = [-1e9, -1e9, -1e9]

    for (x, y, z), (nx, ny, nz), (u, v) in zip(verts, normals, uvs):
        pos_b.extend(struct.pack("<fff", x, y, z))
        norm_b.extend(struct.pack("<fff", nx, ny, nz))
        uv_b.extend(struct.pack("<ff", u, v))
        min_p[0] = min(min_p[0], x); max_p[0] = max(max_p[0], x)
        min_p[1] = min(min_p[1], y); max_p[1] = max(max_p[1], y)
        min_p[2] = min(min_p[2], z); max_p[2] = max(max_p[2], z)

    for i in indices:
        idx_b.extend(struct.pack("<I", i))

    tex_b = bytearray(tex_bytes)

    def pad4(b):
        rem = len(b) % 4
        if rem:
            b.extend(b"\x00" * (4 - rem))

    pad4(pos_b); pad4(norm_b); pad4(uv_b); pad4(idx_b); pad4(tex_b)

    off_pos = 0
    off_norm = off_pos + len(pos_b)
    off_uv = off_norm + len(norm_b)
    off_idx = off_uv + len(uv_b)
    off_tex = off_idx + len(idx_b)
    bin_blob = bytes(pos_b + norm_b + uv_b + idx_b + tex_b)

    gltf = {
        "asset": {"version": "2.0", "generator": "NEON OVERDRIVE Realistic DaEr 3D"},
        "scene": 0,
        "scenes": [{"nodes": [0]}],
        "nodes": [{"mesh": 0, "name": "DaEr_Realistic_3D"}],
        "samplers": [{"magFilter": 9729, "minFilter": 9987, "wrapS": 33071, "wrapT": 33071}],
        "images": [{"bufferView": 4, "mimeType": "image/jpeg"}],
        "textures": [{"sampler": 0, "source": 0}],
        "materials": [
            {
                "name": "DaEr_Realistic_Fur",
                "pbrMetallicRoughness": {
                    "baseColorTexture": {"index": 0},
                    "metallicFactor": 0.0,
                    "roughnessFactor": 0.88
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
                            "TEXCOORD_0": 2
                        },
                        "indices": 3,
                        "material": 0
                    }
                ]
            }
        ],
        "buffers": [{"byteLength": len(bin_blob)}],
        "bufferViews": [
            {"buffer": 0, "byteOffset": off_pos, "byteLength": len(pos_b), "target": 34962},
            {"buffer": 0, "byteOffset": off_norm, "byteLength": len(norm_b), "target": 34962},
            {"buffer": 0, "byteOffset": off_uv, "byteLength": len(uv_b), "target": 34962},
            {"buffer": 0, "byteOffset": off_idx, "byteLength": len(idx_b), "target": 34963},
            {"buffer": 0, "byteOffset": off_tex, "byteLength": len(tex_bytes)}
        ],
        "accessors": [
            {"bufferView": 0, "componentType": 5126, "count": len(verts), "type": "VEC3", "min": min_p, "max": max_p},
            {"bufferView": 1, "componentType": 5126, "count": len(normals), "type": "VEC3"},
            {"bufferView": 2, "componentType": 5126, "count": len(uvs), "type": "VEC2"},
            {"bufferView": 3, "componentType": 5125, "count": len(indices), "type": "SCALAR"}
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

    print(f"Generated realistic {path}: {len(verts)} verts, {len(indices)//3} tris, tex {len(tex_bytes)/1024:.1f} KB, total {total_len/1024:.1f} KB")


if __name__ == "__main__":
    v, n, uv, idx, tex = build_realistic_da_er()
    write_textured_glb(OUT_GLB, v, n, uv, idx, tex)
