"""A rechargeable ship lamp. The service loop lets Sophia carry it to the sill."""
import numpy as np
from studio import TAU

TABLE = .983
CENTER = np.array([.186, 1.227, .195])
CAGE = .052


def socket(stage):
    stage.turn('Power cell', 'Blue alloy', CENTER, [
        (0, -.244), (.065, -.244), (.069, -.242), (.071, -.239), (.071, -.221),
        (.066, -.215), (.063, -.208), (.063, -.193), (.071, -.184), (.071, -.173),
        (.069, -.171), (.069, -.163), (.065, -.160), (.062, -.149), (.058, -.13),
        (.055, -.118), (.055, -.109), (.054, -.101), (.046, -.099), (0, -.099)])
    for i in range(4):
        stage.hoop('Grip', 'Rubber', CENTER+[0, -.172+i*.0075, 0], .068-i*.0012, .002)
    stage.hoop('Ring • lower', 'Satin brass', CENTER+[0, -.103, 0], .054, .0035)
    stage.turn('Crown', 'Blue alloy', CENTER, [
        (0, .102), (.05, .102), (.056, .104), (.056, .119), (.053, .127), (.049, .131),
        (.041, .134), (.033, .136), (.032, .141), (.027, .143), (.009, .144), (0, .145)])
    for y, r in [(.104, .0555), (.12, .0545), (.132, .043), (.141, .0315)]:
        stage.hoop('Ring • upper', 'Satin brass', CENTER+[0, y, 0], r, .0016)


def braid(stage):
    """Warm glass under a cage with four stays and a doubled seam."""
    stage.turn('Protective globe', 'Glass', CENTER, [
        (.043, -.102), (.047, -.089), (.049, -.066), (.049, .066), (.047, .089), (.043, .106)])
    stage.turn('Ceramic diffuser', 'Opal', CENTER, [
        (.032, -.103), (.035, -.092), (.036, -.088), (.036, .094), (.033, .102), (.025, .104)])
    stage.turn('Lantern core', 'Filament', CENTER, [
        (.016, -.108), (.018, -.093), (.019, .093), (.016, .103)])
    h = np.linspace(-.104, .106, 60)
    for i in range(4):
        angle = .514 + TAU*i/4+.09*np.sin(h/.104*np.pi)
        x, z = CAGE*np.cos(angle), CAGE*np.sin(angle)
        stage.tube('Stay', 'Satin brass', CENTER+np.column_stack([x, h, z]), .0022+.001*(h/.104)**6)
    for i in range(6):
        stage.hoop('Diffuser flute', 'Opal', CENTER+[0, .096-.0021*i, 0], .0365, .00085)


def handle(stage):
    for side in [-1, 1]:
        pivot = CENTER+[side*.054, .112, 0]
        stage.turn('Pin', 'Satin brass', pivot, [(.009, -.005), (.009, .008), (.006, .010), (0, .01)],
                   axis=(side, 0, 0), count=40)
    theta = np.linspace(-.14, np.pi+.14, 120)
    h = .118+.065*np.sin(theta)
    path = CENTER+np.column_stack([.062*np.cos(theta), h, -1.30*(h-.112)])
    stage.tube('Loop • inside', 'Satin brass', path, .0035, count=20)
    stage.tube('Loop • sleeve', 'Rubber', path[35:85], .0057, count=20)
    for n in [35, 37, 82, 84]:
        normal = path[n+1]-path[n-1]
        stage.hoop('Loop • grip', 'Satin brass', path[n], .0056, .00093,
                   axis=normal/np.linalg.norm(normal), count=40)


def lamp(stage):
    stage.group('03 • Portable lamp')
    stage.material('Opal', 0xffad4b, rough=.29, light=2.55, alpha=.87)
    stage.material('Filament', 0xffdc91, rough=.52, light=6)
    socket(stage)
    braid(stage)
    handle(stage)
    stage.light('Lamplight', CENTER.tolist(), 0xffa95b, 2.2, .68, .046)
    # The glass transmits the light of its own diffuser.
    for obj in stage.current.objects:
        if obj.type == 'MESH' and obj.data.materials[0].name in ['Opal', 'Filament', 'Glass']:
            obj.visible_shadow = False
