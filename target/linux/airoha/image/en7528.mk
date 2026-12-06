define Device/en7528_generic
  $(Device/EconetRecovery)
  DEVICE_VENDOR := EN7528
  DEVICE_MODEL := Generic
  DEVICE_DTS := en7528_generic
endef
TARGET_DEVICES += en7528_generic

define Device/dasan_h660gm-a
  $(Device/EconetUbi)
  DEVICE_VENDOR := DASAN
  DEVICE_MODEL := H660GM-A
  DEVICE_PACKAGES += kmod-usb2 kmod-mt7603 kmod-mt7615e kmod-mt7663-firmware-ap
endef

define Device/dasan_h660gm-a-airtel
  $(Device/dasan_h660gm-a)
  DEVICE_VARIANT := Airtel
  DEVICE_DTS := en7528_dasan_h660gm-a-airtel
endef
TARGET_DEVICES += dasan_h660gm-a-airtel

define Device/dasan_h660gm-a-generic
  $(Device/dasan_h660gm-a)
  DEVICE_VARIANT := Generic
  DEVICE_DTS := en7528_dasan_h660gm-a-generic
endef
TARGET_DEVICES += dasan_h660gm-a-generic

define Device/tplink_xc220-g3v
  $(Device/EconetFirmware)
  DEVICE_VENDOR := TP-Link
  DEVICE_MODEL := XC220
  DEVICE_VARIANT := G3v
  IMAGE_SIZE := 14592k
  DEVICE_PACKAGES += hostapd-mbedtls wpa-supplicant-mbedtls \
                     kmod-mt7603 kmod-mt7615e kmod-mt7663-firmware-ap kmod-mt7663-firmware-sta \
                     airoha-en7571-firmware
endef
TARGET_DEVICES += tplink_xc220-g3v

define Device/jiofiber
  $(Device/EconetUbi)
  DEVICE_VENDOR := JioFiber
  DEVICE_PACKAGES += kmod-usb3 kmod-mt7603 kmod-mt7615e kmod-mt7663-firmware-ap \
                     airoha-en7571-firmware
endef

define Device/jiofiber_jcow414
  $(Device/jiofiber)
  DEVICE_MODEL := JCOW414
  DEVICE_ALT0_VENDOR := JioFiber
  DEVICE_ALT0_MODEL := JCO4032
  DEVICE_DTS := en7528_jiofiber_jcow414
endef
TARGET_DEVICES += jiofiber_jcow414

define Device/jiofiber_jcow407
  $(Device/jiofiber)
  DEVICE_MODEL := JCOW407
  DEVICE_ALT0_VENDOR := JioFiber
  DEVICE_ALT0_MODEL := JCOW407-IN
  DEVICE_DTS := en7528_jiofiber_jcow407
endef
TARGET_DEVICES += jiofiber_jcow407
