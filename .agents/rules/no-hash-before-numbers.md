---
trigger: always_on
description: Interdire le préfixe '#' devant les numéros et identifiants dans l'interface utilisateur.
---

# Règle d'affichage des numéros et identifiants

- **Ne jamais afficher le symbole `#` devant un numéro ou un identifiant** dans l'interface utilisateur (web, mobile et back-office), par exemple :
  - Écrire `Commande {order.orderNumber}` ou `{order.id}` (jamais `#{order.orderNumber}` ni `#{order.id}`).
  - Écrire `Signalement {report.id}` (jamais `Signalement #{report.id}`).
  - Écrire `Annonce {product.id}` / `Article {product.id}` (jamais `Annonce #{product.id}`).
  - Écrire `{idx + 1}` pour les rangs/classements (jamais `#{idx + 1}`).
- Cette règle ne concerne pas les codes couleur hexadécimaux CSS/SVG (`#7E22CE`), les ancres HTML (`href="#"`) ni les références SVG (`url(#...)`).
