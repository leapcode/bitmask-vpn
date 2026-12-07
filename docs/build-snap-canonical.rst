Building snaps
==============

The snap is generated from ``branding/templates/snap`` for one provider at a
time. The snap uses ``base: core26`` (Qt 6.10) and classic confinement because
``bitmask-root`` must change the host firewall and start OpenVPN. Classic snaps
cannot use the GPU content interface, so the snap bundles Mesa's software
renderer (llvmpipe) instead of host GPU drivers.

``bitmask-root`` runs with the host's ``python3``, ``iptables`` and ``ip``
because it must change the host firewall. Those are intentionally not bundled.

The snap name is the provider's ``binaryName`` from ``providers/vendor.conf``:

* ``riseup-vpn``
* ``bitmask-vpn``
* ``coopvpn-vpn``

A Bitmask build can bundle multiple providers. Its snap is still named
``bitmask-vpn``::

  PROVIDERS=riseup,coopvpn DEFAULT_PROVIDER= make gen_pkg_snap
  ln -sfn build/bitmask/snap snap
  snapcraft pack

For a single-provider build::

  PROVIDER=riseup make gen_pkg_snap
  ln -sfn build/riseup/snap snap
  snapcraft pack

``make package_snap`` does the generation, symlink and ``snapcraft pack`` in one
step (and moves the result to ``deploy/``)::

  PROVIDER=riseup make package_snap
  PROVIDERS=riseup,coopvpn DEFAULT_PROVIDER= make package_snap

Local install::

  sudo snap install --dangerous --classic deploy/riseup-vpn_*.snap
  snap run riseup-vpn.launcher

Snapcraft needs LXD (or Multipass). The GitHub ``Snap`` workflow builds every
provider and uploads the snap as a workflow artifact.

Classic confinement must be approved for each snap name by the Snap Store team
before uploading to the store. See ``docs/build-snap-release.rst``.
