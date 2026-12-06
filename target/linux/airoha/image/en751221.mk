define Device/chinamobile_gs3101
  $(Device/EconetUbi)
  DEVICE_VENDOR := ChinaMobile
  DEVICE_MODEL := GS3101
  DEVICE_DTS := en7526f_chinamobile_gs3101
  DEVICE_PACKAGES += kmod-usb3 kmod-mt7603
endef
TARGET_DEVICES += chinamobile_gs3101

define Device/en751221_generic
  $(Device/EconetRecovery)
  DEVICE_VENDOR := EN751221 Family
  DEVICE_MODEL := Initramfs Image
  DEVICE_TITLE := EN751221 Initramfs Image
  DEVICE_DESCRIPTION := In-memory build for testing and recovery of EN751221 SoCs
  DEVICE_DTS := en751221_generic
endef
TARGET_DEVICES += en751221_generic

define Device/jiuzhou_en7526gt
  $(Device/EconetUbi)
  DEVICE_VENDOR := Sichuan Jiuzhou
  DEVICE_MODEL := EN7526GT
  DEVICE_DTS := en751221_jiuzhou_en7526gt
  DEVICE_PACKAGES += tcpdump ethtool ip-full
endef
TARGET_DEVICES += jiuzhou_en7526gt

define Device/nokia_g140w-f
  $(Device/EconetUbi)
  DEVICE_VENDOR := Nokia
  DEVICE_MODEL := G-140W-F
  DEVICE_DTS := en751221_nokia_g140w-f
  DEVICE_PACKAGES += tcpdump ethtool ip-full i2c-tools
endef
TARGET_DEVICES += nokia_g140w-f

define Device/genexis_platinum-4410
  $(Device/EconetUbi)
  DEVICE_VENDOR := Genexis
  DEVICE_MODEL := Platinum 4410
  DEVICE_DTS := en751221_genexis_platinum-4410
endef
TARGET_DEVICES += genexis_platinum-4410

define Device/huawei_hg2821t-u
  $(Device/EconetUbi)
  DEVICE_VENDOR := Huawei
  DEVICE_MODEL := HG2821T-U
  DEVICE_DTS := en751221_huawei_hg2821t-u
  DEVICE_PACKAGES += kmod-usb3
endef
TARGET_DEVICES += huawei_hg2821t-u

define Device/mitrastar_gpt-2741gnac-n1
  $(Device/EconetUbi)
  DEVICE_VENDOR := MitraStar
  DEVICE_MODEL := GPT-2741GNAC-N1
  DEVICE_DTS := en751221-mitrastar_gpt-2741gnac-n1
  DEVICE_PACKAGES += kmod-usb3 semtech-gn25l96-firmware semtech-gn25l98-firmware
endef
TARGET_DEVICES += mitrastar_gpt-2741gnac-n1

define Device/nokia_g240g-e
  $(Device/EconetUbi)
  DEVICE_VENDOR := Nokia
  DEVICE_MODEL := G-240G-E
  DEVICE_DTS := en751221_nokia_g240g-e
  DEVICE_PACKAGES += kmod-usb3 semtech-gn25l98-firmware
endef
TARGET_DEVICES += nokia_g240g-e

define Device/smartfiber_xp8421-b
  $(Device/EconetUbi)
  DEVICE_VENDOR := SmartFiber
  DEVICE_MODEL := XP8421-B
  DEVICE_DTS := en751221_smartfiber_xp8421-b
  DEVICE_PACKAGES += kmod-usb3 kmod-mt7603 kmod-mt76x2
endef
TARGET_DEVICES += smartfiber_xp8421-b

define Device/tplink_archer-vr1200v-v2
  $(Device/EconetUbi)
  DEVICE_VENDOR := TP-Link
  DEVICE_MODEL := Archer vr1200v
  DEVICE_VARIANT := v2
  DEVICE_DTS := en751221_tplink_archer-vr1200v-v2
  DEVICE_PACKAGES += kmod-mt7603 kmod-mt7615e kmod-mt7663-firmware-ap
endef
TARGET_DEVICES += tplink_archer-vr1200v-v2

define Device/tplink_archer-xr500v-v1
  $(Device/EconetUbi)
  DEVICE_VENDOR := TP-Link
  DEVICE_MODEL := Archer XR500v
  DEVICE_VARIANT := v1
  DEVICE_DTS := en751221_tplink_archer-xr500v-v1
  DEVICE_PACKAGES += kmod-usb3 kmod-mt7603 kmod-mt76x2 wpad-basic-mbedtls \
    fitblk uboot-envtools airoha-en7570-firmware
endef
TARGET_DEVICES += tplink_archer-xr500v-v1

define Device/zyxel_pmg5617ga
  $(Device/EconetUbi)
  DEVICE_VENDOR := Zyxel
  DEVICE_MODEL := PMG5617GA
  DEVICE_DTS := en751221_zyxel_pmg5617ga
  DEVICE_PACKAGES += kmod-usb3 kmod-mt7603 kmod-mt76x2
endef
TARGET_DEVICES += zyxel_pmg5617ga
