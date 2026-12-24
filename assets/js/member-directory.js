(function (root, factory) {
  const directory = factory();
  if (typeof module === 'object' && module.exports) module.exports = directory;
  else root.OSIM_MEMBER_DIRECTORY = directory;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  function normalizePosition(value) {
    return String(value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase('id')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()
      .replace(/\s+/g, ' ');
  }

  function positionOptions(rows) {
    const options = new Map();
    rows.filter(row => String(row.full_name || '').trim()).forEach(row => {
      const label = String(row.position || '').trim();
      const value = normalizePosition(label);
      if (value && !options.has(value)) options.set(value, label);
    });
    return [...options].map(([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label, 'id'));
  }

  function photoFileId(row) {
    return String(row.photo_thumbnail_file_id || row.photo_file_id || '');
  }

  function description(value) {
    return String(value || '').trim() || 'Deskripsi belum tersedia.';
  }

  function matchesPosition(position, selected) {
    return !selected || normalizePosition(position) === normalizePosition(selected);
  }

  function roleOrder(position) {
    const role = normalizePosition(position);
    if (role.includes('kepala madrasah')) return 0;
    if (/\bwaka\b/.test(role) || role.includes('wakil kepala')) return 1;
    if (role.includes('pembina')) return /ekskul|eksul|ekstra/.test(role) ? 3 : 2;
    if (role.includes('kepala bidang') || role.includes('ketua bidang') ||
        role.includes('ketua sekbid') || role.includes('kepala sekbid')) return 10;
    if (role.includes('anggota bidang') || role.includes('anggota sekbid')) return 11;
    if (role.includes('wakil ketua')) return /\b(2|ii)\b/.test(role) ? 6 : 5;
    if (role.includes('ketua')) return 4;
    if (role.includes('sekretaris')) return role.includes('wakil') ? 8 : 7;
    if (role.includes('bendahara')) return 9;
    if (role.includes('anggota')) return 11;
    return 12;
  }

  function sortRows(rows, lookups, sort = 'name') {
    const sekbids = lookups.Sekbid || {};
    const unitFor = row => String(sekbids[row.sekbid_id]?.name || '');
    const nameCompare = (a, b) => String(a.full_name || '').localeCompare(String(b.full_name || ''), 'id');
    const sortOrderFor = row => {
      const value = Number(sekbids[row.sekbid_id]?.sort_order);
      return Number.isFinite(value) ? value : Number.POSITIVE_INFINITY;
    };
    return rows.sort((a, b) => {
      const aRole = roleOrder(a.position);
      const bRole = roleOrder(b.position);
      if (aRole !== bRole) return aRole - bRole;
      if (aRole === 10 || aRole === 11) {
        const byOrder = sortOrderFor(a) - sortOrderFor(b);
        return byOrder || nameCompare(a, b);
      } else if (aRole === 3) {
        return nameCompare(a, b);
      }
      if (sort === 'role') {
        const byRole = normalizePosition(a.position).localeCompare(normalizePosition(b.position), 'id');
        if (byRole) return byRole;
      }
      if (sort === 'unit') {
        const byUnit = unitFor(a).localeCompare(unitFor(b), 'id');
        if (byUnit) return byUnit;
      }
      return nameCompare(a, b);
    });
  }

  return { normalizePosition, positionOptions, photoFileId, description, matchesPosition, roleOrder, sortRows };
});
