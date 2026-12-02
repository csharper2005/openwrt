# xpon-agent

Native OpenWrt setup and observation agent for the unified Linux `net/xpon`
Generic Netlink v3 stack (`include/uapi/linux/xpon.h`).

## Architecture

- `src/xpon_ucode.c` (`xpon.so`): Single native ucode C module speaking directly
  to the kernel `"xpon"` Generic Netlink v3 family (plus `/sys/class/xpon/xponN/omci/`
  index reads).
- `files/usr/share/rpcd/ucode/xpon.agent`: `rpcd` ucode service exposing the
  `xpon.agent` ubus object, applying `/etc/config/xpon` automatically on UCI
  commit, recording an in-memory optical/BoB telemetry ring buffer (RX dBm,
  TX dBm, temperature), and synthesizing provisioned VLAN/GEM topology.
- `files/usr/sbin/xponctl`: CLI client talking strictly to `xpon.agent` over ubus.
