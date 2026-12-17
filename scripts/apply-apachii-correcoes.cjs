'use strict';
/**
 * apply-apachii-correcoes.cjs
 *
 * Aplica de forma cirúrgica e idempotente as correções do Apachii Divine Elegance Store
 * diretamente sobre os plugins oficiais (`Apachii_DivineEleganceStore.esm` e
 * `AETHERIUS - ITEM BALANCE.esp`), sem tocar em nenhum registro de outros mods.
 *
 * Uso:
 *   node scripts/apply-apachii-correcoes.cjs --data-dir <pasta-dos-plugins> [--admin-items <admin-items-official.json>] [--dry-run] [--no-backup]
 */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const REPO_ROOT = path.resolve(__dirname, '..');
const REGRAS_PATH = path.join(REPO_ROOT, 'config', 'regras-apachii.json');
const REGRAS = JSON.parse(fs.readFileSync(REGRAS_PATH, 'utf8'));

const ESM_NAME = REGRAS.masterAlvo;
const BAL_NAME = 'AETHERIUS - ITEM BALANCE.esp';

// Keywords vanilla confirmadas em Skyrim.esm (master index 0)
const KW_ARMOR_CLOTHING = 0x0006bbe8;
const KW_VENDOR_CLOTHING = 0x0008f95b;
const KW_ARMOR_JEWELRY = 0x0006bbe9;
const KW_VENDOR_JEWELRY = 0x0008f95a;
const KW_CLOTHING_BODY = 0x000a8657;
const KW_CLOTHING_CIRCLET = 0x0010cd08;
const KW_CLOTHING_RING = 0x0010cd09;
const KW_CLOTHING_NECKLACE = 0x0010cd0a;
const KW_CLOTHING_HEAD = 0x0010cd11;
const KW_CLOTHING_FEET = 0x0010cd12;
const KW_CLOTHING_HANDS = 0x0010cd13;
const KW_DISALLOW_ENCHANTING = 0x000c27bd;

const KW_REMOVE_ARMOR = new Set([
  0x06bbd2, 0x06bbd3, 0x08f959, 0x06c0ec, 0x06c0ed, 0x06c0ee, 0x06c0ef,
  0x06bbd8, 0x06bbd9, 0x06bbda, 0x06bbdb, 0x06bbdc, 0x06bbdd, 0x06bbde,
  0x06bbe1, 0x06bbe2, 0x06bbe3, 0x06bbe4, 0x06bbe5, 0x06bbe6, 0x06bbe7,
  0x0914ea, 0x0965b2
]);

const REMOVALS = new Set(REGRAS.removerLocalFormIds.map(h => parseInt(h, 16)));
const STRIP_ENCH = new Set(REGRAS.removerEncantamentoEmbutidoLocalFormIds.map(h => parseInt(h, 16)));
const DISALLOW_ENCH = new Set(REGRAS.bloquearEncantamentoLocalFormIds.map(h => parseInt(h, 16)));

function parseArgs(argv) {
  const args = { dataDir: null, adminItems: null, dryRun: false, noBackup: false };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--data-dir') args.dataDir = argv[++i];
    else if (a === '--admin-items') args.adminItems = argv[++i];
    else if (a === '--dry-run') args.dryRun = true;
    else if (a === '--no-backup') args.noBackup = true;
    else if (a === '--help' || a === '-h') {
      console.log('Uso: node scripts/apply-apachii-correcoes.cjs --data-dir <pasta> [--admin-items <json>] [--dry-run] [--no-backup]');
      process.exit(0);
    }
  }
  if (!args.dataDir) {
    console.error('Erro: informe --data-dir <pasta-com-os-plugins>');
    process.exit(1);
  }
  return args;
}

function makeSubrecord(sig, payload) {
  const h = Buffer.alloc(6);
  h.write(sig, 0, 4, 'ascii');
  h.writeUInt16LE(payload.length, 4);
  return Buffer.concat([h, payload]);
}

function parseSubrecords(subBuf) {
  const subs = [];
  let p = 0;
  let nextExt = null;
  while (p + 6 <= subBuf.length) {
    const sig = subBuf.toString('ascii', p, p + 4);
    let sz = subBuf.readUInt16LE(p + 4);
    if (sig === 'XXXX' && sz === 4) {
      nextExt = subBuf.readUInt32LE(p + 6);
      subs.push({ sig, payload: Buffer.from(subBuf.subarray(p + 6, p + 10)) });
      p += 10;
      continue;
    }
    if (nextExt !== null) {
      sz = nextExt;
      nextExt = null;
    }
    subs.push({ sig, payload: Buffer.from(subBuf.subarray(p + 6, p + 6 + sz)) });
    p += 6 + sz;
  }
  return subs;
}

function serializeSubrecords(subs) {
  const parts = [];
  for (const s of subs) {
    if (s.payload.length > 0xffff) {
      const xxxx = Buffer.alloc(4);
      xxxx.writeUInt32LE(s.payload.length, 0);
      parts.push(makeSubrecord('XXXX', xxxx));
      const h = Buffer.alloc(6);
      h.write(s.sig, 0, 4, 'ascii');
      h.writeUInt16LE(0, 4);
      parts.push(h, s.payload);
    } else {
      parts.push(makeSubrecord(s.sig, s.payload));
    }
  }
  return Buffer.concat(parts);
}

function rebuildRecord(origHeader24, newSubBuf) {
  const hdr = Buffer.from(origHeader24);
  hdr.writeUInt32LE(newSubBuf.length, 4);
  const flags = hdr.readUInt32LE(8) & ~0x00040000;
  hdr.writeUInt32LE(flags >>> 0, 8);
  return Buffer.concat([hdr, newSubBuf]);
}

function getRecordSubBuffer(buf, q, rsz, flags) {
  const raw = buf.subarray(q + 24, q + 24 + rsz);
  return (flags & 0x40000) ? zlib.inflateSync(raw.subarray(4)) : raw;
}

function buildClothKeywords(oldKwList, bodySlots, disallowEnch) {
  const kept = oldKwList.filter(kw => !KW_REMOVE_ARMOR.has(kw));
  const add = kw => { if (!kept.includes(kw)) kept.push(kw); };
  add(KW_ARMOR_CLOTHING);
  add(KW_VENDOR_CLOTHING);

  const hasSlotKw = kept.some(kw =>
    [KW_CLOTHING_BODY, KW_CLOTHING_HEAD, KW_CLOTHING_HANDS, KW_CLOTHING_FEET, KW_CLOTHING_RING, KW_CLOTHING_NECKLACE, KW_CLOTHING_CIRCLET].includes(kw)
  );
  if (!hasSlotKw) {
    if ((bodySlots & 0x4) !== 0) add(KW_CLOTHING_BODY);
    else if ((bodySlots & 0x8) !== 0) add(KW_CLOTHING_HANDS);
    else if ((bodySlots & 0x80) !== 0) add(KW_CLOTHING_FEET);
    else if ((bodySlots & 0x40) !== 0) { add(KW_CLOTHING_RING); add(KW_ARMOR_JEWELRY); add(KW_VENDOR_JEWELRY); }
    else if ((bodySlots & 0x20) !== 0) { add(KW_CLOTHING_NECKLACE); add(KW_ARMOR_JEWELRY); add(KW_VENDOR_JEWELRY); }
    else if ((bodySlots & 0x1000) !== 0) { add(KW_CLOTHING_CIRCLET); add(KW_ARMOR_JEWELRY); add(KW_VENDOR_JEWELRY); }
    else if ((bodySlots & 0x3803) !== 0) add(KW_CLOTHING_HEAD);
    else add(KW_CLOTHING_BODY);
  }
  if (disallowEnch) add(KW_DISALLOW_ENCHANTING);
  return kept;
}

function patchPlugin(filePath, isMasterSelf) {
  const buf = fs.readFileSync(filePath);
  if (buf.toString('ascii', 0, 4) !== 'TES4') throw new Error('Arquivo TES4 inválido: ' + filePath);
  const tes4Size = buf.readUInt32LE(4);
  const tes4Hdr = Buffer.from(buf.subarray(0, 24));
  const tes4Subs = parseSubrecords(buf.subarray(24, 24 + tes4Size));
  const masters = tes4Subs.filter(s => s.sig === 'MAST').map(s => s.payload.toString('utf8', 0, Math.max(0, s.payload.length - 1)));
  const apByte = isMasterSelf ? masters.length : masters.findIndex(m => m.toLowerCase() === ESM_NAME.toLowerCase());
  if (apByte < 0) throw new Error(`Master ${ESM_NAME} não encontrado em ${filePath}`);

  const stats = {
    file: path.basename(filePath),
    apByte,
    armoRemoved: 0,
    armoConvertedToCloth: 0,
    armoZeroedAR: 0,
    armoStrippedEnch: 0,
    armoDisallowEnchAdded: 0,
    cobjRemoved: 0,
    contEntriesRemoved: 0,
    otftEntriesRemoved: 0,
    changed: false
  };

  let pos = 24 + tes4Size;
  const outChunks = [];
  let deltaRecs = 0;

  while (pos + 24 <= buf.length) {
    const sig = buf.toString('ascii', pos, pos + 4);
    const sz = buf.readUInt32LE(pos + 4);
    if (sig !== 'GRUP') {
      outChunks.push(buf.subarray(pos, pos + 24 + sz));
      pos += 24 + sz;
      continue;
    }
    const label = buf.toString('ascii', pos + 8, pos + 12);
    const gtype = buf.readUInt32LE(pos + 12);
    const end = pos + sz;

    if (gtype === 0 && ['ARMO', 'COBJ', 'CONT', 'OTFT'].includes(label)) {
      const grupHdr = Buffer.from(buf.subarray(pos, pos + 24));
      const recChunks = [];
      let q = pos + 24;

      while (q + 24 <= end) {
        const rsig = buf.toString('ascii', q, q + 4);
        const rsz = buf.readUInt32LE(q + 4);
        const flags = buf.readUInt32LE(q + 8);
        const fid = buf.readUInt32LE(q + 12);
        const rawRec = buf.subarray(q, q + 24 + rsz);
        const local = fid & 0xffffff;
        const modByte = fid >>> 24;

        if (label === 'ARMO' && rsig === 'ARMO' && modByte === apByte) {
          if (REMOVALS.has(local)) {
            stats.armoRemoved++;
            stats.changed = true;
            deltaRecs--;
            q += 24 + rsz;
            continue;
          }
          if ((flags & 0x4) !== 0) {
            recChunks.push(rawRec);
            q += 24 + rsz;
            continue;
          }

          const subBuf = getRecordSubBuffer(buf, q, rsz, flags);
          let subs = parseSubrecords(subBuf);

          let bodySlots = 0, oldArmorType = -1, oldDnam = 0, oldKw = [];
          let hasBod2 = false, hasDnam = false, hasEitm = false;
          for (const s of subs) {
            if (s.sig === 'BOD2' && s.payload.length >= 8) {
              bodySlots = s.payload.readUInt32LE(0);
              oldArmorType = s.payload.readUInt32LE(4);
              hasBod2 = true;
            } else if (s.sig === 'DNAM' && s.payload.length >= 4) {
              oldDnam = s.payload.readUInt32LE(0);
              hasDnam = true;
            } else if (s.sig === 'EITM') {
              hasEitm = true;
            } else if (s.sig === 'KWDA') {
              for (let k = 0; k + 4 <= s.payload.length; k += 4) oldKw.push(s.payload.readUInt32LE(k));
            }
          }

          const stripEnchNow = STRIP_ENCH.has(local) && hasEitm;
          const disallowEnch = DISALLOW_ENCH.has(local);
          const newKw = buildClothKeywords(oldKw, bodySlots, disallowEnch);
          const kwChanged = newKw.length !== oldKw.length || newKw.some((v, i) => v !== oldKw[i]);
          const typeChanged = hasBod2 && oldArmorType !== 2;
          const arChanged = hasDnam ? oldDnam !== 0 : true;

          if (typeChanged || arChanged || kwChanged || stripEnchNow) {
            stats.changed = true;
            if (typeChanged) stats.armoConvertedToCloth++;
            if (arChanged) stats.armoZeroedAR++;
            if (stripEnchNow) {
              subs = subs.filter(s => s.sig !== 'EITM' && s.sig !== 'EAMT');
              stats.armoStrippedEnch++;
            }
            if (disallowEnch && !oldKw.includes(KW_DISALLOW_ENCHANTING)) stats.armoDisallowEnchAdded++;

            for (const s of subs) {
              if (s.sig === 'BOD2' && s.payload.length >= 8) s.payload.writeUInt32LE(2, 4);
              else if (s.sig === 'DNAM' && s.payload.length >= 4) s.payload.writeUInt32LE(0, 0);
            }
            if (!hasDnam) subs.push({ sig: 'DNAM', payload: Buffer.alloc(4) });
            if (kwChanged) {
              const ksizBuf = Buffer.alloc(4);
              ksizBuf.writeUInt32LE(newKw.length, 0);
              const kwdaBuf = Buffer.alloc(newKw.length * 4);
              newKw.forEach((kw, idx) => kwdaBuf.writeUInt32LE(kw >>> 0, idx * 4));
              const kwIdx = subs.findIndex(s => s.sig === 'KSIZ' || s.sig === 'KWDA');
              subs = subs.filter(s => s.sig !== 'KSIZ' && s.sig !== 'KWDA');
              const insertAt = kwIdx >= 0 ? Math.min(kwIdx, subs.length) : subs.length;
              subs.splice(insertAt, 0, { sig: 'KSIZ', payload: ksizBuf }, { sig: 'KWDA', payload: kwdaBuf });
            }
            recChunks.push(rebuildRecord(buf.subarray(q, q + 24), serializeSubrecords(subs)));
            q += 24 + rsz;
            continue;
          }
        } else if (label === 'COBJ' && rsig === 'COBJ') {
          const subBuf = getRecordSubBuffer(buf, q, rsz, flags);
          const subs = parseSubrecords(subBuf);
          const refsRemoved = subs.some(s =>
            (s.sig === 'CNAM' || s.sig === 'CNTO') && s.payload.length >= 4 &&
            (s.payload.readUInt32LE(0) >>> 24) === apByte && REMOVALS.has(s.payload.readUInt32LE(0) & 0xffffff)
          );
          if (refsRemoved) {
            stats.cobjRemoved++;
            stats.changed = true;
            deltaRecs--;
            q += 24 + rsz;
            continue;
          }
        } else if (label === 'CONT' && rsig === 'CONT') {
          const subBuf = getRecordSubBuffer(buf, q, rsz, flags);
          const subs = parseSubrecords(subBuf);
          let removedHere = 0;
          const newSubs = [];
          for (const s of subs) {
            if (s.sig === 'CNTO' && s.payload.length >= 4) {
              const refId = s.payload.readUInt32LE(0);
              if ((refId >>> 24) === apByte && REMOVALS.has(refId & 0xffffff)) {
                removedHere++;
                continue;
              }
            }
            newSubs.push(s);
          }
          if (removedHere > 0) {
            stats.contEntriesRemoved += removedHere;
            stats.changed = true;
            const remainingCnto = newSubs.filter(s => s.sig === 'CNTO').length;
            const finalSubs = [];
            for (const s of newSubs) {
              if (s.sig === 'COCT' && s.payload.length >= 4) {
                if (remainingCnto === 0) continue;
                const b = Buffer.alloc(4);
                b.writeUInt32LE(remainingCnto, 0);
                finalSubs.push({ sig: 'COCT', payload: b });
              } else finalSubs.push(s);
            }
            recChunks.push(rebuildRecord(buf.subarray(q, q + 24), serializeSubrecords(finalSubs)));
            q += 24 + rsz;
            continue;
          }
        } else if (label === 'OTFT' && rsig === 'OTFT') {
          const subBuf = getRecordSubBuffer(buf, q, rsz, flags);
          const subs = parseSubrecords(subBuf);
          let removedHere = 0;
          for (const s of subs) {
            if (s.sig === 'INAM') {
              const keptIds = [];
              for (let k = 0; k + 4 <= s.payload.length; k += 4) {
                const refId = s.payload.readUInt32LE(k);
                if ((refId >>> 24) === apByte && REMOVALS.has(refId & 0xffffff)) removedHere++;
                else keptIds.push(refId);
              }
              if (removedHere > 0) {
                const newInam = Buffer.alloc(keptIds.length * 4);
                keptIds.forEach((id, idx) => newInam.writeUInt32LE(id >>> 0, idx * 4));
                s.payload = newInam;
              }
            }
          }
          if (removedHere > 0) {
            stats.otftEntriesRemoved += removedHere;
            stats.changed = true;
            recChunks.push(rebuildRecord(buf.subarray(q, q + 24), serializeSubrecords(subs)));
            q += 24 + rsz;
            continue;
          }
        }

        recChunks.push(rawRec);
        q += 24 + rsz;
      }

      const body = Buffer.concat(recChunks);
      if (body.length === 0) {
        deltaRecs--;
      } else {
        grupHdr.writeUInt32LE(24 + body.length, 4);
        outChunks.push(grupHdr, body);
      }
      pos = end;
    } else {
      outChunks.push(buf.subarray(pos, end));
      pos = end;
    }
  }

  const hedr = tes4Subs.find(s => s.sig === 'HEDR');
  if (hedr && hedr.payload.length >= 12) {
    const oldNum = hedr.payload.readUInt32LE(4);
    const newNum = oldNum + deltaRecs;
    hedr.payload.writeUInt32LE(newNum >>> 0, 4);
    stats.hedrNumRecords = `${oldNum} -> ${newNum}`;
  }
  const newTes4SubBuf = serializeSubrecords(tes4Subs);
  tes4Hdr.writeUInt32LE(newTes4SubBuf.length, 4);
  return { outBuf: Buffer.concat([tes4Hdr, newTes4SubBuf, ...outChunks]), stats };
}

function main() {
  const args = parseArgs(process.argv);
  const esmPath = path.join(args.dataDir, ESM_NAME);
  const balPath = path.join(args.dataDir, BAL_NAME);

  if (!fs.existsSync(esmPath)) throw new Error('Não encontrado: ' + esmPath);
  if (!fs.existsSync(balPath)) throw new Error('Não encontrado: ' + balPath);

  const esmRes = patchPlugin(esmPath, true);
  const balRes = patchPlugin(balPath, false);

  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 15);
  if (!args.dryRun) {
    if (!args.noBackup) {
      if (esmRes.stats.changed) fs.copyFileSync(esmPath, `${esmPath}.bak-${stamp}`);
      if (balRes.stats.changed) fs.copyFileSync(balPath, `${balPath}.bak-${stamp}`);
    }
    if (esmRes.stats.changed) fs.writeFileSync(esmPath, esmRes.outBuf);
    if (balRes.stats.changed) fs.writeFileSync(balPath, balRes.outBuf);
  }

  let adminItemsRemoved = 0;
  if (args.adminItems && fs.existsSync(args.adminItems)) {
    const raw = JSON.parse(fs.readFileSync(args.adminItems, 'utf8'));
    const filterFn = x => {
      if (x && x.category === 'ARMO' && typeof x.descriptor === 'string' && x.descriptor.endsWith(':' + ESM_NAME)) {
        const local = parseInt(x.descriptor.split(':')[0], 16);
        if (REMOVALS.has(local)) { adminItemsRemoved++; return false; }
      }
      return true;
    };
    const next = Array.isArray(raw) ? raw.filter(filterFn) : (Array.isArray(raw.items) ? { ...raw, items: raw.items.filter(filterFn) } : raw);
    if (!args.dryRun && adminItemsRemoved > 0) {
      if (!args.noBackup) fs.copyFileSync(args.adminItems, `${args.adminItems}.bak-${stamp}`);
      fs.writeFileSync(args.adminItems, JSON.stringify(next, null, 2), 'utf8');
    }
  }

  console.log(JSON.stringify({
    mode: args.dryRun ? 'dry-run' : 'applied',
    esm: esmRes.stats,
    itemBalance: balRes.stats,
    adminItemsRemoved
  }, null, 2));
}

main();
