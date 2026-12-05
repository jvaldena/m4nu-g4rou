# Veillée des Loups : mode d'emploi

Le site est 100 % statique (HTML, CSS, JS). Pour que l'écran, le meneur et les joueurs se parlent en direct, il passe par un petit serveur de messages MQTT sur WebSocket.

- Si `https://g4rou.m4nu.fr/mqtt` répond, le site l'utilise en priorité (recommandé : privé et rapide).
- Sinon, il se rabat automatiquement sur des serveurs publics gratuits (HiveMQ, EMQX). Ça marche aussi, mais tu dépends d'eux.

Les messages sont chiffrés (AES-GCM) avec une clé qui n'existe que dans le lien de la partie : même un serveur public ne peut pas lire les rôles.

## Installation

Le site est déployé automatiquement sur https://g4rou.m4nu.fr par GitHub Actions à chaque push sur `main` (image Docker Nginx + Mosquitto). Mise en place du serveur, secrets et proxy : voir `deploy/README.md`.

## Le soir de la partie

1. Sur le PC branché à la télé : https://g4rou.m4nu.fr, puis « Créer une partie sur cet écran », puis « Lancer l'écran ».
2. Le meneur scanne le petit QR code « Meneur » avec son téléphone.
3. Les joueurs scannent le grand QR code et tapent leur prénom. Ils apparaissent à l'écran.
4. Sur le téléphone du meneur : « Composition conseillée », ajuste les rôles, puis « Distribuer les rôles et commencer ».
5. Suis le déroulé : chaque étape affiche le texte à lire (encadré beige), qui est concerné et les choix à faire. « Suivant » avance, « Retour » annule une erreur.

Pas d'écran ? « Créer depuis mon téléphone » : le meneur montre le QR code des joueurs depuis son téléphone.

Joueur sans téléphone : ajoute-le dans la composition (« Joueur sans téléphone ») ; son rôle se montre depuis l'onglet Joueurs.

Le meneur peut recharger la page ou changer de téléphone : la partie est enregistrée sur son téléphone, et le lien meneur se copie depuis l'onglet Ambiance.
