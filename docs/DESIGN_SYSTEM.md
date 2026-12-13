# Charte Graphique & Design System — ReVibe FliP (US-39)

Ce document définit l'identité visuelle, les tokens partagés Web/Mobile, la bibliothèque de composants réutilisables, les règles de mise en page responsive et les exigences d'accessibilité de **ReVibe FliP**.

---

## 1. Principes de la charte graphique

1. **Clarté et lisibilité immédiate** : hiérarchie visuelle nette (prix en FCFA, état de l'article, localisation, bouton d'action principal) sans surcharge cognitive.
2. **Confiance et transparence (Séquestre)** : mise en avant systématique des repères de sécurité (vert émeraude pour le séquestre validé, ambre pour l'attente, rouge pour les litiges/erreurs).
3. **Cohérence Web & Mobile** : mêmes couleurs, même échelle typographique, mêmes arrondis, mêmes variantes de boutons, champs, badges et messages sur React/Vite (`frontend/`) et Expo/React Native (`mobile/`).
4. **Actions courtes en modale** : toute action rapide (confirmation, modification rapide, formulaire court) s'ouvre dans la modale standard (**pop-up centrée sur Web**, **panneau du bas / bottom sheet sur Mobile**) sans faire quitter la page en cours.
5. **Accessibilité par défaut** : contrastes conformes **WCAG 2.1 AA** (≥ 4,5:1 pour le texte courant, ≥ 3:1 pour les éléments graphiques/grands textes), navigation clavier, respect de `prefers-reduced-motion` et zones tactiles ≥ 44 px.

---

## 2. Palette de couleurs & vérification WCAG AA

Sources de vérité techniques :
- Web CSS : `frontend/src/styles/tokens.css`
- Web TypeScript : `frontend/src/theme/tokens.ts`
- Mobile TypeScript : `mobile/src/theme/tokens.ts` et `mobile/src/theme/colors.ts`

| Rôle | Token | Hex | Contraste sur `#FFFFFF` | Usage principal |
| :--- | :--- | :--- | :--- | :--- |
| Primaire (Marque) | `primary` | `#7E22CE` | **6.98:1 (AA+)** | Boutons primaires, liens actifs, identité ReVibe |
| Primaire survol | `primaryHover` | `#6B21A8` | **8.89:1 (AAA)** | État hover / press sur bouton primaire |
| Primaire foncé | `primaryDark` | `#581C87` | **11.49:1 (AAA)** | Texte sur fond `primaryLight` (`#F3E8FF`) |
| Primaire doux | `primaryLight` | `#F3E8FF` | — | Fonds de badges/boutons secondaires |
| Secondaire (Accent) | `secondary` | `#DB2777` | **4.60:1 (AA)** | Accents éditoriaux, dégradés d'action |
| Promo / Remise | `discount` | `#E11D48` | **4.70:1 (AA)** | Badges de réduction (`-X %`) |
| Fond page | `background` | `#F8FAFC` | — | Arrière-plan général des écrans |
| Surface / Carte | `surface` | `#FFFFFF` | — | Cartes produit, modales, formulaires |
| Texte principal | `textPrimary` | `#0F172A` | **17.85:1 (AAA)** | Titres, prix, corps principal |
| Texte secondaire | `textSecondary` | `#475569` | **7.58:1 (AAA)** | Descriptions, sous-titres, métadonnées |
| Texte discret | `textMuted` | `#64748B` | **4.76:1 (AA)** | Placeholders, légendes, horodatages |
| Succès (Séquestre) | `success` / `successText` | `#047857` / `#065F46` | **5.48:1 / 7.50:1** | Paiement validé, livraison confirmée |
| Avertissement | `warning` / `warningText` | `#B45309` / `#92400E` | **5.02:1 / 7.10:1** | En attente, mode maintenance, service dégradé |
| Danger / Erreur | `danger` / `dangerText` | `#DC2626` / `#991B1B` | **4.83:1 / 7.80:1** | Erreur formulaire, suppression, litige |
| Information | `info` / `infoText` | `#1D4ED8` / `#1E40AF` | **6.70:1 / 8.10:1** | Messages d'information système |

> Les contrastes ci-dessus sont vérifiés automatiquement par les tests unitaires `frontend/src/__tests__/designTokens.test.ts` et `mobile/src/__tests__/designTokens.test.ts`.

---

## 3. Typographie & Iconographie

### Typographie
- **Police principale** : `Plus Jakarta Sans` (Web via Google Fonts, repli `system-ui, -apple-system, sans-serif` sur Mobile).
- **Échelle modulaire** :
  - `xs` : `12px` — badges, métadonnées, légendes
  - `sm` : `14px` — textes courants, champs de saisie, boutons
  - `base` : `16px` — corps de texte confortable, titres de modale
  - `lg` : `18px` — sous-titres de section
  - `xl` : `20px` — en-têtes d'écran mobile
  - `2xl` : `24px` — titres de page
  - `3xl` : `30px` — titres principaux desktop
- **Règle d'affichage des identifiants** : ne jamais afficher le symbole `#` devant un numéro de commande, d'annonce, de signalement ou de rang (ex. `Commande RF-2026-001`, `Signalement 12`).

### Iconographie
- **Bibliothèque unique** : `lucide-react` (Web) et `lucide-react-native` (Mobile), trait uniforme `strokeWidth={2}`.
- **Tailles standards** (`designIconSizes`) : `xs = 14px`, `sm = 16px`, `md = 20px`, `lg = 24px`.
- **Accessibilité** : toute icône purement décorative porte `aria-hidden="true"` ; tout bouton composé uniquement d'une icône porte un `aria-label` (Web) ou `accessibilityLabel` (Mobile) explicite en français.

---

## 4. Règles de mise en page et Responsive Design

- **Approche Mobile-First** sur grille de `4px` (`designSpacing`: `4, 8, 12, 16, 20, 24, 32, 40, 48`).
- **Breakpoints Web** (`designBreakpoints`) :
  - Téléphone : `< 640px` (grille catalogue 2 colonnes, tiroir filtres mobile, barre de recherche dédiée)
  - Tablette (`sm` / `md`) : `640px – 1023px` (grille 3 colonnes)
  - Ordinateur (`lg` / `xl`) : `>= 1024px` (sidebar filtres persistante, grille 4 à 5 colonnes, largeur max `1440px`)
- **Zones tactiles** : hauteur minimale de `44px` (`h-11` Web / `minHeight: 44` Mobile) sur tous les boutons principaux et champs de saisie.
- **Rayons d'arrondi** (`designRadii`) : `md = 12px` (petits boutons), `lg = 16px` (boutons, champs, cartes), `2xl = 24px` (modales, panneaux).

---

## 5. Bibliothèque de composants réutilisables

### Points d'entrée uniques
- **Web** : `import { Button, Input, Badge, AlertBanner, Modal, ConfirmModal, ProductCard, designColors } from '@/components/ui'` (chemin relatif `../components/ui`)
- **Mobile** : `import { Button, Input, Badge, AlertBanner, BottomSheetModal, ProductCard, designColors } from '../components/ui'`

### Catalogue & états supportés

| Composant | Web | Mobile | Variantes / États |
| :--- | :--- | :--- | :--- |
| **Bouton** | `Button` | `Button` | `primary`, `secondary`, `outline`, `ghost`, `danger` • tailles `sm`, `md`, `lg` • états `default`, `hover/press`, `focus-visible`, `loading` (`aria-busy`), `disabled` |
| **Champ** | `Input` | `Input` | `label`, `helperText`, `error` (`role="alert"`, `aria-invalid`), `disabled`, focus anneau violet |
| **Badge** | `Badge` | `Badge` | `primary`, `success`, `warning`, `danger`, `info`, `neutral` • pastille `dot` optionnelle |
| **Message / Alerte** | `AlertBanner` | `AlertBanner` | `info`, `success`, `warning`, `danger` • action directe (`Réessayer`, etc.) et fermeture optionnelle |
| **Carte produit** | `ProductCard` | `ProductCard` | Ratio 3:4, prix FCFA, badge remise, ville, état, favori, aperçu rapide |
| **Modale standard** | `Modal` (pop-up centrée) | `BottomSheetModal` (panneau du bas) | Fermeture croix `×`, clic extérieur, `Échap` (Web), bouton retour mobile (`popstate` Web / `onRequestClose` Android), piège de focus & verrouillage du scroll |

### Exemples d'utilisation

#### Web (`frontend/`)
```tsx
import { Button, Input, Badge, AlertBanner, Modal } from '../components/ui';

<Modal isOpen={open} onClose={() => setOpen(false)} title="Modifier le prix">
  <div className="space-y-4">
    <Badge variant="success" dot>Séquestre actif</Badge>
    <Input label="Nouveau prix (FCFA)" placeholder="15 000" error={error} />
    <AlertBanner variant="info" message="Le changement prend effet immédiatement." />
    <Button variant="primary" loading={saving} fullWidth onClick={handleSave}>
      Enregistrer
    </Button>
  </div>
</Modal>
```

#### Mobile (`mobile/`)
```tsx
import { Button, Input, Badge, AlertBanner, BottomSheetModal } from '../components/ui';

<BottomSheetModal
  visible={open}
  onClose={() => setOpen(false)}
  title="Modifier le prix"
  footer={<Button title="Enregistrer" loading={saving} fullWidth onPress={handleSave} />}
>
  <Badge label="Séquestre actif" variant="success" dot />
  <Input label="Nouveau prix (FCFA)" placeholder="15 000" error={error} />
  <AlertBanner variant="info" message="Le changement prend effet immédiatement." />
</BottomSheetModal>
```

---

## 6. Grille de validation (Produit, Design & Cliente)

- [x] Palette de couleurs documentée et unifiée Web / Mobile
- [x] Contrastes WCAG 2.1 AA vérifiés par tests automatisés (Web et Mobile)
- [x] Typographie (`Plus Jakarta Sans`) et règles d'iconographie (`Lucide`) documentées
- [x] Bibliothèque de composants réutilisables créée (`Button`, `Input`, `Badge`, `AlertBanner`, `ProductCard`, `Modal` / `BottomSheetModal`)
- [x] Modale standard disponible sur Web (pop-up) et Mobile (panneau du bas) avec fermeture croix / extérieur / retour mobile
- [ ] Revue et signature finale par la cliente lors de la présentation
