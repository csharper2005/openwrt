// SPDX-License-Identifier: GPL-2.0-only
/*
 * Unified native ucode binding for Linux xPON Generic Netlink ("xpon", v3).
 *
 * Covers device inventory, mode switching / PON re-registration, 1:1 config,
 * global HW/SW state, superframe/EqD/ToD/FEC/PM counters, optical DDMI,
 * global & per-port crypto, ITU-T PLOAM/T-CONT/GEM, IEEE EPON LLID/REPORT,
 * UNIs, endpoints, ANI/UNI offload rules, OMCI (status/MIB/tx), and OAM.
 */

#include <ctype.h>
#include <errno.h>
#include <limits.h>
#include <math.h>
#include <net/if.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <ucode/module.h>

#include <linux/xpon.h>
#include "nl_transport.h"

static uc_value_t *failure(int ret, const char *where)
{
	set_errno_error(ret, where);
	return NULL;
}

static uc_value_t *hex_value(const void *data, size_t len)
{
	static const char digits[] = "0123456789abcdef";
	const uint8_t *p = data;
	char *out;
	uc_value_t *v;
	size_t i;

	out = malloc(len * 2 + 1);
	if (!out)
		return NULL;
	for (i = 0; i < len; i++) {
		out[i * 2] = digits[p[i] >> 4];
		out[i * 2 + 1] = digits[p[i] & 0xf];
	}
	out[len * 2] = '\0';
	v = ucv_string_new_length(out, len * 2);
	free(out);
	return v;
}

static int hex_decode(const char *s, size_t len, uint8_t *out,
		      size_t out_max, size_t *out_len)
{
	size_t i, n;
	int hi, lo;

	if (len >= 2 && s[0] == '0' && (s[1] == 'x' || s[1] == 'X')) {
		s += 2;
		len -= 2;
	}
	if (len & 1)
		return -EINVAL;
	n = len / 2;
	if (n > out_max)
		return -E2BIG;
	for (i = 0; i < n; i++) {
		char a = s[i * 2], b = s[i * 2 + 1];

		hi = (a >= '0' && a <= '9') ? a - '0' :
		     (a >= 'a' && a <= 'f') ? a - 'a' + 10 :
		     (a >= 'A' && a <= 'F') ? a - 'A' + 10 : -1;
		lo = (b >= '0' && b <= '9') ? b - '0' :
		     (b >= 'a' && b <= 'f') ? b - 'a' + 10 :
		     (b >= 'A' && b <= 'F') ? b - 'A' + 10 : -1;
		if (hi < 0 || lo < 0)
			return -EINVAL;
		out[i] = (uint8_t)((hi << 4) | lo);
	}
	*out_len = n;
	return 0;
}

static bool bytes_printable(const uint8_t *p, size_t len)
{
	size_t i;

	for (i = 0; i < len; i++)
		if (p[i] < 0x20 || p[i] > 0x7e)
			return false;
	return true;
}

static bool parse_u32_arg(uc_value_t *v, uint32_t *out)
{
	uint64_t n;

	if (!v)
		return false;
	if (ucv_type(v) == UC_BOOLEAN) {
		*out = ucv_boolean_get(v) ? 1 : 0;
		return true;
	}
	errno = 0;
	n = ucv_to_unsigned(v);
	if (errno || n > UINT32_MAX)
		return false;
	*out = (uint32_t)n;
	return true;
}

static bool parse_u16_arg(uc_value_t *v, uint16_t *out)
{
	uint32_t n;

	if (!parse_u32_arg(v, &n) || n > UINT16_MAX)
		return false;
	*out = (uint16_t)n;
	return true;
}

static bool parse_u8_arg(uc_value_t *v, uint8_t *out)
{
	uint32_t n;

	if (!parse_u32_arg(v, &n) || n > UINT8_MAX)
		return false;
	*out = (uint8_t)n;
	return true;
}

static int get_reply_attrs(struct nlmsghdr *nlh, uint8_t expected_cmd,
			   struct nlattr **tb, unsigned int max)
{
	struct genlmsghdr *genl;
	int remaining;

	if (nlh->nlmsg_len < NLMSG_LENGTH(GENL_HDRLEN))
		return -EBADMSG;
	genl = NLMSG_DATA(nlh);
	if (genl->version != XPON_GENL_VERSION ||
	    (expected_cmd && genl->cmd != expected_cmd))
		return -EPROTO;
	remaining = (int)nlh->nlmsg_len - NLMSG_HDRLEN - GENL_HDRLEN;
	parse_attrs(tb, max,
		    (struct nlattr *)((char *)genl + GENL_HDRLEN), remaining);
	return 0;
}

static void obj_add_u8(uc_value_t *o, const char *name, struct nlattr *a)
{
	if (a)
		ucv_object_add(o, name, ucv_uint64_new(attr_u8(a)));
}

static void obj_add_bool(uc_value_t *o, const char *name, struct nlattr *a)
{
	if (a)
		ucv_object_add(o, name, ucv_boolean_new(!!attr_u8(a)));
}

static void obj_add_u16(uc_value_t *o, const char *name, struct nlattr *a)
{
	if (a)
		ucv_object_add(o, name, ucv_uint64_new(attr_u16(a)));
}

static void obj_add_u32(uc_value_t *o, const char *name, struct nlattr *a)
{
	if (a)
		ucv_object_add(o, name, ucv_uint64_new(attr_u32(a)));
}

static void obj_add_s32(uc_value_t *o, const char *name, struct nlattr *a)
{
	if (a)
		ucv_object_add(o, name, ucv_int64_new(attr_s32(a)));
}

static void obj_add_u64(uc_value_t *o, const char *name, struct nlattr *a)
{
	if (a)
		ucv_object_add(o, name, ucv_uint64_new(attr_u64(a)));
}

static void obj_add_str(uc_value_t *o, const char *name, struct nlattr *a)
{
	const char *p;
	int len;

	if (!a)
		return;
	len = nla_payload_len(a);
	p = nla_data_ptr(a);
	while (len > 0 && p[len - 1] == '\0')
		len--;
	ucv_object_add(o, name, ucv_string_new_length(p, (size_t)len));
}

static void obj_add_mac(uc_value_t *o, const char *name, struct nlattr *a)
{
	char buf[24];
	const uint8_t *m;

	if (!a || nla_payload_len(a) < 6)
		return;
	m = nla_data_ptr(a);
	snprintf(buf, sizeof(buf), "%02x:%02x:%02x:%02x:%02x:%02x",
		 m[0], m[1], m[2], m[3], m[4], m[5]);
	ucv_object_add(o, name, ucv_string_new(buf));
}

static void obj_add_oui(uc_value_t *o, const char *name, struct nlattr *a)
{
	char buf[16];
	const uint8_t *m;

	if (!a || nla_payload_len(a) < 3)
		return;
	m = nla_data_ptr(a);
	snprintf(buf, sizeof(buf), "%02x:%02x:%02x", m[0], m[1], m[2]);
	ucv_object_add(o, name, ucv_string_new(buf));
}

static void obj_add_dev_ident(uc_value_t *o, struct nlattr **a)
{
	char ifname[IF_NAMESIZE];

	obj_add_u32(o, "dev_id", a[XPON_ATTR_DEV_ID]);
	if (a[XPON_ATTR_IFINDEX]) {
		uint32_t ifindex = attr_u32(a[XPON_ATTR_IFINDEX]);

		ucv_object_add(o, "ifindex", ucv_uint64_new(ifindex));
		if (ifindex && if_indextoname(ifindex, ifname))
			ucv_object_add(o, "netdev", ucv_string_new(ifname));
	}
	obj_add_str(o, "name", a[XPON_ATTR_NAME]);
}

static int open_client(struct genl_client *ctx)
{
	int ret = nl_open(ctx, XPON_GENL_NAME);

	if (!ret && ctx->family_version != XPON_GENL_VERSION) {
		nl_close(ctx);
		return -EPROTONOSUPPORT;
	}
	return ret;
}

/*
 * Target selector for xPON commands:
 *  - integer >= 0 -> XPON_ATTR_DEV_ID
 *  - non-empty string -> if_nametoindex() -> XPON_ATTR_IFINDEX
 *    (or "xponN" -> XPON_ATTR_DEV_ID = N)
 *  - null / empty / -1 -> omit (kernel defaults to device 0)
 */
struct dev_target {
	bool has_dev_id;
	uint32_t dev_id;
	bool has_ifindex;
	uint32_t ifindex;
};

static int parse_target(uc_value_t *arg, struct dev_target *t)
{
	memset(t, 0, sizeof(*t));
	if (!arg || ucv_type(arg) == UC_NULL)
		return 0;
	if (ucv_type(arg) == UC_INTEGER) {
		int64_t v = ucv_int64_get(arg);

		if (v < 0)
			return 0;
		if (v > UINT32_MAX)
			return -EINVAL;
		t->has_dev_id = true;
		t->dev_id = (uint32_t)v;
		return 0;
	}
	if (ucv_type(arg) == UC_STRING) {
		const char *s = ucv_string_get(arg);
		size_t len = ucv_string_length(arg);
		unsigned int idx;

		if (!len)
			return 0;
		if (len >= IF_NAMESIZE || strlen(s) != len)
			return -EINVAL;
		if (strncmp(s, "xpon", 4) == 0 && isdigit((unsigned char)s[4])) {
			char *end = NULL;
			unsigned long id = strtoul(s + 4, &end, 10);

			if (end && *end == '\0' && id <= UINT32_MAX) {
				t->has_dev_id = true;
				t->dev_id = (uint32_t)id;
				return 0;
			}
		}
		idx = if_nametoindex(s);
		if (!idx)
			return -ENODEV;
		t->has_ifindex = true;
		t->ifindex = idx;
		return 0;
	}
	return -EINVAL;
}

static int add_target_attr(struct nl_request *req, const struct dev_target *t)
{
	if (t->has_dev_id)
		return add_u32(req, XPON_ATTR_DEV_ID, t->dev_id);
	if (t->has_ifindex)
		return add_u32(req, XPON_ATTR_IFINDEX, t->ifindex);
	return 0;
}

static int resolve_dev_id(struct genl_client *ctx, const struct dev_target *t,
			  uint32_t *dev_id);

/* ---------------- Generic Reply Decoders ---------------- */

struct reply_ctx {
	uc_vm_t *vm;
	uint8_t cmd;
	uc_value_t *value;
	bool array;
};

static uc_value_t *parse_available_modes(uc_vm_t *vm, struct nlattr *nested)
{
	uc_value_t *arr = ucv_array_new(vm);
	struct nlattr *entry;
	int remaining;

	if (!nested)
		return arr;
	remaining = nla_payload_len(nested);
	entry = nla_data_ptr(nested);
	while (attr_ok(entry, remaining)) {
		struct nlattr *ma[XPON_MODE_ATTR_MAX + 1];
		uc_value_t *mo = ucv_object_new(vm);

		parse_attrs(ma, XPON_MODE_ATTR_MAX,
			    nla_data_ptr(entry), nla_payload_len(entry));
		obj_add_u8(mo, "tech", ma[XPON_MODE_ATTR_TECH]);
		obj_add_u32(mo, "rx_rate_mbps", ma[XPON_MODE_ATTR_RX_RATE_MBPS]);
		obj_add_u32(mo, "tx_rate_mbps", ma[XPON_MODE_ATTR_TX_RATE_MBPS]);
		obj_add_u32(mo, "flags", ma[XPON_MODE_ATTR_FLAGS]);
		ucv_array_push(arr, mo);
		entry = attr_next(entry, &remaining);
	}
	return arr;
}

static int dev_reply_cb(struct nlmsghdr *nlh, void *arg)
{
	struct reply_ctx *r = arg;
	struct nlattr *a[XPON_ATTR_MAX + 1];
	uc_value_t *o;
	int ret;

	ret = get_reply_attrs(nlh, XPON_CMD_DEV_GET, a, XPON_ATTR_MAX);
	if (ret)
		return ret;
	o = ucv_object_new(r->vm);
	obj_add_dev_ident(o, a);
	obj_add_u8(o, "tech", a[XPON_ATTR_TECH]);
	obj_add_u32(o, "rx_rate_mbps", a[XPON_ATTR_RX_RATE_MBPS]);
	obj_add_u32(o, "tx_rate_mbps", a[XPON_ATTR_TX_RATE_MBPS]);
	obj_add_u32(o, "mode_flags", a[XPON_ATTR_MODE_FLAGS]);
	obj_add_u32(o, "capabilities", a[XPON_ATTR_CAPABILITIES]);
	obj_add_u16(o, "max_tconts", a[XPON_ATTR_MAX_TCONTS]);
	obj_add_u16(o, "max_gems", a[XPON_ATTR_MAX_GEMS]);
	obj_add_u16(o, "max_links", a[XPON_ATTR_MAX_LINKS]);
	obj_add_u16(o, "max_endpoints", a[XPON_ATTR_MAX_ENDPOINTS]);
	obj_add_u8(o, "max_queues", a[XPON_ATTR_MAX_QUEUES]);
	obj_add_u8(o, "max_report_sets", a[XPON_ATTR_MAX_REPORT_SETS]);
	obj_add_u8(o, "uni_count", a[XPON_ATTR_UNI_COUNT]);
	obj_add_u8(o, "onu_type", a[XPON_ATTR_ONU_TYPE]);
	ucv_object_add(o, "available_modes",
		       parse_available_modes(r->vm, a[XPON_ATTR_AVAILABLE_MODES]));

	if (r->array)
		ucv_array_push(r->value, o);
	else {
		ucv_put(r->value);
		r->value = o;
	}
	return 0;
}

static int resolve_dev_id_cb(struct nlmsghdr *nlh, void *arg)
{
	uint32_t *out = arg;
	struct nlattr *a[XPON_ATTR_MAX + 1];
	int ret = get_reply_attrs(nlh, XPON_CMD_DEV_GET, a, XPON_ATTR_MAX);

	if (ret)
		return ret;
	if (!a[XPON_ATTR_DEV_ID])
		return -EBADMSG;
	*out = attr_u32(a[XPON_ATTR_DEV_ID]);
	return 0;
}

static int resolve_dev_id(struct genl_client *ctx, const struct dev_target *t,
			  uint32_t *dev_id)
{
	struct nl_request req;
	int ret;

	if (t->has_dev_id) {
		*dev_id = t->dev_id;
		return 0;
	}
	*dev_id = 0;
	request_init(ctx, &req, ctx->family_id, XPON_CMD_DEV_GET,
		     XPON_GENL_VERSION, 0);
	ret = add_target_attr(&req, t);
	if (!ret)
		ret = request_exec(ctx, &req, true, resolve_dev_id_cb, dev_id);
	return ret;
}

static int state_reply_cb(struct nlmsghdr *nlh, void *arg)
{
	struct reply_ctx *r = arg;
	struct nlattr *a[XPON_ATTR_MAX + 1];
	uc_value_t *o;
	int ret = get_reply_attrs(nlh, XPON_CMD_STATE_GET, a, XPON_ATTR_MAX);

	if (ret)
		return ret;
	o = ucv_object_new(r->vm);
	obj_add_dev_ident(o, a);
	obj_add_u8(o, "hw_readiness", a[XPON_ATTR_HW_READINESS]);
	obj_add_u8(o, "tech", a[XPON_ATTR_TECH]);
	obj_add_u32(o, "rx_rate_mbps", a[XPON_ATTR_RX_RATE_MBPS]);
	obj_add_u32(o, "tx_rate_mbps", a[XPON_ATTR_TX_RATE_MBPS]);
	obj_add_u8(o, "registration", a[XPON_ATTR_REGISTRATION]);
	obj_add_bool(o, "admin_up", a[XPON_ATTR_ADMIN_UP]);
	obj_add_bool(o, "carrier", a[XPON_ATTR_CARRIER]);
	obj_add_bool(o, "signal_detect", a[XPON_ATTR_SIGNAL_DETECT]);
	obj_add_bool(o, "los", a[XPON_ATTR_LOS]);
	ucv_put(r->value);
	r->value = o;
	return 0;
}

static int hw_status_reply_cb(struct nlmsghdr *nlh, void *arg)
{
	struct reply_ctx *r = arg;
	struct nlattr *a[XPON_ATTR_MAX + 1];
	uc_value_t *o;
	int ret = get_reply_attrs(nlh, XPON_CMD_HW_STATUS_GET, a, XPON_ATTR_MAX);

	if (ret)
		return ret;
	o = ucv_object_new(r->vm);
	obj_add_dev_ident(o, a);
	obj_add_u32(o, "valid", a[XPON_ATTR_HW_VALID]);
	obj_add_u64(o, "superframe", a[XPON_ATTR_SUPERFRAME]);
	obj_add_u16(o, "onu_id", a[XPON_ATTR_ONU_ID]);
	obj_add_u32(o, "eqd", a[XPON_ATTR_EQD]);
	obj_add_bool(o, "tod_synced", a[XPON_ATTR_TOD_SYNCED]);
	obj_add_u32(o, "tod_superframe", a[XPON_ATTR_TOD_SUPERFRAME]);
	obj_add_u64(o, "tod_sec", a[XPON_ATTR_TOD_SEC]);
	obj_add_u32(o, "tod_nsec", a[XPON_ATTR_TOD_NSEC]);
	obj_add_bool(o, "fec_ds", a[XPON_ATTR_FEC_DS]);
	obj_add_bool(o, "fec_us", a[XPON_ATTR_FEC_US]);
	obj_add_u64(o, "bip_errors", a[XPON_ATTR_BIP_ERRORS]);
	obj_add_u32(o, "fec_corr_bytes", a[XPON_ATTR_FEC_CORR_BYTES]);
	obj_add_u32(o, "fec_corr_cw", a[XPON_ATTR_FEC_CORR_CW]);
	obj_add_u32(o, "fec_uncorr_cw", a[XPON_ATTR_FEC_UNCORR_CW]);
	obj_add_u32(o, "fec_total_cw", a[XPON_ATTR_FEC_TOTAL_CW]);
	obj_add_u64(o, "rx_frames", a[XPON_ATTR_RX_FRAMES]);
	obj_add_u64(o, "tx_frames", a[XPON_ATTR_TX_FRAMES]);
	obj_add_u64(o, "rx_crc_errors", a[XPON_ATTR_RX_CRC_ERRORS]);
	obj_add_u64(o, "rx_hec_errors", a[XPON_ATTR_RX_HEC_ERRORS]);
	obj_add_u32(o, "rx_lof", a[XPON_ATTR_RX_LOF]);
	obj_add_u32(o, "fifo_errors", a[XPON_ATTR_FIFO_ERRORS]);
	ucv_put(r->value);
	r->value = o;
	return 0;
}

static int telemetry_reply_cb(struct nlmsghdr *nlh, void *arg)
{
	struct reply_ctx *r = arg;
	struct nlattr *a[XPON_ATTR_MAX + 1];
	uc_value_t *o;
	uint32_t valid = 0;
	int ret = get_reply_attrs(nlh, XPON_CMD_TELEMETRY_GET, a, XPON_ATTR_MAX);

	if (ret)
		return ret;
	o = ucv_object_new(r->vm);
	obj_add_dev_ident(o, a);
	obj_add_u32(o, "valid", a[XPON_ATTR_TELEM_VALID]);
	if (a[XPON_ATTR_TELEM_VALID])
		valid = attr_u32(a[XPON_ATTR_TELEM_VALID]);
	obj_add_s32(o, "temp_mc", a[XPON_ATTR_TEMP_MC]);
	obj_add_s32(o, "bosa_temp_mc", a[XPON_ATTR_BOSA_TEMP_MC]);
	obj_add_u32(o, "voltage_uv", a[XPON_ATTR_VOLTAGE_UV]);
	obj_add_u32(o, "bias_ua", a[XPON_ATTR_BIAS_UA]);
	obj_add_u32(o, "tx_power_nw", a[XPON_ATTR_TX_POWER_NW]);
	obj_add_u32(o, "rx_power_nw", a[XPON_ATTR_RX_POWER_NW]);
	obj_add_u32(o, "alarms", a[XPON_ATTR_OPTICAL_ALARMS]);
	obj_add_bool(o, "los", a[XPON_ATTR_LOS]);
	obj_add_bool(o, "tx_fault", a[XPON_ATTR_TX_FAULT]);
	obj_add_bool(o, "rogue_onu", a[XPON_ATTR_ROGUE_ONU]);

	if (a[XPON_ATTR_RX_POWER_NW]) {
		uint32_t nw = attr_u32(a[XPON_ATTR_RX_POWER_NW]);
		if (nw > 0)
			ucv_object_add(o, "rx_dbm", ucv_double_new(
				round(10.0 * log10((double)nw / 1000000.0) * 100.0) / 100.0));
	}
	if (a[XPON_ATTR_TX_POWER_NW]) {
		uint32_t nw = attr_u32(a[XPON_ATTR_TX_POWER_NW]);
		if (nw > 0)
			ucv_object_add(o, "tx_dbm", ucv_double_new(
				round(10.0 * log10((double)nw / 1000000.0) * 100.0) / 100.0));
	}
	if ((valid & 1) && a[XPON_ATTR_TEMP_MC])
		ucv_object_add(o, "temp_c", ucv_double_new(
			round((double)attr_s32(a[XPON_ATTR_TEMP_MC]) / 10.0) / 100.0));
	if ((valid & 2) && a[XPON_ATTR_BOSA_TEMP_MC])
		ucv_object_add(o, "bosa_temp_c", ucv_double_new(
			round((double)attr_s32(a[XPON_ATTR_BOSA_TEMP_MC]) / 10.0) / 100.0));
	if ((valid & 4) && a[XPON_ATTR_VOLTAGE_UV])
		ucv_object_add(o, "voltage_v", ucv_double_new(
			round((double)attr_u32(a[XPON_ATTR_VOLTAGE_UV]) / 1000.0) / 1000.0));
	if ((valid & 8) && a[XPON_ATTR_BIAS_UA])
		ucv_object_add(o, "bias_ma", ucv_double_new(
			round((double)attr_u32(a[XPON_ATTR_BIAS_UA]) / 10.0) / 100.0));

	ucv_put(r->value);
	r->value = o;
	return 0;
}

static int crypto_reply_cb(struct nlmsghdr *nlh, void *arg)
{
	struct reply_ctx *r = arg;
	struct nlattr *a[XPON_ATTR_MAX + 1];
	uc_value_t *o;
	int ret = get_reply_attrs(nlh, XPON_CMD_CRYPTO_GET, a, XPON_ATTR_MAX);

	if (ret)
		return ret;
	o = ucv_object_new(r->vm);
	obj_add_dev_ident(o, a);
	obj_add_u8(o, "mode", a[XPON_ATTR_CRYPTO_MODE]);
	obj_add_u8(o, "state", a[XPON_ATTR_CRYPTO_STATE]);
	obj_add_u8(o, "key_index", a[XPON_ATTR_CRYPTO_KEY_IDX]);
	obj_add_u32(o, "switch_superframe", a[XPON_ATTR_CRYPTO_SWITCH_SF]);
	obj_add_u32(o, "exchanges", a[XPON_ATTR_CRYPTO_EXCHANGES]);
	obj_add_bool(o, "ploam_ik", a[XPON_ATTR_CRYPTO_PLOAM_IK]);
	obj_add_bool(o, "omcc_ik", a[XPON_ATTR_CRYPTO_OMCC_IK]);
	ucv_put(r->value);
	r->value = o;
	return 0;
}

static int ploam_reply_cb(struct nlmsghdr *nlh, void *arg)
{
	struct reply_ctx *r = arg;
	struct nlattr *a[XPON_ATTR_MAX + 1];
	uc_value_t *o;
	int ret = get_reply_attrs(nlh, XPON_CMD_PLOAM_GET, a, XPON_ATTR_MAX);

	if (ret)
		return ret;
	o = ucv_object_new(r->vm);
	obj_add_dev_ident(o, a);
	obj_add_u8(o, "state", a[XPON_ATTR_PLOAM_STATE]);
	obj_add_u16(o, "onu_id", a[XPON_ATTR_ONU_ID]);
	obj_add_u32(o, "eqd", a[XPON_ATTR_EQD]);
	obj_add_u32(o, "to1_fails", a[XPON_ATTR_PLOAM_TO1_FAILS]);
	obj_add_u32(o, "rx_msgs", a[XPON_ATTR_PLOAM_RX_MSGS]);
	obj_add_u32(o, "tx_msgs", a[XPON_ATTR_PLOAM_TX_MSGS]);
	obj_add_u32(o, "drops", a[XPON_ATTR_PLOAM_DROPS]);
	obj_add_u32(o, "key_exchanges", a[XPON_ATTR_CRYPTO_EXCHANGES]);
	obj_add_u32(o, "key_switch_sf", a[XPON_ATTR_CRYPTO_SWITCH_SF]);
	obj_add_u8(o, "key_index", a[XPON_ATTR_CRYPTO_KEY_IDX]);
	ucv_put(r->value);
	r->value = o;
	return 0;
}

static int tcont_reply_cb(struct nlmsghdr *nlh, void *arg)
{
	struct reply_ctx *r = arg;
	struct nlattr *a[XPON_ATTR_MAX + 1];
	uc_value_t *o;
	int ret = get_reply_attrs(nlh, XPON_CMD_TCONT_GET, a, XPON_ATTR_MAX);

	if (ret)
		return ret;
	o = ucv_object_new(r->vm);
	obj_add_u16(o, "alloc_id", a[XPON_ATTR_ALLOC_ID]);
	obj_add_u16(o, "me_id", a[XPON_ATTR_ME_ID]);
	obj_add_u16(o, "hw_slot", a[XPON_ATTR_HW_SLOT]);
	obj_add_u8(o, "policy", a[XPON_ATTR_POLICY]);
	obj_add_bool(o, "hw_active", a[XPON_ATTR_HW_ACTIVE]);
	obj_add_u16(o, "gem_count", a[XPON_ATTR_GEM_COUNT]);
	ucv_array_push(r->value, o);
	return 0;
}

static int gem_reply_cb(struct nlmsghdr *nlh, void *arg)
{
	struct reply_ctx *r = arg;
	struct nlattr *a[XPON_ATTR_MAX + 1];
	uc_value_t *o;
	int ret = get_reply_attrs(nlh, XPON_CMD_GEM_GET, a, XPON_ATTR_MAX);

	if (ret)
		return ret;
	o = ucv_object_new(r->vm);
	obj_add_u16(o, "gem_port_id", a[XPON_ATTR_GEM_PORT_ID]);
	obj_add_u16(o, "me_id", a[XPON_ATTR_ME_ID]);
	obj_add_u16(o, "alloc_id", a[XPON_ATTR_ALLOC_ID]);
	obj_add_u16(o, "tcont_me_id", a[XPON_ATTR_TCONT_ME_ID]);
	obj_add_u8(o, "direction", a[XPON_ATTR_GEM_DIR]);
	obj_add_u8(o, "type", a[XPON_ATTR_GEM_TYPE]);
	obj_add_u8(o, "crypto_state", a[XPON_ATTR_CRYPTO_STATE]);
	obj_add_u8(o, "crypto_mode", a[XPON_ATTR_CRYPTO_MODE]);
	obj_add_u8(o, "crypto_dir", a[XPON_ATTR_CRYPTO_DIR]);
	obj_add_u8(o, "crypto_key_index", a[XPON_ATTR_CRYPTO_KEY_IDX]);
	obj_add_bool(o, "hw_active", a[XPON_ATTR_HW_ACTIVE]);
	obj_add_u32(o, "endpoint_ifindex", a[XPON_ATTR_NETDEV_IFINDEX]);
	obj_add_u64(o, "rx_packets", a[XPON_ATTR_RX_PACKETS]);
	obj_add_u64(o, "rx_bytes", a[XPON_ATTR_RX_BYTES]);
	obj_add_u64(o, "tx_packets", a[XPON_ATTR_TX_PACKETS]);
	obj_add_u64(o, "tx_bytes", a[XPON_ATTR_TX_BYTES]);
	ucv_array_push(r->value, o);
	return 0;
}

static int link_reply_cb(struct nlmsghdr *nlh, void *arg)
{
	struct reply_ctx *r = arg;
	struct nlattr *a[XPON_ATTR_MAX + 1];
	uc_value_t *o;
	int ret = get_reply_attrs(nlh, XPON_CMD_LINK_GET, a, XPON_ATTR_MAX);

	if (ret)
		return ret;
	o = ucv_object_new(r->vm);
	obj_add_u32(o, "id", a[XPON_ATTR_LINK_ID]);
	obj_add_u16(o, "wire_id", a[XPON_ATTR_WIRE_ID]);
	obj_add_mac(o, "mac_addr", a[XPON_ATTR_MAC_ADDR]);
	obj_add_u8(o, "link_state", a[XPON_ATTR_LINK_STATE]);
	obj_add_bool(o, "enabled", a[XPON_ATTR_ENABLED]);
	obj_add_u32(o, "rtt_tq", a[XPON_ATTR_RTT_TQ]);
	obj_add_u32(o, "time_drift", a[XPON_ATTR_TIME_DRIFT]);
	obj_add_u8(o, "crypto_state", a[XPON_ATTR_CRYPTO_STATE]);
	obj_add_u8(o, "crypto_mode", a[XPON_ATTR_CRYPTO_MODE]);
	ucv_array_push(r->value, o);
	return 0;
}

static int report_reply_cb(struct nlmsghdr *nlh, void *arg)
{
	struct reply_ctx *r = arg;
	struct nlattr *a[XPON_ATTR_MAX + 1];
	uc_value_t *o;
	int ret = get_reply_attrs(nlh, XPON_CMD_REPORT_GET, a, XPON_ATTR_MAX);

	if (ret)
		return ret;
	o = ucv_object_new(r->vm);
	obj_add_u32(o, "id", a[XPON_ATTR_LINK_ID]);
	obj_add_u8(o, "sets", a[XPON_ATTR_REPORT_SETS]);
	obj_add_u8(o, "set", a[XPON_ATTR_REPORT_SET]);
	obj_add_u8(o, "queue", a[XPON_ATTR_QUEUE]);
	obj_add_u32(o, "threshold_tq", a[XPON_ATTR_THRESHOLD_TQ]);
	ucv_put(r->value);
	r->value = o;
	return 0;
}

static int uni_reply_cb(struct nlmsghdr *nlh, void *arg)
{
	struct reply_ctx *r = arg;
	struct nlattr *a[XPON_ATTR_MAX + 1];
	uc_value_t *o;
	int ret = get_reply_attrs(nlh, XPON_CMD_UNI_GET, a, XPON_ATTR_MAX);

	if (ret)
		return ret;
	o = ucv_object_new(r->vm);
	obj_add_u16(o, "id", a[XPON_ATTR_UNI_ID]);
	obj_add_bool(o, "enabled", a[XPON_ATTR_ENABLED]);
	obj_add_u32(o, "netdev_ifindex", a[XPON_ATTR_NETDEV_IFINDEX]);
	obj_add_str(o, "name", a[XPON_ATTR_NAME]);
	ucv_array_push(r->value, o);
	return 0;
}

static int endpoint_reply_cb(struct nlmsghdr *nlh, void *arg)
{
	struct reply_ctx *r = arg;
	struct nlattr *a[XPON_ATTR_MAX + 1];
	char ifname[IF_NAMESIZE];
	uc_value_t *o;
	int ret = get_reply_attrs(nlh, XPON_CMD_ENDPOINT_GET, a, XPON_ATTR_MAX);

	if (ret)
		return ret;
	o = ucv_object_new(r->vm);
	obj_add_u32(o, "id", a[XPON_ATTR_ID]);
	obj_add_u8(o, "type", a[XPON_ATTR_TYPE]);
	obj_add_u16(o, "wire_id", a[XPON_ATTR_WIRE_ID]);
	obj_add_u16(o, "scheduler_id", a[XPON_ATTR_SCHEDULER_ID]);
	obj_add_u32(o, "link_id", a[XPON_ATTR_LINK_ID]);
	obj_add_u8(o, "queue", a[XPON_ATTR_QUEUE]);
	obj_add_bool(o, "enabled", a[XPON_ATTR_ENABLED]);
	if (a[XPON_ATTR_NETDEV_IFINDEX]) {
		uint32_t idx = attr_u32(a[XPON_ATTR_NETDEV_IFINDEX]);

		ucv_object_add(o, "netdev_ifindex", ucv_uint64_new(idx));
		if (idx && if_indextoname(idx, ifname))
			ucv_object_add(o, "name", ucv_string_new(ifname));
	}
	ucv_array_push(r->value, o);
	return 0;
}

static int rule_reply_cb(struct nlmsghdr *nlh, void *arg)
{
	struct reply_ctx *r = arg;
	struct nlattr *a[XPON_ATTR_MAX + 1];
	uc_value_t *o;
	int ret = get_reply_attrs(nlh, XPON_CMD_RULE_GET, a, XPON_ATTR_MAX);

	if (ret)
		return ret;
	o = ucv_object_new(r->vm);
	obj_add_u32(o, "id", a[XPON_ATTR_ID]);
	obj_add_u8(o, "origin", a[XPON_ATTR_RULE_ORIGIN]);
	obj_add_u8(o, "dir", a[XPON_ATTR_RULE_DIR]);
	obj_add_u16(o, "priority", a[XPON_ATTR_RULE_PRIORITY]);
	obj_add_u16(o, "uni_id", a[XPON_ATTR_UNI_ID]);
	obj_add_u16(o, "wire_id", a[XPON_ATTR_WIRE_ID]);
	obj_add_u16(o, "alloc_id", a[XPON_ATTR_ALLOC_ID]);
	obj_add_u8(o, "queue", a[XPON_ATTR_QUEUE]);
	obj_add_bool(o, "offloaded", a[XPON_ATTR_OFFLOADED]);
	obj_add_u8(o, "match_tag_count", a[XPON_ATTR_MATCH_TAG_COUNT]);
	obj_add_u16(o, "match_outer_vid", a[XPON_ATTR_MATCH_OUTER_VID]);
	obj_add_bool(o, "act_drop", a[XPON_ATTR_ACT_DROP]);
	obj_add_u8(o, "act_pop_tags", a[XPON_ATTR_ACT_POP_TAGS]);
	obj_add_bool(o, "act_push_outer", a[XPON_ATTR_ACT_PUSH_OUTER]);
	obj_add_u16(o, "act_outer_vid", a[XPON_ATTR_ACT_OUTER_VID]);
	ucv_array_push(r->value, o);
	return 0;
}

static int omci_reply_cb(struct nlmsghdr *nlh, void *arg)
{
	struct reply_ctx *r = arg;
	struct nlattr *a[XPON_ATTR_MAX + 1];
	uc_value_t *o;
	int ret = get_reply_attrs(nlh, XPON_CMD_OMCI_GET, a, XPON_ATTR_MAX);

	if (ret)
		return ret;
	o = ucv_object_new(r->vm);
	obj_add_dev_ident(o, a);
	obj_add_u8(o, "owner", a[XPON_ATTR_CTRL_OWNER]);
	obj_add_bool(o, "channel_up", a[XPON_ATTR_CHANNEL_UP]);
	obj_add_bool(o, "operational", a[XPON_ATTR_OPERATIONAL]);
	obj_add_u16(o, "onu_id", a[XPON_ATTR_ONU_ID]);
	obj_add_u16(o, "omcc_gem_port", a[XPON_ATTR_GEM_PORT_ID]);
	obj_add_u16(o, "mib_sync", a[XPON_ATTR_MIB_SYNC]);
	obj_add_u32(o, "mib_objects", a[XPON_ATTR_MIB_OBJECTS]);
	obj_add_u8(o, "olt_profile", a[XPON_ATTR_OLT_PROFILE]);
	obj_add_u32(o, "olt_quirks", a[XPON_ATTR_OLT_QUIRKS]);
	obj_add_u8(o, "veip_slot", a[XPON_ATTR_VEIP_SLOT]);
	obj_add_str(o, "olt_vendor", a[XPON_ATTR_OLT_VENDOR]);
	obj_add_str(o, "olt_equip_id", a[XPON_ATTR_OLT_EQUIP_ID]);
	obj_add_str(o, "olt_version", a[XPON_ATTR_OLT_VERSION]);
	obj_add_u64(o, "rx_packets", a[XPON_ATTR_RX_PACKETS]);
	obj_add_u64(o, "rx_bytes", a[XPON_ATTR_RX_BYTES]);
	obj_add_u64(o, "rx_dropped", a[XPON_ATTR_RX_DROPPED]);
	obj_add_u64(o, "tx_packets", a[XPON_ATTR_TX_PACKETS]);
	obj_add_u64(o, "tx_bytes", a[XPON_ATTR_TX_BYTES]);
	obj_add_u64(o, "tx_errors", a[XPON_ATTR_TX_ERRORS]);
	obj_add_u64(o, "responses", a[XPON_ATTR_AGENT_RESPONSES]);
	obj_add_u64(o, "duplicates", a[XPON_ATTR_AGENT_DUPLICATES]);
	obj_add_u64(o, "unsupported", a[XPON_ATTR_AGENT_UNSUPPORTED]);
	ucv_put(r->value);
	r->value = o;
	return 0;
}

static int oam_reply_cb(struct nlmsghdr *nlh, void *arg)
{
	struct reply_ctx *r = arg;
	struct nlattr *a[XPON_ATTR_MAX + 1];
	uc_value_t *o;
	int ret = get_reply_attrs(nlh, XPON_CMD_OAM_GET, a, XPON_ATTR_MAX);

	if (ret)
		return ret;
	o = ucv_object_new(r->vm);
	obj_add_dev_ident(o, a);
	obj_add_u8(o, "owner", a[XPON_ATTR_CTRL_OWNER]);
	obj_add_bool(o, "active", a[XPON_ATTR_CHANNEL_UP]);
	obj_add_u8(o, "oam_state", a[XPON_ATTR_OAM_STATE]);
	obj_add_oui(o, "remote_oui", a[XPON_ATTR_OAM_REMOTE_OUI]);
	obj_add_str(o, "ext_name", a[XPON_ATTR_OAM_EXT_NAME]);
	obj_add_u64(o, "rx_packets", a[XPON_ATTR_RX_PACKETS]);
	obj_add_u64(o, "tx_packets", a[XPON_ATTR_TX_PACKETS]);
	obj_add_u64(o, "rx_dropped", a[XPON_ATTR_RX_DROPPED]);
	obj_add_u64(o, "tx_errors", a[XPON_ATTR_TX_ERRORS]);
	ucv_put(r->value);
	r->value = o;
	return 0;
}

/* ---------------- 1:1 Config Encoding & Decoding ---------------- */

static bool config_key_is_scalar(uint16_t key)
{
	switch (key) {
	case XPON_CFG_ONU_TYPE:
	case XPON_CFG_OMCC_VERSION:
	case XPON_CFG_OLT_PROFILE:
	case XPON_CFG_OLT_PROFILE_FORCE:
	case XPON_CFG_CTC_EXTENSION:
	case XPON_CFG_DYING_GASP:
	case XPON_CFG_OLT_REBOOT:
	case XPON_CFG_OMCI_OWNER:
	case XPON_CFG_OAM_OWNER:
	case XPON_CFG_OMCI_PERMISSIVE:
	case XPON_CFG_OMCI_FAKE:
	case XPON_CFG_VEIP_SLOT:
		return true;
	default:
		return false;
	}
}

static uc_value_t *config_value_decode(uint16_t key, const void *data, size_t len)
{
	const uint8_t *p = data;
	size_t n;

	if (config_key_is_scalar(key)) {
		if (len == 1)
			return ucv_uint64_new(p[0]);
		return hex_value(data, len);
	}

	if (key == XPON_CFG_SERIAL_NUMBER && len == XPON_SN_LEN) {
		char serial[13];

		if (bytes_printable(p, 4)) {
			snprintf(serial, sizeof(serial),
				 "%c%c%c%c%02X%02X%02X%02X",
				 p[0], p[1], p[2], p[3],
				 p[4], p[5], p[6], p[7]);
			return ucv_string_new(serial);
		}
		return hex_value(data, len);
	}

	if (key == XPON_CFG_VENDOR_ID && len == XPON_VENDOR_ID_LEN) {
		if (bytes_printable(p, len))
			return ucv_string_new_length((const char *)p, len);
		return hex_value(data, len);
	}

	for (n = len; n && !p[n - 1]; n--)
		;
	if (!n)
		return ucv_string_new("");
	if (bytes_printable(p, n))
		return ucv_string_new_length((const char *)p, n);
	return hex_value(data, len);
}

static int config_reply_cb(struct nlmsghdr *nlh, void *arg)
{
	struct reply_ctx *r = arg;
	struct nlattr *a[XPON_ATTR_MAX + 1];
	uc_value_t *o, *v;
	uint16_t key;
	int ret = get_reply_attrs(nlh, XPON_CMD_CONFIG_GET, a, XPON_ATTR_MAX);

	if (ret)
		return ret;
	if (!a[XPON_ATTR_CONFIG_KEY] || !a[XPON_ATTR_CONFIG_VALUE])
		return -EBADMSG;
	key = attr_u16(a[XPON_ATTR_CONFIG_KEY]);
	v = config_value_decode(key, nla_data_ptr(a[XPON_ATTR_CONFIG_VALUE]),
				(size_t)nla_payload_len(a[XPON_ATTR_CONFIG_VALUE]));
	if (!v)
		return -ENOMEM;
	o = ucv_object_new(r->vm);
	ucv_object_add(o, "key", ucv_uint64_new(key));
	ucv_object_add(o, "value", v);
	obj_add_u8(o, "source", a[XPON_ATTR_CONFIG_SOURCE]);
	ucv_put(r->value);
	r->value = o;
	return 0;
}

static int mib_reply_cb(struct nlmsghdr *nlh, void *arg)
{
	struct reply_ctx *r = arg;
	struct nlattr *a[XPON_ATTR_MAX + 1];
	uc_value_t *o;
	int ret = get_reply_attrs(nlh, XPON_CMD_OMCI_MIB_GET, a, XPON_ATTR_MAX);

	if (ret)
		return ret;
	if (!a[XPON_ATTR_CLASS_ID] || !a[XPON_ATTR_ENTITY_ID])
		return -EBADMSG;
	o = ucv_object_new(r->vm);
	obj_add_u16(o, "class_id", a[XPON_ATTR_CLASS_ID]);
	obj_add_u16(o, "entity_id", a[XPON_ATTR_ENTITY_ID]);
	obj_add_u16(o, "attr_mask", a[XPON_ATTR_ATTR_MASK]);
	if (a[XPON_ATTR_ATTR_DATA])
		ucv_object_add(o, "data",
			       hex_value(nla_data_ptr(a[XPON_ATTR_ATTR_DATA]),
					 (size_t)nla_payload_len(a[XPON_ATTR_ATTR_DATA])));
	ucv_put(r->value);
	r->value = o;
	return 0;
}

/* ---------------- Generic Query Helpers ---------------- */

static uc_value_t *simple_query(uc_vm_t *vm, uc_value_t *target_arg,
				uint8_t cmd, bool dump, reply_cb_t cb,
				const char *op_name)
{
	struct genl_client ctx;
	struct nl_request req;
	struct dev_target target;
	struct reply_ctx r = { .vm = vm, .cmd = cmd, .array = dump };
	int ret;

	ret = parse_target(target_arg, &target);
	if (ret)
		return failure(ret, op_name);
	ret = open_client(&ctx);
	if (ret)
		return failure(ret, "open xPON netlink");
	if (dump)
		r.value = ucv_array_new(vm);
	request_init(&ctx, &req, ctx.family_id, cmd, XPON_GENL_VERSION,
		     dump ? NLM_F_DUMP : 0);
	ret = add_target_attr(&req, &target);
	if (!ret)
		ret = request_exec(&ctx, &req, true, cb, &r);
	nl_close(&ctx);
	if (ret) {
		ucv_put(r.value);
		return failure(ret, op_name);
	}
	set_error(0, "success");
	return r.value;
}

/* ---------------- Exported ucode Functions ---------------- */

static uc_value_t *uc_error(uc_vm_t *vm, size_t nargs)
{
	uc_value_t *o = ucv_object_new(vm);
	(void)nargs;

	ucv_object_add(o, "code", ucv_int64_new(last_error.code));
	ucv_object_add(o, "errno", ucv_uint64_new(
		last_error.code < 0 ? (uint64_t)(-last_error.code) : (uint64_t)last_error.code));
	ucv_object_add(o, "message", ucv_string_new(
		last_error.message[0] ? last_error.message : "success"));
	return o;
}

static uc_value_t *uc_family(uc_vm_t *vm, size_t nargs)
{
	struct genl_client ctx;
	uc_value_t *o;
	int ret;
	(void)nargs;

	ret = nl_open(&ctx, XPON_GENL_NAME);
	if (ret)
		return failure(ret, "resolve xPON Generic Netlink family");
	o = ucv_object_new(vm);
	ucv_object_add(o, "name", ucv_string_new(XPON_GENL_NAME));
	ucv_object_add(o, "id", ucv_uint64_new(ctx.family_id));
	ucv_object_add(o, "version", ucv_uint64_new(ctx.family_version));
	ucv_object_add(o, "client_version", ucv_uint64_new(XPON_GENL_VERSION));
	ucv_object_add(o, "compatible",
		       ucv_boolean_new(ctx.family_version == XPON_GENL_VERSION));
	nl_close(&ctx);
	set_error(0, "success");
	return o;
}

static uc_value_t *uc_devices(uc_vm_t *vm, size_t nargs)
{
	(void)nargs;
	return simple_query(vm, NULL, XPON_CMD_DEV_GET, true,
			    dev_reply_cb, "list xPON devices");
}

static uc_value_t *uc_dev_get(uc_vm_t *vm, size_t nargs)
{
	(void)nargs;
	return simple_query(vm, uc_fn_arg(0), XPON_CMD_DEV_GET, false,
			    dev_reply_cb, "query xPON device");
}

static uc_value_t *uc_mode_set(uc_vm_t *vm, size_t nargs)
{
	struct genl_client ctx;
	struct nl_request req;
	struct dev_target target;
	uc_value_t *opts = uc_fn_arg(1), *v;
	uint8_t tech;
	uint32_t rx = 0, tx = 0, flags = 0;
	int ret;
	(void)vm;
	(void)nargs;

	ret = parse_target(uc_fn_arg(0), &target);
	if (ret)
		return failure(ret, "mode_set target");
	if (ucv_type(opts) != UC_OBJECT ||
	    !parse_u8_arg(ucv_object_get(opts, "tech", NULL), &tech) || !tech)
		return failure(-EINVAL, "mode_set requires tech");

	ret = open_client(&ctx);
	if (ret)
		return failure(ret, "open xPON netlink");
	request_init(&ctx, &req, ctx.family_id, XPON_CMD_MODE_SET,
		     XPON_GENL_VERSION, 0);
	ret = add_target_attr(&req, &target);
	if (!ret)
		ret = add_u8(&req, XPON_ATTR_TECH, tech);
	v = ucv_object_get(opts, "rx_rate_mbps", NULL);
	if (!ret && v && parse_u32_arg(v, &rx))
		ret = add_u32(&req, XPON_ATTR_RX_RATE_MBPS, rx);
	v = ucv_object_get(opts, "tx_rate_mbps", NULL);
	if (!ret && v && parse_u32_arg(v, &tx))
		ret = add_u32(&req, XPON_ATTR_TX_RATE_MBPS, tx);
	v = ucv_object_get(opts, "flags", NULL);
	if (!ret && v && parse_u32_arg(v, &flags))
		ret = add_u32(&req, XPON_ATTR_MODE_FLAGS, flags);
	if (!ret)
		ret = request_exec(&ctx, &req, false, NULL, NULL);
	nl_close(&ctx);
	if (ret)
		return failure(ret, "set xPON mode");
	set_error(0, "success");
	return ucv_boolean_new(true);
}

static uc_value_t *uc_state(uc_vm_t *vm, size_t nargs)
{
	(void)nargs;
	return simple_query(vm, uc_fn_arg(0), XPON_CMD_STATE_GET, false,
			    state_reply_cb, "query xPON state");
}

static uc_value_t *uc_hw_status(uc_vm_t *vm, size_t nargs)
{
	(void)nargs;
	return simple_query(vm, uc_fn_arg(0), XPON_CMD_HW_STATUS_GET, false,
			    hw_status_reply_cb, "query xPON hardware status");
}

static uc_value_t *uc_telemetry(uc_vm_t *vm, size_t nargs)
{
	(void)nargs;
	return simple_query(vm, uc_fn_arg(0), XPON_CMD_TELEMETRY_GET, false,
			    telemetry_reply_cb, "query optical telemetry");
}

static uc_value_t *uc_crypto(uc_vm_t *vm, size_t nargs)
{
	(void)nargs;
	return simple_query(vm, uc_fn_arg(0), XPON_CMD_CRYPTO_GET, false,
			    crypto_reply_cb, "query crypto status");
}

static uc_value_t *uc_ploam(uc_vm_t *vm, size_t nargs)
{
	(void)nargs;
	return simple_query(vm, uc_fn_arg(0), XPON_CMD_PLOAM_GET, false,
			    ploam_reply_cb, "query PLOAM status");
}

static uc_value_t *uc_tconts(uc_vm_t *vm, size_t nargs)
{
	(void)nargs;
	return simple_query(vm, uc_fn_arg(0), XPON_CMD_TCONT_GET, true,
			    tcont_reply_cb, "list T-CONTs");
}

static uc_value_t *uc_gems(uc_vm_t *vm, size_t nargs)
{
	(void)nargs;
	return simple_query(vm, uc_fn_arg(0), XPON_CMD_GEM_GET, true,
			    gem_reply_cb, "list GEM ports");
}

static uc_value_t *uc_links(uc_vm_t *vm, size_t nargs)
{
	(void)nargs;
	return simple_query(vm, uc_fn_arg(0), XPON_CMD_LINK_GET, true,
			    link_reply_cb, "list EPON links");
}

static uc_value_t *uc_unis(uc_vm_t *vm, size_t nargs)
{
	(void)nargs;
	return simple_query(vm, uc_fn_arg(0), XPON_CMD_UNI_GET, true,
			    uni_reply_cb, "list UNIs");
}

static uc_value_t *uc_endpoints(uc_vm_t *vm, size_t nargs)
{
	(void)nargs;
	return simple_query(vm, uc_fn_arg(0), XPON_CMD_ENDPOINT_GET, true,
			    endpoint_reply_cb, "list endpoints");
}

static uc_value_t *uc_rules(uc_vm_t *vm, size_t nargs)
{
	(void)nargs;
	return simple_query(vm, uc_fn_arg(0), XPON_CMD_RULE_GET, true,
			    rule_reply_cb, "list offload rules");
}

static uc_value_t *uc_oam_status(uc_vm_t *vm, size_t nargs)
{
	(void)nargs;
	return simple_query(vm, uc_fn_arg(0), XPON_CMD_OAM_GET, false,
			    oam_reply_cb, "query OAM status");
}

/* Best-effort read of fake_responses from sysfs omci/omci_status */
static void enrich_omci_fake_count(uc_value_t *o, uint32_t dev_id)
{
	char path[96], buf[512], *p;
	FILE *f;
	unsigned long long fake = 0;

	snprintf(path, sizeof(path), "/sys/class/xpon/xpon%u/omci/omci_status",
		 dev_id);
	f = fopen(path, "r");
	if (!f)
		return;
	if (fgets(buf, sizeof(buf), f)) {
		p = strstr(buf, "fake=");
		if (p && sscanf(p + 5, "%llu", &fake) == 1)
			ucv_object_add(o, "fake_responses",
				       ucv_uint64_new((uint64_t)fake));
	}
	fclose(f);
}

static uc_value_t *uc_omci_status(uc_vm_t *vm, size_t nargs)
{
	uc_value_t *o;
	uc_value_t *did;
	(void)nargs;

	o = simple_query(vm, uc_fn_arg(0), XPON_CMD_OMCI_GET, false,
			 omci_reply_cb, "query OMCI status");
	if (!o)
		return NULL;
	did = ucv_object_get(o, "dev_id", NULL);
	if (did && ucv_type(did) == UC_INTEGER)
		enrich_omci_fake_count(o, (uint32_t)ucv_uint64_get(did));
	return o;
}

static int config_get_one(struct genl_client *ctx, uc_vm_t *vm,
			  const struct dev_target *target, uint16_t key,
			  uc_value_t **out)
{
	struct nl_request req;
	struct reply_ctx r = { .vm = vm, .cmd = XPON_CMD_CONFIG_GET };
	int ret;

	request_init(ctx, &req, ctx->family_id, XPON_CMD_CONFIG_GET,
		     XPON_GENL_VERSION, 0);
	ret = add_target_attr(&req, target);
	if (!ret)
		ret = add_u16(&req, XPON_ATTR_CONFIG_KEY, key);
	if (!ret)
		ret = request_exec(ctx, &req, true, config_reply_cb, &r);
	if (!ret)
		*out = r.value;
	else
		ucv_put(r.value);
	return ret;
}

static uc_value_t *uc_config_get(uc_vm_t *vm, size_t nargs)
{
	struct genl_client ctx;
	struct dev_target target;
	uc_value_t *val = NULL;
	uint16_t key;
	int ret;
	(void)nargs;

	ret = parse_target(uc_fn_arg(0), &target);
	if (ret || !parse_u16_arg(uc_fn_arg(1), &key) || !key || key > XPON_CFG_MAX)
		return failure(-EINVAL, "config_get invalid arguments");
	ret = open_client(&ctx);
	if (ret)
		return failure(ret, "open xPON netlink");
	ret = config_get_one(&ctx, vm, &target, key, &val);
	nl_close(&ctx);
	if (ret)
		return failure(ret, "read xPON configuration");
	set_error(0, "success");
	return val;
}

static uc_value_t *uc_config_list(uc_vm_t *vm, size_t nargs)
{
	struct genl_client ctx;
	struct dev_target target;
	uc_value_t *arr;
	uint16_t key;
	int ret;
	(void)nargs;

	ret = parse_target(uc_fn_arg(0), &target);
	if (ret)
		return failure(ret, "config_list target");
	ret = open_client(&ctx);
	if (ret)
		return failure(ret, "open xPON netlink");
	arr = ucv_array_new(vm);
	for (key = 1; key <= XPON_CFG_MAX; key++) {
		uc_value_t *item = NULL;

		ret = config_get_one(&ctx, vm, &target, key, &item);
		if (ret == -ENOENT) {
			ret = 0;
			continue;
		}
		if (ret)
			break;
		ucv_array_push(arr, item);
	}
	nl_close(&ctx);
	if (ret) {
		ucv_put(arr);
		return failure(ret, "list xPON configuration");
	}
	set_error(0, "success");
	return arr;
}

static uc_value_t *uc_config_set(uc_vm_t *vm, size_t nargs)
{
	struct genl_client ctx;
	struct nl_request req;
	struct dev_target target;
	uc_value_t *val = uc_fn_arg(2);
	uint16_t key;
	uint8_t n8;
	int ret;
	(void)vm;
	(void)nargs;

	ret = parse_target(uc_fn_arg(0), &target);
	if (ret || !parse_u16_arg(uc_fn_arg(1), &key) || !key ||
	    key > XPON_CFG_MAX || !val)
		return failure(-EINVAL, "config_set invalid arguments");

	ret = open_client(&ctx);
	if (ret)
		return failure(ret, "open xPON netlink");
	request_init(&ctx, &req, ctx.family_id, XPON_CMD_CONFIG_SET,
		     XPON_GENL_VERSION, 0);
	ret = add_target_attr(&req, &target);
	if (!ret)
		ret = add_u16(&req, XPON_ATTR_CONFIG_KEY, key);
	if (!ret) {
		if (config_key_is_scalar(key)) {
			if (!parse_u8_arg(val, &n8)) {
				ret = -EINVAL;
			} else {
				ret = add_attr(&req, XPON_ATTR_CONFIG_VALUE,
					       &n8, sizeof(n8));
			}
		} else {
			const char *s;
			size_t len;

			if (ucv_type(val) != UC_STRING) {
				ret = -EINVAL;
			} else {
				s = ucv_string_get(val);
				len = ucv_string_length(val);
				if (len > XPON_MAX_CONFIG_LEN)
					ret = -E2BIG;
				else
					ret = add_attr(&req, XPON_ATTR_CONFIG_VALUE,
						       s, len);
			}
		}
	}
	if (!ret)
		ret = request_exec(&ctx, &req, false, NULL, NULL);
	nl_close(&ctx);
	if (ret)
		return failure(ret, "write xPON configuration");
	set_error(0, "success");
	return ucv_boolean_new(true);
}

static uc_value_t *uc_link_set(uc_vm_t *vm, size_t nargs)
{
	struct genl_client ctx;
	struct nl_request req;
	struct dev_target target;
	uc_value_t *opts = uc_fn_arg(1);
	uint32_t id;
	uint8_t enabled;
	int ret;
	(void)vm;
	(void)nargs;

	ret = parse_target(uc_fn_arg(0), &target);
	if (ret || ucv_type(opts) != UC_OBJECT ||
	    !parse_u32_arg(ucv_object_get(opts, "id", NULL), &id) || !id ||
	    !parse_u8_arg(ucv_object_get(opts, "enabled", NULL), &enabled) ||
	    enabled > 1)
		return failure(-EINVAL, "link_set invalid arguments");

	ret = open_client(&ctx);
	if (ret)
		return failure(ret, "open xPON netlink");
	request_init(&ctx, &req, ctx.family_id, XPON_CMD_LINK_SET,
		     XPON_GENL_VERSION, 0);
	ret = add_target_attr(&req, &target);
	if (!ret)
		ret = add_u32(&req, XPON_ATTR_LINK_ID, id);
	if (!ret)
		ret = add_u8(&req, XPON_ATTR_ENABLED, enabled);
	if (!ret)
		ret = request_exec(&ctx, &req, false, NULL, NULL);
	nl_close(&ctx);
	if (ret)
		return failure(ret, "set EPON link");
	set_error(0, "success");
	return ucv_boolean_new(true);
}

static uc_value_t *uc_report_op(uc_vm_t *vm, size_t nargs, bool is_set)
{
	struct genl_client ctx;
	struct nl_request req;
	struct dev_target target;
	struct reply_ctx r = { .vm = vm, .cmd = XPON_CMD_REPORT_GET };
	uc_value_t *opts = uc_fn_arg(1);
	uint32_t id, threshold = 0;
	uint8_t queue, set, sets = 0;
	int ret;
	(void)nargs;

	ret = parse_target(uc_fn_arg(0), &target);
	if (ret || ucv_type(opts) != UC_OBJECT ||
	    !parse_u32_arg(ucv_object_get(opts, "id", NULL), &id) || !id ||
	    !parse_u8_arg(ucv_object_get(opts, "queue", NULL), &queue) ||
	    !parse_u8_arg(ucv_object_get(opts, "set", NULL), &set))
		return failure(-EINVAL, "invalid REPORT arguments");

	if (is_set &&
	    (!parse_u8_arg(ucv_object_get(opts, "sets", NULL), &sets) ||
	     !sets || set >= sets ||
	     !parse_u32_arg(ucv_object_get(opts, "threshold_tq", NULL), &threshold)))
		return failure(-EINVAL, "invalid REPORT set arguments");

	ret = open_client(&ctx);
	if (ret)
		return failure(ret, "open xPON netlink");
	request_init(&ctx, &req, ctx.family_id,
		     is_set ? XPON_CMD_REPORT_SET : XPON_CMD_REPORT_GET,
		     XPON_GENL_VERSION, 0);
	ret = add_target_attr(&req, &target);
	if (!ret)
		ret = add_u32(&req, XPON_ATTR_LINK_ID, id);
	if (!ret)
		ret = add_u8(&req, XPON_ATTR_QUEUE, queue);
	if (!ret)
		ret = add_u8(&req, XPON_ATTR_REPORT_SET, set);
	if (!ret && is_set) {
		ret = add_u8(&req, XPON_ATTR_REPORT_SETS, sets);
		if (!ret)
			ret = add_u32(&req, XPON_ATTR_THRESHOLD_TQ, threshold);
	}
	if (!ret)
		ret = request_exec(&ctx, &req, !is_set, report_reply_cb, &r);
	nl_close(&ctx);
	if (ret) {
		ucv_put(r.value);
		return failure(ret, is_set ? "set EPON REPORT" : "get EPON REPORT");
	}
	set_error(0, "success");
	return is_set ? ucv_boolean_new(true) : r.value;
}

static uc_value_t *uc_report_get(uc_vm_t *vm, size_t nargs)
{
	return uc_report_op(vm, nargs, false);
}

static uc_value_t *uc_report_set(uc_vm_t *vm, size_t nargs)
{
	return uc_report_op(vm, nargs, true);
}

static uc_value_t *uc_uni_set(uc_vm_t *vm, size_t nargs)
{
	struct genl_client ctx;
	struct nl_request req;
	struct dev_target target;
	uc_value_t *opts = uc_fn_arg(1);
	uint16_t uni_id;
	uint8_t enabled;
	int ret;
	(void)vm;
	(void)nargs;

	ret = parse_target(uc_fn_arg(0), &target);
	if (ret || ucv_type(opts) != UC_OBJECT ||
	    !parse_u16_arg(ucv_object_get(opts, "id", NULL), &uni_id) || !uni_id ||
	    !parse_u8_arg(ucv_object_get(opts, "enabled", NULL), &enabled) ||
	    enabled > 1)
		return failure(-EINVAL, "uni_set invalid arguments");

	ret = open_client(&ctx);
	if (ret)
		return failure(ret, "open xPON netlink");
	request_init(&ctx, &req, ctx.family_id, XPON_CMD_UNI_SET,
		     XPON_GENL_VERSION, 0);
	ret = add_target_attr(&req, &target);
	if (!ret)
		ret = add_u16(&req, XPON_ATTR_UNI_ID, uni_id);
	if (!ret)
		ret = add_u8(&req, XPON_ATTR_ENABLED, enabled);
	if (!ret)
		ret = request_exec(&ctx, &req, false, NULL, NULL);
	nl_close(&ctx);
	if (ret)
		return failure(ret, "set UNI admin state");
	set_error(0, "success");
	return ucv_boolean_new(true);
}

/* ---------------- OMCI MIB & Control ---------------- */

static int mib_get_one(struct genl_client *ctx, uc_vm_t *vm,
		       const struct dev_target *target, uint16_t class_id,
		       uint16_t entity_id, uint16_t attr_mask, uc_value_t **out)
{
	struct nl_request req;
	struct reply_ctx r = { .vm = vm, .cmd = XPON_CMD_OMCI_MIB_GET };
	int ret;

	request_init(ctx, &req, ctx->family_id, XPON_CMD_OMCI_MIB_GET,
		     XPON_GENL_VERSION, 0);
	ret = add_target_attr(&req, target);
	if (!ret)
		ret = add_u16(&req, XPON_ATTR_CLASS_ID, class_id);
	if (!ret)
		ret = add_u16(&req, XPON_ATTR_ENTITY_ID, entity_id);
	if (!ret && attr_mask)
		ret = add_u16(&req, XPON_ATTR_ATTR_MASK, attr_mask);
	if (!ret)
		ret = request_exec(ctx, &req, true, mib_reply_cb, &r);
	if (!ret)
		*out = r.value;
	else
		ucv_put(r.value);
	return ret;
}

static uc_value_t *uc_omci_mib_get(uc_vm_t *vm, size_t nargs)
{
	struct genl_client ctx;
	struct dev_target target;
	uc_value_t *val = NULL;
	uint16_t class_id, entity_id, mask = 0;
	int ret;

	ret = parse_target(uc_fn_arg(0), &target);
	if (ret || !parse_u16_arg(uc_fn_arg(1), &class_id) ||
	    !parse_u16_arg(uc_fn_arg(2), &entity_id))
		return failure(-EINVAL, "omci_mib_get invalid arguments");
	if (nargs >= 4 && uc_fn_arg(3))
		parse_u16_arg(uc_fn_arg(3), &mask);

	ret = open_client(&ctx);
	if (ret)
		return failure(ret, "open xPON netlink");
	ret = mib_get_one(&ctx, vm, &target, class_id, entity_id, mask, &val);
	nl_close(&ctx);
	if (ret)
		return failure(ret, "read OMCI MIB object");
	set_error(0, "success");
	return val;
}

/*
 * Enumerate MIB instances from /sys/class/xpon/xponN/omci/mib and hydrate
 * each object's full attribute payload via XPON_CMD_OMCI_MIB_GET.
 */
static uc_value_t *uc_omci_mib_list(uc_vm_t *vm, size_t nargs)
{
	struct genl_client ctx;
	struct dev_target target;
	uint32_t dev_id = 0;
	char path[96], line[256];
	uc_value_t *arr;
	FILE *f;
	int ret;
	(void)nargs;

	ret = parse_target(uc_fn_arg(0), &target);
	if (ret)
		return failure(ret, "omci_mib_list target");
	ret = open_client(&ctx);
	if (ret)
		return failure(ret, "open xPON netlink");
	ret = resolve_dev_id(&ctx, &target, &dev_id);
	if (ret) {
		nl_close(&ctx);
		return failure(ret, "resolve xPON device");
	}

	snprintf(path, sizeof(path), "/sys/class/xpon/xpon%u/omci/mib", dev_id);
	f = fopen(path, "r");
	if (!f) {
		ret = -errno;
		nl_close(&ctx);
		return failure(ret, "open OMCI MIB sysfs index");
	}

	arr = ucv_array_new(vm);
	while (fgets(line, sizeof(line), f)) {
		unsigned int class_id = 0, entity_id = 0, mask = 0;
		char name[64] = "";
		uc_value_t *item = NULL;

		if (sscanf(line, "class=%u(%63[^)]) entity=0x%x mask=0x%x",
			   &class_id, name, &entity_id, &mask) < 3)
			continue;

		if (mib_get_one(&ctx, vm, &target, (uint16_t)class_id,
				(uint16_t)entity_id, 0, &item) != 0 || !item) {
			item = ucv_object_new(vm);
			ucv_object_add(item, "class_id", ucv_uint64_new(class_id));
			ucv_object_add(item, "entity_id", ucv_uint64_new(entity_id));
			ucv_object_add(item, "attr_mask", ucv_uint64_new(mask));
			ucv_object_add(item, "data", ucv_string_new(""));
		}
		if (name[0])
			ucv_object_add(item, "name", ucv_string_new(name));
		ucv_array_push(arr, item);
	}
	fclose(f);
	nl_close(&ctx);
	set_error(0, "success");
	return arr;
}

static uc_value_t *uc_omci_mib_set(uc_vm_t *vm, size_t nargs)
{
	struct genl_client ctx;
	struct nl_request req;
	struct dev_target target;
	uint16_t class_id, entity_id, mask;
	uc_value_t *hex = uc_fn_arg(4);
	uint8_t raw[256];
	size_t raw_len = 0;
	int ret;
	(void)vm;
	(void)nargs;

	ret = parse_target(uc_fn_arg(0), &target);
	if (ret || !parse_u16_arg(uc_fn_arg(1), &class_id) ||
	    !parse_u16_arg(uc_fn_arg(2), &entity_id) ||
	    !parse_u16_arg(uc_fn_arg(3), &mask) ||
	    ucv_type(hex) != UC_STRING)
		return failure(-EINVAL, "omci_mib_set invalid arguments");

	ret = hex_decode(ucv_string_get(hex), ucv_string_length(hex),
			 raw, sizeof(raw), &raw_len);
	if (ret)
		return failure(ret, "decode MIB hex payload");

	ret = open_client(&ctx);
	if (ret)
		return failure(ret, "open xPON netlink");
	request_init(&ctx, &req, ctx.family_id, XPON_CMD_OMCI_MIB_SET,
		     XPON_GENL_VERSION, 0);
	ret = add_target_attr(&req, &target);
	if (!ret)
		ret = add_u16(&req, XPON_ATTR_CLASS_ID, class_id);
	if (!ret)
		ret = add_u16(&req, XPON_ATTR_ENTITY_ID, entity_id);
	if (!ret)
		ret = add_u16(&req, XPON_ATTR_ATTR_MASK, mask);
	if (!ret)
		ret = add_attr(&req, XPON_ATTR_ATTR_DATA, raw, raw_len);
	if (!ret)
		ret = request_exec(&ctx, &req, false, NULL, NULL);
	nl_close(&ctx);
	if (ret)
		return failure(ret, "write OMCI MIB object");
	set_error(0, "success");
	return ucv_boolean_new(true);
}

static uc_value_t *uc_omci_mib_del(uc_vm_t *vm, size_t nargs)
{
	struct genl_client ctx;
	struct nl_request req;
	struct dev_target target;
	uint16_t class_id, entity_id;
	int ret;
	(void)vm;
	(void)nargs;

	ret = parse_target(uc_fn_arg(0), &target);
	if (ret || !parse_u16_arg(uc_fn_arg(1), &class_id) ||
	    !parse_u16_arg(uc_fn_arg(2), &entity_id))
		return failure(-EINVAL, "omci_mib_del invalid arguments");

	ret = open_client(&ctx);
	if (ret)
		return failure(ret, "open xPON netlink");
	request_init(&ctx, &req, ctx.family_id, XPON_CMD_OMCI_MIB_DEL,
		     XPON_GENL_VERSION, 0);
	ret = add_target_attr(&req, &target);
	if (!ret)
		ret = add_u16(&req, XPON_ATTR_CLASS_ID, class_id);
	if (!ret)
		ret = add_u16(&req, XPON_ATTR_ENTITY_ID, entity_id);
	if (!ret)
		ret = request_exec(&ctx, &req, false, NULL, NULL);
	nl_close(&ctx);
	if (ret)
		return failure(ret, "delete OMCI MIB object");
	set_error(0, "success");
	return ucv_boolean_new(true);
}

static uc_value_t *uc_omci_mib_reset(uc_vm_t *vm, size_t nargs)
{
	struct genl_client ctx;
	struct nl_request req;
	struct dev_target target;
	int ret;
	(void)vm;
	(void)nargs;

	ret = parse_target(uc_fn_arg(0), &target);
	if (ret)
		return failure(ret, "omci_mib_reset target");
	ret = open_client(&ctx);
	if (ret)
		return failure(ret, "open xPON netlink");
	request_init(&ctx, &req, ctx.family_id, XPON_CMD_OMCI_MIB_RESET,
		     XPON_GENL_VERSION, 0);
	ret = add_target_attr(&req, &target);
	if (!ret)
		ret = request_exec(&ctx, &req, false, NULL, NULL);
	nl_close(&ctx);
	if (ret)
		return failure(ret, "reset OMCI MIB");
	set_error(0, "success");
	return ucv_boolean_new(true);
}

static uc_value_t *ctrl_tx_common(uc_vm_t *vm, size_t nargs, bool is_omci)
{
	struct genl_client ctx;
	struct nl_request req;
	struct dev_target target;
	uc_value_t *hex = uc_fn_arg(1);
	uint8_t raw[XPON_OMCI_PDU_MAX];
	size_t raw_len = 0;
	uint16_t port_id = 0;
	int ret;
	(void)vm;

	ret = parse_target(uc_fn_arg(0), &target);
	if (ret || ucv_type(hex) != UC_STRING)
		return failure(-EINVAL, "invalid frame TX arguments");
	ret = hex_decode(ucv_string_get(hex), ucv_string_length(hex),
			 raw, is_omci ? XPON_OMCI_PDU_MAX : XPON_OAM_FRAME_MAX,
			 &raw_len);
	if (ret || !raw_len)
		return failure(ret ? ret : -EINVAL, "decode hex frame");
	if (nargs >= 3 && uc_fn_arg(2))
		parse_u16_arg(uc_fn_arg(2), &port_id);

	ret = open_client(&ctx);
	if (ret)
		return failure(ret, "open xPON netlink");
	request_init(&ctx, &req, ctx.family_id,
		     is_omci ? XPON_CMD_OMCI_TX : XPON_CMD_OAM_TX,
		     XPON_GENL_VERSION, 0);
	ret = add_target_attr(&req, &target);
	if (!ret && port_id)
		ret = is_omci ? add_u16(&req, XPON_ATTR_PORT_ID, port_id)
			      : add_u32(&req, XPON_ATTR_LINK_ID, port_id);
	if (!ret)
		ret = add_attr(&req, XPON_ATTR_FRAME, raw, raw_len);
	if (!ret)
		ret = request_exec(&ctx, &req, false, NULL, NULL);
	nl_close(&ctx);
	if (ret)
		return failure(ret, is_omci ? "transmit OMCI PDU" : "transmit OAM frame");
	set_error(0, "success");
	return ucv_boolean_new(true);
}

static uc_value_t *uc_omci_tx(uc_vm_t *vm, size_t nargs)
{
	return ctrl_tx_common(vm, nargs, true);
}

static uc_value_t *uc_oam_tx(uc_vm_t *vm, size_t nargs)
{
	return ctrl_tx_common(vm, nargs, false);
}

static const uc_function_list_t functions[] = {
	{ "error", uc_error },
	{ "family", uc_family },
	{ "devices", uc_devices },
	{ "dev_get", uc_dev_get },
	{ "mode_set", uc_mode_set },
	{ "state", uc_state },
	{ "hw_status", uc_hw_status },
	{ "telemetry", uc_telemetry },
	{ "crypto", uc_crypto },
	{ "ploam", uc_ploam },
	{ "tconts", uc_tconts },
	{ "gems", uc_gems },
	{ "links", uc_links },
	{ "link_set", uc_link_set },
	{ "report_get", uc_report_get },
	{ "report_set", uc_report_set },
	{ "unis", uc_unis },
	{ "uni_set", uc_uni_set },
	{ "endpoints", uc_endpoints },
	{ "rules", uc_rules },
	{ "config_get", uc_config_get },
	{ "config_list", uc_config_list },
	{ "config_set", uc_config_set },
	{ "omci_status", uc_omci_status },
	{ "omci_mib_list", uc_omci_mib_list },
	{ "omci_mib_get", uc_omci_mib_get },
	{ "omci_mib_set", uc_omci_mib_set },
	{ "omci_mib_del", uc_omci_mib_del },
	{ "omci_mib_reset", uc_omci_mib_reset },
	{ "omci_tx", uc_omci_tx },
	{ "oam_status", uc_oam_status },
	{ "oam_tx", uc_oam_tx },
};

void uc_module_init(uc_vm_t *vm, uc_value_t *scope)
{
	(void)vm;
	uc_function_list_register(scope, functions);
}
