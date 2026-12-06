'use strict';
'require baseclass';
'require rpc';

var object = 'xpon.agent';

function declare(method, params, expect) {
	return rpc.declare({
		object: object,
		method: method,
		params: params || [],
		expect: expect || {}
	});
}

return baseclass.extend({
	family: declare('family', [], { family: {} }),
	devices: declare('devices', [], { devices: [] }),
	overview: declare('overview', [ 'device', 'netdev' ], {}),
	status: declare('status', [ 'device', 'netdev' ], { status: {} }),
	hwStatus: declare('hw_status', [ 'device', 'netdev' ], { hw: {} }),
	telemetry: declare('telemetry', [ 'device', 'netdev' ], { telemetry: {} }),
	telemetryHistory: declare('telemetry_history', [ 'device', 'netdev' ], {}),
	crypto: declare('crypto', [ 'device', 'netdev' ], { crypto: {} }),
	ploam: declare('ploam', [ 'device', 'netdev' ], { ploam: {} }),
	tconts: declare('tconts', [ 'device', 'netdev' ], { tconts: [] }),
	gems: declare('gems', [ 'device', 'netdev' ], { gems: [] }),
	links: declare('links', [ 'device', 'netdev' ], { links: [] }),
	linkSet: declare('link_set', [ 'device', 'netdev', 'id', 'enabled' ], {}),
	reportGet: declare('report_get', [ 'device', 'netdev', 'id', 'queue', 'set' ], { report: {} }),
	reportSet: declare('report_set', [ 'device', 'netdev', 'id', 'queue', 'set', 'sets', 'threshold_tq' ], {}),
	unis: declare('unis', [ 'device', 'netdev' ], { unis: [] }),
	uniSet: declare('uni_set', [ 'device', 'netdev', 'id', 'enabled' ], {}),
	endpoints: declare('endpoints', [ 'device', 'netdev' ], { endpoints: [] }),
	rules: declare('rules', [ 'device', 'netdev' ], { rules: [] }),
	modeSet: declare('mode_set', [ 'device', 'netdev', 'mode', 'tech', 'rx_rate_mbps', 'tx_rate_mbps' ], {}),
	reRegister: declare('re_register', [ 'device', 'netdev' ], {}),
	configList: declare('config_list', [ 'device', 'netdev' ], {}),
	configGet: declare('config_get', [ 'device', 'netdev', 'key' ], { config: {} }),
	configSet: declare('config_set', [ 'device', 'netdev', 'key', 'value' ], {}),
	omciStatus: declare('omci_status', [ 'device', 'netdev' ], { status: {} }),
	omciServices: declare('omci_services', [ 'device', 'netdev' ], { services: {} }),
	omciMibList: declare('omci_mib_list', [ 'device', 'netdev' ], { objects: [] }),
	omciMibGet: declare('omci_mib_get', [ 'device', 'netdev', 'class_id', 'entity_id', 'attr_mask' ], { object: {} }),
	omciMibSet: declare('omci_mib_set', [ 'device', 'netdev', 'class_id', 'entity_id', 'attr_mask', 'data' ], {}),
	omciMibDelete: declare('omci_mib_delete', [ 'device', 'netdev', 'class_id', 'entity_id' ], {}),
	omciMibReset: declare('omci_mib_reset', [ 'device', 'netdev' ], {}),
	veipScan: declare('veip_scan', [ 'device', 'netdev', 'apply' ], {}),
	omciRawTx: declare('omci_raw_tx', [ 'device', 'netdev', 'pdu', 'port_id' ], {}),
	oamStatus: declare('oam_status', [ 'device', 'netdev' ], { status: {} }),
	oamRawTx: declare('oam_raw_tx', [ 'device', 'netdev', 'frame', 'link_id' ], {}),
	syncServices: declare('sync_services', [ 'device', 'netdev', 'dry_run', 'sync_ip_host', 'sync_iptv', 'sync_tr069' ], {}),
	apply: declare('apply', [ 'device', 'netdev' ], {})
});
