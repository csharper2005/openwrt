'use strict';
import { data as config } from 'uci';
import { data as pon } from 'xpon';
import { timers } from 'uloop';

let api = controller['xpon.agent'];
function request(args) {
	return { args: args || {}, reply: (data, status) => { } };
}
function check(ok, message) {
	if (!ok) die(`FAIL: ${message}\n`);
	print(`PASS: ${message}\n`);
}

check(api.profile_list == null && api.profile_apply == null,
	'hardcoded ISP profiles are removed from xpon.agent');
check(length(pon.writes) == 0, 'unchanged UCI setup is idempotent at startup');

config.main.serial = 'TPLG87654321';
config.main.fake_omci = '1'; /* legacy option alias */
config.main.omci_fake = '';
api.apply.call(request());
check(pon.config['2'] == 'TPLG87654321' && pon.config['21'] == 1,
	'apply updates serial and honors legacy fake_omci alias');

let before = length(pon.writes);
api.apply.call(request());
check(length(pon.writes) == before, 'repeated apply is idempotent');

let ov = api.overview.call(request());
check(ov.device.tech_name == 'gpon' && ov.state.carrier == true,
	'overview reports decorated device and state');
check(ov.telemetry.rx_dbm != null && ov.telemetry.tx_dbm != null && ov.telemetry.effective_temp_c == 47.8,
	'overview computes optical dBm and BoB temperature');
check(length(ov.telemetry_history) >= 1,
	'overview populates telemetry_history ring buffer');
check(length(ov.vlans) == 1 && ov.vlans[0].vid == 1894 && ov.vlans[0].offloaded == true,
	'overview synthesizes provisioned VLAN list with offload status');
check(length(ov.vlans[0].gems) == 1 && ov.vlans[0].gems[0].gem_port_id == 1504,
	'VLAN entry links associated GEM port details for modal view');

let rereg = api.re_register.call(request());
check(rereg.success == true && length(pon.mode_writes) == 1 && pon.mode_writes[0].opts.tech == 1,
	're_register restarts current PON mode cleanly');

/* EPON mode switch & local links */
config.main.mode = 'epon';
config.links = [ { '.name': 'one', id: '1', enabled: '1' } ];
api.apply.call(request());
check(pon.dev.tech == 2 && length(pon.link_writes) == 1 && pon.links[0].enabled == true,
	'EPON mode switch and local link apply succeed');

config.links = [ { id: '1', enabled: '0' }, { id: '1', enabled: '1' } ];
api.apply.call(request());
check(length(pon.link_writes) == 1, 'duplicate EPON link IDs are rejected');

/* Telemetry history timer */
let hBefore = length(api.telemetry_history.call(request()).history);
timers[1]();
check(length(api.telemetry_history.call(request()).history) >= hBefore,
	'telemetry history timer runs cleanly');

/* OMCI Service Resolver (TR-069, IPTV, VoIP, IP Host) + opt-in dry-run sync */
function pad_hex(str, n) {
	let out = '';
	for (let i = 0; i < n; i++)
		out += sprintf('%02x', i < length(str) ? ord(str, i) : 0);
	return out;
}
pon.mib = [
	/* ME 157 (Large String 1): ACS URL */
	{ class_id: 157, entity_id: 1, attr_mask: 0xc000, data: '01' + pad_hex('http://acs.isp.net:7547', 25) },
	/* ME 148 (Auth Sec Method 1): MD5, user='cpe01', pass='secret' */
	{ class_id: 148, entity_id: 1, attr_mask: 0xe000, data: '01' + pad_hex('cpe01', 25) + pad_hex('secret', 25) },
	/* ME 137 (Network Address 1): sec=1, addr=1 */
	{ class_id: 137, entity_id: 1, attr_mask: 0xc000, data: '00010001' },
	/* ME 340 (TR-069 Mgmt Server 0x0a01): admin=0 (enabled), acs=1, tag=VLAN 300 pcp 4 */
	{ class_id: 340, entity_id: 0x0a01, attr_mask: 0xe000, data: '00' + '0001' + '812c' },
	/* ME 134 (IP Host 0): DHCP enabled (0x01) */
	{ class_id: 134, entity_id: 0, attr_mask: 0x8000, data: '01' },
	/* ME 136 (TCP/UDP 1): port=7547, proto=6, tos=0, ip_host=0 */
	{ class_id: 136, entity_id: 1, attr_mask: 0xf000, data: '1d7b06000000' },
	/* ME 329 (VEIP 0x0a01): tcp_udp_ptr=1 (bit 4 -> mask 0x1000) */
	{ class_id: 329, entity_id: 0x0a01, attr_mask: 0x1000, data: '0001' },
	/* ME 309 (MCast Ops Profile 1): IGMP v3, snooping(0), fast-leave(1), up_tci=VLAN 200, ds_tci=strip+VLAN 200 */
	{ class_id: 309, entity_id: 1, attr_mask: 0xf001, data: '03000100c8' + '0100c8' },
	/* ME 310 (MCast Sub Cfg 1): me_type=0, profile=1, max_groups=16 */
	{ class_id: 310, entity_id: 1, attr_mask: 0xe000, data: '0000010010' },
	/* ME 157 (Large String 2): SIP Proxy */
	{ class_id: 157, entity_id: 2, attr_mask: 0xc000, data: '01' + pad_hex('sip.isp.net', 25) },
	/* ME 150 (SIP Agent 1): proxy=2 */
	{ class_id: 150, entity_id: 1, attr_mask: 0x8000, data: '0002' },
	/* ME 153 (SIP User 1): agent=1, display='Line 1', auth=1 */
	{ class_id: 153, entity_id: 1, attr_mask: 0xb000, data: '0001' + pad_hex('Line 1', 25) + '0001' }
];
let svcs = api.omci_services.call(request()).services;
check(length(svcs.tr069) == 1 && svcs.tr069[0].acs_url == 'http://acs.isp.net:7547' &&
      svcs.tr069[0].acs_username == 'cpe01' && svcs.tr069[0].has_password == true &&
      svcs.tr069[0].acs_password == null && svcs.tr069[0].vlan_id == 300,
	'omci_services resolves TR-069 ACS URL, user, VLAN and redacts password');
check(length(svcs.ip_hosts) == 1 && svcs.ip_hosts[0].role == 'tr069' && svcs.ip_hosts[0].dhcp == true,
	'omci_services classifies IP Host role via TCP/UDP -> VEIP -> TR-069 chain');
check(length(svcs.iptv.profiles) == 1 && svcs.iptv.profiles[0].igmp_version == 3 &&
      svcs.iptv.profiles[0].downstream_vid == 200 && length(svcs.iptv.subscribers) == 1,
	'omci_services decodes IPTV/Multicast IGMP profile and subscriber config');
check(length(svcs.voip.sip_agents) == 1 && svcs.voip.sip_agents[0].proxy_server == 'sip.isp.net' &&
      length(svcs.voip.sip_users) == 1 && svcs.voip.sip_users[0].display_name == 'Line 1',
	'omci_services resolves VoIP SIP agent and user lines');

let dry = api.sync_services.call(request({ dry_run: true, sync_tr069: 1, sync_iptv: 1, sync_ip_host: 1 }));
check(dry.dry_run == true && length(dry.actions) == 3,
	'sync_services dry-run plans TR-069, IPTV, and IP Host actions safely');

print('Backend tests passed\n');
