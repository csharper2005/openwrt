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

print('Backend tests passed\n');
