# Controle de Despesa — PWA (Instalável no Celular)

Aplicativo web progressivo (**PWA**) pronto para instalar no **Android** e no **iPhone/iPad**, com funcionamento **100% offline** e ícone personalizado.

## O que tem nesta pasta
- `index.html` — Página principal com meta tags para Android e iPhone
- `styles.css` — Visual creme/dourado responsivo com tema claro e escuro
- `app.js` — Lógica de saldo, divisão semanal, modal, backup JSON/CSV e instalação
- `manifest.json` — Manifesto PWA (nome, ícones e atalhos rápidos no ícone)
- `sw.js` — Service Worker para cache e uso sem internet
- `icons/` — Ícones PNG (`192`, `512`, `maskable`, `apple-touch-icon` e favicon)
- `assets/logo.webp` — Logo exibida no cabeçalho

## Como colocar no ar gratuitamente (obrigatório ter HTTPS para instalar)

### Opção mais fácil: Netlify Drop (sem código)
1. Acesse [app.netlify.com/drop](https://app.netlify.com/drop).
2. Arraste a pasta **`controle-de-despesa-pwa`** (ou descompacte o `.zip` e arraste a pasta) para a área indicada.
3. Em poucos segundos você receberá um link `https://....netlify.app`.

### Alternativa: GitHub Pages
1. Crie um repositório no GitHub e envie todos os arquivos desta pasta.
2. Vá em **Settings → Pages** e selecione a branch `main` (`/root`).
3. O site ficará publicado em `https://seu-usuario.github.io/nome-do-repo/`.

## Como instalar no celular

### Android (Chrome)
1. Abra o link `https://...` do app no Chrome.
2. Toque no botão **Instalar app** (ou no menu `⋮` → **Instalar app / Adicionar à tela inicial**).
3. Pronto! O ícone dourado aparecerá junto dos seus aplicativos.

### iPhone / iPad (Safari)
1. Abra o link `https://...` no **Safari**.
2. Toque no botão **Compartilhar** (quadrado com seta para cima).
3. Toque em **Adicionar à Tela de Início** → **Adicionar**.

## Backup dos dados
Todos os lançamentos ficam salvos localmente no aparelho (`localStorage`). Use os botões **Backup** e **Restaurar** no extrato para salvar ou transferir seus dados para outro celular.
