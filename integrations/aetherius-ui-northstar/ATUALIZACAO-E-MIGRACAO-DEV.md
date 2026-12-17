# Guia de Atualização e Integração Incremental — AETHERIUS APACHII CORREÇÕES (Divine Elegance Store)

> **Público-alvo:** Desenvolvedor responsável pela integração no servidor oficial (`AetheriusUI_Northstar` / `aetherius-server` / SkyMP + modpack oficial).  
> **Base de comparação:** versão em produção na `AETHERIUS - REVISAO TRADUCAO PT-BR` / `AETHERIUS - TRADUCAO PT-BR` (`Apachii_DivineEleganceStore.esm` com `467` `ARMO` + `AETHERIUS - ITEM BALANCE.esp` com `384` overrides da Apachii = `720` peças jogáveis efetivas).  
> **O que este update entrega:** Limpeza completa de **190 armaduras/variantes duplicadas ou fora de escopo**, conversão de **100% das 530 peças restantes do Divine Elegance para `Clothing` (`ArmorRating = 0`, keywords de roupa)** e aplicação de **`MagicDisallowEnchanting` (`0x000C27BD`) em 150 peças** fora dos 6 slots encantáveis do Skyrim vanilla (além de cabelos/perucas/capas com cabelo e braceletes Freja).

---

## 1. Resumo Executivo: O que muda no Cliente vs. Servidor Oficial

| Camada | Precisa atualizar? | Risco de sobrescrever / voltar updates do servidor oficial? |
|---|---|---|
| **Código-fonte Backend (`aetherius-server` / `gamemode/`)** | **Não exige alteração.** Zero *breaking changes* no gamemode ou no protocolo SkyMP. | **Nenhum.** Não toque no código do servidor. |
| **Código-fonte Cliente (`aetherius-client` / `skymp5-client.js`)** | **Não exige alteração.** | **Nenhum.** |
| **Load Order (`plugins.txt` / `loadorder.txt` / `server-settings.json`)** | **Não muda nenhum slot.** Mesmos plugins, mesma ordem, zero ESP/ESL novo. | **Nenhum.** Zero remapeamento de FormIDs existentes. |
| **BSAs / Meshes / Texturas / Traduções DSD** | **Não exige alteração.** Os `.bsa` (`Apachii_DivineEleganceStore.bsa` / `- Textures.bsa`) permanecem intactos. | **Nenhum.** |
| **Plugins (`Apachii_DivineEleganceStore.esm` e `AETHERIUS - ITEM BALANCE.esp`)** | **Sim (obrigatório) no Modpack Cliente E em `server/data/`.** | **Atenção:** se o oficial já tiver edições mais novas em **outros mods** dentro de `AETHERIUS - ITEM BALANCE.esp`, **use a Opção A (script cirúrgico)** na [Seção 4](#4-como-integrar-no-servidor-oficial-sem-quebrar-nada) — ele altera **exclusivamente** registros cujo master é `Apachii_DivineEleganceStore.esm` e preserva 100% dos demais mods. |
| **Catálogo do Painel Admin (`config/admin-items-official.json`)** | **Sim (recomendado).** Remover os 190 descritores excluídos para não aparecerem no painel F7. | **Nenhum.** O próprio script cirúrgico suporta `--admin-items` para remover apenas esses 190 itens. |
| **Banco PostgreSQL (`character_inventory` / `inventory_pending_deliveries`)** | **Opcional (higienização).** Remover os 190 FormIDs excluídos caso algum jogador os possua no inventário ou fila. | **Nenhum**, usando a query filtrada da [Seção 4.3](#43-higienização-opcional-no-postgresql-e-changeforms). |

> **Regra de ouro para não voltar updates do servidor oficial:** se `AETHERIUS - ITEM BALANCE.esp` no servidor oficial recebeu ajustes de outros mods após esta base, **NÃO copie** o arquivo pronto por cima. Rode `node scripts/apply-apachii-correcoes.cjs --data-dir <pasta-oficial> --admin-items <admin-items-official.json>` diretamente sobre os arquivos oficiais: o script é idempotente, gera backup automático e modifica **somente** registros de `Apachii_DivineEleganceStore.esm`.

---

## 2. Lista Exata dos Arquivos do Pacote

### 2.1. Plugins Prontos (`integrations/aetherius-ui-northstar/Data/`) — **2 arquivos**

*(Mesma base oficial `AETHERIUS - REVISAO TRADUCAO PT-BR` — copie para o mod vencedor no Modpack Cliente **e** para `server/data/`, ou aplique via script cirúrgico na Seção 4.1.)*

| Status | Arquivo (`Data/` do Modpack e `server/data/`) | Tamanho | SHA-256 | O que mudou |
|---|---|---|---|---|
| **Modificado** | `Apachii_DivineEleganceStore.esm` | `1128150` bytes | `EFB4BE04BDBEB35966BA2190CB1F7184AFB3A373DCA3B108A942B53DB474FEB6` | Remove `5` `ARMO` duplicados/salto alto (`Dettlaff*` Armor + `Pirate_HH`), limpa `10` receitas `COBJ` e `5` entradas `CNTO` em baús que apontavam para itens removidos, normaliza todos os `455` `ARMO` jogáveis presentes no `.esm` para `Clothing` (`AR=0`) e aplica `MagicDisallowEnchanting` nos itens fora dos slots vanilla. |
| **Modificado** | `AETHERIUS - ITEM BALANCE.esp` | `3328489` bytes | `8C8F791C23AF1262E6E114436213CE110BA38D6757C141D2A635C758E4A4E9B8` | Remove os `190` overrides `ARMO` da Apachii (eliminando a ressurreição de itens removidos do `.esm`), converte todos os `190` overrides restantes da Apachii para `Clothing` (`AR=0`, keywords de roupa), remove o `EITM` acidental de `012afa` (`000_DE_SM_Cloak_WhiteBraidHairNE`) e aplica `MagicDisallowEnchanting` nos itens bloqueados. **Nenhum outro mod do `.esp` foi tocado.** |

### 2.2. Regras, Scripts e Manifestos — **5 arquivos**

| Arquivo | Função |
|---|---|
| `config/regras-apachii.json` | Especificação declarativa exata dos `190` `localFormId` removidos, `1` remoção de encantamento embutido (`012afa`) e `150` `localFormId` com `MagicDisallowEnchanting`. |
| `scripts/apply-apachii-correcoes.cjs` | Patcher binário TES4/Skyrim SE em Node.js **zero-dependência**, idempotente, com `--dry-run`, backup automático e limpeza opcional de `admin-items-official.json`. |
| `scripts/verify-apachii-correcoes.cjs` | Validador independente que audita integridade binária (`TES4`/`GRUP`/`HEDR`) e verifica 100% das regras nos plugins resultantes. |
| `manifests/itens-removidos-190.json` | Lista completa dos `190` itens removidos (`localFormId`, `descriptor`, `editorId`, nome EN/PT-BR e motivo). |
| `manifests/itens-mantidos-530.json` | Lista completa dos `530` itens mantidos (`Clothing`, `AR=0`, `bodySlotsHex`, `permiteEncantamento`). |

---

## 3. Detalhamento Técnico de Todas as Mudanças

### 3.1. Por que ambos os plugins precisam ser atualizados
Na base anterior, `Apachii_DivineEleganceStore.esm` já possuía apenas `467` `ARMO`, porém `AETHERIUS - ITEM BALANCE.esp` carregava `384` overrides referenciando o master `Apachii_DivineEleganceStore.esm` — **ressuscitando 260 registros `ARMO`** (como *Black Knight*, *Bloodrayne*, *Cowboy*, *Hermos* e *Atmoran Ebony*) no jogo e no servidor. Removendo os `190` itens em **ambos** os plugins (junto com suas receitas `COBJ` e entradas `CNTO` em baús no `.esm`), não sobram referências órfãs nem itens ressuscitados.

### 3.2. Resumo dos 190 Itens Removidos (`720 → 530` jogáveis)

| Motivo da Remoção | Qtd. | Descrição |
|---|---:|---|
| **Variantes Armor duplicadas de itens Cloth** | `95` | Mesma peça (`ARMA`/nome idêntico) com versão Cloth e Armor — mantida **somente** a versão Cloth sem encantamento (inclui os 5 anéis Armor, capas *CapeBrooch* Armor, conjuntos *Regis*, *Dettlaff*, *Olgierd*, *Vlodimir*, *Ornate*, *Geels*, *Avallach*, *Dandelion*, *Priscilla*, *Syanna*, *Peacock*, *Lingerie*, botas duplicadas, etc.). |
| **Variantes encantadas duplicadas** | `38` | Armaduras com 2 versões (encantada e `NE`) — removida por completo a versão encantada (35 pares + 3 variantes encantadas de grupos Cloth+Armor; em `012afa` `000_DE_SM_Cloak_WhiteBraidHairNE`, o `EITM` acidental foi limpo e sua gêmea `01cd41` foi removida). |
| **DE Black Knight / Conjunto Preto Knight** | `16` | Todas as peças encantadas e `NE`, incluindo os 4 elmos com typo `BlackKnighHelmetOpen/Closed` (*"Elmo Preto Aberto/Fechado Knigh"*). |
| **Conjunto Cowboy (`Alexis`), exceto cabelos** | `16` | Traje, botas, luvas, cinta de perna, gargantilha, braceletes, 2 chapéus, 2 perneiras e 6 lenços removidos. Os **6 cabelos Cowboy** foram preservados como `Clothing`, `AR=0` e bloqueados para encantamento. |
| **Bloodrayne / Rayne** | `10` | Conjunto pesado, conjunto de couro *Rayne*, *FurCape* e os 2 elmos/cabelos `Bloddrayne`. |
| **Conjunto Hermos** | `7` | Todo o conjunto removido por completo (armadura, luvas, sapatos e 4 cabelos). |
| **Conjunto Ébano de Atmoran** | `4` | `04ba3c`, `04ba3e`, `04ba40`, `04ba46` (*Atmoran Ebony*). O conjunto **Atmoran de Aço** (4 peças) foi preservado como `Clothing`, `AR=0`. |
| **Conjunto Isisha (peito, bota e luva)** | `3` | `0171c4`, `0171c6`, `0171c8` removidos. Mantidos **`DE Isisha Fur`** (`0171cc`) e os **5 cabelos** (`0171ca`, `017735..01773b`) como `Clothing`, `AR=0` e bloqueados para encantamento. |
| **Pirata Salto Alto** | `1` | `00795e` (`DE Pirate Armor HighHeels`) removido. As outras 4 peças *Pirate* foram mantidas como `Clothing`, `AR=0`. |
| **Total removido** | **`190`** | Lista exata em `manifests/itens-removidos-190.json`. |

> **Nota sobre encantamento embutido:** o único item jogável restante que já possuía encantamento próprio sem versão `NE` no mod original é `03b3f6` (`000_DE_FrejaSteelGauntlets`), mantido intencionalmente sem alteração de `EITM` conforme definição do produto.

### 3.3. Regra Superior: 100% Cloth com Defesa 0 (`530/530` jogáveis)
Todos os **530** `ARMO` jogáveis restantes da Apachii (tanto no `.esm` quanto em `AETHERIUS - ITEM BALANCE.esp`) foram normalizados com:
- `BOD2.ArmorType = 2` (`Clothing`)
- `DNAM = 0` (`ArmorRating = 0.0`)
- Remoção de todas as keywords de armadura (`ArmorLight` `0x06BBD3`, `ArmorHeavy` `0x06BBD2`, `VendorItemArmor` `0x08F959`, `ArmorCuirass/Boots/Helmet/Gauntlets/Shield`, `ArmorMaterial*`)
- Inclusão garantida de `ArmorClothing` (`0x0006BBE8`) + `VendorItemClothing` (`0x0008F95B`) + keyword de slot vanilla de roupa/joia (`ClothingBody` `0x000A8657`, `ClothingHead` `0x0010CD11`, `ClothingHands` `0x0010CD13`, `ClothingFeet` `0x0010CD12`, `ClothingRing` `0x0010CD09`, `ClothingNecklace` `0x0010CD0A`, `ClothingCirclet` `0x0010CD08`).

### 3.4. Bloqueio de Encantamento (`MagicDisallowEnchanting` = `0x000C27BD`)
Para impedir acúmulo indevido de encantamentos fora dos 6 slots encantáveis do Skyrim vanilla (peito, bota, luva, capacete/capuz/chapéu/circlet, amuleto e anel), a keyword vanilla **`MagicDisallowEnchanting` (`0x000C27BD`)** foi aplicada em **150 itens**:
- **69 itens em slots não-vanilla:** capas/peles/xales (`0x8000`: 24), brincos/perneira (`0x40000`: 14), braceletes/armlets (`0x10000000`: 14, incluindo `012ad6` `DE Freja Steel Armlets`), chokers/máscaras (`0x2000000`: 8), bolsas/ombreiras/pergaminho (`0x8000000`: 4), cintos (`0x100000`: 3 e `0x80000`: 2).
- **80 cabelos, perucas, véus com cabelo e capas com cabelo:** `71` itens em `0x802` + `9` capas com cabelo (`Silent Mist Cloak`) em `0x2802`.
- **1 bracelete Freja em slot de mão:** `012568` (`DE Freja Bracers`, slot `0x8`).
- **380 itens liberados para encantamento:** apenas peito, bota, luva, capacete/capuz/chapéu/circlet, amuleto, anel e os 5 leques (`0x200`).

---

## 4. Como Integrar no Servidor Oficial Sem Quebrar Nada

### 4.1. Opção A (Recomendada) — Patch Cirúrgico nos Arquivos Oficiais Atuais
Use esta opção se `AETHERIUS - ITEM BALANCE.esp` no servidor oficial já tiver recebido alterações recentes em outros mods. Requer apenas **Node.js** (zero `npm install`):

```bash
# 1. Simular primeiro (dry-run — não grava nada)
node scripts/apply-apachii-correcoes.cjs \
  --data-dir "/caminho/oficial/server/data" \
  --admin-items "/caminho/oficial/server/config/admin-items-official.json" \
  --dry-run

# 2. Aplicar com backup automático (.bak-YYYYMMDD-HHMMSS)
node scripts/apply-apachii-correcoes.cjs \
  --data-dir "/caminho/oficial/server/data" \
  --admin-items "/caminho/oficial/server/config/admin-items-official.json"

# 3. Validar integridade binária e 100% das regras
node scripts/verify-apachii-correcoes.cjs \
  --data-dir "/caminho/oficial/server/data" \
  --admin-items "/caminho/oficial/server/config/admin-items-official.json"
```

Depois, copie **os mesmos 2 plugins gerados** (`Apachii_DivineEleganceStore.esm` e `AETHERIUS - ITEM BALANCE.esp`) para o mod vencedor no Modpack Cliente (mantendo CRC32 idêntico entre cliente e servidor) e regenere o manifesto de hashes do servidor (`aetherius-loadorder.json`) pelo pipeline normal.

### 4.2. Opção B — Puxar os 2 Plugins Prontos Direto pelo Git
Use esta opção **somente** se a base oficial de `AETHERIUS - ITEM BALANCE.esp` ainda for a mesma da `AETHERIUS - REVISAO TRADUCAO PT-BR`:

```bash
git fetch origin
git checkout origin/main -- \
  "integrations/aetherius-ui-northstar/Data/Apachii_DivineEleganceStore.esm" \
  "integrations/aetherius-ui-northstar/Data/AETHERIUS - ITEM BALANCE.esp"
```

Confirme os SHA-256 contra `manifests/checksums.sha256` e atualize tanto o mod vencedor no Modpack Cliente quanto `server/data/`.

### 4.3. Higienização Opcional no PostgreSQL e `changeForms`
Se algum jogador em produção já possuir um dos 190 itens removidos no inventário ou na fila de entrega (`inventory_pending_deliveries`), você pode higienizar no banco usando a lista exata de `config/regras-apachii.json`.

No servidor oficial, o `baseId` inteiro de um item de `Apachii_DivineEleganceStore.esm` é `((apachiiSlot << 24) | localFormId)` (no load order atual, `apachiiSlot = 0x0D` → `218103808 + localFormId`). Antes de rodar qualquer `DELETE` em produção, confirme o slot exato de `Apachii_DivineEleganceStore.esm` no `loadOrder` oficial e faça backup do banco.

---

## 5. Checklist de Validação Pós-Integração

- [ ] **Validador CLI aprovado (`status: "PASS"`):** `node scripts/verify-apachii-correcoes.cjs --data-dir <server/data> --admin-items <admin-items-official.json>` retorna `0` falhas, `playable: 530`, `allClothingZeroAR: true`, `disallowEnchanting: 150`.
- [ ] **CRC32 idêntico entre Cliente e Servidor:** `Apachii_DivineEleganceStore.esm` e `AETHERIUS - ITEM BALANCE.esp` idênticos no mod vencedor do Modpack e em `server/data/` (e `aetherius-loadorder.json` atualizado).
- [ ] **Load order inalterado:** nenhum plugin adicionado, removido ou movido de posição.
- [ ] **Painel Administrativo (F7):** buscar `Black Knight`, `Bloodrayne`, `Hermos`, `Cowboy` (fora os 6 cabelos) e `Ébano Atmoran` não retorna itens removidos.
- [ ] **In-Game — Classificação e Defesa:** peças como *Atmoran de Aço*, *Freja*, *Pirata*, *Casual*, *Radovid*, *Isisha Fur* e *Cabelo Cowboy* aparecem todas como **Roupa (Cloth)** com **Armadura `0`**.
- [ ] **In-Game — Mesa de Encantamento:**
  - Peito, bota, luva, capacete/capuz, amuleto e anel da Apachii **aparecem** normalmente para encantar.
  - Capas, peles (`Isisha Fur`), brincos, cintos, bolsas, braceletes (`DE Freja Bracers` / `DE Freja Steel Armlets`), cabelos/perucas e capas com cabelo **não aparecem** na mesa de encantamento (`MagicDisallowEnchanting`).
- [ ] **Sem regressão em outros mods:** conferir 1 armadura de outro mod editado por `AETHERIUS - ITEM BALANCE.esp` (ex.: vanilla ou *Sentinel*) continua com o balanceamento oficial intacto.
