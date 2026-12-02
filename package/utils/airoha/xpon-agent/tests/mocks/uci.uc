export let data = {
	main: { device: '0', netdev: 'eth1', serial: 'TEST12345678', olt_profile: 'auto', omci_permissive: '1', omci_fake: '0' },
	links: []
};
export function cursor() {
	return {
		get_all: () => data.main,
		unload: () => null,
		set: (pkg, section, key, value) => { data.main[key] = value; },
		commit: () => true,
		foreach: (pkg, type, cb) => {
			for (let link in data.links) cb(link);
		}
	};
}
