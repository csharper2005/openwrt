'use strict';
'require view';
'require poll';
'require dom';
'require ui';
'require xpon.rpc as xpon';

var POLL_INTERVAL = 1;
var chartVisible = { rx: true, tx: true, temp: true };
var lastData = null;

/* Class B+ optical thresholds (dBm) */
var OPTICAL_LIMITS = {
	rx: {
		min: -35, max: -5,
		alarmLow: -30.0, warnLow: -28.0,
		warnHigh: -8.0, alarmHigh: -7.0,
		classMin: -27, classMax: -8,
		ticks: [ -35, -30, -25, -20, -15, -10, -5 ]
	},
	tx: {
		min: -2, max: 8,
		alarmLow: 0.0, warnLow: 0.5,
		warnHigh: 5.0, alarmHigh: 6.0,
		classMin: 0.5, classMax: 5.0,
		ticks: [ -2, 0, 2, 4, 6, 8 ]
	}
};

function txt(v, fb) {
	return (v == null || v === '') ? (fb != null ? fb : '-') : String(v);
}

function fmtNum(v, decimals, suffix) {
	if (v == null || !Number.isFinite(Number(v)))
		return '-';
	var s = Number(v).toFixed(decimals != null ? decimals : 2);
	return suffix ? s + ' ' + suffix : s;
}

function fmtTime(ts) {
	if (!ts)
		return '';
	var d = new Date(Number(ts) * 1000);
	return String(d.getHours()).padStart(2, '0') + ':' +
	       String(d.getMinutes()).padStart(2, '0') + ':' +
	       String(d.getSeconds()).padStart(2, '0');
}

function hex(v, w) {
	if (v == null)
		return '-';
	return '0x' + Number(v).toString(16).padStart(w || 4, '0');
}

function wavelengths(tech) {
	/* XGS-PON (4) / XG-PON (3) / NG-PON2 (6) use 1577nm DS / 1270nm US */
	if (tech === 3 || tech === 4 || tech === 6 || tech === 7 || tech === 8)
		return { rx: '1577nm (RX)', tx: '1270nm (TX)' };
	return { rx: '1490nm (RX)', tx: '1310nm (TX)' };
}

function injectStyle() {
	if (document.getElementById('xpon-status-style'))
		return;
	document.head.appendChild(E('style', { id: 'xpon-status-style' }, [
		'.xpon-header{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin:0 0 16px}',
		'.xpon-header-sub{margin:4px 0 0;opacity:.75;font-size:13px}',
		'.xpon-actions{display:flex;flex-wrap:wrap;gap:8px}',
		'.xpon-grid-3{display:grid;grid-template-columns:repeat(auto-fit,minmax(270px,1fr));gap:12px;margin:0 0 12px}',
		'.xpon-grid-4{display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:10px;margin:0 0 18px}',
		'.xpon-card{border:.4px solid var(--border-color-medium,#d4d4d4);padding:16px 16px;margin-top: 12px;background:var(--background-color-high,#fff);box-sizing:border-box}',
		'.xpon-card-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px}',
		'.xpon-card-title{font-size:13px;font-weight:600;opacity:.8}',
		'.xpon-kpi-label{font-size:12px;opacity:.72;margin-bottom:4px}',
		'.xpon-kpi-value{font-size:18px;font-weight:600;overflow-wrap:anywhere}',
		'.xpon-kpi-sub{font-size:12px;opacity:.68;margin-top:3px;overflow-wrap:anywhere}',
		'.xpon-big-val{font-size:28px;font-weight:700;line-height:1.15;letter-spacing:-0.02em}',
		'.xpon-big-unit{font-size:13px;font-weight:400;opacity:.7;margin-left:4px}',
		'.xpon-pill{display:inline-flex;align-items:center;gap:5px;padding:2px 9px;border-radius:999px;font-size:11px;line-height:1.35;font-weight:600;border:1px solid transparent;white-space:nowrap;text-transform:none}',
		'.xpon-pill-ok{background:rgba(34,197,94,.14);color:#22c55e;border-color:rgba(34,197,94,.35)}',
		'.xpon-pill-warn{background:rgba(245,158,11,.15);color:#f59e0b;border-color:rgba(245,158,11,.38)}',
		'.xpon-pill-err{background:rgba(239,68,68,.15);color:#ef4444;border-color:rgba(239,68,68,.38)}',
		'.xpon-pill-muted{background:var(--background-color-medium,rgba(128,128,128,.14));color:inherit;opacity:.88;border-color:var(--border-color-medium,#555)}',
		'.xpon-steps{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:6px;margin:10px 0 12px}',
		'.xpon-step{position:relative;overflow:hidden;text-align:center;padding:8px 4px;border-radius:5px;font-size:12px;line-height:1.2;font-weight:600;border:1px solid var(--border-color-medium,#666);background:var(--background-color-medium,rgba(128,128,128,.1));opacity:.65;transition:background .25s ease,border-color .25s ease,color .25s ease,opacity .25s ease}',
		'.xpon-step-passed{background:rgba(34,197,94,.14);border-color:rgba(34,197,94,.38);color:#22c55e;opacity:.92}',
		'.xpon-step-active{background:#16a34a;border-color:#15803d;color:#fff;opacity:1;animation:xpon-pulse-ok 2.6s ease-in-out infinite}',
		'.xpon-step-warn{background:#d97706;border-color:#b45309;color:#fff;opacity:1;animation:xpon-pulse-warn 1.5s ease-in-out infinite}',
		'.xpon-step-warn::after{content:"";position:absolute;inset:0;background:linear-gradient(110deg,transparent 25%,rgba(255,255,255,.28) 50%,transparent 75%);transform:translateX(-100%);animation:xpon-shimmer 1.8s ease-in-out infinite}',
		'.xpon-step-err{background:#dc2626;border-color:#b91c1c;color:#fff;opacity:1;animation:xpon-pulse-err 1.8s ease-in-out infinite}',
		'.xpon-live-dot{width:6px;height:6px;border-radius:50%;background:currentColor;display:inline-block;animation:xpon-dot-blink 2s ease-in-out infinite}',
		'@keyframes xpon-pulse-ok{0%,100%{box-shadow:0 0 0 2px rgba(34,197,94,.28)}50%{box-shadow:0 0 0 5px rgba(34,197,94,.08)}}',
		'@keyframes xpon-pulse-warn{0%,100%{box-shadow:0 0 0 2px rgba(245,158,11,.34)}50%{box-shadow:0 0 0 5px rgba(245,158,11,.1)}}',
		'@keyframes xpon-pulse-err{0%,100%{box-shadow:0 0 0 2px rgba(239,68,68,.34)}50%{box-shadow:0 0 0 5px rgba(239,68,68,.1)}}',
		'@keyframes xpon-shimmer{0%{transform:translateX(-100%)}100%{transform:translateX(100%)}}',
		'@keyframes xpon-dot-blink{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.4;transform:scale(.82)}}',
		'@media (prefers-reduced-motion:reduce){.xpon-step-active,.xpon-step-warn,.xpon-step-warn::after,.xpon-step-err,.xpon-live-dot{animation:none!important}}',
		'.xpon-gauge-wrap{margin:12px 0 8px}',
		'.xpon-gauge-track{position:relative;height:8px;border-radius:999px;background:var(--background-color-medium,rgba(128,128,128,.24));overflow:visible}',
		'.xpon-gauge-safe{position:absolute;top:0;bottom:0;border-radius:999px;background:rgba(34,197,94,.45)}',
		'.xpon-gauge-tick{position:absolute;top:-3px;width:2px;height:14px;border-radius:1px}',
		'.xpon-gauge-tick-alarm{background:#ef4444}',
		'.xpon-gauge-tick-warn{background:#f59e0b}',
		'.xpon-gauge-needle{position:absolute;top:-5px;width:3px;height:18px;border-radius:2px;background:var(--text-color-high,#fff);transform:translateX(-50%);box-shadow:0 0 0 1px var(--background-color-high,#111);transition:left .35s ease}',
		'.xpon-gauge-axis{display:flex;justify-content:space-between;font-size:11px;line-height:1.2;opacity:.7;margin-top:6px;font-family:monospace}',
		'.xpon-meta-lines{font-size:12px;opacity:.78;line-height:1.5;margin-top:8px}',
		'.xpon-bob-strip{display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px;margin-top:10px;padding-top:9px;border-top:1px solid var(--border-color-low,rgba(128,128,128,.22));font-size:12px;line-height:1.4}',
		'.xpon-chart-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px}',
		'.xpon-legend{display:flex;flex-wrap:wrap;gap:8px}',
		'.xpon-legend-btn{display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:4px;font-size:12px;line-height:1.3;cursor:pointer;user-select:none;border:1px solid var(--border-color-medium,#555);background:var(--background-color-medium,rgba(128,128,128,.1));color:inherit}',
		'.xpon-legend-btn:hover{border-color:var(--primary-color-high,#3b82f6)}',
		'.xpon-legend-btn.off{opacity:.42}',
		'.xpon-dot{width:9px;height:9px;border-radius:50%;display:inline-block;flex-shrink:0}',
		'.xpon-chart-box{position:relative;width:100%}',
		'.xpon-chart-svg{width:100%;height:auto;max-height:280px;display:block}',
		'.xpon-chart-tip{font-size:12px;opacity:.82;margin-top:6px;min-height:18px;font-family:monospace}',
		'.xpon-vlan-list{display:flex;flex-direction:column;gap:8px;margin:10px 0 16px}',
		'.xpon-vlan-item{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding:11px 14px;border:1px solid var(--border-color-medium,#555);border-radius:6px;background:var(--background-color-medium,rgba(128,128,128,.08));cursor:pointer;transition:border-color .15s,background .15s;box-sizing:border-box;width:100%;color:inherit}',
		'.xpon-vlan-item:hover{border-color:var(--primary-color-high,#3b82f6);background:rgba(59,130,246,.08)}',
		'.xpon-vlan-main{display:flex;flex-wrap:wrap;align-items:center;gap:10px}',
		'.xpon-vlan-id{font-weight:700;font-size:14px;line-height:1.3;min-width:96px}',
		'.xpon-vlan-meta{font-size:12px;line-height:1.35;opacity:.8}',
		'.xpon-vlan-right{display:flex;align-items:center;gap:10px;font-size:12px;line-height:1.3}',
		'.xpon-vlan-chip{display:inline-block;padding:2px 8px;margin:1px 4px 1px 0;border-radius:4px;font-size:11px;line-height:1.3;font-weight:600;border:1px solid var(--border-color-medium,#666);background:var(--background-color-medium,rgba(128,128,128,.12));cursor:pointer;color:inherit}',
		'.xpon-vlan-chip:hover{border-color:var(--primary-color-high,#3b82f6)}',
		'.xpon-modal-section{margin-top:14px}',
		'.xpon-modal-section h4{margin:0 0 6px;font-size:13px;font-weight:600}',
		'.xpon-diag-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px}'
	].join('')));
}

function opticalStatus(val, limits) {
	if (val == null || !Number.isFinite(val))
		return { cls: 'xpon-pill-muted', label: _('No signal') };
	if (val <= limits.alarmLow || val >= limits.alarmHigh)
		return { cls: 'xpon-pill-err', label: _('Alarm') };
	if (val < limits.warnLow || val > limits.warnHigh)
		return { cls: 'xpon-pill-warn', label: _('Warning') };
	return { cls: 'xpon-pill-ok', label: _('In range') };
}

function pct(val, min, max) {
	var p = ((val - min) / (max - min)) * 100;
	return Math.max(0, Math.min(100, p));
}

function renderActivationCard(data) {
	var dev = data.device || {};
	var st = data.state || {};
	var hw = data.hw || {};
	var ploam = data.ploam || {};
	var omci = data.omci || {};
	var isIeee = !!dev.is_ieee;

	var steps, desc;
	if (!isIeee) {
		var pstate = ploam.state || 1;
		var labels = [ 'O1', 'O2', 'O3', 'O4', 'O5' ];
		steps = labels.map(function(lbl, idx) {
			var num = idx + 1;
			var cls = 'xpon-step';
			if (pstate === 7) {
				if (num === 1) cls += ' xpon-step-err';
			} else if (pstate === 6) {
				if (num < 5) cls += ' xpon-step-passed';
				else cls += ' xpon-step-warn';
			} else if (num < pstate) {
				cls += ' xpon-step-passed';
			} else if (num === pstate) {
				cls += (pstate === 5 ? ' xpon-step-active' : ' xpon-step-warn');
			}
			return E('div', { 'class': cls }, lbl);
		});

		var onuId = ploam.onu_id != null ? ploam.onu_id : hw.onu_id;
		if (st.los)
			desc = _('Loss of optical signal (LOS). Waiting for OLT downstream light.');
		else if (pstate === 7)
			desc = _('Emergency stop (O7): OLT disabled this ONU.');
		else if (pstate === 6)
			desc = _('POPUP (O6): recovering optical link from temporary interruption.');
		else if (pstate === 5 && st.carrier)
			desc = _('Registered as ONU %s and provisioned: the line carries traffic.').format(txt(onuId));
		else if (pstate === 5)
			desc = _('Registered as ONU %s (O5); waiting for OMCI service provisioning.').format(txt(onuId));
		else
			desc = _('Activating with OLT (PLOAM state O%d, readiness: %s).').format(pstate, txt(st.hw_readiness_name));
	} else {
		var reg = st.registration || 0;
		var elabels = [ _('Down'), _('Discovery'), _('Registering'), _('Operational') ];
		var activeIdx = reg >= 4 ? 3 : (reg === 3 || reg === 2 ? 2 : (reg === 1 ? 1 : 0));
		steps = elabels.map(function(lbl, idx) {
			var cls = 'xpon-step';
			if (idx < activeIdx) cls += ' xpon-step-passed';
			else if (idx === activeIdx) cls += (activeIdx === 3 ? ' xpon-step-active' : (activeIdx === 0 ? ' xpon-step-err' : ' xpon-step-warn'));
			return E('div', { 'class': cls }, lbl);
		});
		desc = st.carrier
			? _('EPON link registered and carrying traffic.')
			: _('EPON registration state: %s (readiness: %s).').format(txt(st.registration_name), txt(st.hw_readiness_name));
	}

	var carrierPill = st.carrier
		? E('span', { 'class': 'xpon-pill xpon-pill-ok' }, [ E('span', { 'class': 'xpon-live-dot' }), _('Carrier UP') ])
		: E('span', { 'class': 'xpon-pill xpon-pill-warn' }, [ E('span', { 'class': 'xpon-live-dot' }), _('Carrier DOWN') ]);

	var extra = [
		st.los ? E('span', { 'class': 'xpon-pill xpon-pill-err' }, _('LOS')) :
			E('span', { 'class': 'xpon-pill xpon-pill-ok' }, _('Signal OK')),
		' ',
		E('span', { 'class': 'xpon-pill xpon-pill-muted' }, _('Readiness: %s').format(txt(st.hw_readiness_name)))
	];
	if (!isIeee && hw.superframe != null) {
		extra.push(' ');
		extra.push(E('span', { 'class': 'xpon-pill xpon-pill-muted' }, _('SF: %s').format(String(hw.superframe))));
	}
	if (!isIeee && (ploam.eqd || hw.eqd)) {
		extra.push(' ');
		extra.push(E('span', { 'class': 'xpon-pill xpon-pill-muted' }, _('EqD: %s').format(String(ploam.eqd || hw.eqd))));
	}

	return E('div', { 'class': 'xpon-card' }, [
		E('div', { 'class': 'xpon-card-head' }, [
			E('span', { 'class': 'xpon-card-title' }, _('Activation')),
			carrierPill
		]),
		E('div', { 'class': 'xpon-steps' }, steps),
		E('div', { 'class': 'xpon-meta-lines' }, desc),
		E('div', { 'class': 'xpon-bob-strip' }, extra)
	]);
}

function renderOpticalCard(title, dbm, limits, extraStrip) {
	var st = opticalStatus(dbm, limits);
	var safeLeft = pct(limits.warnLow, limits.min, limits.max);
	var safeWidth = pct(limits.warnHigh, limits.min, limits.max) - safeLeft;

	var trackChildren = [
		E('div', { 'class': 'xpon-gauge-safe', 'style': 'left:' + safeLeft + '%;width:' + safeWidth + '%' }),
		E('div', { 'class': 'xpon-gauge-tick xpon-gauge-tick-alarm', 'style': 'left:' + pct(limits.alarmLow, limits.min, limits.max) + '%' }),
		E('div', { 'class': 'xpon-gauge-tick xpon-gauge-tick-alarm', 'style': 'left:' + pct(limits.alarmHigh, limits.min, limits.max) + '%' })
	];
	if (dbm != null && Number.isFinite(dbm)) {
		trackChildren.push(E('div', {
			'class': 'xpon-gauge-needle',
			'style': 'left:' + pct(dbm, limits.min, limits.max) + '%'
		}));
	}

	var marginLine;
	if (dbm != null && Number.isFinite(dbm)) {
		var aboveLow = (dbm - limits.warnLow).toFixed(1);
		var belowHigh = (limits.warnHigh - dbm).toFixed(1);
		marginLine = _('%s dB above low warning · %s dB below high warning').format(aboveLow, belowHigh);
	} else {
		marginLine = _('Optical reading unavailable or laser off.');
	}

	var nodes = [
		E('div', { 'class': 'xpon-card-head' }, [
			E('span', { 'class': 'xpon-card-title' }, title),
			E('span', { 'class': 'xpon-pill ' + st.cls }, '● ' + st.label)
		]),
		E('div', {}, [
			E('span', { 'class': 'xpon-big-val' }, dbm != null ? Number(dbm).toFixed(2) : '--'),
			E('span', { 'class': 'xpon-big-unit' }, 'dBm')
		]),
		E('div', { 'class': 'xpon-gauge-wrap' }, [
			E('div', { 'class': 'xpon-gauge-track' }, trackChildren),
			E('div', { 'class': 'xpon-gauge-axis' }, limits.ticks.map(function(t) {
				return E('span', {}, String(t));
			}))
		]),
		E('div', { 'class': 'xpon-meta-lines' }, [
			E('div', {}, marginLine),
			E('div', {}, _('Warning: %s to %s dBm · Alarm: %s / %s dBm').format(
				limits.warnLow.toFixed(1), limits.warnHigh.toFixed(1),
				limits.alarmLow.toFixed(1), limits.alarmHigh.toFixed(1))),
			E('div', {}, _('Class B+ window: %s to %s dBm').format(limits.classMin, limits.classMax))
		])
	];

	if (extraStrip)
		nodes.push(E('div', { 'class': 'xpon-bob-strip' }, extraStrip));

	return E('div', { 'class': 'xpon-card' }, nodes);
}

function renderKpiRow(data) {
	var dev = data.device || {};
	var omci = data.omci || {};
	var oam = data.oam || {};
	var crypto = data.crypto || {};
	var telem = data.telemetry || {};
	var isIeee = !!dev.is_ieee;

	var agentVal, agentSub;
	if (!isIeee) {
		agentVal = omci.operational ? _('Operational') : (omci.channel_up ? _('Channel Up') : _('Down'));
		agentSub = _('Profile: %s · Sync: %s').format(txt(omci.olt_profile_name), txt(omci.mib_sync, '0'));
	} else {
		agentVal = oam.active ? _('Operational') : _('Idle');
		agentSub = _('State: %s · Ext: %s').format(txt(oam.oam_state_name), txt(oam.ext_name, 'none'));
	}

	var oltVal = !isIeee
		? (omci.olt_vendor_label || _('Not reported'))
		: (oam.remote_oui && oam.remote_oui !== '00:00:00' ? oam.remote_oui : _('Not reported'));
	var oltSub = !isIeee
		? (omci.olt_equip_id ? _('Equip: %s').format(omci.olt_equip_id) :
			(omci.olt_version ? _('Version: %s').format(omci.olt_version) :
				(omci.olt_vendor ? _('OLT-G detected · Profile: %s').format(txt(omci.olt_profile_name)) : _('Waiting for OLT-G'))))
		: _('OAM owner: %s').format(txt(oam.owner_name));

	var objLabel = !isIeee ? _('MIB objects') : _('EPON links');
	var objVal = !isIeee ? txt(omci.mib_objects, '0') : String((data.links || []).length);
	var objSub = _('%d offload rule(s) · %d VLAN(s)').format((data.rules || []).length, (data.vlans || []).length);

	var encState = crypto.state_name || 'off';
	var encLabel = encState === 'active'
		? _('AES Active')
		: (encState === 'pending' ? _('Key Pending') : _('Unencrypted'));
	var alarmFlags = [];
	if (telem.tx_fault) alarmFlags.push(_('TX Fault'));
	if (telem.rogue_onu) alarmFlags.push(_('Rogue ONU'));
	if (telem.alarms) alarmFlags.push(hex(telem.alarms, 4));
	var alarmSub = alarmFlags.length
		? _('Alarms: %s').format(alarmFlags.join(', '))
		: _('Alarms: None · Key #%s').format(txt(crypto.key_index, '0'));

	var cards = [
		[ !isIeee ? _('OMCI agent') : _('OAM agent'), agentVal, agentSub ],
		[ _('OLT vendor'), oltVal, oltSub ],
		[ objLabel, objVal, objSub ],
		[ _('Encryption & alarms'), encLabel, alarmSub ]
	];

	return E('div', { 'class': 'xpon-grid-4' }, cards.map(function(c) {
		return E('div', { 'class': 'xpon-card' }, [
			E('div', { 'class': 'xpon-kpi-label' }, c[0]),
			E('div', { 'class': 'xpon-kpi-value' }, c[1]),
			E('div', { 'class': 'xpon-kpi-sub' }, c[2])
		]);
	}));
}

function svgEl(tag, attrs, children) {
	var el = document.createElementNS('http://www.w3.org/2000/svg', tag);
	if (attrs) {
		Object.keys(attrs).forEach(function(k) {
			el.setAttribute(k, String(attrs[k]));
		});
	}
	(children || []).forEach(function(c) {
		if (c != null)
			el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
	});
	return el;
}

function validSeriesVal(p, key) {
	if (p[key] == null || !Number.isFinite(Number(p[key])))
		return null;
	var v = Number(p[key]);
	/* Exclude laser-off / no-signal noise-floor outliers from chart scaling */
	if (key === 'tx_dbm' && v < -10)
		return null;
	if (key === 'rx_dbm' && v < -38)
		return null;
	return v;
}

function seriesStats(pts, key) {
	var vals = [];
	pts.forEach(function(p) {
		var v = validSeriesVal(p, key);
		if (v != null)
			vals.push(v);
	});
	if (!vals.length)
		return null;
	return {
		cur: vals[vals.length - 1],
		min: Math.min.apply(null, vals),
		max: Math.max.apply(null, vals)
	};
}

function renderTelemetryChart(data) {
	var hist = (data.telemetry_history || []).slice();
	var tipNode = E('div', { 'class': 'xpon-chart-tip' },
		hist.length ? _('Hover chart points to inspect timestamped RX/TX optical power and BoB temperature.') :
			_('Collecting optical and BoB temperature samples every 10 seconds...'));

	var rxS = seriesStats(hist, 'rx_dbm');
	var txS = seriesStats(hist, 'tx_dbm');
	var tpS = seriesStats(hist, 'temp_c');

	function legendBtn(key, color, label, stats, unit) {
		return E('span', {
			'role': 'button',
			'tabindex': '0',
			'class': 'xpon-legend-btn' + (chartVisible[key] ? '' : ' off'),
			'click': function() {
				chartVisible[key] = !chartVisible[key];
				if (lastData)
					updateView(lastData);
			}
		}, [
			E('span', { 'class': 'xpon-dot', 'style': 'background:' + color }),
			E('span', {}, label + (stats ? ': ' + stats.cur.toFixed(2) + ' ' + unit +
				' (' + stats.min.toFixed(1) + '..' + stats.max.toFixed(1) + ')' : ': -'))
		]);
	}

	var W = 900, H = 240;
	var padL = 64, padR = 58, padT = 18, padB = 30;
	var plotW = W - padL - padR;
	var plotH = H - padT - padB;

	/* Left Y-axis for dBm */
	var dbmVals = [];
	hist.forEach(function(p) {
		var rv = chartVisible.rx ? validSeriesVal(p, 'rx_dbm') : null;
		var tv = chartVisible.tx ? validSeriesVal(p, 'tx_dbm') : null;
		if (rv != null) dbmVals.push(rv);
		if (tv != null) dbmVals.push(tv);
	});
	var dbmMin = dbmVals.length ? Math.floor(Math.min.apply(null, dbmVals) - 2) : -30;
	var dbmMax = dbmVals.length ? Math.ceil(Math.max.apply(null, dbmVals) + 2) : 6;
	if (dbmMax - dbmMin < 6) {
		dbmMin -= 3;
		dbmMax += 3;
	}

	/* Right Y-axis for BoB Temperature (°C) */
	var tVals = [];
	hist.forEach(function(p) {
		var cv = chartVisible.temp ? validSeriesVal(p, 'temp_c') : null;
		if (cv != null) tVals.push(cv);
	});
	var tMin = tVals.length ? Math.floor(Math.min.apply(null, tVals) - 3) : 20;
	var tMax = tVals.length ? Math.ceil(Math.max.apply(null, tVals) + 3) : 70;
	if (tMax - tMin < 8) {
		tMin -= 4;
		tMax += 4;
	}

	function xAt(i) {
		if (hist.length <= 1)
			return padL + plotW / 2;
		return padL + (i / (hist.length - 1)) * plotW;
	}
	function yDbm(v) {
		return padT + plotH - ((v - dbmMin) / (dbmMax - dbmMin)) * plotH;
	}
	function yTemp(v) {
		return padT + plotH - ((v - tMin) / (tMax - tMin)) * plotH;
	}

	var svg = svgEl('svg', {
		'class': 'xpon-chart-svg',
		'viewBox': '0 0 ' + W + ' ' + H,
		'preserveAspectRatio': 'xMidYMid meet'
	});

	/* Horizontal grid lines + left (dBm) & right (°C) ticks */
	var gridSteps = 4;
	for (var g = 0; g <= gridSteps; g++) {
		var gy = padT + (g / gridSteps) * plotH;
		svg.appendChild(svgEl('line', {
			x1: padL, y1: gy, x2: W - padR, y2: gy,
			stroke: 'currentColor', 'stroke-opacity': '0.16', 'stroke-dasharray': '3,3'
		}));
		var dVal = dbmMax - (g / gridSteps) * (dbmMax - dbmMin);
		svg.appendChild(svgEl('text', {
			x: padL - 8, y: gy + 4, 'text-anchor': 'end',
			fill: 'currentColor', 'fill-opacity': '0.72', 'font-size': '11',
			'font-family': 'monospace'
		}, [ dVal.toFixed(0) + ' dBm' ]));

		var cVal = tMax - (g / gridSteps) * (tMax - tMin);
		svg.appendChild(svgEl('text', {
			x: W - padR + 8, y: gy + 4, 'text-anchor': 'start',
			fill: '#f59e0b', 'fill-opacity': '0.9', 'font-size': '11',
			'font-family': 'monospace'
		}, [ cVal.toFixed(0) + ' °C' ]));
	}

	/* X-axis time ticks */
	if (hist.length > 0) {
		var xTicks = Math.min(5, hist.length);
		for (var xi = 0; xi < xTicks; xi++) {
			var idx = xTicks === 1 ? 0 : Math.round((xi / (xTicks - 1)) * (hist.length - 1));
			var xx = xAt(idx);
			svg.appendChild(svgEl('text', {
				x: xx, y: H - 6, 'text-anchor': 'middle',
				fill: 'currentColor', 'fill-opacity': '0.68', 'font-size': '11',
				'font-family': 'monospace'
			}, [ fmtTime(hist[idx].ts) ]));
		}
	}

	function drawLine(visKey, dataKey, yFn, color) {
		if (!chartVisible[visKey])
			return;
		var d = '';
		var pts = [];
		var segOpen = false;
		hist.forEach(function(p, idx) {
			var v = validSeriesVal(p, dataKey);
			if (v == null) {
				segOpen = false;
				return;
			}
			var px = xAt(idx), py = yFn(v);
			pts.push([ px, py ]);
			d += (segOpen ? ' L' : ' M') + px.toFixed(1) + ',' + py.toFixed(1);
			segOpen = true;
		});
		if (!pts.length)
			return;
		if (pts.length > 1) {
			svg.appendChild(svgEl('path', {
				d: d.trim(), fill: 'none', stroke: color, 'stroke-width': '2.2', 'stroke-linejoin': 'round'
			}));
		}
		var lastPt = pts[pts.length - 1];
		svg.appendChild(svgEl('circle', {
			cx: lastPt[0].toFixed(1), cy: lastPt[1].toFixed(1), r: '4', fill: color
		}));
	}

	drawLine('rx', 'rx_dbm', yDbm, '#22c55e');
	drawLine('tx', 'tx_dbm', yDbm, '#3b82f6');
	drawLine('temp', 'temp_c', yTemp, '#f59e0b');

	/* Hover crosshair & hit overlay */
	var hoverLine = svgEl('line', {
		x1: 0, y1: padT, x2: 0, y2: padT + plotH,
		stroke: 'currentColor', 'stroke-opacity': '0', 'stroke-width': '1'
	});
	svg.appendChild(hoverLine);

	var hitRect = svgEl('rect', {
		x: padL, y: padT, width: plotW, height: plotH,
		fill: 'transparent', style: 'cursor:crosshair'
	});
	hitRect.addEventListener('mousemove', function(ev) {
		if (!hist.length)
			return;
		var rect = hitRect.getBoundingClientRect();
		var ratio = rect.width > 0 ? Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width)) : 0;
		var idx = hist.length === 1 ? 0 : Math.round(ratio * (hist.length - 1));
		var p = hist[idx];
		var xx = xAt(idx);
		hoverLine.setAttribute('x1', xx.toFixed(1));
		hoverLine.setAttribute('x2', xx.toFixed(1));
		hoverLine.setAttribute('stroke-opacity', '0.45');
		tipNode.textContent = '%s  |  RX: %s dBm  |  TX: %s dBm  |  BoB Temp: %s °C'.format(
			fmtTime(p.ts),
			p.rx_dbm != null ? Number(p.rx_dbm).toFixed(2) : '-',
			p.tx_dbm != null ? Number(p.tx_dbm).toFixed(2) : '-',
			p.temp_c != null ? Number(p.temp_c).toFixed(2) : '-'
		);
	});
	hitRect.addEventListener('mouseleave', function() {
		hoverLine.setAttribute('stroke-opacity', '0');
	});
	svg.appendChild(hitRect);

	return E('div', { 'class': 'cbi-section xpon-card' }, [
		E('div', { 'class': 'xpon-chart-head' }, [
			E('h3', { 'style': 'margin:0' }, _('Optical & BoB Telemetry History')),
			E('div', { 'class': 'xpon-legend' }, [
				legendBtn('rx', '#22c55e', _('RX Power'), rxS, 'dBm'),
				legendBtn('tx', '#3b82f6', _('TX Power'), txS, 'dBm'),
				legendBtn('temp', '#f59e0b', _('BoB Temp'), tpS, '°C')
			])
		]),
		E('div', { 'class': 'xpon-chart-box' }, [ svg ]),
		tipNode
	]);
}

function showVlanModal(vlan) {
	var title = vlan.untagged ? _('Untagged / Transparent Service') : _('VLAN %d Details').format(vlan.vid);

	var summaryRows = [
		[ _('VLAN ID'), vlan.untagged ? _('Untagged / Pass-through') : String(vlan.vid) ],
		[ _('Alloc-ID (T-CONT)'), (vlan.alloc_ids || []).length ? vlan.alloc_ids.join(', ') : '-' ],
		[ _('GEM Ports'), (vlan.gem_ids || []).length ? vlan.gem_ids.join(', ') : '-' ],
		[ _('802.1p Mapper / Priorities'), (vlan.mappers || []).length ? vlan.mappers.join(', ') : '-' ],
		[ _('UNI Binding'), (vlan.unis || []).length ? vlan.unis.join(', ') : '-' ],
		[ _('VLAN Translation'), (vlan.rewrite_vids || []).length ? '→ VLAN ' + vlan.rewrite_vids.join(', ') : _('None (pass-through)') ],
		[ _('Hardware Offload'), vlan.offloaded ? _('Active') : _('Software / Pending') ],
		[ _('Provisioning Source'), (vlan.sources || []).length ? vlan.sources.join(' · ') : '-' ]
	];

	var gemRows = [
		E('tr', { 'class': 'tr table-titles' }, [
			E('th', { 'class': 'th' }, _('GEM Port')),
			E('th', { 'class': 'th' }, _('Direction')),
			E('th', { 'class': 'th' }, _('Alloc-ID')),
			E('th', { 'class': 'th' }, _('Crypto')),
			E('th', { 'class': 'th' }, _('HW Active')),
			E('th', { 'class': 'th' }, _('RX / TX Pkts'))
		])
	];
	(vlan.gems || []).forEach(function(g) {
		gemRows.push(E('tr', { 'class': 'tr' }, [
			E('td', { 'class': 'td' }, txt(g.gem_port_id)),
			E('td', { 'class': 'td' }, txt(g.direction_name)),
			E('td', { 'class': 'td' }, txt(g.alloc_id)),
			E('td', { 'class': 'td' }, txt(g.crypto_state_name)),
			E('td', { 'class': 'td' }, g.hw_active ? _('Yes') : _('No')),
			E('td', { 'class': 'td' }, '%s / %s'.format(txt(g.rx_packets, '0'), txt(g.tx_packets, '0')))
		]));
	});
	if (gemRows.length === 1)
		gemRows.push(E('tr', { 'class': 'tr' }, [ E('td', { 'class': 'td', colspan: 6 }, _('No GEM ports associated.')) ]));

	var ruleRows = [
		E('tr', { 'class': 'tr table-titles' }, [
			E('th', { 'class': 'th' }, _('Rule ID')),
			E('th', { 'class': 'th' }, _('Origin')),
			E('th', { 'class': 'th' }, _('Dir')),
			E('th', { 'class': 'th' }, _('GEM')),
			E('th', { 'class': 'th' }, _('Action')),
			E('th', { 'class': 'th' }, _('Offloaded'))
		])
	];
	(vlan.rules || []).forEach(function(r) {
		ruleRows.push(E('tr', { 'class': 'tr' }, [
			E('td', { 'class': 'td' }, hex(r.id, 8)),
			E('td', { 'class': 'td' }, txt(r.origin_name)),
			E('td', { 'class': 'td' }, txt(r.dir_name)),
			E('td', { 'class': 'td' }, txt(r.wire_id)),
			E('td', { 'class': 'td' }, txt(r.action_summary)),
			E('td', { 'class': 'td' }, r.offloaded ? _('Yes') : _('No'))
		]));
	});
	if (ruleRows.length === 1)
		ruleRows.push(E('tr', { 'class': 'tr' }, [ E('td', { 'class': 'td', colspan: 6 }, _('No kernel offload rules recorded for this VLAN.')) ]));

	ui.showModal(title, [
		E('table', { 'class': 'table' }, summaryRows.map(function(row) {
			return E('tr', { 'class': 'tr' }, [
				E('td', { 'class': 'td left', 'width': '36%', 'style': 'font-weight:600' }, row[0]),
				E('td', { 'class': 'td left' }, row[1])
			]);
		})),
		E('div', { 'class': 'xpon-modal-section' }, [
			E('h4', {}, _('Associated GEM Ports')),
			E('table', { 'class': 'table' }, gemRows)
		]),
		E('div', { 'class': 'xpon-modal-section' }, [
			E('h4', {}, _('Kernel Datapath Rules')),
			E('table', { 'class': 'table' }, ruleRows)
		]),
		E('div', { 'class': 'right', 'style': 'margin-top:14px' }, [
			E('button', { 'class': 'btn cbi-button-neutral', 'click': ui.hideModal }, _('Close'))
		])
	]);
}

function renderProvisioningSection(data) {
	var dev = data.device || {};
	var isIeee = !!dev.is_ieee;
	var tconts = data.tconts || [];
	var gems = data.gems || [];
	var vlans = data.vlans || [];
	var links = data.links || [];

	var vlanById = {};
	vlans.forEach(function(v) {
		vlanById[v.untagged ? 'untagged' : String(v.vid)] = v;
	});

	/* Natural summary sentence */
	var summaryText;
	if (!isIeee) {
		var allocIds = tconts.map(function(t) { return t.alloc_id; }).filter(function(a) { return a != null; });
		var gemIds = gems.map(function(g) { return g.gem_port_id; });
		var taggedVids = vlans.filter(function(v) { return !v.untagged; }).map(function(v) { return v.vid; });
		if (!allocIds.length && !gemIds.length && !vlans.length) {
			summaryText = _('No OLT services provisioned yet. Waiting for OMCI configuration.');
		} else {
			summaryText = _('The OLT grants upstream bandwidth on Alloc-ID %s and carries services on GEM port %s.').format(
				allocIds.length ? allocIds.join(', ') : '-',
				gemIds.length ? gemIds.join(', ') : '-'
			);
			if (taggedVids.length)
				summaryText += ' ' + _('Provisioned VLANs: %s.').format(taggedVids.join(', '));
		}
	} else {
		summaryText = _('%d EPON link(s) reported by the kernel MAC.').format(links.length);
	}

	/* Clickable VLAN list (tap/click -> modal) */
	var vlanListEl;
	if (vlans.length) {
		vlanListEl = E('div', { 'class': 'xpon-vlan-list' }, vlans.map(function(v) {
			var gemSummary = (v.gem_ids || []).length ? _('GEM %s').format(v.gem_ids.join(', ')) : _('No GEM');
			var allocSummary = (v.alloc_ids || []).length ? _('Alloc-ID %s').format(v.alloc_ids.join(', ')) : '';
			var srcSummary = (v.sources || []).length ? v.sources[0] : '';
			var metaParts = [ gemSummary ];
			if (allocSummary) metaParts.push(allocSummary);
			if (srcSummary) metaParts.push(srcSummary);

			return E('div', {
				'role': 'button',
				'tabindex': '0',
				'class': 'xpon-vlan-item',
				'click': function() { showVlanModal(v); },
				'keydown': function(ev) {
					if (ev.key === 'Enter' || ev.key === ' ') {
						ev.preventDefault();
						showVlanModal(v);
					}
				}
			}, [
				E('div', { 'class': 'xpon-vlan-main' }, [
					E('span', { 'class': 'xpon-vlan-id' }, v.label),
					E('span', { 'class': 'xpon-vlan-meta' }, metaParts.join(' · '))
				]),
				E('div', { 'class': 'xpon-vlan-right' }, [
					v.offloaded
						? E('span', { 'class': 'xpon-pill xpon-pill-ok' }, _('Offloaded'))
						: E('span', { 'class': 'xpon-pill xpon-pill-muted' }, _('Active')),
					E('span', { 'style': 'opacity:.72' }, _('Details ›'))
				])
			]);
		}));
	} else {
		vlanListEl = E('div', { 'class': 'alert-message notice', 'style': 'margin:10px 0 14px' },
			_('No VLAN services provisioned yet.'));
	}

	/* GEM Port table (ITU-T) or LLID table (IEEE EPON) */
	var portTable;
	if (!isIeee) {
		var rows = [
			E('tr', { 'class': 'tr table-titles' }, [
				E('th', { 'class': 'th' }, _('GEM Port')),
				E('th', { 'class': 'th' }, _('Direction')),
				E('th', { 'class': 'th' }, _('Type')),
				E('th', { 'class': 'th' }, _('Alloc-ID (T-CONT)')),
				E('th', { 'class': 'th' }, _('802.1p Mapper')),
				E('th', { 'class': 'th' }, _('VLANs')),
				E('th', { 'class': 'th' }, _('Crypto')),
				E('th', { 'class': 'th' }, _('UNI / Rules')),
				E('th', { 'class': 'th' }, _('RX / TX Pkts'))
			])
		];
		gems.forEach(function(g) {
			var mapperTxt = (g.mappers || []).length
				? g.mappers.map(function(m) { return '%d (p %s)'.format(m.entity_id, m.priorities); }).join(', ')
				: '-';
			var vlanCell = (g.vlans || []).length
				? g.vlans.map(function(vid) {
					return E('span', {
						'role': 'button',
						'tabindex': '0',
						'class': 'xpon-vlan-chip',
						'click': function() {
							if (vlanById[String(vid)])
								showVlanModal(vlanById[String(vid)]);
						}
					}, String(vid));
				})
				: '-';
			var uniTxt = (g.uni_labels || []).length ? g.uni_labels.join(', ') : '-';
			if (g.rule_count)
				uniTxt += ' (%d rule%s)'.format(g.rule_count, g.rule_count === 1 ? '' : 's');
			var cryptoPill = g.crypto_state_name === 'active'
				? E('span', { 'class': 'xpon-pill xpon-pill-ok' }, _('AES'))
				: E('span', { 'class': 'xpon-pill xpon-pill-muted' }, txt(g.crypto_state_name, 'off'));

			rows.push(E('tr', { 'class': 'tr' }, [
				E('td', { 'class': 'td' }, String(g.gem_port_id)),
				E('td', { 'class': 'td' }, txt(g.direction_name)),
				E('td', { 'class': 'td' }, txt(g.type_name)),
				E('td', { 'class': 'td' }, g.alloc_id ? String(g.alloc_id) : '-'),
				E('td', { 'class': 'td' }, mapperTxt),
				E('td', { 'class': 'td' }, vlanCell),
				E('td', { 'class': 'td' }, cryptoPill),
				E('td', { 'class': 'td' }, uniTxt),
				E('td', { 'class': 'td' }, '%s / %s'.format(txt(g.rx_packets, '0'), txt(g.tx_packets, '0')))
			]));
		});
		if (rows.length === 1)
			rows.push(E('tr', { 'class': 'tr' }, [ E('td', { 'class': 'td', colspan: 9 }, _('No GEM ports provisioned.')) ]));
		portTable = E('table', { 'class': 'table' }, rows);
	} else {
		var lrows = [
			E('tr', { 'class': 'tr table-titles' }, [
				E('th', { 'class': 'th' }, _('Link ID')),
				E('th', { 'class': 'th' }, _('Assigned LLID')),
				E('th', { 'class': 'th' }, _('MAC Address')),
				E('th', { 'class': 'th' }, _('MPCP State')),
				E('th', { 'class': 'th' }, _('Admin')),
				E('th', { 'class': 'th' }, _('RTT (TQ)')),
				E('th', { 'class': 'th' }, _('Crypto'))
			])
		];
		links.forEach(function(l) {
			lrows.push(E('tr', { 'class': 'tr' }, [
				E('td', { 'class': 'td' }, txt(l.id)),
				E('td', { 'class': 'td' }, l.link_state === 3 ? hex(l.wire_id, 4) : '-'),
				E('td', { 'class': 'td' }, txt(l.mac_addr)),
				E('td', { 'class': 'td' }, txt(l.link_state_name)),
				E('td', { 'class': 'td' }, l.enabled ? _('Enabled') : _('Disabled')),
				E('td', { 'class': 'td' }, txt(l.rtt_tq, '0')),
				E('td', { 'class': 'td' }, txt(l.crypto_state_name, 'off'))
			]));
		});
		if (lrows.length === 1)
			lrows.push(E('tr', { 'class': 'tr' }, [ E('td', { 'class': 'td', colspan: 7 }, _('No EPON links reported.')) ]));
		portTable = E('table', { 'class': 'table' }, lrows);
	}

	return E('div', { 'class': 'cbi-section xpon-card' }, [
		E('h3', { 'style': 'margin:0 0 6px' }, _('What the OLT provisioned')),
		E('p', { 'style': 'margin:0 0 10px;opacity:.8' }, summaryText),
		E('h4', { 'style': 'margin:8px 0 6px;font-size:13px;opacity:.8' }, _('Provisioned VLANs (click an entry for details)')),
		vlanListEl,
		E('h4', { 'style': 'margin:12px 0 6px;font-size:13px;opacity:.8' }, !isIeee ? _('GEM Ports') : _('EPON Links (LLIDs)')),
		portTable
	]);
}

function renderServicesSection(data) {
	var svc = data.omci_services || {};
	var tr069 = svc.tr069 || [];
	var ipHosts = svc.ip_hosts || [];
	var iptv = svc.iptv || {};
	var iptvProfs = iptv.profiles || [];
	var iptvSubs = iptv.subscribers || [];
	var iptvGems = iptv.gem_ports || [];
	var voip = svc.voip || {};
	var sipAgents = voip.sip_agents || [];
	var sipUsers = voip.sip_users || [];

	var hasAny = tr069.length || ipHosts.length || iptvProfs.length ||
		iptvGems.length || sipAgents.length || sipUsers.length || svc.time_status;
	if (!hasAny)
		return E('div');

	var cards = [];

	if (iptvProfs.length || iptvGems.length) {
		var p0 = iptvProfs[0] || {};
		var rows = [
			[ _('Multicast GEM Ports'), iptvGems.length ? iptvGems.join(', ') : '-' ],
			[ _('IGMP Version / Mode'), iptvProfs.length ? 'v%s (%s)'.format(txt(p0.igmp_version, '2'), txt(p0.igmp_function_name, 'snooping')) : '-' ],
			[ _('Fast Leave / Robustness'), iptvProfs.length ? '%s / %s'.format(p0.immediate_leave ? _('Yes') : _('No'), txt(p0.robustness, '2')) : '-' ],
			[ _('Upstream / Downstream VLAN'), '%s / %s'.format(txt(p0.upstream_vid), txt(p0.downstream_vid)) ],
			[ _('Subscribers / Querier IP'), '%d / %s'.format(iptvSubs.length, txt(p0.querier_ip)) ]
		];
		cards.push(E('div', { 'class': 'xpon-card' }, [
			E('h4', { 'style': 'margin:0 0 8px;font-size:13px' }, _('IPTV / Multicast (ME 281 / 309 / 310)')),
			E('table', { 'class': 'table' }, rows.map(function(r) {
				return E('tr', { 'class': 'tr' }, [
					E('td', { 'class': 'td left', 'width': '48%' }, r[0]),
					E('td', { 'class': 'td left' }, txt(r[1]))
				]);
			}))
		]));
	}

	if (tr069.length) {
		var t0 = tr069[0];
		var tRows = [
			[ _('Admin State'), t0.enabled ? _('Enabled') : _('Disabled') ],
			[ _('ACS URL'), txt(t0.acs_url) ],
			[ _('ACS Username'), txt(t0.acs_username) ],
			[ _('VLAN / PCP'), t0.vlan_id != null ? '%d (p%d)'.format(t0.vlan_id, t0.pcp || 0) : '-' ],
			[ _('IP Host ME'), t0.ip_host_id != null ? '0x%04x'.format(t0.ip_host_id) : '-' ]
		];
		cards.push(E('div', { 'class': 'xpon-card' }, [
			E('h4', { 'style': 'margin:0 0 8px;font-size:13px' }, _('TR-069 / CWMP (ME 340 / 137 / 148)')),
			E('table', { 'class': 'table' }, tRows.map(function(r) {
				return E('tr', { 'class': 'tr' }, [
					E('td', { 'class': 'td left', 'width': '48%' }, r[0]),
					E('td', { 'class': 'td left' }, txt(r[1]))
				]);
			}))
		]));
	}

	if (sipAgents.length || sipUsers.length) {
		var a0 = sipAgents[0] || {};
		var uList = sipUsers.map(function(u) { return u.user_part_aor || u.username || ('0x' + Number(u.entity_id).toString(16)); });
		var vRows = [
			[ _('SIP Proxy / Outbound'), '%s / %s'.format(txt(a0.proxy_server), txt(a0.outbound_proxy)) ],
			[ _('Registrar'), txt(a0.registrar) ],
			[ _('Configured Lines (%d)').format(sipUsers.length), uList.length ? uList.join(', ') : '-' ],
			[ _('Media / RTP Profiles'), '%d / %d'.format((voip.media_profiles || []).length, (voip.rtp_profiles || []).length) ],
			[ _('POTS UNIs'), String(voip.pots_count || 0) ]
		];
		cards.push(E('div', { 'class': 'xpon-card' }, [
			E('h4', { 'style': 'margin:0 0 8px;font-size:13px' }, _('VoIP / SIP (ME 150 / 153 / 142 / 143)')),
			E('table', { 'class': 'table' }, vRows.map(function(r) {
				return E('tr', { 'class': 'tr' }, [
					E('td', { 'class': 'td left', 'width': '48%' }, r[0]),
					E('td', { 'class': 'td left' }, txt(r[1]))
				]);
			}))
		]));
	}

	if (ipHosts.length) {
		var ihRows = ipHosts.map(function(ih) {
			var mode = ih.dhcp ? 'DHCP' : (ih.ip ? ih.ip : _('Unconfigured'));
			var cur = ih.current_ip ? ' → ' + ih.current_ip : '';
			return [
				'%s (0x%04x)'.format(ih.role.toUpperCase(), ih.entity_id),
				'%s%s%s'.format(mode, cur, ih.vlan_id != null ? ' · VLAN ' + ih.vlan_id : '')
			];
		});
		cards.push(E('div', { 'class': 'xpon-card' }, [
			E('h4', { 'style': 'margin:0 0 8px;font-size:13px' }, _('IP Host / Management WAN (ME 134 / 136)')),
			E('table', { 'class': 'table' }, ihRows.map(function(r) {
				return E('tr', { 'class': 'tr' }, [
					E('td', { 'class': 'td left', 'width': '48%' }, r[0]),
					E('td', { 'class': 'td left' }, txt(r[1]))
				]);
			}))
		]));
	}

	return E('div', { 'class': 'cbi-section' }, [
		E('div', { 'class': 'xpon-diag-grid' }, cards)
	]);
}

function renderDiagnosticsSection(data) {
	var hw = data.hw || {};
	var ploam = data.ploam || {};
	var telem = data.telemetry || {};
	var crypto = data.crypto || {};
	var dev = data.device || {};
	var cfg = data.config || {};

	function kvTable(title, rows) {
		return E('div', { 'class': 'xpon-card' }, [
			E('h4', { 'style': 'margin:0 0 8px;font-size:13px' }, title),
			E('table', { 'class': 'table' }, rows.map(function(r) {
				return E('tr', { 'class': 'tr' }, [
					E('td', { 'class': 'td left', 'width': '48%' }, r[0]),
					E('td', { 'class': 'td left' }, txt(r[1]))
				]);
			}))
		]);
	}

	var leftRows = [
		[ _('Device / Netdev'), '%s (%s)'.format(txt(dev.name, 'xpon0'), txt(dev.netdev)) ],
		[ _('Serial Number'), txt(cfg.serial) ],
		[ _('Superframe'), txt(hw.superframe) ],
		[ _('ONU-ID / EqD'), '%s / %s'.format(txt(ploam.onu_id != null ? ploam.onu_id : hw.onu_id), txt(ploam.eqd != null ? ploam.eqd : hw.eqd)) ],
		[ _('ToD Sync'), hw.tod_synced ? _('Synced (%s.%ss)').format(txt(hw.tod_sec), txt(hw.tod_nsec)) : _('Not synced') ],
		[ _('FEC DS / US'), '%s / %s'.format(hw.fec_ds ? _('On') : _('Off'), hw.fec_us ? _('On') : _('Off')) ],
		[ _('FEC Corrected / Uncorr CW'), '%s / %s'.format(txt(hw.fec_corr_cw, '0'), txt(hw.fec_uncorr_cw, '0')) ],
		[ _('BIP / CRC / HEC / LOF'), '%s / %s / %s / %s'.format(txt(hw.bip_errors, '0'), txt(hw.rx_crc_errors, '0'), txt(hw.rx_hec_errors, '0'), txt(hw.rx_lof, '0')) ]
	];

	var rightRows = [
		[ _('BoB / Die Temperature'), '%s / %s'.format(fmtNum(telem.bosa_temp_c, 2, '°C'), fmtNum(telem.temp_c, 2, '°C')) ],
		[ _('Supply Voltage'), fmtNum(telem.voltage_v, 3, 'V') ],
		[ _('Laser Bias Current'), fmtNum(telem.bias_ma, 2, 'mA') ],
		[ _('Optical RX / TX Power'), '%s / %s'.format(fmtNum(telem.rx_dbm, 2, 'dBm'), fmtNum(telem.tx_dbm, 2, 'dBm')) ],
		[ _('Encryption Mode / Exchanges'), '%s / %s'.format(txt(crypto.mode_name), txt(crypto.exchanges, '0')) ],
		[ _('Key Switch Superframe'), txt(crypto.switch_superframe, '0') ],
		[ _('PLOAM RX / TX / Drops'), '%s / %s / %s'.format(txt(ploam.rx_msgs, '0'), txt(ploam.tx_msgs, '0'), txt(ploam.drops, '0')) ],
		[ _('MAC RX / TX Frames'), '%s / %s'.format(txt(hw.rx_frames, '0'), txt(hw.tx_frames, '0')) ]
	];

	return E('div', { 'class': 'cbi-section' }, [
		E('div', { 'class': 'xpon-diag-grid' }, [
			kvTable(_('Hardware & Link Counters'), leftRows),
			kvTable(_('Optical DDMI & Protocol Telemetry'), rightRows)
		])
	]);
}

function confirmAction(title, body, btnLabel, fn) {
	ui.showModal(title, [
		E('p', {}, body),
		E('div', { 'class': 'right' }, [
			E('button', { 'class': 'btn', 'click': ui.hideModal }, _('Cancel')),
			' ',
			E('button', {
				'class': 'btn cbi-button-negative important',
				'click': function() {
					ui.hideModal();
					return fn().then(function() {
						ui.addNotification(null, E('p', {}, _('%s triggered successfully.').format(title)));
						return loadOverview().then(updateView);
					}).catch(function(err) {
						ui.addNotification(null, E('p', {}, _('%s failed: %s').format(title, err?.message || err)), 'error');
					});
				}
			}, btnLabel)
		])
	]);
}

var dash = null;

function setText(el, val) {
	var s = String(val);
	if (el && el.textContent !== s)
		el.textContent = s;
}

function setClass(el, cls) {
	if (el && el.className !== cls)
		el.className = cls;
}

function createOpticalCardState(limits, withBob) {
	var safeLeft = pct(limits.warnLow, limits.min, limits.max);
	var safeWidth = pct(limits.warnHigh, limits.min, limits.max) - safeLeft;

	var titleEl = E('span', { 'class': 'xpon-card-title' }, '');
	var pillEl = E('span', { 'class': 'xpon-pill xpon-pill-muted' }, '');
	var valEl = E('span', { 'class': 'xpon-big-val' }, '--');
	var needleEl = E('div', { 'class': 'xpon-gauge-needle', 'style': 'left:0%;display:none' });
	var marginEl = E('div', {}, '');
	var bobTempEl = null, bobVoltEl = null, bobBiasEl = null;

	var nodes = [
		E('div', { 'class': 'xpon-card-head' }, [ titleEl, pillEl ]),
		E('div', {}, [ valEl, E('span', { 'class': 'xpon-big-unit' }, 'dBm') ]),
		E('div', { 'class': 'xpon-gauge-wrap' }, [
			E('div', { 'class': 'xpon-gauge-track' }, [
				E('div', { 'class': 'xpon-gauge-safe', 'style': 'left:' + safeLeft + '%;width:' + safeWidth + '%' }),
				E('div', { 'class': 'xpon-gauge-tick xpon-gauge-tick-alarm', 'style': 'left:' + pct(limits.alarmLow, limits.min, limits.max) + '%' }),
				E('div', { 'class': 'xpon-gauge-tick xpon-gauge-tick-alarm', 'style': 'left:' + pct(limits.alarmHigh, limits.min, limits.max) + '%' }),
				needleEl
			]),
			E('div', { 'class': 'xpon-gauge-axis' }, limits.ticks.map(function(t) {
				return E('span', {}, String(t));
			}))
		]),
		E('div', { 'class': 'xpon-meta-lines' }, [
			marginEl,
			E('div', {}, _('Warning: %s to %s dBm · Alarm: %s / %s dBm').format(
				limits.warnLow.toFixed(1), limits.warnHigh.toFixed(1),
				limits.alarmLow.toFixed(1), limits.alarmHigh.toFixed(1))),
			E('div', {}, _('Class B+ window: %s to %s dBm').format(limits.classMin, limits.classMax))
		])
	];

	if (withBob) {
		bobTempEl = E('span', {}, '');
		bobVoltEl = E('span', {}, '');
		bobBiasEl = E('span', {}, '');
		nodes.push(E('div', { 'class': 'xpon-bob-strip' }, [ bobTempEl, bobVoltEl, bobBiasEl ]));
	}

	return {
		el: E('div', { 'class': 'xpon-card' }, nodes),
		titleEl: titleEl,
		pillEl: pillEl,
		valEl: valEl,
		needleEl: needleEl,
		marginEl: marginEl,
		bobTempEl: bobTempEl,
		bobVoltEl: bobVoltEl,
		bobBiasEl: bobBiasEl,
		limits: limits
	};
}

function updateOpticalCardState(card, title, dbm, telem) {
	var st = opticalStatus(dbm, card.limits);
	setText(card.titleEl, title);
	setClass(card.pillEl, 'xpon-pill ' + st.cls);
	setText(card.pillEl, '● ' + st.label);

	if (dbm != null && Number.isFinite(Number(dbm))) {
		var n = Number(dbm);
		setText(card.valEl, n.toFixed(2));
		card.needleEl.style.display = '';
		card.needleEl.style.left = pct(n, card.limits.min, card.limits.max) + '%';
		setText(card.marginEl, _('%s dB above low warning · %s dB below high warning').format(
			(n - card.limits.warnLow).toFixed(1),
			(card.limits.warnHigh - n).toFixed(1)));
	} else {
		setText(card.valEl, '--');
		card.needleEl.style.display = 'none';
		setText(card.marginEl, _('Optical reading unavailable or laser off.'));
	}

	if (card.bobTempEl && telem) {
		setText(card.bobTempEl, _('BoB Temp: %s').format(fmtNum(telem.effective_temp_c, 1, '°C')));
		setText(card.bobVoltEl, _('Volt: %s').format(fmtNum(telem.voltage_v, 2, 'V')));
		setText(card.bobBiasEl, _('Bias: %s').format(fmtNum(telem.bias_ma, 1, 'mA')));
	}
}

function createActivationCardState(isIeee) {
	var carrierDot = E('span', { 'class': 'xpon-live-dot' });
	var carrierTxt = document.createTextNode('');
	var carrierPill = E('span', { 'class': 'xpon-pill xpon-pill-warn' }, [ carrierDot, carrierTxt ]);
	var labels = !isIeee ? [ 'O1', 'O2', 'O3', 'O4', 'O5' ] : [ _('Down'), _('Discovery'), _('Registering'), _('Operational') ];
	var stepEls = labels.map(function(lbl) {
		return E('div', { 'class': 'xpon-step' }, lbl);
	});
	var descEl = E('div', { 'class': 'xpon-meta-lines' }, '');
	var sigPill = E('span', { 'class': 'xpon-pill xpon-pill-ok' }, '');
	var readyPill = E('span', { 'class': 'xpon-pill xpon-pill-muted' }, '');
	var sfPill = E('span', { 'class': 'xpon-pill xpon-pill-muted', 'style': 'display:none' }, '');
	var eqdPill = E('span', { 'class': 'xpon-pill xpon-pill-muted', 'style': 'display:none' }, '');

	return {
		isIeee: isIeee,
		el: E('div', { 'class': 'xpon-card' }, [
			E('div', { 'class': 'xpon-card-head' }, [
				E('span', { 'class': 'xpon-card-title' }, _('Activation')),
				carrierPill
			]),
			E('div', { 'class': 'xpon-steps' }, stepEls),
			descEl,
			E('div', { 'class': 'xpon-bob-strip' }, [ sigPill, readyPill, sfPill, eqdPill ])
		]),
		carrierPill: carrierPill,
		carrierTxt: carrierTxt,
		stepEls: stepEls,
		descEl: descEl,
		sigPill: sigPill,
		readyPill: readyPill,
		sfPill: sfPill,
		eqdPill: eqdPill
	};
}

function updateActivationCardState(card, data) {
	var st = data.state || {};
	var hw = data.hw || {};
	var ploam = data.ploam || {};
	var isIeee = card.isIeee;
	var desc;

	if (!isIeee) {
		var pstate = ploam.state || 1;
		for (var i = 0; i < card.stepEls.length; i++) {
			var num = i + 1;
			var cls = 'xpon-step';
			if (pstate === 7) {
				if (num === 1) cls += ' xpon-step-err';
			} else if (pstate === 6) {
				if (num < 5) cls += ' xpon-step-passed';
				else cls += ' xpon-step-warn';
			} else if (num < pstate) {
				cls += ' xpon-step-passed';
			} else if (num === pstate) {
				cls += (pstate === 5 ? ' xpon-step-active' : ' xpon-step-warn');
			}
			setClass(card.stepEls[i], cls);
		}
		var onuId = ploam.onu_id != null ? ploam.onu_id : hw.onu_id;
		if (st.los)
			desc = _('Loss of optical signal (LOS). Waiting for OLT downstream light.');
		else if (pstate === 7)
			desc = _('Emergency stop (O7): OLT disabled this ONU.');
		else if (pstate === 6)
			desc = _('POPUP (O6): recovering optical link from temporary interruption.');
		else if (pstate === 5 && st.carrier)
			desc = _('Registered as ONU %s and provisioned: the line carries traffic.').format(txt(onuId));
		else if (pstate === 5)
			desc = _('Registered as ONU %s (O5); waiting for OMCI service provisioning.').format(txt(onuId));
		else
			desc = _('Activating with OLT (PLOAM state O%d, readiness: %s).').format(pstate, txt(st.hw_readiness_name));
	} else {
		var reg = st.registration || 0;
		var activeIdx = reg >= 4 ? 3 : (reg === 3 || reg === 2 ? 2 : (reg === 1 ? 1 : 0));
		for (var j = 0; j < card.stepEls.length; j++) {
			var ecls = 'xpon-step';
			if (j < activeIdx) ecls += ' xpon-step-passed';
			else if (j === activeIdx) ecls += (activeIdx === 3 ? ' xpon-step-active' : (activeIdx === 0 ? ' xpon-step-err' : ' xpon-step-warn'));
			setClass(card.stepEls[j], ecls);
		}
		desc = st.carrier
			? _('EPON link registered and carrying traffic.')
			: _('EPON registration state: %s (readiness: %s).').format(txt(st.registration_name), txt(st.hw_readiness_name));
	}

	setClass(card.carrierPill, st.carrier ? 'xpon-pill xpon-pill-ok' : 'xpon-pill xpon-pill-warn');
	setText(card.carrierTxt, st.carrier ? _('Carrier UP') : _('Carrier DOWN'));
	setText(card.descEl, desc);
	setClass(card.sigPill, st.los ? 'xpon-pill xpon-pill-err' : 'xpon-pill xpon-pill-ok');
	setText(card.sigPill, st.los ? _('LOS') : _('Signal OK'));
	setText(card.readyPill, _('Readiness: %s').format(txt(st.hw_readiness_name)));

	if (!isIeee && hw.superframe != null) {
		card.sfPill.style.display = '';
		setText(card.sfPill, _('SF: %s').format(String(hw.superframe)));
	} else {
		card.sfPill.style.display = 'none';
	}
	if (!isIeee && (ploam.eqd || hw.eqd)) {
		card.eqdPill.style.display = '';
		setText(card.eqdPill, _('EqD: %s').format(String(ploam.eqd || hw.eqd)));
	} else {
		card.eqdPill.style.display = 'none';
	}
}

function createKpiRowState() {
	var items = [];
	for (var i = 0; i < 4; i++) {
		var lbl = E('div', { 'class': 'xpon-kpi-label' }, '');
		var val = E('div', { 'class': 'xpon-kpi-value' }, '');
		var sub = E('div', { 'class': 'xpon-kpi-sub' }, '');
		items.push({
			el: E('div', { 'class': 'xpon-card' }, [ lbl, val, sub ]),
			lbl: lbl, val: val, sub: sub
		});
	}
	return {
		el: E('div', { 'class': 'xpon-grid-4' }, items.map(function(it) { return it.el; })),
		items: items
	};
}

function updateKpiRowState(kpi, data) {
	var dev = data.device || {};
	var omci = data.omci || {};
	var oam = data.oam || {};
	var crypto = data.crypto || {};
	var telem = data.telemetry || {};
	var isIeee = !!dev.is_ieee;

	var agentVal = !isIeee
		? (omci.operational ? _('Operational') : (omci.channel_up ? _('Channel Up') : _('Down')))
		: (oam.active ? _('Operational') : _('Idle'));
	var agentSub = !isIeee
		? _('Profile: %s · Sync: %s').format(txt(omci.olt_profile_name), txt(omci.mib_sync, '0'))
		: _('State: %s · Ext: %s').format(txt(oam.oam_state_name), txt(oam.ext_name, 'none'));

	var oltVal = !isIeee
		? (omci.olt_vendor_label || _('Not reported'))
		: (oam.remote_oui && oam.remote_oui !== '00:00:00' ? oam.remote_oui : _('Not reported'));
	var oltSub = !isIeee
		? (omci.olt_equip_id ? _('Equip: %s').format(omci.olt_equip_id) :
			(omci.olt_version ? _('Version: %s').format(omci.olt_version) :
				(omci.olt_vendor ? _('OLT-G detected · Profile: %s').format(txt(omci.olt_profile_name)) : _('Waiting for OLT-G'))))
		: _('OAM owner: %s').format(txt(oam.owner_name));

	var objLabel = !isIeee ? _('MIB objects') : _('EPON links');
	var objVal = !isIeee ? txt(omci.mib_objects, '0') : String((data.links || []).length);
	var objSub = _('%d offload rule(s) · %d VLAN(s)').format((data.rules || []).length, (data.vlans || []).length);

	var encState = crypto.state_name || 'off';
	var encLabel = encState === 'active'
		? _('AES Active')
		: (encState === 'pending' ? _('Key Pending') : _('Unencrypted'));
	var alarmFlags = [];
	if (telem.tx_fault) alarmFlags.push(_('TX Fault'));
	if (telem.rogue_onu) alarmFlags.push(_('Rogue ONU'));
	if (telem.alarms) alarmFlags.push(hex(telem.alarms, 4));
	var alarmSub = alarmFlags.length
		? _('Alarms: %s').format(alarmFlags.join(', '))
		: _('Alarms: None · Key #%s').format(txt(crypto.key_index, '0'));

	var vals = [
		[ !isIeee ? _('OMCI agent') : _('OAM agent'), agentVal, agentSub ],
		[ _('OLT vendor'), oltVal, oltSub ],
		[ objLabel, objVal, objSub ],
		[ _('Encryption & alarms'), encLabel, alarmSub ]
	];
	for (var i = 0; i < 4; i++) {
		setText(kpi.items[i].lbl, vals[i][0]);
		setText(kpi.items[i].val, vals[i][1]);
		setText(kpi.items[i].sub, vals[i][2]);
	}
}

function createDiagnosticsState() {
	var leftLabels = [
		_('Device / Netdev'), _('Serial Number'), _('Superframe'), _('ONU-ID / EqD'),
		_('ToD Sync'), _('FEC DS / US'), _('FEC Corrected / Uncorr CW'), _('BIP / CRC / HEC / LOF')
	];
	var rightLabels = [
		_('BoB / Die Temperature'), _('Supply Voltage'), _('Laser Bias Current'),
		_('Optical RX / TX Power'), _('Encryption Mode / Exchanges'), _('Key Switch Superframe'),
		_('PLOAM RX / TX / Drops'), _('MAC RX / TX Frames')
	];
	var leftCells = [], rightCells = [];

	function buildTbl(title, labels, outCells) {
		return E('div', { 'class': 'xpon-card' }, [
			E('h4', { 'style': 'margin:0 0 8px;font-size:13px' }, title),
			E('table', { 'class': 'table' }, labels.map(function(lbl) {
				var td = E('td', { 'class': 'td left' }, '-');
				outCells.push(td);
				return E('tr', { 'class': 'tr' }, [
					E('td', { 'class': 'td left', 'width': '48%' }, lbl),
					td
				]);
			}))
		]);
	}

	return {
		el: E('div', { 'class': 'cbi-section' }, [
			E('div', { 'class': 'xpon-diag-grid' }, [
				buildTbl(_('Hardware & Link Counters'), leftLabels, leftCells),
				buildTbl(_('Optical DDMI & Protocol Telemetry'), rightLabels, rightCells)
			])
		]),
		leftCells: leftCells,
		rightCells: rightCells
	};
}

function updateDiagnosticsState(diag, data) {
	var hw = data.hw || {};
	var ploam = data.ploam || {};
	var telem = data.telemetry || {};
	var crypto = data.crypto || {};
	var dev = data.device || {};
	var cfg = data.config || {};

	var leftVals = [
		'%s (%s)'.format(txt(dev.name, 'xpon0'), txt(dev.netdev)),
		txt(cfg.serial),
		txt(hw.superframe),
		'%s / %s'.format(txt(ploam.onu_id != null ? ploam.onu_id : hw.onu_id), txt(ploam.eqd != null ? ploam.eqd : hw.eqd)),
		hw.tod_synced ? _('Synced (%s.%ss)').format(txt(hw.tod_sec), txt(hw.tod_nsec)) : _('Not synced'),
		'%s / %s'.format(hw.fec_ds ? _('On') : _('Off'), hw.fec_us ? _('On') : _('Off')),
		'%s / %s'.format(txt(hw.fec_corr_cw, '0'), txt(hw.fec_uncorr_cw, '0')),
		'%s / %s / %s / %s'.format(txt(hw.bip_errors, '0'), txt(hw.rx_crc_errors, '0'), txt(hw.rx_hec_errors, '0'), txt(hw.rx_lof, '0'))
	];
	var rightVals = [
		'%s / %s'.format(fmtNum(telem.bosa_temp_c, 2, '°C'), fmtNum(telem.temp_c, 2, '°C')),
		fmtNum(telem.voltage_v, 3, 'V'),
		fmtNum(telem.bias_ma, 2, 'mA'),
		'%s / %s'.format(fmtNum(telem.rx_dbm, 2, 'dBm'), fmtNum(telem.tx_dbm, 2, 'dBm')),
		'%s / %s'.format(txt(crypto.mode_name), txt(crypto.exchanges, '0')),
		txt(crypto.switch_superframe, '0'),
		'%s / %s / %s'.format(txt(ploam.rx_msgs, '0'), txt(ploam.tx_msgs, '0'), txt(ploam.drops, '0')),
		'%s / %s'.format(txt(hw.rx_frames, '0'), txt(hw.tx_frames, '0'))
	];
	for (var i = 0; i < leftVals.length; i++)
		setText(diag.leftCells[i], leftVals[i]);
	for (var j = 0; j < rightVals.length; j++)
		setText(diag.rightCells[j], rightVals[j]);
}

function createDashboard(data) {
	var dev = data.device || {};
	var isIeee = !!dev.is_ieee;

	var actions = [
		E('button', {
			'type': 'button',
			'class': 'btn cbi-button-negative',
			'click': function() {
				confirmAction(
					_('Re-register PON'),
					_('Restart the xPON link and re-register with the OLT? Active PON traffic will briefly disconnect.'),
					_('Re-register PON'),
					function() { return xpon.reRegister(-1, ''); }
				);
			}
		}, _('Re-register PON'))
	];

	if (!isIeee) {
		actions.unshift(E('button', {
			'type': 'button',
			'class': 'btn cbi-button-action',
			'click': function() {
				confirmAction(
					_('Reset OMCI MIB'),
					_('Reset the in-kernel OMCI MIB to baseline and clear OMCI-provisioned rules? The OLT will re-provision services.'),
					_('Reset MIB'),
					function() { return xpon.omciMibReset(-1, ''); }
				);
			}
		}, _('Reset MIB')));
	}

	var headerSubEl = E('div', { 'class': 'xpon-header-sub' }, '');
	var actCard = createActivationCardState(isIeee);
	var rxCard = createOpticalCardState(OPTICAL_LIMITS.rx, false);
	var txCard = createOpticalCardState(OPTICAL_LIMITS.tx, true);
	var kpiRow = createKpiRowState();
	var chartSlot = E('div');
	var provSlot = E('div');
	var svcSlot = E('div');
	var diagState = createDiagnosticsState();

	var root = E('div', {}, [
		E('div', { 'class': 'xpon-header' }, [
			E('div', {}, [
				E('h2', { 'style': 'margin:0' }, _('xPON Status')),
				headerSubEl
			]),
			E('div', { 'class': 'xpon-actions' }, actions)
		]),
		E('div', { 'class': 'xpon-grid-3' }, [ actCard.el, rxCard.el, txCard.el ]),
		kpiRow.el,
		chartSlot,
		provSlot,
		svcSlot,
		diagState.el
	]);

	return {
		isIeee: isIeee,
		el: root,
		headerSubEl: headerSubEl,
		actCard: actCard,
		rxCard: rxCard,
		txCard: txCard,
		kpiRow: kpiRow,
		chartSlot: chartSlot,
		provSlot: provSlot,
		svcSlot: svcSlot,
		diagState: diagState,
		lastChartSig: null,
		lastProvSig: null,
		lastSvcSig: null
	};
}

function updateDashboard(state, data) {
	var dev = data.device || {};
	var telem = data.telemetry || {};
	var wl = wavelengths(dev.tech);

	setText(state.headerSubEl, _('%s · Interface: %s · Live readings refreshed every %ds').format(
		txt(dev.label || dev.tech_label, 'xPON'),
		txt(dev.netdev, 'xpon0'),
		POLL_INTERVAL));

	updateActivationCardState(state.actCard, data);
	updateOpticalCardState(state.rxCard, wl.rx, telem.rx_dbm, null);
	updateOpticalCardState(state.txCard, wl.tx, telem.tx_dbm, telem);
	updateKpiRowState(state.kpiRow, data);
	updateDiagnosticsState(state.diagState, data);

	/* Only rebuild chart SVG when history points or legend visibility change */
	var hist = data.telemetry_history || [];
	var lastPt = hist.length ? hist[hist.length - 1] : null;
	var chartSig = hist.length + ':' + (lastPt ? lastPt.ts : 0) + ':' +
		(chartVisible.rx ? 1 : 0) + (chartVisible.tx ? 1 : 0) + (chartVisible.temp ? 1 : 0);
	if (chartSig !== state.lastChartSig) {
		state.lastChartSig = chartSig;
		dom.content(state.chartSlot, renderTelemetryChart(data));
	}

	/* Only rebuild provisioning / services sections when their payloads actually change */
	var provSig = JSON.stringify([ data.vlans, data.gems, data.tconts, data.links ]);
	if (provSig !== state.lastProvSig) {
		state.lastProvSig = provSig;
		dom.content(state.provSlot, renderProvisioningSection(data));
	}

	var svcSig = JSON.stringify(data.omci_services || {});
	if (svcSig !== state.lastSvcSig) {
		state.lastSvcSig = svcSig;
		dom.content(state.svcSlot, renderServicesSection(data));
	}
}

function loadOverview() {
	return xpon.overview(-1, '').catch(function(err) {
		return { error: err?.message || String(err) };
	});
}

function updateView(data) {
	lastData = data;
	var root = document.getElementById('xpon-status-root');
	if (!root)
		return;

	if (!data || data.error) {
		dash = null;
		dom.content(root, E('div', { 'class': 'alert-message warning' },
			data?.error || _('Unable to read xPON status from xpon.agent.')));
		return;
	}

	var isIeee = !!(data.device && data.device.is_ieee);
	if (!dash || dash.isIeee !== isIeee || !root.contains(dash.el)) {
		dash = createDashboard(data);
		dom.content(root, dash.el);
	}
	updateDashboard(dash, data);
}

return view.extend({
	load: loadOverview,

	render: function(data) {
		injectStyle();
		lastData = data;
		dash = null;

		var root = E('div', { id: 'xpon-status-root' });
		if (!data || data.error) {
			root.appendChild(E('div', { 'class': 'alert-message warning' },
				data?.error || _('Unable to read xPON status from xpon.agent.')));
		} else {
			dash = createDashboard(data);
			updateDashboard(dash, data);
			root.appendChild(dash.el);
		}

		poll.add(function() {
			return loadOverview().then(updateView);
		}, POLL_INTERVAL);

		return root;
	},

	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});
