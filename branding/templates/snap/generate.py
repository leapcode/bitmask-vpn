#!/usr/bin/env python3
"""
generate.py

Generate a snap package for a given provider.
"""

import json
import os
from string import Template


here = os.path.split(os.path.realpath(__file__))[0]
data_path = os.path.join(here, 'data.json')
data = json.load(open(data_path))

binaryName = data['binaryName']

TEMPLATE = os.path.join(here, 'snapcraft-template.yaml')
SNAPCRAFT = os.path.join(here, 'snapcraft.yaml')

DESKTOP_TEMPLATE = os.path.join(here, 'local', 'app.desktop')
DESKTOP = os.path.join(here, 'gui', 'launcher.desktop')

POLKIT = os.path.join(
    here, 'local', 'polkit', 'se.leap.bitmask.{}.policy'.format(binaryName))


def render(template_path, output_path):
    template = Template(open(template_path).read())
    with open(output_path, 'w') as output:
        output.write(template.safe_substitute(data))


os.makedirs(os.path.dirname(DESKTOP), exist_ok=True)
os.makedirs(os.path.dirname(POLKIT), exist_ok=True)

render(TEMPLATE, SNAPCRAFT)
render(DESKTOP_TEMPLATE, DESKTOP)
render(POLKIT, POLKIT)

os.remove(DESKTOP_TEMPLATE)
os.remove(TEMPLATE)
os.remove(data_path)
os.remove(os.path.realpath(__file__))

print("[+] Snapcraft spec written to {path}".format(
    path=os.path.abspath(SNAPCRAFT)))
