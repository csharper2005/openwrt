REQUIRE_IMAGE_METADATA=1
RAMFS_COPY_BIN='fitblk fit_check_sign'

ROUTERBOOT_LOADER_MTD_SIZE=$((512 * 1024))

h3c_initial_setup()
{
	[ "$(rootfs_type)" = "tmpfs" ] || return 0

	fw_setenv bootcmd "flash read 0xc0000 0x800000 0x85000000; bootm 0x85000000"
}

platform_check_image_mikrotik_nand() {
	local image="$1"
	local fit_tmp="/tmp/mikrotik-fit-check.itb"
	local ret

	dd if="$image" bs=512k skip=1 of="$fit_tmp" 2>/dev/null || {
		rm -f "$fit_tmp"
		return 1
	}

	fit_check_image "$fit_tmp"
	ret=$?
	rm -f "$fit_tmp"
	return $ret
}

platform_install_mikrotik_loader() {
	local image="$1"
	local fw_mtd fw_mtd_name fw_mtd_size
	local loader_tmp="/tmp/mikrotik-loader.yaffs"

	fw_mtd="$(find_mtd_part loader)"
	fw_mtd="${fw_mtd/block/}"

	[ -n "$fw_mtd" ] || {
		echo "Cannot find loader MTD partition"
		return 1
	}

	fw_mtd_name="${fw_mtd##*/}"
	fw_mtd_size="$(cat "/sys/class/mtd/${fw_mtd_name}/size" 2>/dev/null)"

	[ "$fw_mtd_size" = "$ROUTERBOOT_LOADER_MTD_SIZE" ] || {
		echo "Refusing to erase unexpected loader partition"
		echo "Device: $fw_mtd, size: ${fw_mtd_size:-unknown}"
		echo "Expected exactly $ROUTERBOOT_LOADER_MTD_SIZE bytes"
		return 1
	}

	# The 15 KiB loader ELF fits in the first 128 KiB eraseblock of the
	# 512 KiB YAFFS2 header (remaining 384 KiB are 0xff), so writing only
	# 128 KiB leaves room for up to 3 bad blocks in the loader partition.
	dd if="$image" bs=128k count=1 of="$loader_tmp" 2>/dev/null || {
		rm -f "$loader_tmp"
		return 1
	}

	if [ "$(rootfs_type)" = "tmpfs" ] || \
	   ! dd if="$fw_mtd" bs=128k count=1 2>/dev/null | cmp -s - "$loader_tmp"; then
		mtd -e loader write "$loader_tmp" loader || {
			rm -f "$loader_tmp"
			return 1
		}
		sync
	fi

	rm -f "$loader_tmp"
}

platform_do_upgrade_mikrotik_nand() {
	local image="$1"
	local fit_tmp="/tmp/mikrotik-fit.itb"

	platform_install_mikrotik_loader "$image" || return 1

	dd if="$image" bs=512k skip=1 of="$fit_tmp" 2>/dev/null || {
		rm -f "$fit_tmp"
		return 1
	}

	fit_do_upgrade "$fit_tmp"
}

platform_do_upgrade() {
  local board=$(board_name)

  case "$board" in
  askey,rtf8225vw |\
  raisecom,dr5364 |\
  genexis,arcee |\
  genexis,e650 |\
  genexis,laxy |\
  genexis,pixly_r1 |\
  genexis,rodimus_r1 |\
  genexis,zephyr |\
  mitrastar,gpt-2742gx4x5v6 |\
  raisecom,dr5364 |\
  raisecom,dr5374 |\
  tplink,ex530v-v1 |\
  tplink,xx230v-v1)
    fit_do_upgrade "$1"
    ;;
  mikrotik,e50ug |\
  mikrotik,e60iugs |\
  mikrotik,e62iugs-2axd5axt)
    platform_do_upgrade_mikrotik_nand "$1"
    ;;
  *)
    nand_do_upgrade "$1"
    ;;
  esac
  sync
}

platform_check_image() {
  local board=$(board_name)
  [ "$#" -gt 1 ] && return 1

  case "$board" in
  askey,rtf8225vw |\
  fiberhome,sr1041f |\
  genexis,arcee |\
  genexis,e650 |\
  genexis,laxy |\
  genexis,pixly_r1 |\
  genexis,rodimus_r1 |\
  genexis,zephyr |\
  mitrastar,gpt-2742gx4x5v6 |\
  raisecom,dr5364 |\
  raisecom,dr5374 |\
  tplink,ex530v-v1 |\
  tplink,xx230v-v1)
    fit_check_image "$1"
    return $?
    ;;
  h3c,hl202-du)
    nand_do_platform_check "$board" "$1"
    return $?
    ;;
  mikrotik,e50ug |\
  mikrotik,e60iugs |\
  mikrotik,e62iugs-2axd5axt)
    platform_check_image_mikrotik_nand "$1"
    return $?
    ;;
  esac

  return 0
}

platform_pre_upgrade() {
	local board=$(board_name)

	case "$board" in
	h3c,hl202-du)
		h3c_initial_setup
		;;
	*)
		;;
	esac
}
