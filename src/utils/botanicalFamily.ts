export const COMMON_BOTANICAL_FAMILIES = [
  '菊科 (Asteraceae)',
  '茄科 (Solanaceae)',
  '豆科 (Fabaceae)',
  '馬齒莧科 (Portulacaceae)',
  '蹄蓋蕨科 (Athyriaceae)',
  '車前科 (Plantaginaceae)',
  '莧科 (Amaranthaceae)',
  '番杏科 (Aizoaceae)',
  '旋花科 (Convolvulaceae)',
  '紫草科 (Boraginaceae)',
  '薑科 (Zingiberaceae)',
  '三白草科 (Saururaceae)',
  '桑科 (Moraceae)',
  '唇形科 (Lamiaceae)',
  '辣木科 (Moringaceae)',
  '落葵科 (Basellaceae)',
  '十字花科 (Brassicaceae)',
  '繖形科 (Apiaceae)',
  '蕁麻科 (Urticaceae)',
  '蓼科 (Polygonaceae)',
  '禾本科 (Poaceae)',
  '天南星科 (Araceae)',
  '鐵角蕨科 (Aspleniaceae)',
  '石竹科 (Caryophyllaceae)',
  '石蒜科 (Amaryllidaceae)',
  '酢醬草科 (Oxalidaceae)',
  '鴨跖草科 (Commelinaceae)',
  '葫蘆科 (Cucurbitaceae)',
  '芸香科 (Rutaceae)',
  '漆樹科 (Anacardiaceae)',
  '爵床科 (Acanthaceae)',
  '胡椒科 (Piperaceae)',
  '桫欏科 (Cyatheaceae)',
];

export function normalizeBotanicalFamily(raw: string): string {
  if (!raw) return '常見草本植物科';
  const clean = raw.trim();

  // If already in standard list
  const exact = COMMON_BOTANICAL_FAMILIES.find((f) => f.toLowerCase() === clean.toLowerCase());
  if (exact) return exact;

  // Match by Chinese family name
  const matched = COMMON_BOTANICAL_FAMILIES.find((f) => {
    const chi = f.split(' ')[0];
    return clean.includes(chi) || chi.includes(clean);
  });
  if (matched) return matched;

  // Format "菊科 Asteraceae" into "菊科 (Asteraceae)"
  const parts = clean.split(/\s+/);
  if (parts.length >= 2 && !clean.includes('(')) {
    return `${parts[0]} (${parts.slice(1).join(' ')})`;
  }

  return clean;
}
