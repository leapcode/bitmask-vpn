Publishing snaps
================

Channels
--------

Each snap has its own ``stable``, ``candidate``, ``beta`` and ``edge``
channels:

* ``riseup-vpn``
* ``bitmask-vpn``
* ``coopvpn-vpn``

The GitHub ``Snap`` workflow currently builds the snaps and uploads them as
workflow artifacts. Publishing is a manual step for now.

Classic confinement approval
----------------------------

The snap requests ``confinement: classic`` because the privileged helper runs
``pkexec`` to modify the host firewall and start OpenVPN/TUN. Request approval
in the Snap Store ``store-requests`` category for each snap name, including:

* snap name and snapcraft.yaml URL
* upstream repository and publisher relation
* the technical reason strict interfaces are insufficient
* the snap's supported architecture (``amd64``)

Once approved, subsequent uploads do not need a new classic review.

Upload and release
------------------

::

  snapcraft login
  snapcraft upload --release=edge deploy/riseup-vpn_*.snap
  snapcraft status riseup-vpn

  # promote a tested revision
  snapcraft release riseup-vpn <revision> beta
  snapcraft release riseup-vpn <revision> candidate
  snapcraft release riseup-vpn <revision> stable

Repeat for ``bitmask-vpn`` and ``coopvpn-vpn``. The Bitmask multi-provider
build bundles ``riseup`` and ``coopvpn`` but is still published as
``bitmask-vpn``.

For CI publishing, store credentials can be exported with
``snapcraft export-login`` and added as the ``SNAPCRAFT_STORE_CREDENTIALS``
repository secret.
