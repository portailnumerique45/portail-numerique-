# Activer « Recevoir sur mon téléphone » (envoi du coupon par e-mail)

Le bouton fonctionne dès que la fonction `send-coupon` est installée dans Supabase. À faire une seule fois (≈ 15 min).

## 1. Compte d'envoi gratuit (Brevo)
1. Créer un compte sur https://www.brevo.com (gratuit : 300 e-mails par jour).
2. **Expéditeurs et IP > Expéditeurs** : ajouter l'adresse `portailnumerique45@gmail.com` (ou une adresse du lycée) et cliquer sur le lien de validation reçu par e-mail.
3. **SMTP et API > Clés API** : créer une clé et la copier.

## 2. Installer la fonction dans Supabase
Sur un ordinateur avec Node.js, dans le dossier contenant `supabase/functions/send-coupon/index.ts` :
```
npx supabase login
npx supabase link --project-ref nnhgvxbnxskgsqcpvjfz
npx supabase secrets set BREVO_API_KEY=la_cle_copiee SENDER_EMAIL=portailnumerique45@gmail.com SENDER_NAME="Lycée Château Blanc"
npx supabase functions deploy send-coupon --no-verify-jwt
```
(`--no-verify-jwt` est nécessaire : la borne appelle la fonction avec la clé publique `sb_publishable_…`.)

## 3. Tester
Sur la borne, ouvrir un coupon, « Recevoir sur mon téléphone », saisir votre adresse : le PDF arrive en pièce jointe (regarder aussi les spams la première fois).

## Sécurité
- La fonction n'envoie que des PDF du dossier « Coupon » de votre Supabase ou du site du lycée, jamais une adresse libre.
- Limites : 3 envois par adresse et par heure, 40 envois au total par 10 minutes.
- Les adresses e-mail ne sont pas enregistrées.
