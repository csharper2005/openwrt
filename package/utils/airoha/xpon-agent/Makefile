# SPDX-License-Identifier: GPL-2.0-only

include $(TOPDIR)/rules.mk

PKG_NAME:=xpon-agent
PKG_VERSION:=2.0.0
PKG_RELEASE:=1
PKG_MAINTAINER:=Matheus Sampaio Queiroga <srherobrine20@gmail.com>
PKG_LICENSE:=GPL-2.0-only
PKG_FLAGS:=nonshared

include $(INCLUDE_DIR)/package.mk
include $(INCLUDE_DIR)/kernel.mk

define Package/xpon-agent
  SECTION:=utils
  CATEGORY:=Utilities
  SUBMENU:=Airoha
  TITLE:=Native setup and observation for Linux xPON
  DEPENDS:=+ucode +libucode +ucode-mod-ubus +ucode-mod-uci +ucode-mod-uloop +rpcd +rpcd-mod-ucode
endef

define Package/xpon-agent/description
 Native xPON Generic Netlink v3 ucode binding, xpon.agent over ubus and
 xponctl CLI. The kernel owns PLOAM, OMCI and Ethernet OAM protocol
 processing; userspace applies UCI configuration and reads runtime state,
 optical telemetry history, and provisioned datapath views.
endef

define Build/Prepare
	rm -rf $(PKG_BUILD_DIR)
	mkdir -p $(PKG_BUILD_DIR)
	$(CP) ./src/. $(PKG_BUILD_DIR)/
endef

define Build/Compile
	$(TARGET_CC) $(TARGET_CFLAGS) $(TARGET_CPPFLAGS) \
		-fPIC -Wall -Wextra -Werror \
		-I$(STAGING_DIR)/usr/include -isystem $(LINUX_DIR)/user_headers/include \
		-o $(PKG_BUILD_DIR)/xpon.so $(PKG_BUILD_DIR)/xpon_ucode.c \
		-shared $(TARGET_LDFLAGS) -lucode -lm
endef

define Package/xpon-agent/install
	$(INSTALL_DIR) $(1)/usr/lib/ucode
	$(INSTALL_BIN) $(PKG_BUILD_DIR)/xpon.so $(1)/usr/lib/ucode/
	$(INSTALL_DIR) $(1)/usr/share/rpcd/ucode
	$(INSTALL_BIN) ./files/usr/share/rpcd/ucode/xpon.agent $(1)/usr/share/rpcd/ucode/
	$(INSTALL_DIR) $(1)/usr/sbin
	$(INSTALL_BIN) ./files/usr/sbin/xponctl $(1)/usr/sbin/
	$(INSTALL_DIR) $(1)/usr/share/xpon $(1)/etc/uci-defaults
	$(INSTALL_CONF) ./files/usr/share/xpon/xpon.config $(1)/usr/share/xpon/
	$(INSTALL_DIR) $(1)/lib/upgrade/keep.d
	echo /etc/config/xpon > $(1)/lib/upgrade/keep.d/xpon-agent
	$(INSTALL_BIN) ./files/etc/uci-defaults/90-xpon-config $(1)/etc/uci-defaults/
endef

define Package/xpon-agent/conffiles
/etc/config/xpon
endef

define Package/xpon-agent/postinst
#!/bin/sh
if [ -z "$${IPKG_INSTROOT}" ]; then
	/etc/uci-defaults/90-xpon-config && rm -f /etc/uci-defaults/90-xpon-config
	/etc/init.d/rpcd reload >/dev/null 2>&1 || true
fi
endef

$(eval $(call BuildPackage,xpon-agent))
