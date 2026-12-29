"""The reading bench in the ship's workshop: a frame that holds one plate at its edges, the lamp that sends a sheet of light through it, and behind it the case with the other eleven.   blend.sh light glass_bench.py

Metres. The middle of the plate is the origin; the frame leans back by LEAN. Blender's z is up and its y goes away from the reader."""
import math

import numpy as np

from glass_kit import Shop, read, shapes, dress, only, start, welded
from pack import pack
from shapes import capsule, disc, path, rect, sagging

k, shelf = start(); fine_box = Shop.box
def box(self, name, lo, hi, material, edge=.003):
    """What is thinner than a millimetre and a half has no round edge that one could see."""
    before = shapes.COARSE; shapes.COARSE = before or min(abs(b-a) for a, b in zip(lo, hi)) < .0015; ob = fine_box(self, name, lo, hi, material, edge); shapes.COARSE = before; return ob
Shop.box = box
LEAN = math.degrees(.2); HALF = .150
rnd = np.random.default_rng(8)


def front(shop, y): return shop.sheet((0, y, 0), (1, 0, 0), (0, -1, 0))
def knob(sheet, x, y, radius, high, material, grips=30, z=0.):
    """A turning knob with a knurled rim, a groove and a white line that says where it stands."""
    s = sheet.at(x, y, z, rnd.random()*360); r = radius
    s.turned('knob', [(r*.55, 0), (r*.55, high*.15), (r*.96, high*.18), (r, high*.24), (r, high*.80), (r*.95, high*.88), (r*.86, high), (r*.30, high), (r*.26, high*.96), (0, high*.96)], material, 60, ripple=lambda t, i: .018*r*np.sign(np.cos(t*grips))*((i > 2) & (i < 6)))
    s.box('mark', (-.0006, r*.45, high-.0002), (.0006, r*.84, high+.0004), k.alloy, .0002)

def plug(shop, a, way, radius=.0042, material=None):
    """A cable with a screwed connector at its beginning."""
    a = np.array(a, float); d = np.array(way[0], float)-a; d /= np.linalg.norm(d); shelf.coupling(shop, a, a+d*.026, radius*1.1, k.alloy); shop.rod('sleeve', a+d*.024, a+d*.045, radius*1.25, k.rubber)
    shop.hose('cable', path([a+d*.03, *way], .013), radius, material or k.rubber, 10)


# ---------------------------------------------------------------- the frame that holds the plate
def rail(s, side):
    """A ground steel rail on a black upright, with a carriage whose jaws hold the edge of the glass in pads."""
    x = side*.205; s.box('upright', (x-.021, .006, -.235), (x+.021, .034, .232), k.black, .0022); f = front(s, .006)
    s.box('rail foot', (x-.0115, -.003, -.215), (x+.0115, .006, .215), k.steel, .0008); s.box('rail head', (x-.0075, -.013, -.215), (x+.0075, -.003, .215), k.chrome, .0012)
    for z in np.arange(-.20, .21, .040): shelf.screw(f, x, z, .0030, .0192)
    for z in (-.222, .222): shelf.bolt(f, x-.012, z, .0040), shelf.bolt(f, x+.012, z, .0040)
    # A scale of millimetres beside the rail; every fifth line is longer.
    for i in range(-50, 51): s.box("tick", (x+side*.0135, .0056, i*.004-.0002), (x+side*(.0205 if i % 5 == 0 else .0165), .0061, i*.004+.0002), k.alloy, .00005)
    for z in (-.088, .094): jaw(s, side, z)

def jaw(s, side, z):
    x = side*.205; f = front(s, -.013); c = f.at(x, z)
    c.slab('carriage', rect(-.0185, -.030, .0185, .030, .003), 0, .0135, k.alloy, .0016); c.slab('cover', rect(-.0130, -.024, .0130, .024, .002), .0135, .0160, k.black, .0010)
    for u in (-.0148, .0148):
        for v in (-.026, .026): shelf.screw(c, u, v, .0021, .0136)
    knob(c, 0, .010, .0090, .013, k.black, 24, .016); shelf.led(c, 0, -.014, k.amber if z < 0 else k.green, .0014)
    # Two fingers reach round the edge of the plate, one before it and one behind it, each with a soft pad. The pads touch the last four millimetres.
    inner = side*(HALF-.0040); a, b = sorted((inner, side*.190))
    for y0, y1, pad in ((-.0225, -.0125, -.0092), (.0125, .0205, .0092)):
        s.box('finger', (a, y0, z-.0125), (b, y1, z+.0125), k.alloy if y0 < 0 else k.steel, .0016); pa, pb = sorted((inner, side*(HALF+.004))); s.box('pad', (pa, min(pad, y0 if y0 > 0 else y1), z-.0105), (pb, max(pad, y0 if y0 > 0 else y1), z+.0105), k.rubber, .0008)
    s.box('back of the jaw', (*sorted((side*.1535, side*.190))[:1], -.0125, z-.0100), (sorted((side*.1535, side*.190))[1], .0125, z+.0100), k.steel, .0012); g = front(s, -.0225)
    shelf.screw(g, side*.171, z+.0065, .0026); shelf.screw(g, side*.171, z-.0065, .0026)

def frame(s):
    for side in (-1, 1): rail(s, side)
    for z0, z1, y0 in ((.212, .246, .012), (-.262, -.232, .004)): s.box('beam', (-.236, y0, z0), (.236, .040, z1), k.black, .0025)
    f = front(s, .012)
    for x in (-.19, -.11, .11, .19): shelf.screw(f, x, .229, .0036)
    s.box('name plate', (-.040, .0113, .2205), (.040, .0121, .2375), k.alloy, .0004)
    for x in np.linspace(-.032, .030, 15): s.box('letters', (x, .0108, .2262), (x+.0028*rnd.uniform(.6, 1.2), .0114, .2322), k.hole, .0001)
    # A brass wheel lifts both carriages through a rod.
    s.rod('spindle', (.226, .020, -.225), (.226, .020, .214), .0035, k.chrome); s.at(.226, .020, .246).turned('wheel', [(.006, 0), (.006, .010), (.024, .012), (.026, .015), (.026, .020), (.023, .023), (.008, .024), (.006, .030), (0, .030)], k.brass, 64, ripple=lambda t, i: .0009*np.cos(t*40)*((i > 2) & (i < 5)))


# ---------------------------------------------------------------- the lamp: it moves with the sheet of light, so it is a model of its own
def lamp(s):
    """A slim box along the left edge of the glass. Behind a slit of 280 mm stands the line of light; it rides on a slide with a micrometer screw and goes through the thickness of the plate."""
    f = s.sheet((-.1585, 0, 0), (0, 1, 0), (1, 0, 0)); s.box('housing', (-.1870, -.0115, -.150), (-.1605, .0115, .150), k.black, .0020)
    for v in np.arange(-.14, .141, .0056): s.box('fin', (-.1945, -.0100, v-.0009), (-.1868, .0100, v+.0009), k.black, .0004)
    for z in (-.1465, .1465): s.box('end', (-.1960, -.0128, z-.0045), (-.1590, .0128, z+.0045), k.alloy, .0012); shelf.screw(front(s, -.0128), -.180, z, .0022), shelf.screw(front(s, -.0128), -.166, z, .0022)
    s.box('lip', (-.1606, -.0062, -.143), (-.1582, -.0012, .143), k.steel, .0008); s.box('lip', (-.1606, .0012, -.143), (-.1582, .0062, .143), k.steel, .0008); s.box('light', (-.1612, -.0010, -.142), (-.1596, .0010, .142), k.slit, .0002)

def slide(s):
    """What the lamp rides on stands still: a block at the top and one below, and the micrometer."""
    for z in (-.176, .176):
        s.box('slide', (-.197, -.018, z-.012), (-.158, .030, z+.012), k.steel, .0016); s.box('dove tail', (-.190, -.021, z-.006), (-.166, -.017, z+.006), k.chrome, .0008)
        for x in (-.192, -.164): shelf.screw(front(s, -.018), x, z+.008, .0018), shelf.screw(front(s, -.018), x, z-.008, .0018)
    p, _ = s.between((-.178, -.021, -.176), (-.178, -.09, -.176)); p.turned('barrel', [(.0055, 0), (.0055, .018), (.0050, .018), (.0050, .020), (.0078, .021), (.0080, .040), (.0074, .042), (.0062, .043), (.0062, .050), (.0030, .051), (0, .051)], k.chrome, 48, ripple=lambda t, i: .0002*np.cos(t*50)*((i > 3) & (i < 6)))
    for i in range(12): s.box('lines', (-.1786+.0001, -.026-i*.001, -.1701), (-.1770, -.0262-i*.001, -.1703), k.hole, .00005)

def polarizer(s):
    """The ring with the filter that turns the plane of the light, on its arm: two brass scales against each other."""
    c = s.sheet((.285, -.050, .085), (1, 0, .30), (-.30, -1, .1)); n = 72
    c.slab('ring', disc(0, 0, .046, 72), 0, .010, k.black, .0014, [disc(0, 0, .034, 64)]); c.turned('scale', [(.0445, .010), (.0445, .0125), (.0350, .0125), (.0350, .010)], k.brass, 72)
    for i in range(n): a = i*2*math.pi/n; long = .0060 if i % 6 == 0 else .0034; p = c.at(.0440*math.cos(a), .0440*math.sin(a), .0125, math.degrees(a)); p.box('tick', (-long, -.00016, 0), (0, .00016, .0002), k.hole, .00004)
    c.turned('inner', [(.0345, .004), (.0345, .0150), (.0315, .0150), (.0300, .0120), (.0300, .004)], k.alloy, 72, ripple=lambda t, i: .0005*np.cos(t*60)*(i == 1)); knob(c, .052, 0, .0075, .012, k.black, 20, .004)
    s.rod('arm', (.290, -.040, .036), (.292, .020, -.255), .0060, k.chrome); s.box('arm block', (.272, -.052, .024), (.306, -.026, .044), k.black, .002)


# ---------------------------------------------------------------- the table and what lies on it
def table(s):
    """A black optical table with holes every 25 mm. It has been used: tools, cables, a cloth."""
    top = -.300; s.box('table', (-.72, -.30, top-.012), (.72, .92, top), k.black, .0022); s.box('honeycomb', (-.71, -.29, top-.075), (.71, .91, top-.0121), k.dark, .004)
    shapes.COARSE = True; hole = Shop(); hole.slab('hole', disc(0, 0, .0032, 24), 0, .0002, k.hole, 0, closed=False); hole = hole.welded('hole'); shapes.COARSE = False
    for x in np.arange(-.575, .60, .025):
        for y in np.arange(-.225, .55, .025): s.at(x, y, top).put(hole)
    for x in (-.12, .12):
        s.slab('foot', rect(x-.050, -.075, x+.050, .115, .006), top, top+.014, k.alloy, .0015); up = s.at(0, 0, top)
        for u, v in ((-.040, -.060), (.040, -.060), (-.040, .100), (.040, .100)): shelf.bolt(up, x+u, v, .0060, .014)
        s.bar('strut', (x, .100, top+.012), (x, .0600, -.170), .016, .012, k.alloy, .0015); s.bar('post', (x, .030, top+.010), (x*1.2, .055, -.246), .024, .020, k.steel, .002)
    # A row of small optics: posts with lenses in their rings, and a detector box.
    for x, y, high, r in ((-.42, .10, .105, .022), (-.36, .235, .130, .017), (.42, .06, .085, .024), (.37, .30, .15, .020)):
        s.at(x, y, top).turned('base', [(.024, 0), (.024, .005), (.012, .007), (.012, .046), (.0095, .046), (.0095, .043)], k.steel, 36); s.rod('post', (x, y, top+.02), (x, y, top+high), .0063, k.chrome)
        q = s.sheet((x, y-.005, top+high+r*.9), (1, rnd.normal(0, .3), 0), (rnd.normal(0, .3), -1, 0)); q.slab('ring', disc(0, 0, r*1.28, 48), -.006, .006, k.black, .001, [disc(0, 0, r, 40)], both=True); q.turned('lens rim', [(r*1.02, -.004), (r*1.02, .0075), (r*.90, .0075), (r*.88, .003)], k.alloy, 48)
    box = s.at(.52, .30, top, 14); box.box('detector', (-.075, -.055, 0), (.075, .055, .085), k.grey, .004); g = box.sheet((0, -.055, .042), (1, 0, 0), (0, -1, 0)); shelf.around(g, -.066, -.034, .066, .034, .066, .0028)
    [knob(g, x, .010, .0105, .014, k.black) for x in (-.040, -.008)]; [shelf.led(g, .026+.012*i, .018, lamp_, .0020) for i, lamp_ in enumerate((k.green, k.amber, k.amber))]
    for i, x in enumerate((-.04, .0, .04)): plug(s, box.there((x, .055, .03)), [box.there((x, .12, .03)), (x+.40, .60, top+.02), (x*.4+.30, .86, top+.006)], .0038)
    screwdriver(s.at(-.30, -.13, top+.008, 24)); wrench(s.at(.17, -.175, top, -31)); cables(s, top)

def screwdriver(s):
    p, _ = s.between((0, 0, 0), (1, 0, 0)); p.turned('blade', [(.0004, 0), (.0022, .002), (.0022, .085), (.0050, .087), (.0050, .092)], k.chrome, 20); p.turned('grip', [(.0050, .092), (.0072, .096), (.0080, .110), (.0074, .150), (.0080, .172), (.0064, .182), (0, .183)], k.orange, 36, ripple=lambda t, i: -.0007*(np.cos(t*6) > .2)*((i > 1) & (i < 5)))
def wrench(s):
    s.slab('wrench', np.vstack([capsule(-.055, 0, .055, 0, .009)]), .001, .0050, k.chrome, .001, both=True)
    for x, r in ((-.062, .0125), (.060, .0105)): s.slab('head', disc(x, 0, r, 36), .0004, .0064, k.chrome, .0014, [disc(x, 0, r*.58, 6)], both=True)
def cables(s, top):
    plug(s, (-.183, .018, .166), [(-.215, .075, .175), (-.262, .12, .06), (-.285, .13, -.15), (-.30, .19, top+.03), (-.20, .33, top+.006), (-.42, .60, top+.006), (-.30, .88, top+.006)], .0046)
    plug(s, (-.183, .024, .150), [(-.225, .085, .145), (-.275, .115, .02), (-.300, .150, -.18), (-.33, .23, top+.02), (-.27, .38, top+.014), (-.47, .62, top+.006), (-.40, .88, top+.006)], .0032, k.orange)
    plug(s, (.226, .034, -.214), [(.245, .075, -.21), (.27, .12, -.26), (.24, .22, top+.006), (.33, .42, top+.006), (.22, .62, top+.006), (.27, .88, top+.006)], .0040)
    for at, d in (((-.268, .122, .05), (-.02, .005, -.2)), ((-.292, .140, -.10), (-.01, .02, -.2))): shelf.tie(s, at, d, .0068)


# ---------------------------------------------------------------- the case with the other eleven
CASE = dict(x=.385, y=.60, turn=24., first=-.185, step=.0345); FLOOR = -.300
def case(s):
    """A transport case, lid open, lined with foam. Each plate stands in a slot, a little loose; a strip of warm lamps in the lid shines down on them."""
    c = s.at(CASE['x'], CASE['y'], FLOOR, CASE['turn']); w, d, h, t = .205, .235, .175, .006
    for lo, hi in (((-w, -d, 0), (w, d, .010)), ((-w, -d, 0), (-w+t, d, h)), ((w-t, -d, 0), (w, d, h)), ((-w, -d, 0), (w, -d+t, h)), ((-w, d-t, 0), (w, d, h))): c.box('shell', lo, hi, k.blue, .003)
    for x in (-w, w):
        for y in (-d, d): c.box('corner', (x-.012, y-.012, -.001), (x+.012, y+.012, .030), k.steel, .004); c.box('corner', (x-.012, y-.012, h-.034), (x+.012, y+.012, h+.001), k.steel, .004)
    for y in (-d, d): c.box('rim', (-w-.003, y-.005, h-.004), (w+.003, y+.005, h+.004), k.alloy, .0016)
    for x in (-w, w): c.box('rim', (x-.005, -d, h-.004), (x+.005, d, h+.004), k.alloy, .0016)
    slots = [CASE['first']+CASE['step']*i for i in range(11)]; edges = [-d+t]+[y for one in slots for y in (one-.0105, one+.0105)]+[d-t]
    for side in (-1, 1):
        for a, b in zip(edges[::2], edges[1::2]): c.box('foam', (*sorted((side*.140, side*(w-t)))[:1], a, .010), (sorted((side*.140, side*(w-t)))[1], b, h-.012), k.foam, .004)
    c.box('foam floor', (-w+t, -d+t, .010), (w-t, d-t, .024), k.foam, .003); g = c.sheet((0, -d, h/2), (1, 0, 0), (0, -1, 0))
    shelf.grab(g, (-.055, -.02), (.055, -.02), .032, .0062, k.black); [shelf.flush_latch(g, x, .052, 0, .050, .036) for x in (-.13, .13)]; shelf.around(g, -.19, -.075, .19, .075, .095, .0030)
    lid = c.at(0, d+.004, h+.004, tip=103); lid.box('lid', (-w, 0, -.010), (w, 2*d, 0), k.blue, .003); [lid.box('lid wall', (x-.003, 0, 0), (x+.003, 2*d, .045), k.blue, .0016) for x in (-w+.003, w-.003)]; lid.box('lid wall', (-w, 2*d-.006, 0), (w, 2*d, .045), k.blue, .0016)
    lid.box('lid foam', (-w+t, .010, 0), (w-t, 2*d-.010, .022), k.foam, .004)
    for y in np.arange(.03, 2*d-.02, .024): lid.box('wave', (-w+.012, y-.0065, .020), (w-.012, y+.0065, .030), k.foam, .006)
    lid.box('lamp holder', (-.150, 2*d-.050, .022), (.150, 2*d-.022, .046), k.alloy, .002); lid.box('lamp', (-.142, 2*d-.045, .0455), (.142, 2*d-.027, .0475), k.warm, .0006)
    for x in (-.12, .12): c.hose('stay', path([(x*1.6, d-.03, h-.01), (x*1.62, d-.05, h+.11), (x*1.6, d-.005, h+.25)], .02), .0022, k.webbing, 8)
    return [c.there((rnd.normal(0, .0012), y, .024+.150)).tolist() for y in slots]


# ---------------------------------------------------------------- the workshop behind it, always out of focus
def workshop(s):
    """A bulkhead with lockers, pipes, racks of instruments and the few lamps that are on at night."""
    y = 1.75; s.box('bulkhead', (-2.6, y, -1.2), (2.6, y+.05, 1.7), k.dark, .01)
    for x in np.arange(-2.4, 2.5, .60): s.box('rib', (x-.035, y-.10, -1.2), (x+.035, y+.01, 1.7), k.blue, .008); [shelf.bolt(front(s, y-.10), x, z, .009) for z in np.arange(-1., 1.6, .22)]
    rack(s, -1.22, y-.36, 7); rack(s, -.58, y-.32, 6); rack(s, 1.02, y-.40, 8)
    for i, (x, r) in enumerate(((.18, .036), (.29, .024), (.36, .024), (.48, .045))): s.rod('pipe', (x, y-.14, -1.2), (x, y-.14, 1.7), r, (k.copper, k.steel, k.steel, k.grey)[i], None, 24); [s.at(x, y-.14, z).turned('collar', [(r*1.25, 0), (r*1.25, .03), (r, .034)], k.iron, 24) for z in (-.5, .1, .72)]
    s.box('shelf', (-.32, y-.30, .30), (.72, y, .325), k.grey, .004)
    for x, w, h, m in ((-.26, .10, .16, k.orange), (-.12, .13, .10, k.grey), (.05, .07, .20, k.blue), (.15, .16, .12, k.dark), (.40, .12, .17, k.alloy), (.56, .10, .09, k.brass)): s.box('box', (x, y-.26, .325), (x+w, y-.08, .325+h), m, .006)
    for x0, z0, x1, z1, lens in ((-1.30, .33, -.98, .355, k.warm), (.98, .33, 1.30, .355, k.warm), (-1.95, .55, -1.90, .95, k.cold), (1.75, .30, 1.79, .72, k.warm)): s.box('work light', (x0, y-.27, z0), (x1, y-.22, z1), lens, .002); s.box('its housing', (x0-.012, y-.262, z0+.004), (x1+.012, y-.205, z1+.012), k.black, .003)

def rack(s, x, y, many):
    """Instruments one above the other, each with its knobs, a dark screen or a grille, and a few lamps."""
    w, h, z = .235, .132, -.62; s.box('rack', (x-w-.02, y, z-.02), (x+w+.02, y+.34, z+many*h+.02), k.black, .006); f = front(s, y)
    for i in range(many):
        v = z+i*h+h/2; p = f.at(x, v); p.slab('panel', rect(-w, -h/2+.004, w, h/2-.004, .003), 0, .006, (k.grey, k.dark, k.blue, k.black)[rnd.integers(4)], .0016); [shelf.screw(p, a, b, .0040, .006) for a in (-w+.012, w-.012) for b in (-h/2+.018, h/2-.018)]
        kind = rnd.integers(3)
        if kind == 0: shelf.vent(p.at(0, 0, .006), -.15, -.042, .06, .042, 6)
        elif kind == 1: p.slab('screen', rect(-.16, -.040, -.02, .040, .006), .006, .009, k.chrome, .001, [rect(-.152, -.033, -.028, .033, .004)]); p.slab('screen glass', rect(-.152, -.033, -.028, .033, .004), .0055, .0066, k.hole, 0)
        [knob(p, a, -.012, .013, .018, k.black, 24, .006) for a in np.arange(.09, .21, .045)[:rnd.integers(1, 4)]]
        for a in np.arange(.02, .20, .022): (rnd.random() < .42) and shelf.led(p.at(0, 0, .006), a, .034, (k.amber, k.amber, k.green, k.cold)[rnd.integers(4)], .0032)
        for side in (-1, 1): shelf.grab(p.at(0, 0, .006), (side*(w-.028), -.034), (side*(w-.028), .034), .022, .004, k.steel)


# ---------------------------------------------------------------- all of it
bench = Shop(); reader = bench.at(0, 0, 0, tip=-LEAN); frame(reader); slide(reader); polarizer(reader); table(bench); others = case(bench); shapes.COARSE = True; shelf.screw = shelf.bolt = lambda *_, **__: None; room = Shop(); workshop(room); shapes.COARSE = False; ride = Shop(); lamp(ride)
lamps = [only(shop, 'warm', 'cold', 'amber', 'green') for shop in (bench, room)]; slit = only(ride, 'slit')
solids = [welded(bench, 'bench'), welded(room, 'room'), welded(ride, 'lamp')]; shining = [welded(lamps[0], 'lights'), welded(lamps[1], 'far lights'), welded(slit, 'slit')]
dress(solids[0], reach=.11, rays=28); dress(solids[1], reach=.35, rays=24); dress(solids[2], reach=.03, rays=24)
SHINE = dict(warm=(1., .50, .19), cold=(.62, .80, 1.), amber=(1., .36, .06), green=(.12, .80, .38), slit=(1., 1., 1.))
for ob in shining:
    slot = np.repeat(read(ob.data.polygons, 'material_index', len(ob.data.polygons), 'i4'), 3); ob.data.color_attributes.new('shine', 'FLOAT_COLOR', 'CORNER').data.foreach_set('color', np.array([(*SHINE[m.name], .15 if m.name in ('amber', 'green', 'cold') else 1.) for m in ob.data.materials], 'f4')[slot].ravel())
pack('glass-bench', dict(bench=solids[0], room=solids[1], lamp=solids[2], lights=shining[0], far=shining[1], slit=shining[2]), about=dict(lean=.2, others=[[x, z, -y] for x, y, z in others], turn=math.radians(CASE['turn'])))
