include $(TOPDIR)/rules.mk
include $(INCLUDE_DIR)/kernel.mk

PKG_VERSION:=2026.07
PKG_HASH:=78e8bfc382fe388f9b55aa1daf8c563522a037779b5d4c349d1415e381f1243e
PKG_BUILD_DEPENDS:=arm-trusted-firmware-tools/host

UBOOT_USE_INTREE_DTC:=1

include $(INCLUDE_DIR)/u-boot.mk
include $(INCLUDE_DIR)/package.mk
include $(INCLUDE_DIR)/host-build.mk

define U-Boot/Default
  BUILD_TARGET:=airoha
  LZMA_COMPRESS:=1
  HIDDEN:=1
endef

define U-Boot/an7581_gemtek_w1700k
  NAME:=Gemtek W1700K (UBI)
  UBOOT_CONFIG:=an7581_w1700k
  BUILD_DEVICES:=gemtek_w1700k-ubi
  BUILD_SUBTARGET:=an7581
endef

define U-Boot/an7581_gemtek_xr1710g
  NAME:=Gemtek XR1710G (UBI)
  UBOOT_CONFIG:=an7581_xr1710g
  BUILD_DEVICES:=gemtek_xr1710g-ubi
  BUILD_SUBTARGET:=an7581
endef

define U-Boot/an7581_nokia_valyrian
  NAME:=Nokia Valyrian
  UBOOT_CONFIG:=an7581_nokia_valyrian
  BUILD_DEVICES:=nokia_valyrian
  BUILD_SUBTARGET:=an7581
  BL2_IMAGE:=an7581-bl2.bin
  BL31_IMAGE:=an7581-bl31.bin
endef

define U-Boot/an7581_nokia_xg-040g-md
  NAME:=Nokia XG-040G-MD
  UBOOT_CONFIG:=an7581_nokia_xg-040g-md
  BUILD_DEVICES:=nokia_xg-040g-md-ubi
  BUILD_SUBTARGET:=an7581
  BL2_IMAGE:=an7581-bl2.bin
  BL31_IMAGE:=an7581-bl31.bin
endef

define U-Boot/an7581_rfb
  NAME:=AN7581 Reference Board
  UBOOT_CONFIG:=an7581_evb
  BUILD_DEVICES:=airoha_an7581-evb-multievb
  BUILD_SUBTARGET:=an7581
  BL2_IMAGE:=an7581-bl2.bin
  BL31_IMAGE:=an7581-bl31.bin
  DEPENDS:=+trusted-firmware-a-an7581-bl31
endef

define U-Boot/an7583_nokia_xg-040g-mf
  NAME:=Nokia XG-040G-MF
  UBOOT_CONFIG:=an7583_nokia_xg-040g-mf
  BUILD_DEVICES:=nokia_xg-040g-mf-ubi
  BUILD_SUBTARGET:=an7583
  BL2_IMAGE:=an7583-bl2.bin
  BL31_IMAGE:=an7583-bl31.bin
  DEPENDS:=+trusted-firmware-a-an7583-bl31
endef

define U-Boot/an7583_rfb
  NAME:=AN7583 Reference Board
  UBOOT_CONFIG:=an7583_evb
  BUILD_DEVICES:=airoha_an7583-evb-multievb
  BUILD_SUBTARGET:=an7583
  BL2_IMAGE:=an7583-bl2.bin
  BL31_IMAGE:=an7583-bl31.bin
  DEPENDS:=+trusted-firmware-a-an7583-bl31
endef

define U-Boot/en7523_rfb
  NAME:=EN7523 Reference Board
  UBOOT_CONFIG:=en7523_evb
  BUILD_DEVICES:=airoha_en7523-evb
  BUILD_SUBTARGET:=en7523
  BL2_IMAGE:=en7523-bl2.bin
  BL31_IMAGE:=en7523-bl31.bin
  DEPENDS:=+trusted-firmware-a-en7523-bl1 +trusted-firmware-a-en7523-bl2 +trusted-firmware-a-en7523-bl31
endef

UBOOT_TARGETS := \
	an7581_gemtek_w1700k \
	an7581_gemtek_xr1710g \
	an7581_nokia_valyrian \
	an7581_nokia_xg-040g-md \
	an7581_rfb \
	an7583_nokia_xg-040g-mf \
	an7583_rfb \
	en7523_rfb

define U-Boot/en7523_askey_rtf8225vw
  NAME:=Askey RTF8225VW
  BUILD_DEVICES:=askey_rtf8225vw
  UBOOT_IMAGE:=u-boot.bin
  UBOOT_CONFIG:=en7523-askey-rtf8225vw
  BUILD_SUBTARGET:=en7523
  BL2_IMAGE:=en7523-bl2.bin
  BL31_IMAGE:=en7523-bl31.bin
  DEPENDS:=+trusted-firmware-a-en7523-bl1 +trusted-firmware-a-en7523-bl2 +trusted-firmware-a-en7523-bl31
endef
UBOOT_TARGETS += en7523_askey_rtf8225vw

define U-Boot/en7523_genexis_pixly_r1
  NAME:=Heimgard pixly_r1
  BUILD_DEVICES:=genexis_pixly_r1
  UBOOT_IMAGE:=u-boot.bin
  UBOOT_CONFIG:=en7523-genexis_pixly_r1
  BUILD_SUBTARGET:=en7523
  BL2_IMAGE:=en7523-bl2.bin
  BL31_IMAGE:=en7523-bl31.bin
  DEPENDS:=+trusted-firmware-a-en7523-bl1 +trusted-firmware-a-en7523-bl2 +trusted-firmware-a-en7523-bl31
endef
UBOOT_TARGETS += en7523_genexis_pixly_r1

define U-Boot/en7523_mitrastar_gpt-2742gx4x5v6
  NAME:=MitraStar GPT-2742GX4X5v6
  BUILD_DEVICES:=mitrastar_gpt-2742gx4x5v6
  UBOOT_IMAGE:=u-boot.bin
  UBOOT_CONFIG:=en7523-mitrastar_gpt_2742gx4x5v6
  BUILD_SUBTARGET:=en7523
  BL2_IMAGE:=en7523-bl2.bin
  BL31_IMAGE:=en7523-bl31.bin
  DEPENDS:=+trusted-firmware-a-en7523-bl1 +trusted-firmware-a-en7523-bl2 +trusted-firmware-a-en7523-bl31
endef
UBOOT_TARGETS += en7523_mitrastar_gpt-2742gx4x5v6

define U-Boot/en7523_tplink_ex530v-v1
  NAME:=TP-Link ex530v v1
  UBOOT_IMAGE:=u-boot.bin
  UBOOT_CONFIG:=en7523-tplink_ex530v_v1
  BUILD_SUBTARGET:=en7523
  BUILD_DEVICES:=tplink_ex530v-v1
  BL2_IMAGE:=en7523-bl2.bin
  BL31_IMAGE:=en7523-bl31.bin
  DEPENDS:=+trusted-firmware-a-en7523-bl1 +trusted-firmware-a-en7523-bl2 +trusted-firmware-a-en7523-bl31
endef
UBOOT_TARGETS += en7523_tplink_ex530v-v1

define U-Boot/en7523_tplink_xx230v-v1
  NAME:=TP-Link xx230v v1
  UBOOT_IMAGE:=u-boot.bin
  UBOOT_CONFIG:=en7523-tplink_xx230v_v1
  BUILD_SUBTARGET:=en7523
  BUILD_DEVICES:=tplink_xx230v-v1
  BL2_IMAGE:=en7523-bl2.bin
  BL31_IMAGE:=en7523-bl31.bin
  DEPENDS:=+trusted-firmware-a-en7523-bl1 +trusted-firmware-a-en7523-bl2 +trusted-firmware-a-en7523-bl31
endef
UBOOT_TARGETS += en7523_tplink_xx230v-v1

define U-Boot/en751221_reference
  NAME:=Generic EN751221 recovery
  UBOOT_IMAGE:=u-boot.bin
  UBOOT_CONFIG:=en751221_generic
  BUILD_SUBTARGET:=en751221
  BUILD_DEVICES:=en751221_generic
endef
UBOOT_TARGETS += en751221_reference

define U-Boot/en751221_nokia_g240g-e
  NAME:=Nokia G-240G-E
  UBOOT_IMAGE:=u-boot.bin
  UBOOT_CONFIG:=en751221_nokia_g240g-e
  BUILD_SUBTARGET:=en751221
  BUILD_DEVICES:=nokia_g240g-e
  DEPENDS:=+TARGET_airoha_en751221:airoha-dramc
endef
UBOOT_TARGETS += en751221_nokia_g240g-e

define U-Boot/en751221_tplink_archer-xr500v-v1
  NAME:=TP-Link Archer XR500v v1
  UBOOT_IMAGE:=u-boot.bin
  UBOOT_CONFIG:=en751221_tplink_archer-xr500v-v1
  BUILD_SUBTARGET:=en751221
  BUILD_DEVICES:=tplink_archer-xr500v-v1
  DEPENDS:=+TARGET_airoha_en751221:airoha-dramc
endef
UBOOT_TARGETS += en751221_tplink_archer-xr500v-v1

define U-Boot/en751221_chinamobile_gs3101
  NAME:=ChinaMobile GS3101
  UBOOT_IMAGE:=u-boot.bin
  UBOOT_CONFIG:=en751221_chinamobile_gs3101
  BUILD_SUBTARGET:=en751221
  BUILD_DEVICES:=chinamobile_gs3101
  DEPENDS:=+TARGET_airoha_en751221:airoha-dramc
endef
UBOOT_TARGETS += en751221_chinamobile_gs3101

define U-Boot/en751221_jiuzhou_en7526gt
  NAME:=Sichuan Jiuzhou EN7526GT
  UBOOT_IMAGE:=u-boot.bin
  UBOOT_CONFIG:=en751221_jiuzhou_en7526gt
  BUILD_SUBTARGET:=en751221
  BUILD_DEVICES:=jiuzhou_en7526gt
  DEPENDS:=+TARGET_airoha_en751221:airoha-dramc
endef
UBOOT_TARGETS += en751221_jiuzhou_en7526gt

define U-Boot/en751221_nokia_g140w-f
  NAME:=Nokia G-140W-F
  UBOOT_IMAGE:=u-boot.bin
  UBOOT_CONFIG:=en751221_nokia_g140w-f
  BUILD_SUBTARGET:=en751221
  BUILD_DEVICES:=nokia_g140w-f
  DEPENDS:=+TARGET_airoha_en751221:airoha-dramc
endef
UBOOT_TARGETS += en751221_nokia_g140w-f

define U-Boot/en751221_genexis_platinum-4410
  NAME:=Genexis Platinum 4410
  UBOOT_IMAGE:=u-boot.bin
  UBOOT_CONFIG:=en751221_genexis_platinum-4410
  BUILD_SUBTARGET:=en751221
  BUILD_DEVICES:=genexis_platinum-4410
  DEPENDS:=+TARGET_airoha_en751221:airoha-dramc
endef
UBOOT_TARGETS += en751221_genexis_platinum-4410

define U-Boot/en751221_huawei_hg2821t-u
  NAME:=Huawei HG2821T-U
  UBOOT_IMAGE:=u-boot.bin
  UBOOT_CONFIG:=en751221_huawei_hg2821t-u
  BUILD_SUBTARGET:=en751221
  BUILD_DEVICES:=huawei_hg2821t-u
  DEPENDS:=+TARGET_airoha_en751221:airoha-dramc
endef
UBOOT_TARGETS += en751221_huawei_hg2821t-u

define U-Boot/en751221_mitrastar_gpt-2741gnac-n1
  NAME:=MitraStar GPT-2741GNAC-N1
  UBOOT_IMAGE:=u-boot.bin
  UBOOT_CONFIG:=en751221_mitrastar_gpt-2741gnac-n1
  BUILD_SUBTARGET:=en751221
  BUILD_DEVICES:=mitrastar_gpt-2741gnac-n1
  DEPENDS:=+TARGET_airoha_en751221:airoha-dramc
endef
UBOOT_TARGETS += en751221_mitrastar_gpt-2741gnac-n1

define U-Boot/en751221_smartfiber_xp8421-b
  NAME:=SmartFiber XP8421-B
  UBOOT_IMAGE:=u-boot.bin
  UBOOT_CONFIG:=en751221_smartfiber_xp8421-b
  BUILD_SUBTARGET:=en751221
  BUILD_DEVICES:=smartfiber_xp8421-b
  DEPENDS:=+TARGET_airoha_en751221:airoha-dramc
endef
UBOOT_TARGETS += en751221_smartfiber_xp8421-b

define U-Boot/en751221_tplink_archer-vr1200v-v2
  NAME:=TP-Link Archer VR1200v v2
  UBOOT_IMAGE:=u-boot.bin
  UBOOT_CONFIG:=en751221_tplink_archer-vr1200v-v2
  BUILD_SUBTARGET:=en751221
  BUILD_DEVICES:=tplink_archer-vr1200v-v2
  DEPENDS:=+TARGET_airoha_en751221:airoha-dramc
endef
UBOOT_TARGETS += en751221_tplink_archer-vr1200v-v2

define U-Boot/en751221_zyxel_pmg5617ga
  NAME:=Zyxel PMG5617GA
  UBOOT_IMAGE:=u-boot.bin
  UBOOT_CONFIG:=en751221_zyxel_pmg5617ga
  BUILD_SUBTARGET:=en751221
  BUILD_DEVICES:=zyxel_pmg5617ga
  DEPENDS:=+TARGET_airoha_en751221:airoha-dramc
endef
UBOOT_TARGETS += en751221_zyxel_pmg5617ga

define U-Boot/en7528_reference
  NAME:=Generic EN7528 recovery
  UBOOT_IMAGE:=u-boot.bin
  UBOOT_CONFIG:=en7528_generic
  BUILD_SUBTARGET:=en7528
  BUILD_DEVICES:=en7528_generic
endef
UBOOT_TARGETS += en7528_reference

define U-Boot/en7528_tplink_xc220-g3v
  NAME:=TP-Link XC220-G3v
  UBOOT_IMAGE:=u-boot.bin
  UBOOT_CONFIG:=en7528_tplink_xc220_g3v
  BUILD_SUBTARGET:=en7528
  BUILD_DEVICES:=tplink_xc220-g3v
  DEPENDS:=+TARGET_airoha_en7528:airoha-dramc
endef
UBOOT_TARGETS += en7528_tplink_xc220-g3v

define U-Boot/en7528_dasan_h660gm-a-airtel
  NAME:=DASAN H660GM-A (Airtel)
  UBOOT_IMAGE:=u-boot.bin
  UBOOT_CONFIG:=en7528_dasan_h660gm-a-airtel
  BUILD_SUBTARGET:=en7528
  BUILD_DEVICES:=dasan_h660gm-a-airtel
  DEPENDS:=+TARGET_airoha_en7528:airoha-dramc
endef
UBOOT_TARGETS += en7528_dasan_h660gm-a-airtel

define U-Boot/en7528_dasan_h660gm-a-generic
  NAME:=DASAN H660GM-A (Generic)
  UBOOT_IMAGE:=u-boot.bin
  UBOOT_CONFIG:=en7528_dasan_h660gm-a-generic
  BUILD_SUBTARGET:=en7528
  BUILD_DEVICES:=dasan_h660gm-a-generic
  DEPENDS:=+TARGET_airoha_en7528:airoha-dramc
endef
UBOOT_TARGETS += en7528_dasan_h660gm-a-generic

define U-Boot/en7528_jiofiber_jcow414
  NAME:=JioFiber JCOW414
  UBOOT_IMAGE:=u-boot.bin
  UBOOT_CONFIG:=en7528_jiofiber_jcow414
  BUILD_SUBTARGET:=en7528
  BUILD_DEVICES:=jiofiber_jcow414
  DEPENDS:=+TARGET_airoha_en7528:airoha-dramc
endef
UBOOT_TARGETS += en7528_jiofiber_jcow414

define U-Boot/en7528_jiofiber_jcow407
  NAME:=JioFiber JCOW407
  UBOOT_IMAGE:=u-boot.bin
  UBOOT_CONFIG:=en7528_jiofiber_jcow407
  BUILD_SUBTARGET:=en7528
  BUILD_DEVICES:=jiofiber_jcow407
  DEPENDS:=+TARGET_airoha_en7528:airoha-dramc
endef
UBOOT_TARGETS += en7528_jiofiber_jcow407

define U-Boot/en751627_zyxel_vmg8623-t50b
  NAME:=Zyxel VMG8623-T50B
  UBOOT_IMAGE:=u-boot.bin
  UBOOT_CONFIG:=en751627_zyxel-vmg8623-t50b
  BUILD_SUBTARGET:=en751627
  BUILD_DEVICES:=zyxel_vmg8623-t50b
  DEPENDS:=+TARGET_airoha_en751627:airoha-dramc
endef
UBOOT_TARGETS += en751627_zyxel_vmg8623-t50b

define U-Boot/en751627_zyxel_ex3301-t0
  NAME:=Zyxel EX3301-T0
  UBOOT_IMAGE:=u-boot.bin
  UBOOT_CONFIG:=en751627_zyxel_ex3301-t0
  BUILD_SUBTARGET:=en751627
  BUILD_DEVICES:=zyxel_ex3301-t0
  DEPENDS:=+TARGET_airoha_en751627:airoha-dramc
endef
UBOOT_TARGETS += en751627_zyxel_ex3301-t0

define U-Boot/en7580_quantum_c6500xk-v1
  NAME:=Quantum C6500XK V1.0
  UBOOT_IMAGE:=u-boot.bin
  UBOOT_CONFIG:=en7580_quantum-c6500xk
  BUILD_SUBTARGET:=en7580
  BUILD_DEVICES:=quantum_c6500xk-v1
endef
UBOOT_TARGETS += en7580_quantum_c6500xk-v1

define U-Boot/an7552_nokia_g-1426g-c
  NAME:=Nokia G-1426G-C
  UBOOT_IMAGE:=u-boot.bin
  UBOOT_CONFIG:=an7552_nokia_g-1426g-c
  BUILD_SUBTARGET:=an7552
  BUILD_DEVICES:=nokia_g-1426g-c
  LZMA_COMPRESS:=
endef
UBOOT_TARGETS += an7552_nokia_g-1426g-c

UBOOT_CUSTOMIZE_CONFIG := \
	--disable TOOLS_KWBIMAGE \
	--disable TOOLS_LIBCRYPTO \
	--disable TOOLS_MKEFICAPSULE \
	--enable DM_RNG \
	--enable RNG_AIROHA \
	--enable SERIAL_RX_BUFFER \
	--set-val SERIAL_RX_BUFFER_SIZE 256

define Build/Configure
	$(call Build/Configure/U-Boot)
	sed -i 's/CONFIG_TOOLS_LIBCRYPTO=y/# CONFIG_TOOLS_LIBCRYPTO is not set/' $(PKG_BUILD_DIR)/.config
endef

define Build/Compile
	$(call Build/Compile/U-Boot)
	$(if $(LZMA_COMPRESS), $(STAGING_DIR_HOST)/bin/lzma e \
		$(PKG_BUILD_DIR)/u-boot.bin \
		$(PKG_BUILD_DIR)/u-boot.lzma)
endef

# don't stage files to bindir, let target/linux/airoha/image/*.mk do that
define Package/u-boot/install
endef

define Build/InstallDev
	$(INSTALL_DIR) $(STAGING_DIR_IMAGE)
	$(INSTALL_DATA) $(PKG_BUILD_DIR)/u-boot.bin \
		$(STAGING_DIR_IMAGE)/$(BUILD_VARIANT)-u-boot.bin
	$(if $(LZMA_COMPRESS), $(INSTALL_DATA) $(PKG_BUILD_DIR)/u-boot.lzma \
		$(STAGING_DIR_IMAGE)/$(BUILD_VARIANT)-u-boot.lzma)
	$(INSTALL_DATA) $(PKG_BUILD_DIR)/u-boot.dtb \
		$(STAGING_DIR_IMAGE)/$(BUILD_VARIANT)-u-boot.dtb
endef

$(eval $(call BuildPackage/U-Boot))
