"""Blender takes, cut on the same absolute clock as the recorded stereo mix."""
import json
import numpy as np


class Movement:
    def __init__(self, path):
        metadata = json.loads((path/'movement.json').read_text())
        data = (path/'movement.bin').read_bytes()
        self.shots = metadata['shots']
        self.script = metadata['scriptName']
        self.sound = metadata['sound']
        self.roles = metadata['roles']
        self.guest = metadata['guest']
        self.lamps = metadata['lamps']
        self.rate = metadata['fps']
        self.tables = {}
        for role, table in metadata['tables'].items():
            width = table['width']
            n = metadata['count']*width
            value = np.frombuffer(data, '<f4', n, offset=table['offset']).reshape(-1, width)
            if not np.isfinite(value).all():
                raise ValueError('Nonfinite motion in '+role)
            track = {}
            start = 0
            for name, span in table['fields']:
                track[name] = value[:, start] if span == 1 else value[:, start:start+span]
                start += span
            if start != width:
                raise ValueError('Broken movement descriptor for '+role)
            self.tables[role] = track
        self.stage = self.tables['stage']
        self.frames = self.stage['frame']
        if np.any(np.diff(self.frames) < 1) or self.rate != 24:
            raise ValueError('Invalid timeline')
        self.edit = {s['number']:s for s in self.shots}
        self.handoff = self.frames < self.edit[75]['first']
        self.cuts = np.array([s['first'] for s in self.shots])

    def selection(self, shot):
        return slice(shot['start'], shot['start']+shot['last']-shot['first']+1)

    def actor(self, key):
        return self.tables[key]

    def root(self, key):
        take = self.actor(key)
        source = take['origin']
        location = source[:, [0,2,1]].copy()
        location[:, 1] *= -1.
        location[:, 2] += take['breath']
        angles = np.zeros_like(location)
        angles[:, 2] = source[:, 3]+np.radians(take['body'])
        return location, angles
