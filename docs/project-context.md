# Contexto do projecto

## Objectivo

MVP para **Frederico Santos** e um grupo privado: acompanhar coleções **Riftbound**, valor de portfolio em **EUR**, visibilidade entre amigos, marcador de partidas (Play) e entrada rápida de cartas (scan multi-carta).

## Decisões fixas (v1)

| Tema | Decisão |
|------|---------|
| Jogo | Só Riftbound; coluna `game` preparada para mais TCGs |
| Acesso | Convite obrigatório no registo |
| Preços | Cache diário RiftHunt / Cardmarket EUR — sem OAuth Cardmarket |
| Scan | Foto da mesa com câmara nativa (até 6 cartas, deteção e endireitamento automáticos com OpenCV.js), câmara ao vivo (1–14 por lote) ou ficheiros (2–14); reconhecimento por número de coleção e nome; confirmação em lote |
| Hosting | Online; não offline-first |

## Fora de âmbito (v1)

- Outros TCGs, trades, sync de stock marketplace, modo offline completo.

## Extensões futuras

- Cron hosteado, notificações de preço, crops automáticos na imagem, Supabase Storage para fotos, RLS fino nas tabelas.

## Repo

- Origin draft: `tmp-a457f8e4de55188b` → nome público previsto `riftbound-portfolio`.
- `sealed-up` é legado unrelated — não misturar.