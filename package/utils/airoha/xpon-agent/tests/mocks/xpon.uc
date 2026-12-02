export let data = {
	dev: {
		dev_id: 0, ifindex: 7, netdev: 'eth1', name: 'xpon0',
		tech: 1, rx_rate_mbps: 2488, tx_rate_mbps: 1244, mode_flags: 0,
		capabilities: 15, max_tconts: 8, max_gems: 32, max_links: 8,
		max_endpoints: 32, max_queues: 8, max_report_sets: 4,
		uni_count: 1, onu_type: 2,
		available_modes: [
			{ tech: 1, rx_rate_mbps: 2488, tx_rate_mbps: 1244, flags: 0 },
			{ tech: 2, rx_rate_mbps: 1250, tx_rate_mbps: 1250, flags: 0 }
		]
	},
	state: {
		dev_id: 0, ifindex: 7, netdev: 'eth1', hw_readiness: 5,
		tech: 1, rx_rate_mbps: 2488, tx_rate_mbps: 1244,
		registration: 4, admin_up: true, carrier: true,
		signal_detect: true, los: false
	},
	hw: {
		dev_id: 0, valid: 0xff, superframe: 57512417, onu_id: 52, eqd: 1024,
		tod_synced: true, tod_superframe: 57512000, tod_sec: 1700000000, tod_nsec: 123,
		fec_ds: true, fec_us: false, bip_errors: 0, fec_corr_bytes: 12,
		fec_corr_cw: 3, fec_uncorr_cw: 0, fec_total_cw: 5000,
		rx_frames: 1000, tx_frames: 800, rx_crc_errors: 0, rx_hec_errors: 0,
		rx_lof: 0, fifo_errors: 0
	},
	telemetry: {
		dev_id: 0, valid: 0x3f, temp_mc: 45200, bosa_temp_mc: 47800,
		voltage_uv: 3290000, bias_ua: 14200, tx_power_nw: 1958845, rx_power_nw: 10303,
		alarms: 0, los: false, tx_fault: false, rogue_onu: false
	},
	crypto: {
		dev_id: 0, mode: 1, state: 2, key_index: 1,
		switch_superframe: 57512417, exchanges: 2, ploam_ik: false, omcc_ik: false
	},
	ploam: {
		dev_id: 0, state: 5, onu_id: 52, eqd: 1024, to1_fails: 0,
		rx_msgs: 22, tx_msgs: 14, drops: 0, key_exchanges: 2,
		key_switch_sf: 57512417, key_index: 1
	},
	omci: {
		dev_id: 0, owner: 0, channel_up: true, operational: true,
		onu_id: 52, omcc_gem_port: 52, mib_sync: 12, mib_objects: 25,
		olt_profile: 3, olt_quirks: 2, olt_vendor: 'ALCL',
		olt_equip_id: 'ISAM-FX', olt_version: '6.2',
		rx_packets: 120, rx_bytes: 5280, rx_dropped: 0,
		tx_packets: 120, tx_bytes: 5280, tx_errors: 0,
		responses: 120, duplicates: 0, unsupported: 2, fake_responses: 1
	},
	oam: {
		dev_id: 0, owner: 0, active: false, oam_state: 0,
		remote_oui: '00:00:00', ext_name: 'none',
		rx_packets: 0, tx_packets: 0, rx_dropped: 0, tx_errors: 0
	},
	tconts: [ { alloc_id: 266, me_id: 0x8001, hw_slot: 0, policy: 0, hw_active: true, gem_count: 1 } ],
	gems: [ {
		gem_port_id: 1504, me_id: 0x0101, alloc_id: 266, tcont_me_id: 0x8001,
		direction: 3, type: 0, crypto_state: 2, crypto_mode: 1, crypto_dir: 1,
		crypto_key_index: 1, hw_active: true, endpoint_ifindex: 0,
		rx_packets: 500, rx_bytes: 64000, tx_packets: 420, tx_bytes: 51200
	} ],
	rules: [ {
		id: 0x10000001, origin: 1, dir: 3, priority: 100, uni_id: 1,
		wire_id: 1504, alloc_id: 266, queue: 0, offloaded: true,
		match_tag_count: 1, match_outer_vid: 1894,
		act_drop: false, act_pop_tags: 0, act_push_outer: false, act_outer_vid: 0
	} ],
	links: [ { id: 1, wire_id: 0, mac_addr: '00:11:22:33:44:55', link_state: 0, enabled: false, rtt_tq: 0, time_drift: 0, crypto_state: 0, crypto_mode: 0 },
	         { id: 2, wire_id: 0, mac_addr: '00:11:22:33:44:56', link_state: 0, enabled: false, rtt_tq: 0, time_drift: 0, crypto_state: 0, crypto_mode: 0 } ],
	unis: [ { id: 1, enabled: true, netdev_ifindex: 4, name: 'lan1' } ],
	endpoints: [],
	mib: [],
	config: {
		'1': 2, '2': 'TEST12345678', '3': 'TEST', '4': '', '5': '',
		'6': '', '7': '', '8': 'XX230V', '9': '1.0', '10': '1.0.0', '11': '1.0.0',
		'12': 0xa0, '13': 2, '14': 0, '15': 0, '16': 1, '17': 0,
		'18': 0, '19': 0, '20': 1, '21': 0
	},
	writes: [],
	link_writes: [],
	mode_writes: [],
	fail_link_id: 0
};

export function error() { return { errno: 5, message: 'injected failure' }; }
export function family() { return { name: 'xpon', id: 25, version: 3, client_version: 3, compatible: true }; }
export function devices() { return [ { ...data.dev } ]; }
export function dev_get() { return { ...data.dev }; }
export function state() { return { ...data.state }; }
export function hw_status() { return { ...data.hw }; }
export function telemetry() { return { ...data.telemetry }; }
export function crypto() { return { ...data.crypto }; }
export function ploam() { return { ...data.ploam }; }
export function tconts() { return map(data.tconts, x => ({ ...x })); }
export function gems() { return map(data.gems, x => ({ ...x })); }
export function links() { return map(data.links, x => ({ ...x })); }
export function unis() { return map(data.unis, x => ({ ...x })); }
export function endpoints() { return map(data.endpoints, x => ({ ...x })); }
export function rules() { return map(data.rules, x => ({ ...x })); }
export function omci_status() { return { ...data.omci }; }
export function omci_mib_list() { return map(data.mib, x => ({ ...x })); }
export function omci_mib_get(t, c, e) { return { class_id: c, entity_id: e, attr_mask: 0, data: '' }; }
export function omci_mib_set() { return true; }
export function omci_mib_del() { return true; }
export function omci_mib_reset() { return true; }
export function omci_tx() { return true; }
export function oam_status() { return { ...data.oam }; }
export function oam_tx() { return true; }
export function uni_set() { return true; }
export function report_get(t, o) { return { id: o.id, queue: o.queue, set: o.set, sets: 1, threshold_tq: 100 }; }
export function report_set() { return true; }

export function mode_set(target, opts) {
	push(data.mode_writes, { target, opts });
	data.dev.tech = opts.tech;
	data.state.tech = opts.tech;
	if (opts.rx_rate_mbps) data.dev.rx_rate_mbps = opts.rx_rate_mbps;
	if (opts.tx_rate_mbps) data.dev.tx_rate_mbps = opts.tx_rate_mbps;
	return true;
}

export function link_set(target, opts) {
	if (opts.id == data.fail_link_id) return null;
	push(data.link_writes, { id: opts.id, enabled: opts.enabled });
	for (let l in data.links)
		if (l.id == opts.id) l.enabled = !!opts.enabled;
	return true;
}

export function config_list() {
	let out = [];
	for (let k = 1; k <= 21; k++)
		push(out, { key: k, value: data.config[`${k}`], source: 1 });
	return out;
}

export function config_get(target, key) {
	return { key, value: data.config[`${key}`], source: 1 };
}

export function config_set(target, key, value) {
	data.config[`${key}`] = value;
	push(data.writes, { target, key, value });
	return true;
}
