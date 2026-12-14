"""A sample ritual chamber built from the whole set, at game scale (shown at 2x)."""
from PIL import Image, ImageDraw

import items


def room(out):
    spr = {it['id']: (it, it['draw']().im) for it in items.ITEMS}
    TW, TH, WALL = 19, 16, 5
    W, H = TW * 32, TH * 32
    im = Image.new('RGB', (W, H), (0, 0, 0))
    d = ImageDraw.Draw(im)
    for ty in range(TH):
        for tx in range(TW):
            x, y = tx * 32, ty * 32
            if ty < WALL:
                d.rectangle([x, y, x + 31, y + 31], fill=(42, 40, 50))
                for k in range(0, 32, 8):
                    d.line([x, y + k, x + 31, y + k], fill=(30, 28, 36))
                    off = 8 if ((y + k) // 8) % 2 else 0
                    for bx in range(off, 32, 16):
                        d.line([x + bx, y + k, x + bx, y + k + 7], fill=(30, 28, 36))
            else:
                sh = 34 + ((tx + ty) % 2) * 4
                d.rectangle([x, y, x + 31, y + 31], fill=(sh, sh - 2, sh + 6))
                d.line([x, y, x + 31, y], fill=(24, 22, 30))
                d.line([x, y, x, y + 31], fill=(24, 22, 30))
    d.rectangle([0, WALL * 32 - 4, W, WALL * 32], fill=(20, 18, 24))
    place = [
        ('oc_occult_bookcase', 0.5, 5), ('oc_sigil_banner', 4, 5), ('oc_rune_obelisk', 7.5, 5), ('oc_black_mirror', 11, 5),
        ('oc_apothecary_cabinet', 13.5, 5), ('oc_ritual_gong', 16.5, 5),
        ('oc_iron_candelabra', 5.5, 6), ('oc_iron_candelabra', 11.5, 6),
        ('oc_obsidian_altar', 7.5, 6), ('oc_bone_throne', 0.8, 6.5), ('oc_horned_idol', 16.5, 7), ('oc_scrying_orb', 14, 8),
        ('oc_summoning_circle', 7.5, 9), ('oc_sealed_sarcophagus', 0.8, 10), ('oc_bound_crystal', 4.5, 9.5),
        ('oc_psychic_resonator', 16.5, 10.5), ('oc_armillary_orrery', 13.8, 11), ('oc_containment_cage', 0.8, 13.6),
        ('oc_blood_font', 4.3, 13.4), ('oc_ritual_brazier', 6.3, 13.6), ('oc_ritual_brazier', 11.5, 13.6), ('oc_seance_table', 15.6, 14),
    ]
    order = sorted(place, key=lambda p: (0 if spr[p[0]][0]['flat'] else 1, p[2] + spr[p[0]][0]['h']))
    for (iid, tx, ty) in order:
        it, sp = spr[iid]
        x = int(tx * 32 + (it['w'] * 32 - sp.width) / 2)
        y = int(ty * 32) if it['flat'] else int((ty + it['h']) * 32 - sp.height)
        im.paste(sp, (x, y), sp)
    im = im.resize((W * 2, H * 2), Image.NEAREST)
    im.save(out)
    return out


if __name__ == '__main__':
    print(room('/tmp/occult_set_a_room.png'))
