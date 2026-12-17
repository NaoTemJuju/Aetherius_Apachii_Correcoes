# Aetherius_Apachii_Correcoes

Pacote de correções, limpeza e balanceamento do **Apachii Divine Elegance Store** para o projeto **Aetherius** (Skyrim SE/AE + SkyMP).

## O que este pacote faz

Sobre a base oficial (`Apachii_DivineEleganceStore.esm` + `AETHERIUS - ITEM BALANCE.esp`, originalmente com **720** itens `ARMO` jogáveis efetivos da Apachii):

- **Remove 190 itens** (tanto do `.esm` quanto dos overrides de `AETHERIUS - ITEM BALANCE.esp`, limpando `COBJ` e `CONT` no `.esm` para zero referências órfãs):
  - **DE Black Knight / Preto Knight** (16 peças, incluindo os 4 elmos `BlackKnighHelmetOpen/Closed`)
  - **Bloodrayne / Rayne** (10 peças)
  - **Conjunto Cowboy (`Alexis`)**, mantendo apenas os **6 cabelos** (16 removidos)
  - **Conjunto Hermos** por completo (7 peças)
  - **Conjunto Ébano de Atmoran** (4 peças; *Atmoran de Aço* preservado)
  - **Conjunto Isisha** — removidos peito, bota e luva (3 peças; mantidos *Isisha Fur* e os 5 cabelos)
  - **Pirata Salto Alto** (`DE Pirate Armor HighHeels`, 1 peça; demais peças *Pirate* preservadas)
  - **Variantes Armor duplicadas** de itens que já possuem versão Cloth (95 peças)
  - **Variantes encantadas duplicadas** de itens que possuem versão sem encantamento (38 peças; e removido o encantamento acidental `EITM` de `012afa`)
- **Regra superior (100% Cloth com defesa 0):** todos os **530** itens jogáveis restantes do Divine Elegance são `Clothing` (`BOD2.ArmorType = 2`) com `ArmorRating = 0` (`DNAM = 0`) e keywords de roupa (`ArmorClothing` + `VendorItemClothing`, sem `ArmorLight`/`ArmorHeavy`).
- **Bloqueio de encantamento (`MagicDisallowEnchanting` = `0x000C27BD`):** aplicado em **150** itens fora dos 6 slots encantáveis do Skyrim vanilla (capas, peles, xales, brincos, cintos, bolsas, ombreiras, chokers, braceletes/armlets, incluindo `DE Freja Bracers` / `DE Freja Steel Armlets`, além de cabelos, perucas, véus com cabelo e capas com cabelo).

## Guia de Integração para o Dev (Sem Quebrar Nada)

Veja o guia completo no mesmo padrão de `Aetherius_Forja` e `Aetherius_Roda_Animacoes`:

- [`integrations/aetherius-ui-northstar/ATUALIZACAO-E-MIGRACAO-DEV.md`](integrations/aetherius-ui-northstar/ATUALIZACAO-E-MIGRACAO-DEV.md)

## Uso rápido (Patch cirúrgico em qualquer base oficial)

```bash
# 1. Simular sem alterar arquivos
node scripts/apply-apachii-correcoes.cjs --data-dir "<pasta-dos-plugins>" --admin-items "<admin-items-official.json>" --dry-run

# 2. Aplicar com backup automático (toca SOMENTE registros da Apachii)
node scripts/apply-apachii-correcoes.cjs --data-dir "<pasta-dos-plugins>" --admin-items "<admin-items-official.json>"

# 3. Validar integridade binária e todas as regras
node scripts/verify-apachii-correcoes.cjs --data-dir "<pasta-dos-plugins>" --admin-items "<admin-items-official.json>"
```

## Estrutura do repositório

- `integrations/aetherius-ui-northstar/ATUALIZACAO-E-MIGRACAO-DEV.md`: guia completo de atualização e migração para o dev do servidor oficial.
- `integrations/aetherius-ui-northstar/Data/`: plugins prontos (`Apachii_DivineEleganceStore.esm` e `AETHERIUS - ITEM BALANCE.esp`) com hashes em `manifests/checksums.sha256`.
- `config/regras-apachii.json`: lista declarativa exata das remoções e bloqueios.
- `scripts/apply-apachii-correcoes.cjs` e `scripts/verify-apachii-correcoes.cjs`: aplicação cirúrgica idempotente e validação independente.
- `manifests/itens-removidos-190.json` e `manifests/itens-mantidos-530.json`: auditoria completa item a item.
