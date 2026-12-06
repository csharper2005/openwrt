'use strict';
'require view';
'require form';
'require uci';
'require ui';
'require dom';
'require poll';
'require xpon.rpc as xpon';

var POLL_INTERVAL = 5;

function txt(v, fb) {
	return (v == null || v === '') ? (fb != null ? fb : '-') : String(v);
}

function hex(v, w) {
	if (v == null)
		return '-';
	return '0x' + Number(v).toString(16).padStart(w || 4, '0');
}

function yesno(v) {
	return v ? _('Yes') : _('No');
}

function parseUint(value, max) {
	value = String(value || '').trim();
	if (!/^(?:0[xX][0-9a-fA-F]+|[0-9]+)$/.test(value))
		return null;
	var n = Number(value);
	if (!Number.isInteger(n) || n < 0 || n > max)
		return null;
	return n;
}

function normalizeHex(value, maxBytes) {
	value = String(value || '').trim().replace(/\s+/g, '');
	if (/^0[xX]/.test(value))
		value = value.substring(2);
	if (!/^(?:[0-9a-fA-F]{2})*$/.test(value))
		return null;
	if (maxBytes && (value.length / 2) > maxBytes)
		return null;
	return value.toLowerCase();
}

function mibCategory(classId) {
	classId = Number(classId);
	if (classId === 2 || classId === 5 || classId === 6 || classId === 7 ||
	    classId === 131 || classId === 133 || classId === 134 || classId === 136 ||
	    classId === 137 || classId === 148 || classId === 157 || classId === 158 ||
	    classId === 159 || classId === 160 || classId === 256 || classId === 257 ||
	    classId === 264 || classId === 273 || classId === 274 || classId === 279 ||
	    classId === 287 || classId === 288 || classId === 289 || classId === 297 ||
	    classId === 307 || classId === 308 || classId === 318 || classId === 330 ||
	    classId === 331 || classId === 332 || classId === 335 || classId === 336 ||
	    classId === 340 || classId === 426 || classId === 440)
		return 'equipment';
	if (classId === 262 || classId === 263 || classId === 266 ||
	    classId === 268 || classId === 272 || classId === 277 ||
	    classId === 278 || classId === 280 || classId === 281)
		return 'gpon';
	if (classId === 11 || classId === 45 || classId === 46 || classId === 47 ||
	    classId === 48 || classId === 49 || classId === 50 || classId === 78 ||
	    classId === 79 || classId === 84 || classId === 130 || classId === 171 ||
	    classId === 298 || classId === 299 || classId === 300 || classId === 309 ||
	    classId === 310 || classId === 311 || classId === 329 || classId === 348)
		return 'bridge';
	if (classId === 24 || classId === 51 || classId === 52 || classId === 89 ||
	    classId === 135 || classId === 140 || classId === 144 || classId === 151 ||
	    classId === 152 || classId === 267 || classId === 276 || classId === 296 ||
	    classId === 312 || classId === 321 || classId === 322 || classId === 334 ||
	    classId === 341 || classId === 342 || classId === 343 || classId === 344 ||
	    classId === 425 || classId === 453 || classId === 454)
		return 'pm';
	if (classId === 53 || classId === 58 || classId === 138 || classId === 139 ||
	    classId === 141 || classId === 142 || classId === 143 || classId === 145 ||
	    classId === 146 || classId === 150 || classId === 153 || classId === 155)
		return 'voip';
	return 'vendor';
}

function fieldRow(label, node, desc) {
	return E('div', { 'class': 'cbi-value' }, [
		E('label', { 'class': 'cbi-value-title' }, label),
		E('div', { 'class': 'cbi-value-field' }, [
			node,
			desc ? E('div', { 'class': 'cbi-value-description' }, desc) : ''
		])
	]);
}

function notifyErr(op, err) {
	ui.addNotification(null, E('p', {}, _('%s failed: %s').format(op, err?.message || err)), 'error');
}

function injectStyle() {
	if (document.getElementById('xpon-net-style'))
		return;
	document.head.appendChild(E('style', { id: 'xpon-net-style' }, [
		'.xpon-toolbar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin:0 0 12px}',
		'.xpon-filters{display:flex;flex-wrap:wrap;align-items:center;gap:8px}',
		'.xpon-mono{font-family:monospace;font-size:12px;overflow-wrap:anywhere}',
		'.xpon-stat-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px;margin:0 0 14px}',
		'.xpon-box{border:1px solid var(--border-color-medium,#d4d4d4);border-radius:6px;padding:12px 14px;background:var(--background-color-high,#fff)}',
		'.xpon-box h3,.xpon-box h4{margin:0 0 8px}',
		'.xpon-report-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin:8px 0 10px}',
		'.xpon-report-grid label{display:block;font-size:12px;opacity:.78;margin-bottom:3px}'
	].join('')));
}

function kvTable(rows) {
	return E('table', { 'class': 'table' }, rows.map(function(r) {
		return E('tr', { 'class': 'tr' }, [
			E('td', { 'class': 'td left', 'width': '44%', 'style': 'font-weight:600' }, r[0]),
			E('td', { 'class': 'td left' }, txt(r[1]))
		]);
	}));
}

return view.extend({
	configMap: null,
	eponMap: null,

	load: function() {
		return Promise.all([
			uci.load('xpon'),
			xpon.overview(-1, '').catch(function(e) { return { error: e?.message || String(e) }; }),
			xpon.configList(-1, '').catch(function() { return { config: {}, details: [] }; }),
			xpon.omciMibList(-1, '').catch(function() { return []; })
		]);
	},

	buildConfigMap: function (overview) {
		/**
		 * @type {{ dev_id: number; ifindex: number; netdev: string; name: string; tech: number; rx_rate_mbps: number; tx_rate_mbps: number; mode_flags: number; capabilities: number; max_tconts: number; max_gems: number; max_links: number; max_endpoints: number; max_queues: number; max_report_sets: number; uni_count: number; onu_type: 1|2|3|4|5|6; tech_name: string; tech_label: string; is_ieee: boolean; label: string; onu_type_name: "sfu"|"hgu"|"mdu"|"sbu"|"mtu"|"cbu"|"other"; available_modes: { tech: number; rx_rate_mbps: number; tx_rate_mbps: number; flags: number; tech_name: string; tech_label: string; is_ieee: boolean; label: string } []}}
		 */
		var dev = (overview && overview.device) || {};
		var availModes = dev.available_modes || [];

		var m = new form.Map('xpon', null,
			_('Persistent settings applied automatically to the unified Linux xPON kernel stack on Save & Apply. Empty identity fields keep the kernel, Device Tree, or NVMEM defaults.'));
		var s = m.section(form.NamedSection, 'main', 'agent');
		s.anonymous = true;
		s.addremove = false;
		s.tab('general', _('Device & Mode'));
		s.tab('identity', _('ONU Identity'));
		s.tab('interop', _('Interoperability & Control'));

		var o;

		/* Tab: Device & Mode */
		o = s.taboption('general', form.Value, 'netdev', _('PON network interface'));
		o.placeholder = dev.netdev || _('Auto select single xPON device');
		o.description = _('Leave empty to auto-select the active xPON device.');

		o = s.taboption('general', form.Value, 'device', _('xPON device ID'));
		o.datatype = 'uinteger';
		o.default = '0';

		o = s.taboption('general', form.ListValue, 'mode', _('PON mode'));
		o.value('', _('Keep kernel default'));
		if (availModes.length) {
			availModes.forEach(function(am) {
				var key = am.tech_name;
				if (am.rx_rate_mbps && am.tx_rate_mbps)
					key = am.tech_name + ':' + am.rx_rate_mbps + '/' + am.tx_rate_mbps;
				o.value(key, am.label || key);
			});
		} else {
			[ ['gpon', 'GPON (2488/1244 Mbps)'], ['xgspon', 'XGS-PON (9953/9953 Mbps)'],
			  ['xgpon', 'XG-PON (9953/2488 Mbps)'], ['epon', 'EPON (1250/1250 Mbps)'],
			  ['xepon', '10G-EPON (10312/10312 Mbps)'] ].forEach(function(v) {
				o.value(v[0], v[1]);
			});
		}
		o.description = _('Switching PON mode restarts the PHY, optical frontend, and MAC.');

		o = s.taboption('general', form.ListValue, 'onu_type', _('ONU type'));
		o.value('', _('Keep kernel value'));
		[ 'Other', 'SFU', 'HGU', 'MDU', 'SBU', 'MTU', 'CBU' ].forEach(function(name, idx) {
			o.value(String(idx), name);
		});

		/* Tab: ONU Identity */
		o = s.taboption('identity', form.Value, 'serial', _('Serial number'));
		o.datatype = 'maxlength(16)';
		o.placeholder = 'TPLG12345678';
		o.description = _('4 ASCII vendor characters + 8 hex digits (12 chars) or 16 hex digits.');

		o = s.taboption('identity', form.Value, 'vendor_id', _('Vendor ID'));
		o.datatype = 'maxlength(4)';
		o.placeholder = 'TPLG';

		o = s.taboption('identity', form.Value, 'password', _('PLOAM password / SLID'));
		o.password = true;
		o.datatype = 'maxlength(20)';

		o = s.taboption('identity', form.Value, 'reg_id', _('XGS-PON Registration ID'));
		o.password = true;
		o.datatype = 'maxlength(36)';

		o = s.taboption('identity', form.Value, 'loid', _('LOID'));
		o.datatype = 'maxlength(24)';

		o = s.taboption('identity', form.Value, 'loid_password', _('LOID password'));
		o.password = true;
		o.datatype = 'maxlength(12)';

		o = s.taboption('identity', form.Value, 'equipment_id', _('Equipment ID'));
		o.datatype = 'maxlength(20)';

		o = s.taboption('identity', form.Value, 'hw_version', _('Hardware version'));
		o.datatype = 'maxlength(14)';

		o = s.taboption('identity', form.Value, 'sw_version_0', _('Software image 0 version'));
		o.datatype = 'maxlength(14)';

		o = s.taboption('identity', form.Value, 'sw_version_1', _('Software image 1 version'));
		o.datatype = 'maxlength(14)';

		o = s.taboption('identity', form.Value, 'omcc_version', _('OMCC version'));
		o.placeholder = '0xA0';
		o.description = _('Decimal or hexadecimal byte value (e.g. 0x80, 0xA0, 0xA1).');

		/* Tab: Interoperability & Control */
		o = s.taboption('interop', form.ListValue, 'olt_profile', _('OLT interoperability profile'));
		[ ['auto', _('Auto detect from OLT-G')],
			['generic', _('Generic ITU-T G.988')],
			['nokia-alcl', _('Nokia / Alcatel-Lucent')],
			['dasan', _('DASAN')],
			['huawei', _('Huawei')],
			['fiberhome', _('FiberHome')],
			['zte', _('ZTE')],
			['adtran', _('Adtran')],
			['bt_pon', _('BT_PON')],
			['genexis', _('Genexis')],
			['tplink', _('TP-Link')],
			['zyxel', _('Zyxel')],
			['unspecified', _('Unspecified')]
		].forEach(function (v) { o.value(v[0], v[1]); });
		o.default = 'auto';

		o = s.taboption('interop', form.ListValue, 'olt_profile_force', _('Force OLT profile'));
		[ ['unspecified', _('Do not force')],
			['generic', _('Generic')],
			['nokia-alcl', _('Nokia / Alcatel-Lucent')],
			['dasan', _('DASAN')],
			['huawei', _('Huawei')],
			['fiberhome', _('FiberHome')],
			['zte', _('ZTE')],
			['adtran', _('Adtran')],
			['bt_pon', _('BT_PON')],
			['genexis', _('Genexis')],
			['tplink', _('TP-Link')],
			['zyxel', _('Zyxel')],
		].forEach(function (v) { o.value(v[0], v[1]); });
		o.default = 'unspecified';

		o = s.taboption('interop', form.Value, 'veip_slot', _('VEIP slot'));
		o.placeholder = 'auto';
		o.default = 'auto';
		o.rmempty = false;
		o.depends({
			onu_type: dev.onu_type === 2 ? /^(hgu|2|)$/ : /^(hgu|2)$/
		});
		o.description = _('HGU Virtual Ethernet Interface Point slot: auto, slot byte (0x00..0x7f), port ID (0x0a01), or Cardholder ID (0x010a).');
		o.validate = function(section_id, value) {
			var v = String(value || '').trim().toLowerCase();
			if (!v || v === 'auto')
				return true;
			var n = parseUint(v, 0xffff);
			if (n == null)
				return _('Use auto, a slot byte (0x00..0x7f), port ID (0x0101..0x7f01), or Cardholder ID (0x0102..0x017f).');
			if (n === 0xff || n <= 0x7f ||
			    ((n & 0xff) === 0x01 && (n >> 8) <= 0x7f) ||
			    ((n >> 8) === 0x01 && (n & 0xff) >= 0x02 && (n & 0xff) <= 0x7f))
				return true;
			return _('Slot out of range (valid slots: 0x00..0x7f, or auto).');
		};

		var omci = (overview && overview.omci) || {};
		o = s.taboption('interop', form.DummyValue, '_veip_scan', _('VEIP MIB scan'));
		o.rawhtml = false;
		o.depends({
			onu_type: dev.onu_type === 2 ? /^(hgu|2|)$/ : /^(hgu|2)$/
		});
		o.cfgvalue = function() { return ''; };
		o.renderWidget = function(section_id) {
			var statusEl = E('div', { 'class': 'cbi-value-description', 'style': 'margin-top:6px' },
				omci.veip_slot != null
					? _('Active kernel VEIP: %s (port %s)').format(hex(omci.veip_slot, 2), hex((omci.veip_slot << 8) | 1, 4))
					: _('Scan live OMCI MIB MEs (47, 78, 130, 171, 5, 6, 329) to detect the OLT VEIP slot.'));

			var runScan = function(doApply, ev) {
				var btn = ev.currentTarget;
				btn.disabled = true;
				statusEl.textContent = doApply ? _('Scanning MIB and applying VEIP slot...') : _('Scanning live OMCI MIB...');
				return xpon.veipScan(-1, '', doApply).then(function(res) {
					if (!res || !res.detected) {
						statusEl.textContent = _('No VEIP references found in live MIB (%d objects scanned).').format(res ? (res.mib_count || 0) : 0);
						return;
					}
					var srcText = (res.sources && res.sources.length) ? res.sources.slice(0, 3).join('; ') : res.confidence;
					var input = document.getElementById('widget.cbid.xpon.' + section_id + '.veip_slot');
					if (input)
						input.value = res.slot_hex;
					if (doApply && res.applied) {
						statusEl.textContent = _('Applied %s (port %s) from %s [%s].').format(res.slot_hex, res.port_hex, res.confidence, srcText);
						ui.addNotification(null, E('p', {}, _('VEIP slot %s (port %s) detected and applied.').format(res.slot_hex, res.port_hex)), 'info');
					} else {
						statusEl.textContent = _('Detected %s (port %s) via %s: %s').format(res.slot_hex, res.port_hex, res.confidence, srcText);
					}
				}).catch(function(err) {
					statusEl.textContent = _('VEIP scan failed: %s').format(err?.message || err);
					notifyErr(_('VEIP MIB scan'), err);
				}).finally(function() {
					btn.disabled = false;
				});
			};

			return E('div', {}, [
				E('div', { 'style': 'display:flex;flex-wrap:wrap;gap:6px;align-items:center' }, [
					E('button', {
						'type': 'button',
						'class': 'cbi-button cbi-button-action',
						'click': function(ev) { return runScan(false, ev); }
					}, _('Scan MIB')),
					E('button', {
						'type': 'button',
						'class': 'cbi-button cbi-button-apply',
						'click': function(ev) { return runScan(true, ev); }
					}, _('Scan & Apply'))
				]),
				statusEl
			]);
		};

		o = s.taboption('interop', form.Flag, 'omci_permissive', _('OMCI permissive mode'));
		o.default = o.enabled;
		o.rmempty = false;
		o.description = _('Allow non-datapath interoperability fallbacks for OLT quirks.');

		o = s.taboption('interop', form.Flag, 'omci_fake', _('Fake unsupported OMCI responses'));
		o.default = o.disabled;
		o.rmempty = false;
		o.description = _('Return OK with a kernel warning for unsupported non-datapath MEs. Datapath and core MEs are never faked.');

		o = s.taboption('interop', form.Flag, 'dying_gasp', _('Dying gasp'));
		o.default = o.enabled;
		o.rmempty = false;

		o = s.taboption('interop', form.Flag, 'olt_reboot', _('Allow OLT-requested reboot'));
		o.default = o.disabled;
		o.rmempty = false;

		o = s.taboption('interop', form.Flag, 'ctc_extension', _('CTC extensions'));
		o.default = o.disabled;
		o.rmempty = false;
		o.description = _('Enable China Telecom (CTC) vendor extension MEs and OAM behavior.');

		var svcSec = m.section(form.NamedSection, 'services', 'services', _('OMCI Service Sync (Opt-in)'),
			_('Optionally synchronize OLT-provisioned OMCI services (IP Host WAN, IPTV Multicast, TR-069 CWMP) into OpenWrt UCI configs. All options are disabled by default.'));
		svcSec.addremove = false;

		o = svcSec.option(form.Flag, 'sync_ip_host', _('Sync IP Host / Management WAN (ME 134)'));
		o.default = o.disabled;
		o.rmempty = false;

		o = svcSec.option(form.Flag, 'sync_iptv', _('Sync IPTV / Multicast (ME 309 / 310)'));
		o.default = o.disabled;
		o.rmempty = false;

		o = svcSec.option(form.Flag, 'sync_tr069', _('Sync TR-069 / CWMP (ME 340)'));
		o.default = o.disabled;
		o.rmempty = false;
		o.description = _('Updates /etc/config/cwmp when icwmp/easycwmp is installed.');

		return m;
	},

	buildEponMap: function(overview) {
		var dev = (overview && overview.device) || {};
		var m = new form.Map('xpon', null,
			_('Configure EPON local registration links. The OLT assigns wire LLIDs; MPCP and OAM processing run in the kernel.'));
		var s = m.section(form.TypedSection, 'link', _('Configured Local Links'));
		s.anonymous = true;
		s.addremove = true;

		var o = s.option(form.Value, 'id', _('Local link ID'));
		o.datatype = dev.max_links ? 'range(1,%d)'.format(dev.max_links) : 'min(1)';
		o.rmempty = false;

		o = s.option(form.Flag, 'enabled', _('Enable registration'));
		o.default = '1';
		o.rmempty = false;

		return m;
	},

	renderKernelConfigTable: function(cfgList) {
		var details = (cfgList && cfgList.details) || [];
		var rows = [
			E('tr', { 'class': 'tr table-titles' }, [
				E('th', { 'class': 'th' }, _('Key')),
				E('th', { 'class': 'th' }, _('Active Value')),
				E('th', { 'class': 'th' }, _('Source'))
			])
		];
		details.forEach(function(item) {
			var displayVal = item.secret ? (item.value ? '••••••••' : '-') :
				(item.profile_name || item.onu_type_name || item.owner_name || txt(item.value));
			rows.push(E('tr', { 'class': 'tr' }, [
				E('td', { 'class': 'td xpon-mono' }, txt(item.name || item.key)),
				E('td', { 'class': 'td' }, displayVal),
				E('td', { 'class': 'td' }, txt(item.source_name))
			]));
		});
		if (rows.length === 1)
			rows.push(E('tr', { 'class': 'tr' }, [ E('td', { 'class': 'td', colspan: 3 }, _('No kernel configuration reported.')) ]));

		return E('div', { 'class': 'cbi-section xpon-box', 'style': 'margin-top:16px' }, [
			E('h3', {}, _('Active Kernel Configuration')),
			E('table', { 'class': 'table' }, rows)
		]);
	},

	renderOmciTab: function(initialOverview, initialMib) {
		var self = this;
		var omciRuntimeBox = E('div');
		var mibTableBox = E('div');
		var mibCountEl = E('span', { 'style': 'opacity:.75;font-size:12px' });

		var catFilter = E('select', { 'class': 'cbi-input-select' }, [
			E('option', { 'value': 'all' }, _('All categories')),
			E('option', { 'value': 'equipment' }, _('Equipment & Management')),
			E('option', { 'value': 'gpon' }, _('GPON / ANI')),
			E('option', { 'value': 'bridge' }, _('Bridge, VLAN, Multicast & UNI')),
			E('option', { 'value': 'pm' }, _('Performance Monitoring')),
			E('option', { 'value': 'voip' }, _('VoIP & POTS')),
			E('option', { 'value': 'vendor' }, _('Vendor & Other'))
		]);
		var searchInput = E('input', {
			'class': 'cbi-input-text',
			'type': 'text',
			'placeholder': _('Filter class, entity, name or hex...')
		});

		var currentOverview = initialOverview || {};
		var currentMib = initialMib || [];

		function reloadOmci() {
			return Promise.all([
				xpon.overview(-1, '').catch(function() { return currentOverview; }),
				xpon.omciMibList(-1, '').catch(function() { return currentMib; })
			]).then(function(res) {
				currentOverview = res[0] || {};
				currentMib = res[1] || [];
				paintRuntime();
				paintMib();
			});
		}

		function showMibEditor(obj) {
			var creating = !obj;
			var classNode = E('input', {
				'class': 'cbi-input-text', 'type': 'text',
				'value': creating ? '' : String(obj.class_id),
				'placeholder': '131', 'readonly': creating ? null : 'readonly'
			});
			var entityNode = E('input', {
				'class': 'cbi-input-text', 'type': 'text',
				'value': creating ? '' : hex(obj.entity_id, 4),
				'placeholder': '0x0000', 'readonly': creating ? null : 'readonly'
			});
			var maskNode = E('input', {
				'class': 'cbi-input-text', 'type': 'text',
				'value': creating ? '0x8000' : hex(obj.attr_mask || 0, 4),
				'placeholder': '0x8000'
			});
			var dataNode = E('textarea', {
				'class': 'cbi-input-text xpon-mono', 'rows': 5, 'style': 'width:100%',
				'placeholder': _('Hexadecimal attribute bytes (up to 256 bytes)')
			}, creating ? '' : (obj.data || ''));

			ui.showModal(creating ? _('Create OMCI MIB Object') : _('Edit OMCI MIB Object — %s').format(obj.name || ('ME ' + obj.class_id)), [
				fieldRow(_('Class ID'), classNode, _('G.988 Managed Entity class ID (0–65535).')),
				fieldRow(_('Entity ID'), entityNode, _('Decimal or 0x hex instance ID.')),
				fieldRow(_('Attribute mask'), maskNode, _('16-bit OMCI attribute bitmask.')),
				fieldRow(_('Attribute data'), dataNode, _('Packed hexadecimal bytes corresponding to the set mask bits.')),
				E('div', { 'class': 'right', 'style': 'margin-top:12px' }, [
					E('button', { 'class': 'btn', 'click': ui.hideModal }, _('Cancel')),
					' ',
					E('button', {
						'class': 'btn cbi-button-positive important',
						'click': function() {
							var cid = parseUint(classNode.value, 0xffff);
							var eid = parseUint(entityNode.value, 0xffff);
							var mask = parseUint(maskNode.value, 0xffff);
							var raw = normalizeHex(dataNode.value, 256);
							if (cid == null || eid == null || mask == null || raw == null) {
								ui.addNotification(null, E('p', {}, _('Invalid class, entity, mask, or hex data.')), 'error');
								return;
							}
							return xpon.omciMibSet(-1, '', cid, eid, mask, raw).then(function() {
								ui.hideModal();
								ui.addNotification(null, E('p', {}, _('MIB object saved.')));
								return reloadOmci();
							}).catch(function(e) { notifyErr(_('MIB write'), e); });
						}
					}, creating ? _('Create') : _('Save'))
				])
			]);
		}

		function showMibDelete(obj) {
			ui.showModal(_('Delete MIB Object'), [
				E('p', {}, _('Delete class %d (%s), entity %s from the live kernel MIB?').format(
					obj.class_id, txt(obj.name), hex(obj.entity_id, 4))),
				E('div', { 'class': 'right' }, [
					E('button', { 'class': 'btn', 'click': ui.hideModal }, _('Cancel')),
					' ',
					E('button', {
						'class': 'btn cbi-button-negative important',
						'click': function() {
							return xpon.omciMibDelete(-1, '', obj.class_id, obj.entity_id).then(function() {
								ui.hideModal();
								ui.addNotification(null, E('p', {}, _('MIB object deleted.')));
								return reloadOmci();
							}).catch(function(e) { notifyErr(_('MIB delete'), e); });
						}
					}, _('Delete'))
				])
			]);
		}

		function showRawOmciModal() {
			var portNode = E('input', { 'class': 'cbi-input-text', 'type': 'text', 'value': '0', 'placeholder': '0 (OMCC)' });
			var pduNode = E('textarea', {
				'class': 'cbi-input-text xpon-mono', 'rows': 4, 'style': 'width:100%',
				'placeholder': _('Raw OMCI PDU in hex (44 bytes baseline or extended)')
			});
			ui.showModal(_('Transmit Raw OMCI PDU'), [
				fieldRow(_('GEM Port-ID'), portNode, _('0 uses the active OMCC GEM port.')),
				fieldRow(_('OMCI PDU (hex)'), pduNode),
				E('div', { 'class': 'right' }, [
					E('button', { 'class': 'btn', 'click': ui.hideModal }, _('Cancel')),
					' ',
					E('button', {
						'class': 'btn cbi-button-action important',
						'click': function() {
							var port = parseUint(portNode.value, 0xffff);
							var raw = normalizeHex(pduNode.value, 1980);
							if (port == null || !raw) {
								ui.addNotification(null, E('p', {}, _('Invalid port or hex PDU.')), 'error');
								return;
							}
							return xpon.omciRawTx(-1, '', raw, port).then(function() {
								ui.hideModal();
								ui.addNotification(null, E('p', {}, _('OMCI PDU transmitted.')));
							}).catch(function(e) { notifyErr(_('OMCI TX'), e); });
						}
					}, _('Transmit'))
				])
			]);
		}

		function paintRuntime() {
			var dev = currentOverview.device || {};
			var omci = currentOverview.omci || {};
			var tconts = currentOverview.tconts || [];
			var rules = currentOverview.rules || [];

			if (dev.is_ieee) {
				dom.content(omciRuntimeBox, E('div', { 'class': 'alert-message notice' },
					_('Current PON mode is %s (IEEE). OMCI applies only to ITU-T GPON / XG-PON / XGS-PON modes.').format(txt(dev.tech_label))));
				return;
			}

			var tcontRows = [
				E('tr', { 'class': 'tr table-titles' }, [
					E('th', { 'class': 'th' }, _('Alloc-ID')),
					E('th', { 'class': 'th' }, _('ME ID')),
					E('th', { 'class': 'th' }, _('HW Slot')),
					E('th', { 'class': 'th' }, _('Policy')),
					E('th', { 'class': 'th' }, _('HW Active')),
					E('th', { 'class': 'th' }, _('GEM Count'))
				])
			];
			tconts.forEach(function(tc) {
				tcontRows.push(E('tr', { 'class': 'tr' }, [
					E('td', { 'class': 'td' }, txt(tc.alloc_id)),
					E('td', { 'class': 'td xpon-mono' }, hex(tc.me_id, 4)),
					E('td', { 'class': 'td' }, txt(tc.hw_slot)),
					E('td', { 'class': 'td' }, txt(tc.policy)),
					E('td', { 'class': 'td' }, yesno(tc.hw_active)),
					E('td', { 'class': 'td' }, txt(tc.gem_count, '0'))
				]));
			});
			if (tcontRows.length === 1)
				tcontRows.push(E('tr', { 'class': 'tr' }, [ E('td', { 'class': 'td', colspan: 6 }, _('No T-CONTs provisioned.')) ]));

			var ruleRows = [
				E('tr', { 'class': 'tr table-titles' }, [
					E('th', { 'class': 'th' }, _('Rule ID')),
					E('th', { 'class': 'th' }, _('Origin')),
					E('th', { 'class': 'th' }, _('Dir')),
					E('th', { 'class': 'th' }, _('GEM')),
					E('th', { 'class': 'th' }, _('Alloc-ID')),
					E('th', { 'class': 'th' }, _('Match VID')),
					E('th', { 'class': 'th' }, _('Action')),
					E('th', { 'class': 'th' }, _('Offloaded'))
				])
			];
			rules.forEach(function(r) {
				ruleRows.push(E('tr', { 'class': 'tr' }, [
					E('td', { 'class': 'td xpon-mono' }, hex(r.id, 8)),
					E('td', { 'class': 'td' }, txt(r.origin_name)),
					E('td', { 'class': 'td' }, txt(r.dir_name)),
					E('td', { 'class': 'td' }, txt(r.wire_id)),
					E('td', { 'class': 'td' }, txt(r.alloc_id)),
					E('td', { 'class': 'td' }, r.match_vid != null ? String(r.match_vid) : _('Any')),
					E('td', { 'class': 'td' }, txt(r.action_summary)),
					E('td', { 'class': 'td' }, yesno(r.offloaded))
				]));
			});
			if (ruleRows.length === 1)
				ruleRows.push(E('tr', { 'class': 'tr' }, [ E('td', { 'class': 'td', colspan: 8 }, _('No datapath offload rules installed.')) ]));

			dom.content(omciRuntimeBox, E('div', {}, [
				E('div', { 'class': 'xpon-toolbar' }, [
					E('h3', { 'style': 'margin:0' }, _('OMCI Runtime Engine')),
					E('div', { 'class': 'xpon-filters' }, [
						E('button', { 'type': 'button', 'class': 'btn', 'click': reloadOmci }, _('Refresh')),
						E('button', { 'type': 'button', 'class': 'btn cbi-button-action', 'click': showRawOmciModal }, _('Send Raw PDU')),
						E('button', {
							'type': 'button', 'class': 'btn cbi-button-negative',
							'click': function() {
								ui.showModal(_('Reset OMCI MIB'), [
									E('p', {}, _('Reset the live OMCI MIB to baseline? The OLT will re-provision services.')),
									E('div', { 'class': 'right' }, [
										E('button', { 'class': 'btn', 'click': ui.hideModal }, _('Cancel')),
										' ',
										E('button', {
											'class': 'btn cbi-button-negative important',
											'click': function() {
												ui.hideModal();
												return xpon.omciMibReset(-1, '').then(function() {
													ui.addNotification(null, E('p', {}, _('OMCI MIB reset completed.')));
													return reloadOmci();
												}).catch(function(e) { notifyErr(_('MIB reset'), e); });
											}
										}, _('Reset MIB'))
									])
								]);
							}
						}, _('Reset MIB'))
					])
				]),
				E('div', { 'class': 'xpon-stat-grid' }, [
					E('div', { 'class': 'xpon-box' }, [
						E('h4', {}, _('Channel & Interoperability')),
						kvTable([
							[ _('Control Owner'), txt(omci.owner_name) ],
							[ _('Channel Up / Operational'), '%s / %s'.format(yesno(omci.channel_up), yesno(omci.operational)) ],
							[ _('ONU-ID / OMCC GEM'), '%s / %s'.format(txt(omci.onu_id), txt(omci.omcc_gem_port)) ],
							[ _('Effective OLT Profile'), txt(omci.olt_profile_name) ],
							[ _('Active Quirks'), (omci.olt_quirk_names || []).join(', ') || _('None') ],
							[ _('OLT Vendor / Equip / Ver'), '%s / %s / %s'.format(txt(omci.olt_vendor_label || omci.olt_vendor), txt(omci.olt_equip_id), txt(omci.olt_version)) ]
						])
					]),
					E('div', { 'class': 'xpon-box' }, [
						E('h4', {}, _('MIB & Traffic Counters')),
						kvTable([
							[ _('MIB Sync / Objects'), '%s / %s'.format(txt(omci.mib_sync, '0'), txt(omci.mib_objects, '0')) ],
							[ _('RX Packets / Bytes'), '%s / %s'.format(txt(omci.rx_packets, '0'), txt(omci.rx_bytes, '0')) ],
							[ _('TX Packets / Bytes'), '%s / %s'.format(txt(omci.tx_packets, '0'), txt(omci.tx_bytes, '0')) ],
							[ _('RX Dropped / TX Errors'), '%s / %s'.format(txt(omci.rx_dropped, '0'), txt(omci.tx_errors, '0')) ],
							[ _('Responses / Duplicates'), '%s / %s'.format(txt(omci.responses, '0'), txt(omci.duplicates, '0')) ],
							[ _('Unsupported / Fake OK'), '%s / %s'.format(txt(omci.unsupported, '0'), txt(omci.fake_responses, '0')) ]
						])
					])
				]),
				E('div', { 'class': 'xpon-box', 'style': 'margin-bottom:14px' }, [
					E('h4', {}, _('T-CONTs')),
					E('table', { 'class': 'table' }, tcontRows)
				]),
				E('div', { 'class': 'xpon-box', 'style': 'margin-bottom:14px' }, [
					E('h4', {}, _('Offload Rules')),
					E('table', { 'class': 'table' }, ruleRows)
				])
			]));
		}

		function paintMib() {
			var cat = catFilter.value;
			var q = String(searchInput.value || '').trim().toLowerCase();
			var filtered = currentMib.filter(function(o) {
				if (cat !== 'all' && mibCategory(o.class_id) !== cat)
					return false;
				if (q) {
					var hay = [
						String(o.class_id),
						hex(o.entity_id, 4),
						String(o.name || ''),
						String(o.data || '')
					].join(' ').toLowerCase();
					if (hay.indexOf(q) < 0)
						return false;
				}
				return true;
			}).sort(function(a, b) {
				return (Number(a.class_id) - Number(b.class_id)) ||
				       (Number(a.entity_id) - Number(b.entity_id));
			});

			mibCountEl.textContent = _('%d of %d object(s)').format(filtered.length, currentMib.length);

			var rows = [
				E('tr', { 'class': 'tr table-titles' }, [
					E('th', { 'class': 'th' }, _('Class')),
					E('th', { 'class': 'th' }, _('Entity')),
					E('th', { 'class': 'th' }, _('Managed Entity')),
					E('th', { 'class': 'th' }, _('Mask')),
					E('th', { 'class': 'th' }, _('Attribute Data')),
					E('th', { 'class': 'th' }, _('Actions'))
				])
			];
			filtered.forEach(function(o) {
				rows.push(E('tr', { 'class': 'tr' }, [
					E('td', { 'class': 'td' }, String(o.class_id)),
					E('td', { 'class': 'td xpon-mono' }, hex(o.entity_id, 4)),
					E('td', { 'class': 'td' }, txt(o.name)),
					E('td', { 'class': 'td xpon-mono' }, hex(o.attr_mask || 0, 4)),
					E('td', { 'class': 'td xpon-mono' }, o.data || '-'),
					E('td', { 'class': 'td nowrap' }, [
						E('button', { 'type': 'button', 'class': 'btn cbi-button-action', 'click': function() { showMibEditor(o); } }, _('Edit')),
						' ',
						E('button', { 'type': 'button', 'class': 'btn cbi-button-negative', 'click': function() { showMibDelete(o); } }, _('Delete'))
					])
				]));
			});
			if (rows.length === 1)
				rows.push(E('tr', { 'class': 'tr' }, [ E('td', { 'class': 'td', colspan: 6 }, _('No MIB objects match the current filter.')) ]));

			dom.content(mibTableBox, E('table', { 'class': 'table' }, rows));
		}

		catFilter.addEventListener('change', paintMib);
		searchInput.addEventListener('input', paintMib);
		paintRuntime();
		paintMib();

		return {
			node: E('div', {}, [
				omciRuntimeBox,
				E('div', { 'class': 'xpon-box' }, [
					E('div', { 'class': 'xpon-toolbar' }, [
						E('h3', { 'style': 'margin:0' }, _('OMCI MIB Inspector')),
						E('div', { 'class': 'xpon-filters' }, [
							catFilter,
							searchInput,
							mibCountEl,
							E('button', { 'type': 'button', 'class': 'btn cbi-button-add', 'click': function() { showMibEditor(null); } }, _('Create MIB Object'))
						])
					]),
					mibTableBox
				])
			]),
			refresh: reloadOmci
		};
	},

	renderEponTab: function(initialOverview, eponFormNode) {
		var runtimeBox = E('div');
		var reportResult = E('div', { 'class': 'xpon-mono', 'style': 'margin-top:6px' });
		var currentOverview = initialOverview || {};

		function reloadEpon() {
			return xpon.overview(-1, '').then(function(ov) {
				currentOverview = ov || {};
				paint();
			}).catch(function() {});
		}

		function showRawOamModal() {
			var linkNode = E('input', { 'class': 'cbi-input-text', 'type': 'text', 'value': '1' });
			var frameNode = E('textarea', {
				'class': 'cbi-input-text xpon-mono', 'rows': 4, 'style': 'width:100%',
				'placeholder': _('Raw IEEE 802.3ah OAM frame in hex')
			});
			ui.showModal(_('Transmit Raw OAM Frame'), [
				fieldRow(_('Local Link ID'), linkNode),
				fieldRow(_('OAM Frame (hex)'), frameNode),
				E('div', { 'class': 'right' }, [
					E('button', { 'class': 'btn', 'click': ui.hideModal }, _('Cancel')),
					' ',
					E('button', {
						'class': 'btn cbi-button-action important',
						'click': function() {
							var lid = parseUint(linkNode.value, 0xffffffff);
							var raw = normalizeHex(frameNode.value, 1514);
							if (lid == null || !raw) {
								ui.addNotification(null, E('p', {}, _('Invalid link ID or hex frame.')), 'error');
								return;
							}
							return xpon.oamRawTx(-1, '', raw, lid).then(function() {
								ui.hideModal();
								ui.addNotification(null, E('p', {}, _('OAM frame transmitted.')));
							}).catch(function(e) { notifyErr(_('OAM TX'), e); });
						}
					}, _('Transmit'))
				])
			]);
		}

		function paint() {
			var dev = currentOverview.device || {};
			var oam = currentOverview.oam || {};
			var links = currentOverview.links || [];

			if (!dev.is_ieee) {
				dom.content(runtimeBox, E('div', { 'class': 'alert-message notice', 'style': 'margin-bottom:14px' },
					_('Current PON mode is %s (ITU-T). Switch PON mode to EPON or 10G-EPON in Configuration to activate EPON/OAM runtime links.').format(txt(dev.tech_label))));
				return;
			}

			var lrows = [
				E('tr', { 'class': 'tr table-titles' }, [
					E('th', { 'class': 'th' }, _('Link ID')),
					E('th', { 'class': 'th' }, _('Assigned LLID')),
					E('th', { 'class': 'th' }, _('MAC Address')),
					E('th', { 'class': 'th' }, _('MPCP State')),
					E('th', { 'class': 'th' }, _('Admin')),
					E('th', { 'class': 'th' }, _('RTT / Drift')),
					E('th', { 'class': 'th' }, _('Crypto')),
					E('th', { 'class': 'th' }, _('Action'))
				])
			];
			links.forEach(function(l) {
				lrows.push(E('tr', { 'class': 'tr' }, [
					E('td', { 'class': 'td' }, txt(l.id)),
					E('td', { 'class': 'td xpon-mono' }, l.link_state === 3 ? hex(l.wire_id, 4) : '-'),
					E('td', { 'class': 'td xpon-mono' }, txt(l.mac_addr)),
					E('td', { 'class': 'td' }, txt(l.link_state_name)),
					E('td', { 'class': 'td' }, l.enabled ? _('Enabled') : _('Disabled')),
					E('td', { 'class': 'td' }, '%s / %s'.format(txt(l.rtt_tq, '0'), txt(l.time_drift, '0'))),
					E('td', { 'class': 'td' }, txt(l.crypto_state_name, 'off')),
					E('td', { 'class': 'td' }, [
						E('button', {
							'type': 'button',
							'class': 'btn ' + (l.enabled ? 'cbi-button-negative' : 'cbi-button-positive'),
							'click': function() {
								return xpon.linkSet(-1, '', l.id, l.enabled ? 0 : 1).then(reloadEpon)
									.catch(function(e) { notifyErr(_('Link toggle'), e); });
							}
						}, l.enabled ? _('Disable') : _('Enable'))
					])
				]));
			});
			if (lrows.length === 1)
				lrows.push(E('tr', { 'class': 'tr' }, [ E('td', { 'class': 'td', colspan: 8 }, _('No EPON links reported.')) ]));

			dom.content(runtimeBox, E('div', { 'style': 'margin-bottom:14px' }, [
				E('div', { 'class': 'xpon-toolbar' }, [
					E('h3', { 'style': 'margin:0' }, _('EPON / OAM Runtime')),
					E('div', { 'class': 'xpon-filters' }, [
						E('button', { 'type': 'button', 'class': 'btn', 'click': reloadEpon }, _('Refresh')),
						E('button', { 'type': 'button', 'class': 'btn cbi-button-action', 'click': showRawOamModal }, _('Send Raw OAM'))
					])
				]),
				E('div', { 'class': 'xpon-box', 'style': 'margin-bottom:12px' }, [
					E('h4', {}, _('OAM Status')),
					kvTable([
						[ _('Control Owner'), txt(oam.owner_name) ],
						[ _('Active / Discovery State'), '%s / %s'.format(yesno(oam.active), txt(oam.oam_state_name)) ],
						[ _('Remote OUI / Extension'), '%s / %s'.format(txt(oam.remote_oui), txt(oam.ext_name, 'none')) ],
						[ _('OAM RX / TX / Dropped / Err'), '%s / %s / %s / %s'.format(
							txt(oam.rx_packets, '0'), txt(oam.tx_packets, '0'),
							txt(oam.rx_dropped, '0'), txt(oam.tx_errors, '0')) ]
					])
				]),
				E('div', { 'class': 'xpon-box' }, [
					E('h4', {}, _('Local Links (LLIDs)')),
					E('table', { 'class': 'table' }, lrows)
				])
			]));
		}

		var rLink = E('input', { 'class': 'cbi-input-text', 'type': 'number', 'value': '1', 'min': '1' });
		var rQueue = E('input', { 'class': 'cbi-input-text', 'type': 'number', 'value': '0', 'min': '0', 'max': '7' });
		var rSet = E('input', { 'class': 'cbi-input-text', 'type': 'number', 'value': '0', 'min': '0', 'max': '7' });
		var rSets = E('input', { 'class': 'cbi-input-text', 'type': 'number', 'value': '1', 'min': '1', 'max': '8' });
		var rThresh = E('input', { 'class': 'cbi-input-text', 'type': 'number', 'value': '0', 'min': '0' });

		var reportBox = E('div', { 'class': 'xpon-box', 'style': 'margin-top:14px' }, [
			E('h4', {}, _('MPCP REPORT Thresholds')),
			E('div', { 'class': 'xpon-report-grid' }, [
				E('div', {}, [ E('label', {}, _('Link ID')), rLink ]),
				E('div', {}, [ E('label', {}, _('Queue')), rQueue ]),
				E('div', {}, [ E('label', {}, _('Report Set')), rSet ]),
				E('div', {}, [ E('label', {}, _('Total Sets')), rSets ]),
				E('div', {}, [ E('label', {}, _('Threshold (TQ)')), rThresh ])
			]),
			E('div', { 'class': 'xpon-filters' }, [
				E('button', {
					'type': 'button', 'class': 'btn',
					'click': function() {
						var id = parseUint(rLink.value, 0xffffffff);
						var q = parseUint(rQueue.value, 255);
						var st = parseUint(rSet.value, 255);
						if (id == null || q == null || st == null) return;
						return xpon.reportGet(-1, '', id, q, st).then(function(rep) {
							rSets.value = String(rep.sets || 1);
							rThresh.value = String(rep.threshold_tq || 0);
							reportResult.textContent = _('Read Link %d Queue %d Set %d/%d -> threshold=%d TQ').format(
								rep.id, rep.queue, rep.set, rep.sets, rep.threshold_tq);
						}).catch(function(e) { notifyErr(_('REPORT get'), e); });
					}
				}, _('Query Threshold')),
				E('button', {
					'type': 'button', 'class': 'btn cbi-button-action',
					'click': function() {
						var id = parseUint(rLink.value, 0xffffffff);
						var q = parseUint(rQueue.value, 255);
						var st = parseUint(rSet.value, 255);
						var sts = parseUint(rSets.value, 255);
						var th = parseUint(rThresh.value, 0xffffffff);
						if (id == null || q == null || st == null || sts == null || th == null) return;
						return xpon.reportSet(-1, '', id, q, st, sts, th).then(function() {
							reportResult.textContent = _('Updated Link %d Queue %d Set %d/%d -> threshold=%d TQ').format(
								id, q, st, sts, th);
						}).catch(function(e) { notifyErr(_('REPORT set'), e); });
					}
				}, _('Apply Threshold'))
			]),
			reportResult
		]);

		paint();

		return {
			node: E('div', {}, [ runtimeBox, eponFormNode, reportBox ]),
			refresh: reloadEpon
		};
	},

	render: function(data) {
		injectStyle();
		var overview = data[1] || {};
		var cfgList = data[2] || {};
		var mibList = data[3] || [];

		this.configMap = this.buildConfigMap(overview);
		this.eponMap = this.buildEponMap(overview);

		var self = this;
		return Promise.all([
			this.configMap.render(),
			this.eponMap.render()
		]).then(function(rendered) {
			var configFormNode = rendered[0];
			var eponFormNode = rendered[1];
			var kernelCfgBox = E('div', { id: 'xpon-kernel-cfg' }, self.renderKernelConfigTable(cfgList));
			var omciPanel = self.renderOmciTab(overview, mibList);
			var eponPanel = self.renderEponTab(overview, eponFormNode);

			var tabGroup = E('div', {}, [
				E('div', { 'data-tab': 'config', 'data-tab-title': _('Configuration') }, [
					configFormNode,
					kernelCfgBox
				]),
				E('div', { 'data-tab': 'omci', 'data-tab-title': _('OMCI') }, [
					omciPanel.node
				]),
				E('div', { 'data-tab': 'epon', 'data-tab-title': _('EPON') }, [
					eponPanel.node
				])
			]);

			var viewNode = E('div', {}, [
				E('h2', {}, _('xPON')),
				E('p', {}, _('Manage xPON configuration, OMCI MIB & provisioning, and EPON links in one place.')),
				tabGroup
			]);

			ui.tabs.initTabGroup(tabGroup.childNodes);

			poll.add(function() {
				return xpon.configList(-1, '').then(function(nextCfg) {
					var node = document.getElementById('xpon-kernel-cfg');
					if (node && nextCfg)
						dom.content(node, self.renderKernelConfigTable(nextCfg));
				}).catch(function() {});
			}, POLL_INTERVAL * 2);

			return viewNode;
		});
	},

	handleSave: function(ev) {
		var p = Promise.resolve();
		if (this.configMap) p = p.then(L.bind(this.configMap.save, this.configMap));
		if (this.eponMap) p = p.then(L.bind(this.eponMap.save, this.eponMap));
		return p;
	},

	handleReset: function(ev) {
		var p = Promise.resolve();
		if (this.configMap) p.then(L.bind(this.configMap.reset, this.configMap));
		if (this.eponMap) p.then(L.bind(this.eponMap.reset, this.eponMap));
		return p;
	}
});
