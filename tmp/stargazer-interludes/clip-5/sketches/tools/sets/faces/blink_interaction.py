"""Close a smiling eyelid on its fitted wet seam in Blender and the player."""

PREFIX = 'blink.'


def corrections(points, triangles, rings, acting):
    """Taper each acting displacement beside the lid seam as the lids meet.

    The paired actions are fitted to an open face. At a closed lid their
    independent lifts move the two wet borders by different amounts. On
    those borders cancel only the added acting displacement, in proportion
    to closure. Keep the underlying voice, blink, roll and gaze unchanged.
    Points and displacements are in metres. Build-time imports stay local
    so Blender can install the shape drivers without SciPy.
    """
    import numpy as np
    from scipy.sparse import csr_matrix
    from scipy.sparse.csgraph import dijkstra

    # Across folds an ambient distance can jump from one sheet of skin to
    # the opposite sheet. Walk the actual skin edges from the two margins.
    rim = np.concatenate(rings[:2])
    edges = np.vstack([triangles[:, pair] for pair in ((0, 1), (1, 2), (2, 0))])
    a, b = np.unique(np.sort(edges, axis=1), axis=0).T
    length = np.linalg.norm(points[a]-points[b], axis=1)*1000.
    graph = csr_matrix((length, (a, b)), shape=(len(points), len(points)))
    distance = dijkstra(graph, directed=False, indices=rim, min_only=True)
    u = np.clip((distance-1.6)/(8.0-1.6), 0., 1.)
    weight = (1.-u*u*(3.-2.*u)).astype('f4')
    result = {}
    for name, delta in acting.items():
        if name.startswith('voice'):
            continue
        shape = -weight[:, None]*delta
        if np.rint(np.max(np.abs(shape))*1.e6)>5:
            result[PREFIX+name] = shape
    return result


def drive(keys):
    """Take the product at Blender's evaluation time, including subframes."""
    for block in keys.key_blocks:
        if not block.name.startswith(PREFIX):
            continue
        driver = block.driver_add('value').driver
        for variable, name in [('blink', 'blink'), ('muscle', block.name[len(PREFIX):])]:
            link = driver.variables.new()
            link.type = 'SINGLE_PROP'
            link.name = variable
            target = link.targets[0]
            target.id_type = 'KEY'
            target.id = keys
            target.data_path = keys.key_blocks[name].path_from_id('value')
        driver.expression = 'min(1, max(0, blink)) * muscle'
