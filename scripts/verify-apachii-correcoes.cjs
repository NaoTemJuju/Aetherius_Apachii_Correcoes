'use strict';
/**
 * verify-apachii-correcoes.cjs
 *
 * Valida integridade binária TES4/GRUP e confere 100% das regras de
 * `config/regras-apachii.json` nos plugins informados.
 *
 * Uso:
 *   node scripts/verify-apachii-correcoes.cjs [--data-dir <pasta>] [--admin-items <json>]
 */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const REPO_ROOT = path.resolve(__dirname, '..');
const REGRAS = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'config', 'regras-apachii.json'), 'utf8'));

const ESM = REGRAS.masterAlvo;
const BAL = 'AETHERIUS - ITEM BALANCE.esp';

const KW_ARMOR_CLOTHING = 0x0006bbe8;
const KW_ARMOR_LIGHT = 0x0006bbd3;
const KW_ARMOR_HEAVY = 0x0006bbd2;
const KW_DISALLOW_ENCHANTING = 0x000c27bd;

const REMOVALS = new Set(REGRAS.removerLocalFormIds.map(h => parseInt(h, 16)));
const DISALLOW_EXPECTED = new Set(REGRAS.bloquearEncantamentoLocalFormIds.map(h => parseInt(h, 16)));

function parseArgs(argv) {
  const args = { dataDir: path.join(REPO_ROOT, 'integrations', 'aetherius-ui-northstar', 'Data'), adminItems: null };
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === '--data-dir') args.dataDir = argv[++i];
    else if (argv[i] === '--admin-items') args.adminItems = argv[++i];
  }
  return args;
}

function validateBinary(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.toString('ascii', 0, 4) !== 'TES4') throw new Error('Cabeçalho TES4 inválido: ' + filePath);
  const tes4Size = buf.readUInt32LE(4);
  let p = 24, hedrCount = -1;
  while (p + 6 <= 24 + tes4Size) {
    const sig = buf.toString('ascii', p, p + 4);
    const sz = buf.readUInt16LE(p + 4);
    if (sig === 'HEDR') hedrCount = buf.readUInt32LE(p + 10);
    p += 6 + sz;
  }
  if (p !== 24 + tes4Size) throw new Error('Desalinhamento no cabeçalho TES4 em ' + filePath);

  let actualCount = 0;
  function walk(start, end) {
    let q = start;
    while (q + 24 <= end) {
      const sig = buf.toString('ascii', q, q + 4);
      const sz = buf.readUInt32LE(q + 4);
      actualCount++;
      if (sig === 'GRUP') {
        if (sz < 24 || q + sz > end) throw new Error(`GRUP inválido em offset ${q} (${filePath})`);
        walk(q + 24, q + sz);
        q += sz;
      } else {
        if (q + 24 + sz > end) throw new Error(`Registro ${sig} inválido em offset ${q} (${filePath})`);
        q += 24 + sz;
      }
    }
    if (q !== end) throw new Error(`Desalinhamento de grupo ${q} !== ${end} em ${filePath}`);
  }
  walk(24 + tes4Size, buf.length);
  return { file: path.basename(filePath), size: buf.length, hedrCount, actualCount };
}

function readArmos(filePath, masterName) {
  const buf = fs.readFileSync(filePath);
  const tes4Size = buf.readUInt32LE(4);
  let s = 24, masters = [];
  while (s + 6 <= 24 + tes4Size) {
    const sig = buf.toString('ascii', s, s + 4);
    const sz = buf.readUInt16LE(s + 4);
    if (sig === 'MAST') masters.push(buf.toString('utf8', s + 6, s + 6 + sz - 1));
    s += 6 + sz;
  }
  const targetByte = masterName ? masters.findIndex(m => m.toLowerCase() === masterName.toLowerCase()) : masters.length;
  const map = new Map();
  let pos = 24 + tes4Size;
  while (pos + 24 <= buf.length) {
    const sig = buf.toString('ascii', pos, pos + 4);
    const sz = buf.readUInt32LE(pos + 4);
    if (sig === 'GRUP') {
      const label = buf.toString('ascii', pos + 8, pos + 12);
      const gtype = buf.readUInt32LE(pos + 12);
      if (gtype === 0 && label === 'ARMO') {
        let q = pos + 24;
        const end = pos + sz;
        while (q + 24 <= end) {
          const rsig = buf.toString('ascii', q, q + 4);
          const rsz = buf.readUInt32LE(q + 4);
          const flags = buf.readUInt32LE(q + 8);
          const fid = buf.readUInt32LE(q + 12);
          if (rsig === 'ARMO' && (fid >>> 24) === targetByte) {
            let sub = buf.subarray(q + 24, q + 24 + rsz);
            if (flags & 0x40000) sub = zlib.inflateSync(sub.subarray(4));
            let p = 0, edid = '', full = '', armorType = -1, bodySlots = 0, dnam = 0, eitm = 0, kwda = [];
            while (p + 6 <= sub.length) {
              const ssig = sub.toString('ascii', p, p + 4);
              const ssz = sub.readUInt16LE(p + 4);
              const pl = sub.subarray(p + 6, p + 6 + ssz);
              if (ssig === 'EDID') edid = pl.toString('utf8', 0, Math.max(0, ssz - 1));
              else if (ssig === 'FULL') full = pl.toString('utf8', 0, Math.max(0, ssz - 1));
              else if (ssig === 'BOD2' && ssz >= 8) { bodySlots = pl.readUInt32LE(0); armorType = pl.readUInt32LE(4); }
              else if (ssig === 'DNAM' && ssz >= 4) dnam = pl.readUInt32LE(0);
              else if (ssig === 'EITM' && ssz >= 4) eitm = pl.readUInt32LE(0);
              else if (ssig === 'KWDA') for (let k = 0; k + 4 <= ssz; k += 4) kwda.push(pl.readUInt32LE(k));
              p += 6 + ssz;
            }
            map.set(fid & 0xffffff, {
              local: fid & 0xffffff,
              hex: (fid & 0xffffff).toString(16).padStart(6, '0'),
              np: (flags & 4) !== 0,
              edid, full, armorType, bodySlots, ar: dnam / 100, hasEnch: eitm !== 0, kwda
            });
          }
          q += 24 + rsz;
        }
      }
      pos += sz;
    } else pos += 24 + sz;
  }
  return map;
}

function main() {
  const args = parseArgs(process.argv);
  const esmPath = path.join(args.dataDir, ESM);
  const balPath = path.join(args.dataDir, BAL);

  const binEsm = validateBinary(esmPath);
  const binBal = validateBinary(balPath);

  const esm = readArmos(esmPath, null);
  const bal = readArmos(balPath, ESM);
  const winners = [...new Set([...esm.keys(), ...bal.keys()])]
    .map(id => bal.get(id) || esm.get(id))
    .filter(x => !x.np);

  const failures = [];
  const check = (cond, msg) => { if (!cond) failures.push(msg); };

  check(winners.length === REGRAS.resumo.mantidos, `Esperado ${REGRAS.resumo.mantidos} jogáveis, encontrado ${winners.length}`);
  check(winners.every(x => !REMOVALS.has(x.local)), 'Encontrados itens que deveriam ter sido removidos');
  check(winners.every(x => x.armorType === 2), 'Encontrados itens que não são Clothing (ArmorType !== 2)');
  check(winners.every(x => x.ar === 0), 'Encontrados itens com ArmorRating > 0');
  check(winners.every(x => x.kwda.includes(KW_ARMOR_CLOTHING)), 'Encontrados itens sem keyword ArmorClothing');
  check(winners.every(x => !x.kwda.includes(KW_ARMOR_LIGHT) && !x.kwda.includes(KW_ARMOR_HEAVY)), 'Encontrados itens ainda com keyword ArmorLight/ArmorHeavy');

  const smWhite = winners.find(x => x.local === 0x012afa);
  check(smWhite && !smWhite.hasEnch, '012afa (SM_Cloak_WhiteBraidHairNE) ainda possui encantamento embutido');

  const actualDisallow = winners.filter(x => x.kwda.includes(KW_DISALLOW_ENCHANTING));
  const missingDisallow = [...DISALLOW_EXPECTED].filter(id => !actualDisallow.some(x => x.local === id));
  const extraDisallow = actualDisallow.filter(x => !DISALLOW_EXPECTED.has(x.local));
  check(missingDisallow.length === 0, `Faltando MagicDisallowEnchanting em ${missingDisallow.length} itens`);
  check(extraDisallow.length === 0, `MagicDisallowEnchanting inesperado em ${extraDisallow.length} itens`);

  if (args.adminItems && fs.existsSync(args.adminItems)) {
    const raw = JSON.parse(fs.readFileSync(args.adminItems, 'utf8'));
    const arr = Array.isArray(raw) ? raw : (raw.items || []);
    const apArmos = arr.filter(x => x && x.category === 'ARMO' && x.descriptor && x.descriptor.endsWith(':' + ESM));
    const stillRemoved = apArmos.filter(x => REMOVALS.has(parseInt(x.descriptor.split(':')[0], 16)));
    check(stillRemoved.length === 0, `admin-items-official.json ainda contém ${stillRemoved.length} itens removidos`);
  }

  console.log(JSON.stringify({
    status: failures.length === 0 ? 'PASS' : 'FAIL',
    binary: { esm: binEsm, itemBalance: binBal },
    playable: winners.length,
    allClothingZeroAR: winners.every(x => x.armorType === 2 && x.ar === 0),
    disallowEnchanting: actualDisallow.length,
    allowedEnchanting: winners.length - actualDisallow.length,
    failures
  }, null, 2));

  if (failures.length > 0) process.exit(1);
}

main();
