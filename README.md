# Gantt AWP — Custom Visual para Power BI

Visual personalizado de Gantt Hierárquico para Power BI, desenvolvido com `powerbi-visuals-tools` v7 e TypeScript.  
Suporta múltiplos níveis de hierarquia (AWP), datas planejadas/reais, baseline, dependências entre atividades e status colorido.

---

## Histórico de Versões

### V3 — Customização Dinâmica de Colunas e Refinamento de Legibilidade
> Branch: `V3`

**Novo card "Colunas" no painel de formatação**
- Toggles para ocultar/exibir individualmente as colunas **Cronograma**, **Status** e **%**
- Controles de largura independente (em pixels) para cada coluna: Atividade, Cronograma, Status e %
- Configuração separada de tamanho de fonte para rótulos de atividade e para datas
- A largura total da sidebar recalcula dinamicamente — o Gantt expande automaticamente para preencher o espaço remanescente

**Melhorias de legibilidade no Cronograma**
- Fonte das datas padrão reduzida de 9px → 8px para eliminar corte com ellipsis
- Separador de data compactado (`→` sem espaços) — economiza ~10px por linha, evitando truncamento no padrão `13/12/25→31/01/26`
- Usuário pode ajustar a fonte das datas de 6 a 13px ou expandir a largura da coluna conforme necessidade

**Compactação e layout responsivo**
- Sidebar com `min-width` dinâmico: ocultar colunas libera espaço real para o gráfico
- Layout calculado via injeção de `<style>` em tempo real a cada ciclo de formatação — sem re-render completo do DOM

---

### V2 — Refinamento de UX e Correções de Data-Binding
> Branch: `V2`

**Melhorias de Layout**
- Título estático "AWP GANTT" removido da toolbar; botões de controle alinhados à esquerda, ganhando mais respiro visual
- Coluna **Cronograma** agora exibe dois pares de datas lado a lado:
  - `PL` (amber) → Início Planejado → Fim Planejado
  - `RL` (verde) → Início Real → Fim Real
  - Exibe `--/--/--` quando a data não existe, mantendo a estrutura visual fixada

**Sistema de Faixas Laterais (Régua de Hierarquia)**
- Substituído o `border-left` simples por um sistema de _strips_ cumulativas estilo "régua"
- Cada linha exibe uma faixa colorida para **cada nível ancestral** — criando efeito visual de profundidade
  - L1 (azul) aparece em todas as linhas descendentes
  - L2 (verde) aparece sobre L1 nas linhas de nível 2 e filhos
  - L3+ continua o empilhamento à direita
- Cabeçalho fixo tem spacer sincronizado com a profundidade máxima dos dados
- Cores configuráveis pelo painel de formatação (border de cada nível)

**Zoom Inteligente (Compact Mode)**
- Abaixo de 16px/dia: números de dias e grid diário são ocultados automaticamente
- Apenas rótulos de mês (`JAN/26`, `FEV/26`) ficam visíveis, centralizados sobre o span do mês
- Grid exibe apenas linhas de limite mensal — eliminando ruído visual no zoom out

**Barras de Resumo — Estilo Primavera P6**
- Nós hierárquicos (não-folha) renderizados via SVG com o formato P6 clássico:
  - Retângulo fino (cap) + dois triângulos nas extremidades apontando para baixo
- Sem texto nas barras summary — rótulo de tarefa apenas nas atividades folha
- Baseline (barra de planejamento) exibida somente nas atividades folha

**Correções de Bug**
- **Rollup de datas corrigido**: itens de agrupamento como "Mecânica" exibiam `--/--/----` mesmo com filhos com datas válidas
  - Causa: flag `isLeaf` ficava `true` e impedia a agregação `MIN/MAX` de descer pelos filhos
  - Correção: `isLeaf` é atualizado a cada parse; `agg()` agrega sempre que houver filhos, independente do flag
- **`actualColor` respeitado**: a cor escolhida pelo usuário no painel de formatação agora é aplicada diretamente nas barras reais (antes, a paleta por nível ignorava a escolha do usuário)

---

### V1 — Implementação Inicial
> Branch: `V1`

- Scaffolding do projeto com `pbiviz new GanttChart --template table`
- Implementação completa do visual (~745 linhas TypeScript):
  - 9 data roles: `category` (hierarquia), `uniqueId`, `plannedStart`, `plannedEnd`, `actualStart`, `actualEnd`, `completion`, `status`, `predecessors`
  - DataView mapping: `table` com `top: 30000`
  - Hierarquia multinível com expand/collapse por nó ou por nível global
  - Barras planejadas (baseline) e reais com overlay de percentual de conclusão
  - Setas SVG de dependências entre atividades (Finish-to-Start)
  - Linha de "Hoje" configurável
  - Zoom (8px a 120px/dia), scroll sincronizado sidebar ↔ timeline
  - Painel de formatação: 5 cards (Geral, Sidebar, Barras, Grade, Linha de Hoje)
- Suporte a status com cores: OK (verde), Crítico (vermelho), Atraso (amarelo), Aguardando (cinza)
- Autor: Patrick Tamura / patricktamura95@gmail.com

---

## Estrutura de Arquivos

```
ganttChart/
├── src/
│   ├── visual.ts          # Lógica principal (~850 linhas)
│   └── settings.ts        # Modelo de formatação (6 cards)
├── style/
│   └── visual.less        # Estilos completos
├── capabilities.json      # Data roles + objetos de formatação
├── pbiviz.json            # Metadados do visual
├── package.json
└── tsconfig.json
```

## Data Roles

| Role | Tipo | Descrição |
|------|------|-----------|
| `category` | Grouping (múltiplos) | Colunas de hierarquia (nível 1, 2, 3...) |
| `uniqueId` | Grouping | ID único da atividade (para dependências) |
| `plannedStart` | Measure | Data de início planejada |
| `plannedEnd` | Measure | Data de fim planejada |
| `actualStart` | Measure | Data de início real |
| `actualEnd` | Measure | Data de fim real |
| `completion` | Measure | Percentual de conclusão (0-100) |
| `status` | Grouping | Status textual (OK, Crítico, Atraso, Aguardando) |
| `predecessors` | Grouping | IDs predecessores separados por vírgula |

## Como usar

### Desenvolvimento
```bash
npm install
pbiviz start        # dev server em https://localhost:8080
```

### Build para produção
```bash
pbiviz package      # gera .pbiviz em dist/
```

O arquivo `.pbiviz` gerado em `dist/` pode ser importado diretamente no Power BI Desktop ou Service via **Importar visual de um arquivo**.

---

**Ferramentas**: Node.js 22 · powerbi-visuals-tools 7.0.2 · TypeScript 5.5 · D3.js 7.9 (instalado, não utilizado diretamente)
